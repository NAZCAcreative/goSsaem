begin;
-- 1. Temporary test payment for every student while no payment provider is connected.
-- Only the server may call it (service role), and the server offers it only while real payments
-- are off, so it closes by itself when payments go live. The receipt is labelled 'test' and
-- 0049 keeps test receipts out of settlement.
create or replace function public.test_mock_checkout(p_student uuid,p_enrollment uuid,p_coupon uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare e public.enrollments; o public.checkout_orders; draft jsonb; result jsonb;
  previous text:=current_setting('request.jwt.claim.sub',true);
begin
  if p_student is null or not public.account_is_active(p_student) then raise exception 'Active student required' using errcode='42501'; end if;
  select * into e from public.enrollments where id=p_enrollment and student_id=p_student;
  if not found then raise exception 'Own reservation required' using errcode='42501'; end if;
  -- The checkout functions act for the signed-in student; the server calls this on their behalf.
  perform set_config('request.jwt.claim.sub',p_student::text,true);
  perform 1 from public.profiles where id=(select teacher_id from public.lesson_sessions where id=e.session_id) for update;
  select * into o from public.checkout_orders where enrollment_id=e.id and reservation_version=e.reservation_version and status='paid' and payment_environment='test' and payment_key='mock_'||id::text;
  if found then
    result:=jsonb_build_object('status','paid','enrollmentId',e.id,'mode','mock');
  else
    draft:=public.prepare_test_checkout(e.id,p_coupon);
    select * into o from public.checkout_orders where id=(draft->>'orderId')::uuid for update;
    if o.payment_key is not null and o.payment_key<>'mock_'||o.id::text then raise exception 'Provider checkout already started'; end if;
    perform public.begin_payment_confirmation(o.id,'mock_'||o.id::text);
    result:=public.record_provider_payment(o.id,jsonb_build_object('orderId',o.id,'paymentKey','mock_'||o.id::text,'totalAmount',o.amount,'balanceAmount',o.amount,'currency',o.currency,'status','DONE'));
    if result->>'status'<>'paid' then raise exception 'Test reservation cannot be confirmed'; end if;
    result:=result||jsonb_build_object('mode','mock');
  end if;
  perform set_config('request.jwt.claim.sub',coalesce(previous,''),true);
  return result;
end $$;
revoke all on function public.test_mock_checkout(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.test_mock_checkout(uuid,uuid,uuid) to service_role;

-- 2. A free booking is not a payment: no "₩0 결제가 정상 처리되었습니다" notice.
-- The student still gets the booking-confirmed notice.
create or replace function public.notify_payment_succeeded() returns trigger as $$
begin
  if new.status = 'succeeded' and new.amount > 0 then
    insert into notifications (user_id, type, title, body, link_url)
    values (
      new.student_id,
      'payment',
      '결제가 완료됐어요',
      '₩' || to_char(new.amount, 'FM999,999,999') || ' 결제가 정상 처리되었습니다.',
      '/student/payment-history'
    );
  end if;

  return new;
end;
$$ language plpgsql security definer set search_path = public;

-- 3. A free lesson never waits for payment, so the teacher is told once, when it is confirmed.
create or replace function public.notify_teacher_booking() returns trigger language plpgsql security definer set search_path='' as $$
declare s public.lesson_sessions;
begin
  if tg_op='UPDATE' and new.status=old.status then return new; end if;
  if new.status not in ('pending_payment','confirmed') then return new; end if;
  if new.status='pending_payment' and new.reserved_price=0 then return new; end if;
  select * into s from public.lesson_sessions where id=new.session_id;
  insert into public.notifications(user_id,type,title,body,link_url,email_enabled) values(s.teacher_id,'booking_status',
    case new.status when 'confirmed' then '수업 예약이 확정되었습니다' else '새 수업 신청이 도착했습니다' end,
    case new.status when 'confirmed' then s.title else s.title||' · 결제 대기 중이며 아직 확정되지 않았습니다.' end,
    '/teacher/lessons/attendance?session='||s.id::text,false);
  return new;
end $$;
notify pgrst,'reload schema';
commit;
