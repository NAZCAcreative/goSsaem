-- Attendance is the time spent in the video lesson. The beat is the same one as before, but the classroom now sends it
-- only while the student is in the lesson's video call, so `seated_seconds` holds the seconds in the call. The reminder
-- to a teacher whose lesson is over says so.
begin;
create or replace function public.remind_unfinished_lessons() returns void
language plpgsql security definer set search_path='' as $$
declare s record;
begin
  for s in select l.id, l.teacher_id, l.title from public.lesson_sessions l
    where l.status in ('scheduled','ongoing') and l.scheduled_at + make_interval(mins => l.duration_minutes) <= now()
      and l.scheduled_at + make_interval(mins => l.duration_minutes) > now() - interval '2 days'
      and not exists(select 1 from public.lesson_end_reminders m where m.session_id = l.id)
      and exists(select 1 from public.enrollments e where e.session_id = l.id and e.status = 'confirmed'
        and not exists(select 1 from public.attendance_records a where a.enrollment_id = e.id))
  loop
    insert into public.lesson_end_reminders(session_id) values (s.id) on conflict do nothing;
    insert into public.notifications(user_id, type, title, body, link_url, email_enabled) values (s.teacher_id, 'lesson_reminder',
      '수업을 종료하고 출석을 확인해 주세요', s.title || ' · 수업 시간이 끝났어요. 교실에서 수업을 끝내면 화상 수업에 참여한 시간으로 출석이 기록돼요.',
      '/teacher/lessons/attendance?session=' || s.id::text, false);
  end loop;
end $$;
revoke all on function public.remind_unfinished_lessons() from public, anon, authenticated;
commit;
