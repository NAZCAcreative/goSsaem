begin;
-- Five fixes that were waiting for a decision (docs/03-build/deferred-bugs-2026-12-04.md).
-- Installed function bodies differ between deployments, so they are patched in place.

-- 1. Profiles were readable by everyone, signed in or not. A profile is now visible to its owner,
--    to people it has a lesson, chat or review with, to administrators, and — for teachers listed
--    in the marketplace and students who reviewed them — to everyone. Visitors who are not signed
--    in get the public columns only.
create or replace function public.profile_visible_to_me(p_profile uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select coalesce(p_profile=auth.uid(),false)
    or public.marketplace_teacher_visible(p_profile)
    or exists(select 1 from public.reviews r where r.student_id=p_profile and public.marketplace_teacher_visible(r.teacher_id))
    or (auth.uid() is not null and (
      public.admin_is_authorized()
      or exists(select 1 from public.chat_rooms c
        where (c.teacher_id=auth.uid() and c.student_id=p_profile) or (c.student_id=auth.uid() and c.teacher_id=p_profile))
      or exists(select 1 from public.enrollments e join public.lesson_sessions s on s.id=e.session_id
        where (s.teacher_id=auth.uid() and e.student_id=p_profile) or (e.student_id=auth.uid() and s.teacher_id=p_profile))
      or exists(select 1 from public.reviews r
        where (r.teacher_id=auth.uid() and r.student_id=p_profile) or (r.student_id=auth.uid() and r.teacher_id=p_profile))))
$$;
revoke all on function public.profile_visible_to_me(uuid) from public;
grant execute on function public.profile_visible_to_me(uuid) to anon,authenticated;
drop policy if exists profiles_select_all on public.profiles;
drop policy if exists profiles_select_visible on public.profiles;
create policy profiles_select_visible on public.profiles for select using (public.profile_visible_to_me(id));
revoke select on public.profiles from anon;
grant select(id,role,name,avatar_url,avatar_is_generated,display_flag,created_at,updated_at) on public.profiles to anon;

-- 2. Only the recipient marks a chat message as read.
drop policy if exists chat_messages_update on public.chat_messages;
create policy chat_messages_update on public.chat_messages for update
  using (sender_id<>auth.uid() and auth.uid() in (
    select teacher_id from public.chat_rooms where id=room_id union select student_id from public.chat_rooms where id=room_id));

-- 3. A walk across the plaza takes time: a pose further away than twice walking speed allows
--    (plus a little slack) is refused. The allowance grows while the student stands still, so a
--    slow connection or a visit to another map never leaves anyone stuck.
alter table public.campus_plaza_members add column if not exists moved_at timestamptz not null default now();

do $do$
declare body text; patched text;
begin
  select pg_get_functiondef('public.campus_plaza(uuid,uuid,jsonb)'::regprocedure) into body;
  if position('moved_at' in body)=0 then
    patched := replace(body,
      'if seq>session_row.sequence then',
      'if seq>session_row.sequence then'||chr(10)||
      '        if exists(select 1 from public.campus_plaza_members m where m.student_id=student'||chr(10)||
      '          and sqrt(power(m.x-px,2)+power(m.y-py,2))>160+480*greatest(0,extract(epoch from current_time_at-m.moved_at))) then return ''{"status":400}''; end if;');
    if patched=body then raise exception 'campus_plaza pose check was not patched'; end if;
    body := patched;
    patched := replace(body,
      'set x=px,y=py,facing=pose->>''facing'',motion=pose->>''motion'' where student_id=student;',
      'set x=px,y=py,facing=pose->>''facing'',motion=pose->>''motion'',moved_at=current_time_at where student_id=student;');
    if patched=body then raise exception 'campus_plaza pose write was not patched'; end if;
    execute patched;
  end if;

  -- 4. Attendance decides who gets paid. Once the lesson's payment is inside a settlement, the
  --    attended/absent outcome can no longer be flipped (present and late stay interchangeable).
  select pg_get_functiondef('public.guard_attendance_write()'::regprocedure) into body;
  if position('locked after settlement' in body)=0 then
    patched := replace(body,
      'update public.enrollments set status=case when new.status=''absent''',
      'if e.status in (''completed'',''no_show'') and (e.status=''no_show'')<>(new.status=''absent'')'||chr(10)||
      '      and exists(select 1 from public.payments p join public.settlement_payment_items i on i.payment_id=p.id where p.enrollment_id=e.id) then'||chr(10)||
      '      raise exception ''Attendance is locked after settlement'' using errcode=''42501'';'||chr(10)||
      '    end if;'||chr(10)||
      '    update public.enrollments set status=case when new.status=''absent''');
    if patched=body then raise exception 'guard_attendance_write was not patched'; end if;
    execute patched;
  end if;

  -- 5. A payment that the system refunds by itself (seat gone, reservation expired) leaves the
  --    coupon unspent.
  select pg_get_functiondef('public.record_provider_payment(uuid,jsonb)'::regprocedure) into body;
  if position('o.user_coupon_id is not null and can_confirm' in body)=0 then
    patched := replace(body,
      'if o.user_coupon_id is not null then update public.user_coupons set status=''used''',
      'if o.user_coupon_id is not null and can_confirm then update public.user_coupons set status=''used''');
    if patched=body then raise exception 'record_provider_payment was not patched'; end if;
    execute patched;
  end if;
end $do$;
notify pgrst,'reload schema';
commit;
