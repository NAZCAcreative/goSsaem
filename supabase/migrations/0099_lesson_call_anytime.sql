-- The video classroom of a lesson no longer waits for ten minutes before the start: its teacher and its booked
-- students can meet in it as soon as the lesson is on the calendar. It still closes thirty minutes after the end.
create or replace function public.lesson_call_member(p_topic text) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare s public.lesson_sessions;
begin
  if auth.uid() is null or p_topic !~ '^lesson-call-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
  select * into s from public.lesson_sessions where id = substr(p_topic, 13)::uuid;
  if s.id is null or s.status not in ('scheduled','ongoing')
    or now() > s.scheduled_at + make_interval(mins => s.duration_minutes) + interval '30 minutes' then return false; end if;
  return s.teacher_id = auth.uid() or exists(select 1 from public.enrollments
    where session_id = s.id and student_id = auth.uid() and status in ('confirmed','completed'));
end $$;
revoke all on function public.lesson_call_member(text) from public, anon;
grant execute on function public.lesson_call_member(text) to authenticated;
