begin;
-- 1) Only the prepared -> confirming transition extends the reservation hold.
--    Re-calling confirm for an order already in 'confirming' no longer pushes expires_at
--    forward, so a fake paymentKey cannot keep a seat held until the lesson starts.
create or replace function public.begin_payment_confirmation(p_order uuid,p_key text) returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.checkout_orders; e public.enrollments; s public.lesson_sessions; was_prepared boolean;
begin
  select * into s from public.lesson_sessions where id=(select bk.session_id from public.enrollments bk join public.checkout_orders qo on qo.enrollment_id=bk.id where qo.id=p_order);
  perform 1 from public.profiles where id=s.teacher_id for update;
  select * into o from public.checkout_orders where id=p_order for update;
  if not found then raise exception 'Order not found'; end if;
  select * into e from public.enrollments where id=o.enrollment_id for update;
  if length(p_key) not between 1 and 200 or (o.payment_key is not null and o.payment_key<>p_key) then raise exception 'Payment key mismatch'; end if;
  if o.status='paid' then return to_jsonb(o); end if;
  if o.status not in ('prepared','confirming') or (o.status='prepared' and (o.expires_at<=now() or e.expires_at<=now()))
    or e.status<>'pending_payment' or e.reservation_version<>o.reservation_version or s.scheduled_at<=now() or s.status<>'scheduled' then raise exception 'Reservation expired'; end if;
  was_prepared:=o.status='prepared';
  update public.checkout_orders set status='confirming',payment_key=p_key,updated_at=now() where id=o.id returning * into o;
  if was_prepared then
    update public.enrollments set expires_at=least(s.scheduled_at,greatest(expires_at,now()+interval '30 minutes')) where id=e.id;
  end if;
  return to_jsonb(o);
end $$;

-- 2) When the provider explicitly rejects the confirm call (declined card, bad key),
--    return the order to 'prepared' so the student can retry, and undo the hold extension.
--    Never releases an order that already has a recorded provider payment.
create or replace function public.release_payment_confirmation(p_order uuid,p_key text) returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.checkout_orders;
begin
  perform pg_advisory_xact_lock(1313001);
  select * into o from public.checkout_orders where id=p_order for update;
  if not found then raise exception 'Order not found'; end if;
  if o.status<>'confirming' or o.payment_key is distinct from p_key
    or exists(select 1 from public.payments where pg_transaction_id=p_key and verified_payment) then
    return jsonb_build_object('status',o.status);
  end if;
  update public.checkout_orders set status='prepared',payment_key=null,updated_at=now() where id=o.id;
  update public.enrollments set expires_at=least(expires_at,o.expires_at)
    where id=o.enrollment_id and status='pending_payment' and reservation_version=o.reservation_version;
  return jsonb_build_object('status','prepared');
end $$;
revoke all on function public.release_payment_confirmation(uuid,text) from public,anon,authenticated;
grant execute on function public.release_payment_confirmation(uuid,text) to service_role;
revoke all on function public.begin_payment_confirmation(uuid,text) from public,anon,authenticated;
grant execute on function public.begin_payment_confirmation(uuid,text) to service_role;
notify pgrst,'reload schema';
commit;
