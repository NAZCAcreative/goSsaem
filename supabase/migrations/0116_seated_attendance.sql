-- Attendance by the time a student actually sat in the class. While the class runs, the classroom of a seated student
-- sends a beat every twenty seconds; the seconds between two beats count as seated time. When the teacher ends the
-- class, a student who sat for 70% of it or more is present; one who sat for less is late (came after ten minutes) or
-- left early; one who never sat down is absent. The teacher's own marks always win, and can be changed afterwards.
-- Nothing ends a class but its teacher: when a lesson's time is up and it still has no attendance, the teacher is told once.
begin;
alter table public.lesson_class_checkins add column if not exists seated_seconds integer not null default 0, add column if not exists last_beat timestamptz;

create table if not exists public.lesson_end_reminders (
  session_id uuid primary key references public.lesson_sessions(id) on delete cascade,
  sent_at timestamptz not null default now()
);
alter table public.lesson_end_reminders enable row level security;
revoke all on table public.lesson_end_reminders from anon, authenticated;

-- A seated student's beat. Returns the seconds sat so far and the seconds the class has run.
create or replace function public.lesson_class_beat(p_session uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r public.lesson_class_runs; s public.lesson_sessions; booking uuid; mark public.attendance_status; sat integer;
begin
  if auth.uid() is null then return null; end if;
  select id into booking from public.enrollments where session_id = p_session and student_id = auth.uid() and status in ('confirmed','completed') limit 1;
  select * into r from public.lesson_class_runs where session_id = p_session;
  select * into s from public.lesson_sessions where id = p_session;
  if booking is null or r.session_id is null or r.ended_at is not null then return null; end if;
  mark := case when now() > greatest(r.started_at, s.scheduled_at) + interval '10 minutes' then 'late' else 'present' end;
  insert into public.lesson_class_checkins as c (session_id, enrollment_id, student_id, status, last_beat) values (p_session, booking, auth.uid(), mark, now())
    on conflict (session_id, student_id) do update set
      seated_seconds = c.seated_seconds + case when c.last_beat is not null and c.last_beat >= r.started_at and now() - c.last_beat <= interval '50 seconds'
        then least(50, greatest(0, extract(epoch from now() - c.last_beat)))::integer else 0 end,
      last_beat = now()
    returning seated_seconds into sat;
  return jsonb_build_object('seated', sat, 'total', greatest(0, extract(epoch from now() - r.started_at))::integer);
end $$;

create or replace function public.lesson_class_set(p_session uuid, p_on boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare began timestamptz; lasted numeric;
begin
  if public.lesson_class_role(p_session) is distinct from 'teacher'
    or not exists(select 1 from public.lesson_sessions where id = p_session and status in ('scheduled','ongoing')) then return null; end if;
  if p_on then
    -- A class started again after it was ended is a new run: the seated time starts from nothing.
    if exists(select 1 from public.lesson_class_runs where session_id = p_session and ended_at is not null) then
      update public.lesson_class_checkins set seated_seconds = 0, last_beat = null where session_id = p_session;
    end if;
    insert into public.lesson_class_runs as r (session_id, started_by) values (p_session, auth.uid())
    on conflict (session_id) do update set
      started_at = case when r.ended_at is null then r.started_at else now() end, ended_at = null, started_by = auth.uid();
  else
    update public.lesson_class_runs set ended_at = now() where session_id = p_session and ended_at is null returning started_at into began;
    if began is not null then
      lasted := greatest(60, extract(epoch from now() - began));
      insert into public.attendance_records (enrollment_id, status)
        select e.id, case when c.student_id is null then 'absent'::public.attendance_status
            when c.seated_seconds >= lasted * 0.7 then 'present'::public.attendance_status
            when c.status = 'late' then 'late'::public.attendance_status else 'left_early'::public.attendance_status end
        from public.enrollments e left join public.lesson_class_checkins c on c.enrollment_id = e.id
        where e.session_id = p_session and e.status in ('confirmed','completed')
      on conflict (enrollment_id) do nothing;
    end if;
  end if;
  return public.lesson_class_state(p_session);
end $$;

-- For the teacher's class check: who sat down, the mark waiting for each, and how long each has sat.
create or replace function public.lesson_class_arrivals(p_session uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select case when public.lesson_class_role(p_session) = 'teacher' then
    coalesce((select jsonb_agg(jsonb_build_object('studentId', c.student_id, 'status', c.status, 'seated', c.seated_seconds,
      'total', greatest(1, extract(epoch from coalesce(r.ended_at, now()) - r.started_at))::integer))
      from public.lesson_class_checkins c join public.lesson_class_runs r on r.session_id = c.session_id where c.session_id = p_session), '[]'::jsonb) end;
$$;

-- Tells a teacher once that a lesson whose time is up still has students without attendance.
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
      '수업을 종료하고 출석을 확인해 주세요', s.title || ' · 수업 시간이 끝났어요. 교실에서 수업을 끝내면 앉아 있던 시간으로 출석이 기록돼요.',
      '/teacher/lessons/attendance?session=' || s.id::text, false);
  end loop;
end $$;

create or replace function public.maintain_reservations() returns void
language plpgsql security definer set search_path='' as $$
declare r record;
begin
  perform public.maintain_reservations_base();
  perform public.release_empty_request_sessions();
  perform public.remind_unfinished_lessons();
  for r in select e.id,s.teacher_id from public.enrollments e join public.lesson_sessions s on s.id=e.session_id
    join public.attendance_records a on a.enrollment_id=e.id where e.status='confirmed'
    and s.status in ('scheduled','ongoing','completed') and s.scheduled_at+make_interval(mins=>s.duration_minutes)<=now()
    order by s.teacher_id,e.id
  loop
    perform 1 from public.profiles where id=r.teacher_id for update;
    update public.enrollments e set status=case when a.status='absent' then 'no_show'::public.enrollment_status else 'completed'::public.enrollment_status end
    from public.attendance_records a where e.id=r.id and a.enrollment_id=e.id and e.status='confirmed';
  end loop;
end $$;

revoke all on function public.lesson_class_beat(uuid), public.remind_unfinished_lessons() from public, anon;
grant execute on function public.lesson_class_beat(uuid) to authenticated;
revoke all on function public.remind_unfinished_lessons() from authenticated;
commit;
notify pgrst, 'reload schema';
