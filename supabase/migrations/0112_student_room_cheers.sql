-- A teacher may leave a line of encouragement in the guestbook of a student they teach. It needs no open card:
-- it is for the student, who finds it in their own room; visitors of an open room see it with the other lines.
begin;
create or replace function public.student_room_cheer(p_student uuid, p_body text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare line text := btrim(regexp_replace(coalesce(p_body, ''), '\s+', ' ', 'g'));
begin
  if auth.uid() is null or not exists (select 1 from public.profiles where id = auth.uid() and role::text = 'teacher')
    or not exists (select 1 from public.enrollments e join public.lesson_sessions s on s.id = e.session_id
      where e.student_id = p_student and s.teacher_id = auth.uid() and e.status in ('confirmed','completed'))
    or char_length(line) not between 1 and 100 or line ~ '[<>[:cntrl:]]'
    or (select count(*) from public.student_room_notes n where n.room_id = p_student and n.author_id = auth.uid() and n.created_at > now() - interval '1 day') >= 5
  then return false; end if;
  insert into public.student_room_notes (room_id, author_id, body, color) values (p_student, auth.uid(), line, 0);
  return true;
end $$;

-- The guestbook now says which lines are a teacher's, and counts them apart.
create or replace function public.student_room_guestbook(p_student uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when public.student_room_enterable(p_student) then jsonb_build_object(
    'count', (select count(*) from public.student_room_notes n where n.room_id = p_student),
    'cheers', (select count(*) from public.student_room_notes n join public.profiles p on p.id = n.author_id and p.role::text = 'teacher' where n.room_id = p_student),
    'notes', coalesce((select jsonb_agg(to_jsonb(r)) from (
      select n.id, n.body, n.color, n.created_at as "at", n.author_id as "authorId", n.author_id = p_student as owner, p.role::text = 'teacher' as teacher,
        case when p.role::text = 'teacher' then p.name else coalesce(nullif(btrim(c.nickname), ''), p.name) end as name,
        coalesce(p.display_flag::text, '') as flag, p.avatar_url as "avatarUrl",
        (p.role::text = 'student' and coalesce(c.is_public, false)) as open, (n.author_id = auth.uid() or p_student = auth.uid()) as mine
      from public.student_room_notes n join public.profiles p on p.id = n.author_id left join public.student_cards c on c.student_id = n.author_id
      where n.room_id = p_student order by n.created_at desc, n.id limit 40) r), '[]'::jsonb)) end;
$$;
revoke all on function public.student_room_cheer(uuid, text) from public, anon;
grant execute on function public.student_room_cheer(uuid, text) to authenticated;
commit;
notify pgrst, 'reload schema';
