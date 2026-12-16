-- A guestbook is a board on the outside of a room: any signed-in member may read it, whether or not the room itself is open.
-- Writing on it still needs a room one can enter, and letters from teachers stay in the letter box that only the student reads.
begin;
create or replace function public.student_room_guestbook(p_student uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is not null and exists (select 1 from public.profiles o where o.id = p_student and o.role::text = 'student') then jsonb_build_object(
    'count', (select count(*) from public.student_room_notes n join public.profiles p on p.id = n.author_id and p.role::text = 'student' where n.room_id = p_student),
    'notes', coalesce((select jsonb_agg(to_jsonb(r)) from (
      select n.id, n.body, n.color, n.created_at as "at", n.author_id as "authorId", n.author_id = p_student as owner,
        coalesce(nullif(btrim(c.nickname), ''), p.name) as name, coalesce(p.display_flag::text, '') as flag, p.avatar_url as "avatarUrl",
        coalesce(c.is_public, false) as open, (n.author_id = auth.uid() or p_student = auth.uid()) as mine
      from public.student_room_notes n join public.profiles p on p.id = n.author_id and p.role::text = 'student'
        left join public.student_cards c on c.student_id = n.author_id
      where n.room_id = p_student order by n.created_at desc, n.id limit 40) r), '[]'::jsonb)) end;
$$;
commit;
notify pgrst, 'reload schema';
