-- Students write to one another in the guestbook, in hellos and in friend messages (all rows of student_room_notes).
-- A student can now block another student and report what was written. Blocks share the table the lesson chat uses,
-- and a report joins the support queue the administrators already read.
begin;

-- Whether either of two people has blocked the other.
create function public.students_blocked(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.chat_blocks where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a));
$$;

-- Blocks or unblocks a student. Blocking also takes what they wrote out of the reader's room.
create function public.student_block_set(p_student uuid, p_block boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or p_student is null or p_student = auth.uid()
    or not exists (select 1 from public.profiles where id = auth.uid() and role::text = 'student')
    or not exists (select 1 from public.profiles where id = p_student and role::text = 'student') then return false; end if;
  if coalesce(p_block, true) then
    insert into public.chat_blocks (blocker_id, blocked_id) values (auth.uid(), p_student) on conflict do nothing;
    delete from public.student_room_notes where room_id = auth.uid() and author_id = p_student;
  else
    delete from public.chat_blocks where blocker_id = auth.uid() and blocked_id = p_student;
  end if;
  return true;
end $$;

-- The students the reader has blocked, so a block can be taken back.
create function public.student_block_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is null then null else coalesce((
    select jsonb_agg(jsonb_build_object('id', p.id, 'name', coalesce(nullif(btrim(c.nickname), ''), p.name), 'flag', coalesce(p.display_flag::text, '')) order by b.created_at desc)
    from public.chat_blocks b join public.profiles p on p.id = b.blocked_id and p.role::text = 'student'
    left join public.student_cards c on c.student_id = p.id where b.blocker_id = auth.uid()), '[]'::jsonb) end;
$$;

-- Nothing is written into the room of someone who blocked the writer, or whom the writer blocked.
create function public.guard_student_room_note() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.students_blocked(new.room_id, new.author_id) then raise exception 'Blocked' using errcode = '42501'; end if;
  return new;
end $$;
create trigger student_room_note_blocks before insert on public.student_room_notes for each row execute function public.guard_student_room_note();

-- Reports a student, with the line that was written when there is one. It becomes a report in the support queue.
-- The reader may report a line they can see: any guestbook line, or a private one written to them. Ten reports a day.
create function public.student_report(p_student uuid, p_note uuid, p_reason text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  why text := btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g'));
  line public.student_room_notes;
  who text;
begin
  if auth.uid() is null or p_student is null or p_student = auth.uid() or char_length(why) not between 2 and 300 then return false; end if;
  select name into who from public.profiles where id = p_student and role::text = 'student';
  if who is null then return false; end if;
  if p_note is not null then
    select * into line from public.student_room_notes where id = p_note and author_id = p_student and (not private or room_id = auth.uid());
    if not found then return false; end if;
  end if;
  if (select count(*) from public.support_tickets where requester_id = auth.uid() and kind = 'report' and created_at > now() - interval '1 day') >= 10 then return false; end if;
  insert into public.support_tickets (requester_id, kind, category, title, body)
  values (auth.uid(), 'report', 'other', left('Student report: ' || who, 120),
    'Reported student: ' || who || ' (' || p_student || ')' || E'\n' || 'Reason: ' || why
    || case when p_note is null then '' else E'\n' || case when line.private then 'Private message' else 'Guestbook line' end || ' (' || line.id || ', ' || to_char(line.created_at at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI') || ' KST): ' || line.body end);
  return true;
end $$;

-- A blocked friend is neither written to nor listed.
create or replace function public.student_friend_writable(p_student uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and p_student <> auth.uid()
    and exists (select 1 from public.profiles where id = auth.uid() and role::text = 'student')
    and exists (select 1 from public.profiles where id = p_student and role::text = 'student')
    and not public.students_blocked(auth.uid(), p_student)
    and (exists (select 1 from public.student_room_visits v where v.room_id = auth.uid() and v.visitor_id = p_student)
      or exists (select 1 from public.student_room_notes n where n.room_id = auth.uid() and n.author_id = p_student and n.private));
$$;

create or replace function public.student_friend_threads() returns jsonb
language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() as id),
  talk as (
    select case when n.author_id = me.id then n.room_id else n.author_id end as friend, n.id, n.body, n.created_at, n.author_id = me.id as mine, n.read_at
    from public.student_room_notes n, me where n.private and (n.room_id = me.id or n.author_id = me.id)),
  friends as (
    select friend, max(created_at) as last from talk group by friend
    union
    select v.visitor_id, null from public.student_room_visits v, me where v.room_id = me.id and not exists (select 1 from talk t where t.friend = v.visitor_id)),
  ranked as (select f.friend, max(f.last) as last, (select max(v.visited_at) from public.student_room_visits v, me where v.room_id = me.id and v.visitor_id = f.friend) as came from friends f group by f.friend)
  select case when (select id from me) is not null then coalesce((select jsonb_agg(to_jsonb(r) order by r.sort desc) from (
    select k.friend as id, coalesce(nullif(btrim(c.nickname), ''), p.name) as name, coalesce(p.display_flag::text, '') as flag, p.avatar_url as "avatarUrl",
      coalesce(c.is_public, false) as open, k.came is not null as visited, coalesce(k.last, k.came) as sort,
      (select count(*) from talk t where t.friend = k.friend and not t.mine and t.read_at is null) as unread,
      public.student_friend_writable(k.friend) as "canWrite",
      coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'body', l.body, 'at', l.created_at, 'mine', l.mine) order by l.created_at, l.id)
        from (select * from talk t where t.friend = k.friend order by t.created_at desc, t.id limit 40) l), '[]'::jsonb) as lines
    from ranked k join public.profiles p on p.id = k.friend and p.role::text = 'student' left join public.student_cards c on c.student_id = k.friend
    where not public.students_blocked((select id from me), k.friend)
    order by coalesce(k.last, k.came) desc nulls last limit 60) r), '[]'::jsonb) end;
$$;

revoke all on function public.students_blocked(uuid, uuid), public.guard_student_room_note() from public, anon, authenticated;
revoke all on function public.student_block_set(uuid, boolean), public.student_block_list(), public.student_report(uuid, uuid, text) from public, anon;
grant execute on function public.student_block_set(uuid, boolean), public.student_block_list(), public.student_report(uuid, uuid, text) to authenticated;
commit;
notify pgrst, 'reload schema';
