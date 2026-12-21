begin;
-- Teachers can write to each other. A chat between two teachers is a chat room marked `peer`; its two columns hold
-- the two teachers, the smaller id first, so the pair has one room whoever opens it. A lesson chat is unchanged.
alter table public.chat_rooms add column peer boolean not null default false;
alter table public.chat_rooms add constraint chat_rooms_peer_order check (not peer or teacher_id<student_id);

-- Who may be in a room: a lesson chat needs a finalized student in the student column (as before);
-- a peer chat needs two approved teachers.
drop trigger chat_finalized_student on public.chat_rooms;
drop trigger chat_student_account_role on public.chat_rooms;
create function public.guard_chat_room_members() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.peer then
    if (select count(*) from public.profiles p join public.teacher_applications a on a.profile_id=p.id
        where p.id in (new.teacher_id,new.student_id) and p.role='teacher' and a.status='approved')<>2 then
      raise exception 'Two approved teachers required' using errcode='42501';
    end if;
  elsif not exists(select 1 from public.profiles where id=new.student_id and role='student' and not oauth_role_pending) then
    raise exception 'Finalized student account required' using errcode='42501';
  end if;
  return new;
end $$;
revoke all on function public.guard_chat_room_members() from public,anon,authenticated;
create trigger chat_room_members before insert or update of teacher_id,student_id,peer on public.chat_rooms
for each row execute function public.guard_chat_room_members();

-- A new message in a peer chat sends the other teacher to the teacher's side of Messages.
create or replace function public.notify_new_chat_message() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare
  room record;
  recipient_id uuid;
  recipient_path text;
  sender_name text;
begin
  select * into room from chat_rooms where id = new.room_id;

  if room.teacher_id = new.sender_id then
    recipient_id := room.student_id;
    recipient_path := case when room.peer then '/teacher/chat/' else '/student/chat/' end || new.room_id;
  else
    recipient_id := room.teacher_id;
    recipient_path := '/teacher/chat/' || new.room_id;
  end if;

  select name into sender_name from profiles where id = new.sender_id;

  insert into notifications (user_id, type, title, body, link_url)
  values (
    recipient_id,
    'chat_message',
    coalesce(sender_name, '상대방') || '님의 새 메시지',
    coalesce(new.text, '파일을 보냈습니다'),
    recipient_path
  );

  return new;
end;
$$;

-- A teacher's list of chats holds the peer chats too, from either column; each row says whether it is one.
create or replace function public.my_chat_rooms(p_role text,p_page integer default 1,p_query text default '',p_unread boolean default false) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if auth.uid() is null or p_role not in ('student','teacher') then raise exception 'Login and valid role required' using errcode='42501'; end if;
  if length(coalesce(p_query,''))>100 then raise exception 'Search too long'; end if;
  select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) into result from (
    select c.id,c.teacher_id as "teacherId",c.student_id as "studentId",c.peer,p.id as "otherUserId",p.name as "otherUserName",p.avatar_url as "otherUserAvatar",c.last_message_at as "lastMessageAt",
      (select case when m.type='file' then '파일을 보냈습니다' else m.text end from public.chat_messages m where m.room_id=c.id order by m.created_at desc,m.id desc limit 1) as "lastMessagePreview",
      (select count(*) from public.chat_messages m where m.room_id=c.id and m.sender_id<>auth.uid() and m.read_at is null) as "unreadCount"
    from public.chat_rooms c join public.profiles p on p.id=case when c.teacher_id=auth.uid() then c.student_id else c.teacher_id end
    where ((p_role='teacher' and (c.teacher_id=auth.uid() or (c.peer and c.student_id=auth.uid()))) or (p_role='student' and c.student_id=auth.uid() and not c.peer))
      and (not coalesce(p_unread,false) or exists(select 1 from public.chat_messages m where m.room_id=c.id and m.sender_id<>auth.uid() and m.read_at is null))
      and (coalesce(trim(p_query),'')='' or position(lower(trim(p_query)) in lower(p.name))>0 or exists(select 1 from public.chat_messages m where m.room_id=c.id and position(lower(trim(p_query)) in lower(coalesce(m.text,'')))>0))
    order by c.last_message_at desc nulls last,c.id desc limit 20 offset (greatest(1,least(coalesce(p_page,1),1000000))-1)*20
  ) r;
  return result;
end $$;

-- Opens (or finds) the chat between the calling teacher and another teacher.
create function public.open_teacher_chat(p_teacher uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare room uuid; a uuid := least(auth.uid(),p_teacher); b uuid := greatest(auth.uid(),p_teacher);
begin
  if not public.teacher_workspace_authorized() then raise exception 'Teacher approval required' using errcode='42501'; end if;
  if p_teacher is null or p_teacher=auth.uid() then raise exception 'Another teacher required' using errcode='22023'; end if;
  select id into room from public.chat_rooms where teacher_id=a and student_id=b and peer;
  if room is not null then return room; end if;
  if not public.marketplace_teacher_visible(p_teacher) then raise exception 'Teacher not available' using errcode='42501'; end if;
  insert into public.chat_rooms(teacher_id,student_id,peer) values(a,b,true) on conflict(teacher_id,student_id) do nothing returning id into room;
  if room is null then select id into room from public.chat_rooms where teacher_id=a and student_id=b; end if;
  return room;
end $$;

-- For Messages: the teachers of the school, to find one to write to. The words are looked for in the name, the
-- introduction line, the specialties and the titles of the lessons they offer; with no words the list is given as it is.
-- Each comes with the chat the caller already has with them, if any.
create function public.chat_teacher_search(p_query text default '') returns jsonb language plpgsql stable security definer set search_path='' as $$
declare q text := lower(trim(coalesce(p_query,'')));
begin
  if auth.uid() is null then raise exception 'Login required' using errcode='42501'; end if;
  if length(q)>100 then raise exception 'Search too long'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) from (
    select p.id,p.name,p.avatar_url as "avatarUrl",t.headline,coalesce(t.specialties[1:3],'{}') as specialties,
      (select c.id from public.chat_rooms c where (c.teacher_id=p.id and c.student_id=auth.uid()) or (c.teacher_id=auth.uid() and c.student_id=p.id) limit 1) as "roomId"
    from public.profiles p join public.teacher_profiles t on t.profile_id=p.id
    where p.role='teacher' and p.id<>auth.uid() and public.marketplace_teacher_visible(p.id)
      and (q='' or position(q in lower(p.name))>0 or position(q in lower(coalesce(t.headline,'')))>0
        or exists(select 1 from unnest(t.specialties) s where position(q in lower(s))>0)
        or exists(select 1 from public.teacher_lessons l where l.teacher_id=p.id and l.is_published and position(q in lower(l.title))>0))
    order by t.featured_rank nulls last,t.rating_count desc,p.name,p.id limit 30
  ) r);
end $$;

revoke all on function public.open_teacher_chat(uuid),public.chat_teacher_search(text) from public,anon;
grant execute on function public.open_teacher_chat(uuid),public.chat_teacher_search(text) to authenticated;
notify pgrst,'reload schema';
commit;
