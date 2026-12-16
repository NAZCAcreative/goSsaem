-- A guestbook in every student's room: a visitor leaves a line on a slip of coloured paper, and the owner may answer.
-- It can be read and written wherever the room itself can be entered: one's own room, or a room whose owner shares their card.
begin;
create table if not exists public.student_room_notes (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.profiles(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 100 and body !~ '[<>[:cntrl:]]'),
  color smallint not null default 0 check (color between 0 and 5),
  created_at timestamptz not null default now()
);
create index if not exists student_room_notes_recent on public.student_room_notes (room_id, created_at desc);
alter table public.student_room_notes enable row level security;
revoke all on table public.student_room_notes from public, anon, authenticated;

-- Whether the reader may be in this student's room.
create or replace function public.student_room_enterable(p_student uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (select 1 from public.profiles p where p.id = p_student and p.role::text = 'student')
    and (p_student = auth.uid() or exists (select 1 from public.student_cards c where c.student_id = p_student and c.is_public));
$$;

-- The newest lines in a room's guestbook. `mine` marks those the reader may take down: their own, and all of them in their own room.
create or replace function public.student_room_guestbook(p_student uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when public.student_room_enterable(p_student) then jsonb_build_object(
    'count', (select count(*) from public.student_room_notes n where n.room_id = p_student),
    'notes', coalesce((select jsonb_agg(to_jsonb(r)) from (
      select n.id, n.body, n.color, n.created_at as "at", n.author_id as "authorId", n.author_id = p_student as owner,
        coalesce(nullif(btrim(c.nickname), ''), p.name) as name, coalesce(p.display_flag::text, '') as flag, p.avatar_url as "avatarUrl",
        coalesce(c.is_public, false) as open, (n.author_id = auth.uid() or p_student = auth.uid()) as mine
      from public.student_room_notes n join public.profiles p on p.id = n.author_id left join public.student_cards c on c.student_id = n.author_id
      where n.room_id = p_student order by n.created_at desc, n.id limit 40) r), '[]'::jsonb)) end;
$$;

-- Leaves a line. Only students write, at most five lines a day in one room. False when it was refused.
create or replace function public.student_room_guestbook_write(p_student uuid, p_body text, p_color int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare line text := btrim(regexp_replace(coalesce(p_body, ''), '\s+', ' ', 'g'));
begin
  if not coalesce(public.student_room_enterable(p_student), false)
    or not exists (select 1 from public.profiles where id = auth.uid() and role::text = 'student')
    or char_length(line) not between 1 and 100 or line ~ '[<>[:cntrl:]]' or coalesce(p_color, 0) not between 0 and 5
    or (select count(*) from public.student_room_notes n where n.room_id = p_student and n.author_id = auth.uid() and n.created_at > now() - interval '1 day') >= 5
  then return false; end if;
  insert into public.student_room_notes (room_id, author_id, body, color) values (p_student, auth.uid(), line, coalesce(p_color, 0));
  return true;
end $$;

-- Takes a line down: its writer may, and so may the owner of the room it was left in.
create or replace function public.student_room_guestbook_remove(p_note uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.student_room_notes n where n.id = p_note and auth.uid() is not null and (n.author_id = auth.uid() or n.room_id = auth.uid());
  return found;
end $$;

revoke all on function public.student_room_enterable(uuid), public.student_room_guestbook(uuid), public.student_room_guestbook_write(uuid, text, int), public.student_room_guestbook_remove(uuid) from public, anon;
grant execute on function public.student_room_enterable(uuid), public.student_room_guestbook(uuid), public.student_room_guestbook_write(uuid, text, int), public.student_room_guestbook_remove(uuid) to authenticated;
commit;
notify pgrst, 'reload schema';
