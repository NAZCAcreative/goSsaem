-- News of the school for a student's room: who just enrolled, and which lessons teachers just opened.
-- A student may greet someone new once: the greeting is a letter, private to the one it was written to,
-- kept in their letter box apart from the letters of teachers.
begin;
alter table public.student_room_notes add column if not exists private boolean not null default false;

-- The guestbook keeps to what was written on the board: letters between students are not part of it.
create or replace function public.student_room_guestbook(p_student uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is not null and exists (select 1 from public.profiles o where o.id = p_student and o.role::text = 'student') then jsonb_build_object(
    'count', (select count(distinct n.author_id) from public.student_room_notes n join public.profiles p on p.id = n.author_id and p.role::text = 'student' where n.room_id = p_student and not n.private),
    'notes', coalesce((select jsonb_agg(to_jsonb(r) order by r."at" desc, r.id) from (
      select l.id, l.body, l.color, l."at", l."authorId", l."authorId" = p_student as owner, l.lines,
        coalesce(nullif(btrim(c.nickname), ''), p.name) as name, coalesce(p.display_flag::text, '') as flag, p.avatar_url as "avatarUrl",
        coalesce(c.is_public, false) as open, l."authorId" = auth.uid() as own, (l."authorId" = auth.uid() or p_student = auth.uid()) as mine
      from (select distinct on (n.author_id) n.id, n.body, n.color, n.created_at as "at", n.author_id as "authorId", count(*) over (partition by n.author_id) as lines
        from public.student_room_notes n where n.room_id = p_student and not n.private order by n.author_id, n.created_at desc, n.id) l
        join public.profiles p on p.id = l."authorId" and p.role::text = 'student'
        left join public.student_cards c on c.student_id = l."authorId"
      order by l."at" desc, l.id limit 40) r), '[]'::jsonb)) end;
$$;

create or replace function public.student_room_guestbook_history(p_student uuid, p_author uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is not null and exists (select 1 from public.profiles o where o.id = p_student and o.role::text = 'student')
    and exists (select 1 from public.profiles a where a.id = p_author and a.role::text = 'student') then coalesce((select jsonb_agg(to_jsonb(r) order by r."at" desc, r.id) from (
      select n.id, n.body, n.created_at as "at", (n.author_id = auth.uid() or p_student = auth.uid()) as mine
      from public.student_room_notes n where n.room_id = p_student and n.author_id = p_author and not n.private order by n.created_at desc, n.id limit 50) r), '[]'::jsonb) end;
$$;

create or replace function public.student_room_guestbook_clear(p_student uuid, p_author uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.student_room_notes n where n.room_id = p_student and n.author_id = p_author and not n.private and auth.uid() is not null and (p_author = auth.uid() or p_student = auth.uid())
    and exists (select 1 from public.profiles a where a.id = p_author and a.role::text = 'student');
  return found;
end $$;

create or replace function public.student_room_guestbook_write(p_student uuid, p_body text, p_color int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare line text := btrim(regexp_replace(coalesce(p_body, ''), '\s+', ' ', 'g'));
begin
  if not coalesce(public.student_room_enterable(p_student), false)
    or not exists (select 1 from public.profiles where id = auth.uid() and role::text = 'student')
    or char_length(line) not between 1 and 100 or line ~ '[<>[:cntrl:]]' or coalesce(p_color, 0) not between 0 and 5
    or (select count(*) from public.student_room_notes n where n.room_id = p_student and n.author_id = auth.uid() and not n.private and n.created_at > now() - interval '1 day') >= 5
  then return false; end if;
  insert into public.student_room_notes (room_id, author_id, body, color) values (p_student, auth.uid(), line, coalesce(p_color, 0));
  return true;
end $$;

-- What is new at the school in the last two weeks, newest first: students who enrolled (`greeted` once the reader has
-- written to them) and published lessons of approved teachers.
create or replace function public.campus_news() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is not null then coalesce((select jsonb_agg(to_jsonb(r) order by r."at" desc, r.id) from (
    (select 'joined' as kind, p.id, coalesce(nullif(btrim(c.nickname), ''), p.name) as name, coalesce(p.display_flag::text, '') as flag, p.avatar_url as "avatarUrl",
        null::text as title, p.created_at as "at",
        exists (select 1 from public.student_room_notes n where n.room_id = p.id and n.author_id = auth.uid() and n.private) as greeted
      from public.profiles p left join public.student_cards c on c.student_id = p.id
      where p.role::text = 'student' and p.id <> auth.uid() and p.created_at > now() - interval '14 days' order by p.created_at desc limit 15)
    union all
    (select 'lesson', l.id, t.name, '', t.avatar_url, l.title, l.created_at, false
      from public.teacher_lessons l join public.profiles t on t.id = l.teacher_id and t.role::text = 'teacher'
        join public.teacher_applications a on a.profile_id = l.teacher_id and a.status = 'approved'
      where l.is_published and l.created_at > now() - interval '14 days' order by l.created_at desc limit 15)) r), '[]'::jsonb) end;
$$;

-- A student's hello to someone who just enrolled: one to each newcomer, ten a day. It lands in their letter box. False when it was refused.
create or replace function public.student_greet(p_student uuid, p_body text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare line text := btrim(regexp_replace(coalesce(p_body, ''), '\s+', ' ', 'g'));
begin
  if auth.uid() is null or p_student = auth.uid()
    or not exists (select 1 from public.profiles where id = auth.uid() and role::text = 'student')
    or not exists (select 1 from public.profiles where id = p_student and role::text = 'student' and created_at > now() - interval '14 days')
    or char_length(line) not between 1 and 100 or line ~ '[<>[:cntrl:]]'
    or exists (select 1 from public.student_room_notes n where n.room_id = p_student and n.author_id = auth.uid() and n.private)
    or (select count(*) from public.student_room_notes n where n.author_id = auth.uid() and n.private and n.created_at > now() - interval '1 day') >= 10
  then return false; end if;
  insert into public.student_room_notes (room_id, author_id, body, color, private) values (p_student, auth.uid(), line, 0, true);
  return true;
end $$;

-- The reader's own letter box: what teachers wrote (`from` teacher) and what other students wrote (`from` friend), newest first,
-- with how many of each are not yet opened.
create or replace function public.student_room_letters() returns jsonb
language sql stable security definer set search_path = '' as $$
  with box as (
    select n.id, n.body, n.created_at as "at", case when p.role::text = 'teacher' then p.name else coalesce(nullif(btrim(c.nickname), ''), p.name) end as name,
      p.avatar_url as "avatarUrl", n.read_at is null as unread, case when p.role::text = 'teacher' then 'teacher' else 'friend' end as "from",
      coalesce(p.display_flag::text, '') as flag, n.author_id as "authorId", coalesce(c.is_public, false) and p.role::text = 'student' as open
    from public.student_room_notes n join public.profiles p on p.id = n.author_id left join public.student_cards c on c.student_id = n.author_id
    where n.room_id = auth.uid() and (p.role::text = 'teacher' or (n.private and p.role::text = 'student')))
  select case when auth.uid() is not null then jsonb_build_object(
    'unread', (select count(*) from box where unread),
    'teacherUnread', (select count(*) from box where unread and "from" = 'teacher'),
    'friendUnread', (select count(*) from box where unread and "from" = 'friend'),
    'letters', coalesce((select jsonb_agg(to_jsonb(r) order by r."at" desc, r.id) from (select * from box order by "at" desc, id limit 120) r), '[]'::jsonb)) end;
$$;

create or replace function public.student_room_letters_read() returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return false; end if;
  update public.student_room_notes n set read_at = now()
  where n.room_id = auth.uid() and n.read_at is null and (n.private or exists (select 1 from public.profiles p where p.id = n.author_id and p.role::text = 'teacher'));
  return true;
end $$;

revoke all on function public.campus_news(), public.student_greet(uuid, text) from public, anon;
grant execute on function public.campus_news(), public.student_greet(uuid, text) to authenticated;
commit;
notify pgrst, 'reload schema';
