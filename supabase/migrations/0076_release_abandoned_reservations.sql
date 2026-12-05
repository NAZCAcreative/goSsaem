begin;
-- A student-requested time creates its session when the seat is held. When the student never
-- finishes booking, only the enrollment was cancelled and the empty session stayed "scheduled",
-- so that time (and the times around it) could never be offered again. Empty request sessions
-- are now cancelled together with the reservation.
create or replace function public.release_empty_request_sessions() returns void
language sql security definer set search_path='' as $$
  update public.lesson_sessions s set status='cancelled'
  from public.teacher_lessons l
  where l.id=s.teacher_lesson_id and l.scheduling_mode='request'
    and s.status='scheduled' and s.scheduled_at>now()
    and not exists(select 1 from public.enrollments e where e.session_id=s.id
      and (e.status in ('confirmed','completed','no_show') or (e.status='pending_payment' and e.expires_at>now())));
$$;
revoke all on function public.release_empty_request_sessions() from public,anon,authenticated;

-- Both wrappers keep their installed bodies; only the new step is added.
do $do$
declare body text; patched text;
begin
  select pg_get_functiondef('public.maintain_reservations()'::regprocedure) into body;
  if position('release_empty_request_sessions' in body)=0 then
    patched := replace(body,'perform public.maintain_reservations_base();',
      'perform public.maintain_reservations_base();'||chr(10)||'  perform public.release_empty_request_sessions();');
    if patched=body then raise exception 'maintain_reservations was not patched'; end if;
    execute patched;
  end if;

  -- Choosing another free-trial time replaces the caller's own unfinished trial reservation with
  -- this teacher. Before, going back from the payment step locked the trial for fifteen minutes.
  select pg_get_functiondef('public.reserve_lesson(uuid,timestamptz)'::regprocedure) into body;
  if position('own unfinished trial' in body)=0 then
    patched := replace(body,'return public.reserve_lesson_base(p_lesson,p_start);',
      '-- own unfinished trial: the new choice replaces it'||chr(10)||
      '  update public.enrollments e set status=''cancelled'' from public.lesson_sessions s'||chr(10)||
      '    where s.id=e.session_id and e.student_id=auth.uid() and e.status=''pending_payment'''||chr(10)||
      '      and s.teacher_id=teacher and s.type=''free_trial'''||chr(10)||
      '      and not (s.teacher_lesson_id=p_lesson and s.scheduled_at=p_start);'||chr(10)||
      '  return public.reserve_lesson_base(p_lesson,p_start);');
    if patched=body then raise exception 'reserve_lesson was not patched'; end if;
    execute patched;
  end if;
end $do$;
notify pgrst,'reload schema';
commit;
