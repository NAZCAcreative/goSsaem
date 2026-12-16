-- The classroom shows whose lesson it is: the teacher's picture and how many seats the lesson has go out with the room.
begin;
create or replace function public.lesson_room(p_session uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  place text := public.lesson_room_role(p_session);
  lesson record;
  paired boolean;
begin
  if place is null then return null; end if;
  select s.id, s.title, s.type::text as type, s.scheduled_at, s.duration_minutes, s.capacity, s.status::text as status, p.name as teacher_name, s.teacher_id
  into lesson from public.lesson_sessions s join public.profiles p on p.id = s.teacher_id where s.id = p_session;
  paired := lesson.type <> '1on1' and lesson.capacity > 1 and lesson.status <> 'cancelled' and now() >= lesson.scheduled_at - interval '24 hours';
  if paired then perform public.lesson_room_pair(p_session); end if;
  return jsonb_build_object(
    'role', place, 'me', auth.uid(),
    'style', coalesce((select c.style from public.teacher_classrooms c where c.teacher_id = lesson.teacher_id), 'seodang'),
    'session', jsonb_build_object('id', lesson.id, 'title', lesson.title, 'type', lesson.type, 'scheduledAt', lesson.scheduled_at,
      'durationMinutes', lesson.duration_minutes, 'status', lesson.status, 'teacherName', lesson.teacher_name,
      'teacherId', lesson.teacher_id, 'teacherAvatar', (select t.avatar_url from public.profiles t where t.id = lesson.teacher_id), 'capacity', lesson.capacity),
    'partners', case when lesson.type = '1on1' or lesson.capacity <= 1 then 'none' when paired then 'open' else 'soon' end,
    'partnersAt', lesson.scheduled_at - interval '24 hours',
    'members', coalesce((select jsonb_agg(jsonb_build_object(
        'id', e.student_id, 'name', coalesce(nullif(btrim(c.nickname), ''), p.name), 'flag', coalesce(p.display_flag::text, ''),
        'card', coalesce(c.is_public, false), 'interests', case when c.is_public then to_jsonb(c.interests) else '[]'::jsonb end,
        'pair', (select pr.pair from public.lesson_room_partners pr where pr.session_id = p_session and pr.student_id = e.student_id)
      ) order by e.created_at, e.student_id)
      from public.enrollments e join public.profiles p on p.id = e.student_id
        left join public.student_cards c on c.student_id = e.student_id
      where e.session_id = p_session and e.status in ('confirmed','completed')), '[]'::jsonb),
    'notes', coalesce((select jsonb_agg(jsonb_build_object(
        'id', n.id, 'kind', n.kind, 'body', n.body, 'author', n.author_id, 'at', n.created_at, 'teacher', p.role = 'teacher', 'color', n.color,
        'name', coalesce((select nullif(btrim(c.nickname), '') from public.student_cards c where c.student_id = n.author_id), p.name)
      ) order by n.created_at, n.id)
      from public.lesson_room_notes n join public.profiles p on p.id = n.author_id where n.session_id = p_session), '[]'::jsonb));
end;
$$;
commit;
notify pgrst, 'reload schema';
