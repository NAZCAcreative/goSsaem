-- A lesson is "in class" from the moment its teacher starts it in the classroom until the teacher ends it.
-- While it runs the students' classroom keeps them seated, and sitting down in it marks them present.
create table if not exists public.lesson_class_runs (
  session_id uuid primary key references public.lesson_sessions(id) on delete cascade,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  started_by uuid references public.profiles(id)
);
alter table public.lesson_class_runs enable row level security;
revoke all on table public.lesson_class_runs from anon, authenticated;

-- Who the reader is in this lesson: its teacher, one of its booked students, or nobody.
create or replace function public.lesson_class_role(p_session uuid) returns text
language sql stable security definer set search_path='' as $$
  select case
    when auth.uid() is null then null
    when exists(select 1 from public.lesson_sessions where id = p_session and teacher_id = auth.uid()) then 'teacher'
    when exists(select 1 from public.enrollments where session_id = p_session and student_id = auth.uid() and status in ('confirmed','completed')) then 'student'
  end;
$$;

create or replace function public.lesson_class_state(p_session uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare r public.lesson_class_runs;
begin
  if public.lesson_class_role(p_session) is null then return null; end if;
  select * into r from public.lesson_class_runs where session_id = p_session;
  return jsonb_build_object('startedAt', r.started_at, 'endedAt', r.ended_at);
end $$;

-- Who sat down in the classroom while the class ran. Attendance itself is written only in the teacher's name, so a
-- student's arrival is kept here until the teacher ends the class or marks it by hand.
create table if not exists public.lesson_class_checkins (
  session_id uuid not null references public.lesson_sessions(id) on delete cascade,
  enrollment_id uuid not null references public.enrollments(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  status public.attendance_status not null,
  checked_at timestamptz not null default now(),
  primary key (session_id, student_id)
);
alter table public.lesson_class_checkins enable row level security;
revoke all on table public.lesson_class_checkins from anon, authenticated;

-- The teacher starts or ends the class. Starting again after an end begins a new run. Ending writes the attendance
-- of everyone who sat down in the classroom and has no mark yet: the teacher's own marks stay as they are.
create or replace function public.lesson_class_set(p_session uuid, p_on boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if public.lesson_class_role(p_session) is distinct from 'teacher'
    or not exists(select 1 from public.lesson_sessions where id = p_session and status in ('scheduled','ongoing')) then return null; end if;
  if p_on then
    insert into public.lesson_class_runs as r (session_id, started_by) values (p_session, auth.uid())
    on conflict (session_id) do update set
      started_at = case when r.ended_at is null then r.started_at else now() end, ended_at = null, started_by = auth.uid();
  else
    update public.lesson_class_runs set ended_at = now() where session_id = p_session and ended_at is null;
    insert into public.attendance_records (enrollment_id, status)
      select c.enrollment_id, c.status from public.lesson_class_checkins c
      join public.enrollments e on e.id = c.enrollment_id and e.status in ('confirmed','completed')
      where c.session_id = p_session
    on conflict (enrollment_id) do nothing;
  end if;
  return public.lesson_class_state(p_session);
end $$;

-- A student who is in the classroom while the class runs is noted as present, or late from ten minutes in.
create or replace function public.lesson_class_checkin(p_session uuid) returns text
language plpgsql security definer set search_path='' as $$
declare r public.lesson_class_runs; s public.lesson_sessions; booking uuid; mark public.attendance_status;
begin
  if auth.uid() is null then return null; end if;
  select id into booking from public.enrollments where session_id = p_session and student_id = auth.uid() and status in ('confirmed','completed') limit 1;
  select * into r from public.lesson_class_runs where session_id = p_session;
  select * into s from public.lesson_sessions where id = p_session;
  if booking is null or r.session_id is null or r.ended_at is not null then return null; end if;
  mark := case when now() > greatest(r.started_at, s.scheduled_at) + interval '10 minutes' then 'late' else 'present' end;
  insert into public.lesson_class_checkins (session_id, enrollment_id, student_id, status) values (p_session, booking, auth.uid(), mark)
    on conflict (session_id, student_id) do nothing;
  return (select status::text from public.lesson_class_checkins where session_id = p_session and student_id = auth.uid());
end $$;

-- For the teacher's class check: who sat down, and with which mark.
create or replace function public.lesson_class_arrivals(p_session uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select case when public.lesson_class_role(p_session) = 'teacher' then
    coalesce((select jsonb_agg(jsonb_build_object('studentId', student_id, 'status', status)) from public.lesson_class_checkins where session_id = p_session), '[]'::jsonb) end;
$$;
revoke all on function public.lesson_class_arrivals(uuid) from public, anon;
grant execute on function public.lesson_class_arrivals(uuid) to authenticated;

revoke all on function public.lesson_class_role(uuid), public.lesson_class_state(uuid), public.lesson_class_set(uuid, boolean), public.lesson_class_checkin(uuid) from public, anon;
grant execute on function public.lesson_class_role(uuid), public.lesson_class_state(uuid), public.lesson_class_set(uuid, boolean), public.lesson_class_checkin(uuid) to authenticated;
