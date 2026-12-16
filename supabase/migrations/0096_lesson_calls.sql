-- A lesson's video classroom: the teacher and the students booked into one session talk face to face.
-- Picture and sound go from browser to browser; the private realtime topic `lesson-call-<session id>` only carries who
-- is there and the messages that set the connections up. It opens ten minutes before the lesson and closes thirty
-- minutes after its end, the same window as the lesson link.
create or replace function public.lesson_call_member(p_topic text) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare s public.lesson_sessions;
begin
  if auth.uid() is null or p_topic !~ '^lesson-call-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
  select * into s from public.lesson_sessions where id = substr(p_topic, 13)::uuid;
  if s.id is null or s.status not in ('scheduled','ongoing')
    or now() not between s.scheduled_at - interval '10 minutes' and s.scheduled_at + make_interval(mins => s.duration_minutes) + interval '30 minutes' then return false; end if;
  return s.teacher_id = auth.uid() or exists(select 1 from public.enrollments
    where session_id = s.id and student_id = auth.uid() and status in ('confirmed','completed'));
end $$;
revoke all on function public.lesson_call_member(text) from public, anon;
grant execute on function public.lesson_call_member(text) to authenticated;

-- The test database has no realtime schema: the policies are only made where it exists.
do $$ begin
  if to_regclass('realtime.messages') is null then return; end if;
  execute 'drop policy if exists "Lesson members hear their video classroom" on realtime.messages';
  execute 'drop policy if exists "Lesson members send in their video classroom" on realtime.messages';
  execute $policy$create policy "Lesson members hear their video classroom" on realtime.messages for select to authenticated
    using (realtime.topic() like 'lesson-call-%' and realtime.messages.extension in ('broadcast','presence') and public.lesson_call_member(realtime.topic()))$policy$;
  execute $policy$create policy "Lesson members send in their video classroom" on realtime.messages for insert to authenticated
    with check (realtime.topic() like 'lesson-call-%' and realtime.messages.extension in ('broadcast','presence') and public.lesson_call_member(realtime.topic()))$policy$;
end $$;
