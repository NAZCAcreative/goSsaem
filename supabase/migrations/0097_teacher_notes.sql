begin;

-- Notes between teachers. In GoSsaem World a teacher presses a colleague's character, reads their profile and writes to them.
-- The chat tables hold a teacher and a student each, so colleagues get a table of their own.
-- A note is kept: a colleague who is away finds it the next time they come in, and is told by a notification.
create table public.teacher_notes(
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check(char_length(body) between 1 and 1000),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  check(sender_id<>recipient_id)
);
create index teacher_notes_pair_idx on public.teacher_notes(least(sender_id,recipient_id),greatest(sender_id,recipient_id),created_at desc);
create index teacher_notes_unread_idx on public.teacher_notes(recipient_id) where read_at is null;
create index teacher_notes_sender_idx on public.teacher_notes(sender_id,created_at desc);
alter table public.teacher_notes enable row level security;
-- Read by the two teachers only (this also lets the live signal of a new note reach them). Written through the functions below.
revoke all on public.teacher_notes from public,anon,authenticated;
grant select on public.teacher_notes to authenticated;
create policy teacher_notes_read on public.teacher_notes for select to authenticated using(auth.uid() in (sender_id,recipient_id));

create function public.send_teacher_note(p_to uuid,p_body text) returns jsonb language plpgsql security definer set search_path='' as $$
declare words text := btrim(coalesce(p_body,'')); made public.teacher_notes; sender text;
begin
  if not public.staffroom_member() then raise exception 'Teacher required' using errcode='42501'; end if;
  if p_to is null or p_to=auth.uid() or not exists(select 1 from public.profiles where id=p_to and role='teacher' and public.account_is_active(id)) then
    raise exception 'Colleague required' using errcode='42501';
  end if;
  if char_length(words) not between 1 and 1000 then raise exception 'Note must be 1 to 1000 characters' using errcode='22023'; end if;
  if (select count(*) from public.teacher_notes where sender_id=auth.uid() and created_at>now()-interval '1 minute')>=20 then
    raise exception 'Too many notes; wait a moment' using errcode='54000';
  end if;
  insert into public.teacher_notes(sender_id,recipient_id,body) values(auth.uid(),p_to,words) returning * into made;
  -- The notification is a courtesy: a failure there never loses the note.
  begin
    select regexp_replace(btrim(name),'\s*쌤$','')||'쌤' into sender from public.profiles where id=auth.uid();
    insert into public.notifications(user_id,type,title,body,link_url)
      values(p_to,'chat_message',coalesce(sender,'동료 쌤')||'의 새 메시지',left(words,120),'/teacher/world?talk='||auth.uid());
  exception when others then null;
  end;
  return jsonb_build_object('id',made.id,'mine',true,'body',made.body,'at',made.created_at);
end $$;

-- The latest fifty notes with one colleague, oldest first. Reading them marks theirs as read.
create function public.teacher_note_thread(p_with uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if not public.staffroom_member() then raise exception 'Teacher required' using errcode='42501'; end if;
  update public.teacher_notes set read_at=now() where recipient_id=auth.uid() and sender_id=p_with and read_at is null;
  return coalesce((select jsonb_agg(jsonb_build_object('id',n.id,'mine',n.sender_id=auth.uid(),'body',n.body,'at',n.created_at) order by n.created_at,n.id)
    from (select * from public.teacher_notes
      where (sender_id=auth.uid() and recipient_id=p_with) or (sender_id=p_with and recipient_id=auth.uid())
      order by created_at desc,id desc limit 50) n),'[]'::jsonb);
end $$;

-- Who has written since the teacher last looked, newest first.
create function public.teacher_note_inbox() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not public.staffroom_member() then raise exception 'Teacher required' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',u.sender_id,'name',u.name,'count',u.unread) order by u.latest desc)
    from (select n.sender_id,p.name,count(*) as unread,max(n.created_at) as latest
      from public.teacher_notes n join public.profiles p on p.id=n.sender_id
      where n.recipient_id=auth.uid() and n.read_at is null group by n.sender_id,p.name) u),'[]'::jsonb);
end $$;

revoke all on function public.send_teacher_note(uuid,text),public.teacher_note_thread(uuid),public.teacher_note_inbox() from public,anon;
grant execute on function public.send_teacher_note(uuid,text),public.teacher_note_thread(uuid),public.teacher_note_inbox() to authenticated;
alter publication supabase_realtime add table public.teacher_notes;
notify pgrst,'reload schema';
commit;
