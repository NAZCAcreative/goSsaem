-- A student's own room fills itself: a book on the shelf for every lesson they attended, a plant that grows with
-- them, and on the wall one line of praise from the teacher of a lesson, framed once that lesson is over.
create table if not exists public.lesson_praises (
  session_id uuid not null references public.lesson_sessions(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 60),
  created_at timestamptz not null default now(),
  primary key (session_id, student_id)
);
alter table public.lesson_praises enable row level security;
revoke all on table public.lesson_praises from anon, authenticated;

-- The lesson's teacher writes, rewrites or (with an empty line) takes back the praise for one booked student.
create or replace function public.lesson_praise_set(p_session uuid, p_student uuid, p_body text) returns boolean
language plpgsql security definer set search_path='' as $$
declare line text := btrim(regexp_replace(coalesce(p_body, ''), '\s+', ' ', 'g'));
begin
  if public.lesson_class_role(p_session) is distinct from 'teacher'
    or not exists(select 1 from public.enrollments where session_id = p_session and student_id = p_student and status in ('confirmed','completed'))
    or char_length(line) > 60 then return false; end if;
  if line = '' then
    delete from public.lesson_praises where session_id = p_session and student_id = p_student;
  else
    insert into public.lesson_praises as p (session_id, student_id, teacher_id, body) values (p_session, p_student, auth.uid(), line)
    on conflict (session_id, student_id) do update set body = excluded.body, teacher_id = excluded.teacher_id, created_at = now();
  end if;
  return true;
end $$;

-- For the teacher's class check: the line written for each student of this lesson.
create or replace function public.lesson_praises_of(p_session uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select case when public.lesson_class_role(p_session) = 'teacher' then
    coalesce((select jsonb_object_agg(student_id, body) from public.lesson_praises where session_id = p_session), '{}'::jsonb) end;
$$;

-- What the reader's own room holds. A frame is hung only when its lesson is over: the teacher ended the class, or its time is up.
create or replace function public.my_room() returns jsonb
language sql stable security definer set search_path='' as $$
  select case when auth.uid() is not null then jsonb_build_object(
    'attended', (select count(*) from public.enrollments e join public.attendance_records a on a.enrollment_id = e.id and a.status in ('present','late')
      where e.student_id = auth.uid()),
    'lessons', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (
      select s.id as "sessionId", s.title, p.name as "teacherName", s.scheduled_at as "at"
      from public.enrollments e join public.attendance_records a on a.enrollment_id = e.id and a.status in ('present','late')
        join public.lesson_sessions s on s.id = e.session_id join public.profiles p on p.id = s.teacher_id
      where e.student_id = auth.uid() order by s.scheduled_at desc, s.id limit 60) r),
    'frames', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (
      select s.id as "sessionId", s.title, p.name as "teacherName", s.scheduled_at as "at", pr.body
      from public.lesson_praises pr join public.lesson_sessions s on s.id = pr.session_id join public.profiles p on p.id = pr.teacher_id
        left join public.lesson_class_runs run on run.session_id = s.id
      where pr.student_id = auth.uid() and (run.ended_at is not null or s.scheduled_at + make_interval(mins => s.duration_minutes) <= now())
      order by s.scheduled_at desc, s.id limit 24) r)) end;
$$;

revoke all on function public.lesson_praise_set(uuid, uuid, text), public.lesson_praises_of(uuid), public.my_room() from public, anon;
grant execute on function public.lesson_praise_set(uuid, uuid, text), public.lesson_praises_of(uuid), public.my_room() to authenticated;
notify pgrst, 'reload schema';
