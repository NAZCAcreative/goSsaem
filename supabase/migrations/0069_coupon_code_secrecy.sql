begin;
-- Coupon codes were readable by any client (coupons_select_active exposes every column)
-- and user_coupons accepted a direct insert for any active coupon id, so a student could
-- claim a targeted coupon without knowing its code. Codes are now server-side only and
-- a coupon can be claimed solely through register_coupon(code).

revoke select on public.coupons from anon, authenticated;
grant select (id, title, discount_type, discount_value, min_order_amount, expires_at, is_active, created_at)
  on public.coupons to authenticated;

drop policy if exists user_coupons_insert_own on public.user_coupons;
revoke insert on public.user_coupons from anon, authenticated;

create or replace function public.register_coupon(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare promo public.coupons; claimed uuid;
begin
  if auth.uid() is null then raise exception 'Login required' using errcode = '42501'; end if;
  if p_code is null or length(trim(p_code)) not between 1 and 64 then
    raise exception 'Invalid coupon code' using errcode = '22023';
  end if;
  select * into promo from public.coupons
    where code = trim(p_code) and is_active and (expires_at is null or expires_at > now());
  if not found then raise exception 'Invalid coupon code' using errcode = '22023'; end if;
  insert into public.user_coupons(user_id, coupon_id) values (auth.uid(), promo.id)
    returning id into claimed;
  return claimed;
end $$;
revoke all on function public.register_coupon(text) from public, anon;
grant execute on function public.register_coupon(text) to authenticated;

notify pgrst, 'reload schema';
commit;
