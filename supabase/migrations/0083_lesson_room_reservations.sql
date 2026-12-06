begin;

-- A student can visit the campus room while their reservation holds a seat.
-- The class roster, partner assignments and meeting access still use confirmed bookings.
create or replace function public.lesson_room_role(p_session uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when s.teacher_id = auth.uid() then 'teacher'
    when exists (
      select 1 from public.enrollments e
      where e.session_id = s.id and e.student_id = auth.uid()
        and (
          e.status in ('confirmed', 'completed')
          or (e.status = 'pending_payment' and e.expires_at > now()
            and s.status = 'scheduled' and s.scheduled_at > now())
        )
    ) then 'student'
  end
  from public.lesson_sessions s where s.id = p_session;
$$;

revoke all on function public.lesson_room_role(uuid) from public, anon, authenticated;

commit;
