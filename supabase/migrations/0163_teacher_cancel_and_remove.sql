begin;
-- A teacher could not cancel a session at all, and could not remove a lesson that had ever been booked.
--   * Cancelling one session: the teacher does it, with a reason once someone has booked. Unpaid and free bookings
--     are cancelled at once. A paid booking cannot be refunded from here (a refund needs an operator and the payment
--     provider), so it is handed to the operators as a cancel request and stays "confirmed" until they refund it.
--     Every student is told. Each cancellation is written down, so how often a teacher cancels can be seen.
--   * Removing a lesson: one that was never booked is deleted. One with a booking in its past cannot be (payments
--     and reviews hang on it), so it is put away instead: hidden from students and from the teacher's list, with its
--     empty future sessions cancelled. A lesson with a session that students still hold is refused until those
--     sessions are cancelled first.

alter table public.teacher_lessons add column archived_at timestamptz;
-- A lesson that is put away is never on sale.
alter table public.teacher_lessons add constraint teacher_lessons_archived_unpublished check (archived_at is null or not is_published);

create table public.session_cancellations (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.lesson_sessions(id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  reason text check (reason is null or length(reason) <= 500),
  students integer not null default 0,
  refunds integer not null default 0,
  hours_before numeric(8,1) not null,
  created_at timestamptz not null default now()
);
create index session_cancellations_teacher on public.session_cancellations(teacher_id, created_at desc);
alter table public.session_cancellations enable row level security;
create policy session_cancellations_read on public.session_cancellations for select to authenticated
  using (teacher_id = (select auth.uid()) or public.admin_is_authorized());

-- The bookings that still hold a seat in a session.
create function public.session_active_bookings(p_session uuid) returns setof public.enrollments
language sql stable security definer set search_path='' as $$
  select e.* from public.enrollments e where e.session_id = p_session
    and (e.status = 'confirmed' or (e.status = 'pending_payment' and e.expires_at > now()))
$$;
revoke all on function public.session_active_bookings(uuid) from public, anon, authenticated;

-- What cancelling this session would do, for the teacher to read before deciding.
create function public.teacher_session_cancel_preview(p_session uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare s public.lesson_sessions; booked integer; paid integer;
begin
  select * into s from public.lesson_sessions where id = p_session;
  if auth.uid() is null or s.id is null or s.teacher_id <> auth.uid() then raise exception 'Session access denied' using errcode='42501'; end if;
  select count(*), count(*) filter (where exists(select 1 from public.payments p where p.enrollment_id = e.id and p.verified_payment and p.status = 'succeeded' and p.amount > 0))
    into booked, paid from public.session_active_bookings(s.id) e;
  return jsonb_build_object('title', s.title, 'startsAt', s.scheduled_at, 'booked', booked, 'paid', paid,
    'hoursBefore', round((extract(epoch from s.scheduled_at - now()) / 3600)::numeric, 1),
    'open', s.status = 'scheduled' and s.scheduled_at > now(),
    'recent', (select count(*) from public.session_cancellations c where c.teacher_id = s.teacher_id and c.students > 0 and c.created_at > now() - interval '30 days'));
end $$;

create function public.teacher_cancel_session(p_session uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s public.lesson_sessions; e public.enrollments; why text := nullif(trim(coalesce(p_reason, '')), ''); told integer := 0; refunds integer := 0; paid boolean;
begin
  if auth.uid() is null then raise exception 'Login required' using errcode='42501'; end if;
  if not public.account_is_active(auth.uid()) then raise exception 'Account restricted; contact support' using errcode='42501'; end if;
  perform 1 from public.profiles where id = auth.uid() for update;
  select * into s from public.lesson_sessions where id = p_session for update;
  if s.id is null or s.teacher_id <> auth.uid() then raise exception 'Session access denied' using errcode='42501'; end if;
  if s.status <> 'scheduled' then raise exception 'Session cannot be cancelled' using errcode='22023'; end if;
  if s.scheduled_at <= now() then raise exception 'Session already started' using errcode='22023'; end if;
  if length(why) > 500 then raise exception 'Reason too long' using errcode='22023'; end if;
  if exists(select 1 from public.session_active_bookings(s.id)) and (why is null or length(why) < 10) then
    raise exception 'Reason required' using errcode='22023';
  end if;
  for e in select b.* from public.enrollments b where b.id in (select a.id from public.session_active_bookings(s.id) a) order by b.created_at for update loop
    paid := exists(select 1 from public.payments p where p.enrollment_id = e.id and p.verified_payment and p.status = 'succeeded' and p.amount > 0);
    if paid then
      -- The money goes back through the operators; the booking stays as it is until they refund it.
      if not exists(select 1 from public.booking_requests r where r.enrollment_id = e.id and r.kind = 'cancel' and r.status in ('requested','processing')) then
        insert into public.booking_requests(enrollment_id, requester_id, kind, reason) values(e.id, auth.uid(), 'cancel', '[선생님 일정 취소 · 전액 환불 필요] ' || why);
      end if;
      refunds := refunds + 1;
    else
      update public.enrollments set status = 'cancelled', expires_at = null where id = e.id;
      update public.payments set status = 'cancelled' where enrollment_id = e.id and verified_payment and amount = 0 and status = 'succeeded';
    end if;
    insert into public.notifications(user_id, type, title, body, link_url)
      values(e.student_id, 'booking_status', '선생님 사정으로 수업이 취소되었습니다',
        s.title || ' · ' || to_char(s.scheduled_at at time zone 'Asia/Seoul', 'MM"월" DD"일" HH24:MI') || ' (한국 시간)' || E'\n사유: ' || why ||
        case when paid then E'\n결제하신 금액은 운영팀이 확인한 뒤 전액 환불해 드립니다.' else '' end,
        '/student/bookings/' || e.id::text);
    told := told + 1;
  end loop;
  update public.lesson_sessions set status = 'cancelled' where id = s.id;
  insert into public.session_cancellations(session_id, teacher_id, reason, students, refunds, hours_before)
    values(s.id, s.teacher_id, why, told, refunds, round((extract(epoch from s.scheduled_at - now()) / 3600)::numeric, 1));
  return jsonb_build_object('students', told, 'refunds', refunds);
end $$;

-- A booking of a cancelled session is never counted as taught, so it can never be paid out.
create function public.guard_cancelled_session_booking() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.status in ('completed','no_show') and new.status is distinct from old.status
     and exists(select 1 from public.lesson_sessions s where s.id = new.session_id and s.status = 'cancelled') then
    raise exception 'Session was cancelled' using errcode='22023';
  end if;
  return new;
end $$;
create trigger enrollments_cancelled_session before update of status on public.enrollments
  for each row execute function public.guard_cancelled_session_booking();

-- What removing this lesson would do.
create function public.teacher_lesson_remove_preview(p_lesson uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare l public.teacher_lessons;
begin
  select * into l from public.teacher_lessons where id = p_lesson;
  if auth.uid() is null or l.id is null or l.teacher_id <> auth.uid() then raise exception 'Lesson access denied' using errcode='42501'; end if;
  return jsonb_build_object('title', l.title,
    'booked', (select count(*) from public.lesson_sessions s where s.teacher_lesson_id = l.id and s.status in ('scheduled','ongoing')
      and s.scheduled_at + make_interval(mins => s.duration_minutes) > now() and exists(select 1 from public.session_active_bookings(s.id))),
    'empty', (select count(*) from public.lesson_sessions s where s.teacher_lesson_id = l.id and s.status = 'scheduled' and s.scheduled_at > now()
      and not exists(select 1 from public.session_active_bookings(s.id))),
    'history', exists(select 1 from public.enrollments e join public.lesson_sessions s on s.id = e.session_id where s.teacher_lesson_id = l.id));
end $$;

create function public.teacher_remove_lesson(p_lesson uuid) returns text
language plpgsql security definer set search_path='' as $$
declare l public.teacher_lessons;
begin
  if auth.uid() is null then raise exception 'Login required' using errcode='42501'; end if;
  perform 1 from public.profiles where id = auth.uid() for update;
  select * into l from public.teacher_lessons where id = p_lesson for update;
  if l.id is null or l.teacher_id <> auth.uid() then raise exception 'Lesson access denied' using errcode='42501'; end if;
  if exists(select 1 from public.lesson_sessions s where s.teacher_lesson_id = l.id and s.status in ('scheduled','ongoing')
      and s.scheduled_at + make_interval(mins => s.duration_minutes) > now() and exists(select 1 from public.session_active_bookings(s.id))) then
    raise exception 'Cancel booked sessions first' using errcode='22023';
  end if;
  if exists(select 1 from public.enrollments e join public.lesson_sessions s on s.id = e.session_id where s.teacher_lesson_id = l.id) then
    update public.lesson_sessions set status = 'cancelled' where teacher_lesson_id = l.id and status = 'scheduled' and scheduled_at > now();
    update public.teacher_lessons set is_published = false, archived_at = now() where id = l.id;
    return 'archived';
  end if;
  delete from public.lesson_sessions where teacher_lesson_id = l.id and teacher_id = l.teacher_id;
  delete from public.teacher_lessons where id = l.id;
  return 'deleted';
end $$;

-- Takes a lesson back out of the put-away ones. It comes back not on sale; the teacher opens it again as usual.
create function public.teacher_restore_lesson(p_lesson uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Login required' using errcode='42501'; end if;
  update public.teacher_lessons set archived_at = null where id = p_lesson and teacher_id = auth.uid() and archived_at is not null;
  if not found then raise exception 'Lesson access denied' using errcode='42501'; end if;
end $$;

revoke all on function public.teacher_session_cancel_preview(uuid), public.teacher_cancel_session(uuid, text), public.teacher_lesson_remove_preview(uuid),
  public.teacher_remove_lesson(uuid), public.teacher_restore_lesson(uuid), public.guard_cancelled_session_booking() from public, anon;
grant execute on function public.teacher_session_cancel_preview(uuid), public.teacher_cancel_session(uuid, text), public.teacher_lesson_remove_preview(uuid),
  public.teacher_remove_lesson(uuid), public.teacher_restore_lesson(uuid) to authenticated;
notify pgrst, 'reload schema';
commit;
