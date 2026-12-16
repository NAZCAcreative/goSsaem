-- Messages between students. A student may write to a friend who came to their room, and to whoever wrote to them;
-- each message is private to the one it was written to. It is the same kind of note as a hello to a newcomer
-- (0120), so both show in the letter box and in the friends' side of the messages page.
begin;
create index if not exists student_room_notes_private_by_author on public.student_room_notes (author_id, room_id, created_at desc) where private;

-- Whether the reader may write to this student: a visitor to the reader's room, or someone who wrote to the reader first.
create or replace function public.student_friend_writable(p_student uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and p_student <> auth.uid()
    and exists (select 1 from public.profiles where id = auth.uid() and role::text = 'student')
    and exists (select 1 from public.profiles where id = p_student and role::text = 'student')
    and (exists (select 1 from public.student_room_visits v where v.room_id = auth.uid() and v.visitor_id = p_student)
      or exists (select 1 from public.student_room_notes n where n.room_id = auth.uid() and n.author_id = p_student and n.private));
$$;

-- Sends a message. Twenty to one friend a day, sixty a day in all. False when it was refused.
create or replace function public.student_friend_send(p_student uuid, p_body text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare line text := btrim(regexp_replace(coalesce(p_body, ''), '\s+', ' ', 'g'));
begin
  if not coalesce(public.student_friend_writable(p_student), false)
    or char_length(line) not between 1 and 100 or line ~ '[<>[:cntrl:]]'
    or (select count(*) from public.student_room_notes n where n.author_id = auth.uid() and n.room_id = p_student and n.private and n.created_at > now() - interval '1 day') >= 20
    or (select count(*) from public.student_room_notes n where n.author_id = auth.uid() and n.private and n.created_at > now() - interval '1 day') >= 60
  then return false; end if;
  insert into public.student_room_notes (room_id, author_id, body, color, private) values (p_student, auth.uid(), line, 0, true);
  return true;
end $$;

-- The reader's friends to talk with, the one heard from last first: everyone they exchanged a message with, and the
-- friends who came to their room. Each with the last messages between them (oldest first), how many are unread, and
-- whether the reader may write.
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
    order by coalesce(k.last, k.came) desc nulls last limit 60) r), '[]'::jsonb) end;
$$;

-- Marks what one friend wrote as read.
create or replace function public.student_friend_read(p_student uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return false; end if;
  update public.student_room_notes n set read_at = now() where n.room_id = auth.uid() and n.author_id = p_student and n.private and n.read_at is null;
  return true;
end $$;

revoke all on function public.student_friend_writable(uuid), public.student_friend_send(uuid, text), public.student_friend_threads(), public.student_friend_read(uuid) from public, anon;
grant execute on function public.student_friend_writable(uuid), public.student_friend_send(uuid, text), public.student_friend_threads(), public.student_friend_read(uuid) to authenticated;
commit;
notify pgrst, 'reload schema';
