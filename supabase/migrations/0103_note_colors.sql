begin;
-- A note's paper colour, chosen by its writer: one of eight sheets by number. Null keeps the colour the room gives each writer.
alter table public.lesson_room_notes add column if not exists color smallint check (color between 0 and 7);

-- The room now tells each note's own colour as well.
create or replace function public.lesson_room(p_session uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  place text := public.lesson_room_role(p_session);
  lesson record;
  paired boolean;
begin
  if place is null then return null; end if;
  select s.id, s.title, s.type::text as type, s.scheduled_at, s.duration_minutes, s.capacity, s.status::text as status, p.name as teacher_name
  into lesson from public.lesson_sessions s join public.profiles p on p.id = s.teacher_id where s.id = p_session;
  paired := lesson.type <> '1on1' and lesson.capacity > 1 and lesson.status <> 'cancelled' and now() >= lesson.scheduled_at - interval '24 hours';
  if paired then perform public.lesson_room_pair(p_session); end if;
  return jsonb_build_object(
    'role', place, 'me', auth.uid(),
    'session', jsonb_build_object('id', lesson.id, 'title', lesson.title, 'type', lesson.type, 'scheduledAt', lesson.scheduled_at,
      'durationMinutes', lesson.duration_minutes, 'status', lesson.status, 'teacherName', lesson.teacher_name),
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

-- The writer colours one of their own notes: the one named, or the note they pinned last when none is named. Null goes back to the room's colour.
create or replace function public.lesson_room_note_color(p_session uuid, p_note uuid, p_color integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  target uuid := p_note;
begin
  if public.lesson_room_role(p_session) is null or (p_color is not null and p_color not between 0 and 7) then return false; end if;
  if target is null then
    select n.id into target from public.lesson_room_notes n
    where n.session_id = p_session and n.author_id = auth.uid() and n.kind = 'guestbook' order by n.created_at desc, n.id desc limit 1;
  end if;
  update public.lesson_room_notes n set color = p_color
  where n.id = target and n.session_id = p_session and n.author_id = auth.uid() and n.kind <> 'chalkboard';
  return found;
end;
$$;
revoke all on function public.lesson_room_note_color(uuid, uuid, integer) from public, anon;
grant execute on function public.lesson_room_note_color(uuid, uuid, integer) to authenticated;

commit;
