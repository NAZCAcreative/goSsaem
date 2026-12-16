-- A teacher's line of encouragement is a letter, not a guestbook entry: it goes to the student's letter box,
-- which only that student reads. The guestbook keeps the lines of students alone.
begin;
alter table public.student_room_notes add column if not exists read_at timestamptz;

create or replace function public.student_room_guestbook(p_student uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when public.student_room_enterable(p_student) then jsonb_build_object(
    'count', (select count(*) from public.student_room_notes n join public.profiles p on p.id = n.author_id and p.role::text = 'student' where n.room_id = p_student),
    'notes', coalesce((select jsonb_agg(to_jsonb(r)) from (
      select n.id, n.body, n.color, n.created_at as "at", n.author_id as "authorId", n.author_id = p_student as owner,
        coalesce(nullif(btrim(c.nickname), ''), p.name) as name, coalesce(p.display_flag::text, '') as flag, p.avatar_url as "avatarUrl",
        coalesce(c.is_public, false) as open, (n.author_id = auth.uid() or p_student = auth.uid()) as mine
      from public.student_room_notes n join public.profiles p on p.id = n.author_id and p.role::text = 'student'
        left join public.student_cards c on c.student_id = n.author_id
      where n.room_id = p_student order by n.created_at desc, n.id limit 40) r), '[]'::jsonb)) end;
$$;

-- The reader's own letter box: what their teachers wrote to them, newest first, and how many are not yet opened.
create or replace function public.student_room_letters() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is not null then jsonb_build_object(
    'unread', (select count(*) from public.student_room_notes n join public.profiles p on p.id = n.author_id and p.role::text = 'teacher'
      where n.room_id = auth.uid() and n.read_at is null),
    'letters', coalesce((select jsonb_agg(to_jsonb(r)) from (
      select n.id, n.body, n.created_at as "at", p.name, p.avatar_url as "avatarUrl", n.read_at is null as unread
      from public.student_room_notes n join public.profiles p on p.id = n.author_id and p.role::text = 'teacher'
      where n.room_id = auth.uid() order by n.created_at desc, n.id limit 60) r), '[]'::jsonb)) end;
$$;

-- Opening the letter box: every letter in it counts as read from now on.
create or replace function public.student_room_letters_read() returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return false; end if;
  update public.student_room_notes n set read_at = now()
  where n.room_id = auth.uid() and n.read_at is null and exists (select 1 from public.profiles p where p.id = n.author_id and p.role::text = 'teacher');
  return true;
end $$;

revoke all on function public.student_room_letters(), public.student_room_letters_read() from public, anon;
grant execute on function public.student_room_letters(), public.student_room_letters_read() to authenticated;
commit;
notify pgrst, 'reload schema';
