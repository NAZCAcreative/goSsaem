-- A student can review a class as soon as the teacher has ended it, when they attended it.
-- Before, a review had to wait until the booking was marked completed, which happens only after the lesson's
-- scheduled end; a class ended a little early left the student with nothing to write on the way out.
begin;

create function public.review_allowed(p_student uuid,p_session uuid,p_teacher uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.enrollments e join public.lesson_sessions s on s.id=e.session_id
    where e.student_id=p_student and e.session_id=p_session and (p_teacher is null or s.teacher_id=p_teacher)
      and (e.status='completed'
        or (e.status='confirmed' and s.status<>'cancelled'
          and exists(select 1 from public.lesson_class_runs r where r.session_id=s.id and r.ended_at is not null)
          and exists(select 1 from public.attendance_records a where a.enrollment_id=e.id and a.status<>'absent'))));
$$;
revoke all on function public.review_allowed(uuid,uuid,uuid) from public,anon,authenticated;

create or replace function public.guard_review_write() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then return new; end if;
  if tg_op='INSERT' then
    if new.student_id<>auth.uid() or new.teacher_id=auth.uid() or new.teacher_reply is not null or new.teacher_reply_at is not null then raise exception 'Invalid review author' using errcode='42501'; end if;
    perform 1 from public.profiles where id=auth.uid() for update;
    if not public.review_allowed(auth.uid(),new.session_id,new.teacher_id) then raise exception 'Completed enrollment required' using errcode='42501'; end if;
    if exists(select 1 from public.reviews where student_id=auth.uid() and session_id=new.session_id) then raise exception 'Review already exists' using errcode='23505'; end if;
  else
    if new.id<>old.id or new.student_id<>old.student_id or new.teacher_id<>old.teacher_id or new.session_id is distinct from old.session_id or new.created_at<>old.created_at then raise exception 'Review identity is immutable' using errcode='42501'; end if;
    if auth.uid()=old.teacher_id then
      if (to_jsonb(new)-'teacher_reply'-'teacher_reply_at'-'updated_at') is distinct from (to_jsonb(old)-'teacher_reply'-'teacher_reply_at'-'updated_at') then raise exception 'Only reply can be changed' using errcode='42501'; end if;
      new.teacher_reply_at:=now();
    elsif auth.uid()=old.student_id then
      if new.teacher_reply is distinct from old.teacher_reply or new.teacher_reply_at is distinct from old.teacher_reply_at then raise exception 'Cannot edit teacher reply' using errcode='42501'; end if;
    else raise exception 'Review access denied' using errcode='42501'; end if;
  end if;
  return new;
end $$;

create or replace function public.my_pending_review_target(p_session uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Login required' using errcode='42501'; end if;
  return (select jsonb_build_object('sessionId',s.id,'teacherId',s.teacher_id,'teacherName',p.name,'teacherAvatarUrl',p.avatar_url,'scheduledAt',s.scheduled_at,'sessionTitle',s.title)
    from public.lesson_sessions s join public.profiles p on p.id=s.teacher_id
    where s.id=p_session and public.review_allowed(auth.uid(),s.id,null)
      and not exists(select 1 from public.reviews r where r.student_id=auth.uid() and r.session_id=s.id));
end $$;

commit;
