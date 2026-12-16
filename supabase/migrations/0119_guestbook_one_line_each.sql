-- One line each: a visitor has one line in a room's guestbook. Writing again puts the new line in its place,
-- and the lines it replaced are kept as that writer's history, which anyone who can read the guestbook may open.
begin;
create index if not exists student_room_notes_by_author on public.student_room_notes (room_id, author_id, created_at desc);

-- The guestbook: the newest line of each writer, newest first. `lines` is how many that writer has left in all,
-- `own` marks the reader's own line and `mine` those the reader may take down.
create or replace function public.student_room_guestbook(p_student uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is not null and exists (select 1 from public.profiles o where o.id = p_student and o.role::text = 'student') then jsonb_build_object(
    'count', (select count(distinct n.author_id) from public.student_room_notes n join public.profiles p on p.id = n.author_id and p.role::text = 'student' where n.room_id = p_student),
    'notes', coalesce((select jsonb_agg(to_jsonb(r) order by r."at" desc, r.id) from (
      select l.id, l.body, l.color, l."at", l."authorId", l."authorId" = p_student as owner, l.lines,
        coalesce(nullif(btrim(c.nickname), ''), p.name) as name, coalesce(p.display_flag::text, '') as flag, p.avatar_url as "avatarUrl",
        coalesce(c.is_public, false) as open, l."authorId" = auth.uid() as own, (l."authorId" = auth.uid() or p_student = auth.uid()) as mine
      from (select distinct on (n.author_id) n.id, n.body, n.color, n.created_at as "at", n.author_id as "authorId", count(*) over (partition by n.author_id) as lines
        from public.student_room_notes n where n.room_id = p_student order by n.author_id, n.created_at desc, n.id) l
        join public.profiles p on p.id = l."authorId" and p.role::text = 'student'
        left join public.student_cards c on c.student_id = l."authorId"
      order by l."at" desc, l.id limit 40) r), '[]'::jsonb)) end;
$$;

-- Everything one writer left in a room, newest first: the line that shows now, and those it replaced.
create or replace function public.student_room_guestbook_history(p_student uuid, p_author uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is not null and exists (select 1 from public.profiles o where o.id = p_student and o.role::text = 'student')
    and exists (select 1 from public.profiles a where a.id = p_author and a.role::text = 'student') then coalesce((select jsonb_agg(to_jsonb(r) order by r."at" desc, r.id) from (
      select n.id, n.body, n.created_at as "at", (n.author_id = auth.uid() or p_student = auth.uid()) as mine
      from public.student_room_notes n where n.room_id = p_student and n.author_id = p_author order by n.created_at desc, n.id limit 50) r), '[]'::jsonb) end;
$$;

-- Takes a writer's whole entry down, history and all: the writer may, and so may the owner of the room.
create or replace function public.student_room_guestbook_clear(p_student uuid, p_author uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.student_room_notes n where n.room_id = p_student and n.author_id = p_author and auth.uid() is not null and (p_author = auth.uid() or p_student = auth.uid())
    and exists (select 1 from public.profiles a where a.id = p_author and a.role::text = 'student');
  return found;
end $$;

revoke all on function public.student_room_guestbook_history(uuid, uuid), public.student_room_guestbook_clear(uuid, uuid) from public, anon;
grant execute on function public.student_room_guestbook_history(uuid, uuid), public.student_room_guestbook_clear(uuid, uuid) to authenticated;
commit;
notify pgrst, 'reload schema';
