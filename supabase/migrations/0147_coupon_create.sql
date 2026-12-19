begin;
-- Administrators make coupons on their screen (before, a coupon could only be put in the table by hand). A coupon
-- takes a fixed amount in won off an order, or a part of it in percent; it may ask for a smallest order and may end
-- on a day. Students claim it with its code, which is now matched without regard to capitals.
create function public.admin_coupon_create(p_code text, p_title text, p_type text, p_value integer, p_min integer default 0, p_expires timestamptz default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare made uuid; v_code text := upper(btrim(coalesce(p_code, ''))); v_title text := btrim(coalesce(p_title, ''));
begin
  if not public.admin_is_authorized() then raise exception 'Admin required' using errcode='42501'; end if;
  if v_code !~ '^[A-Z0-9][A-Z0-9_-]{3,31}$' then raise exception 'Invalid code' using errcode='22023'; end if;
  if char_length(v_title) not between 1 and 80 then raise exception 'Invalid title' using errcode='22023'; end if;
  if p_type = 'percent' then
    if p_value is null or p_value not between 1 and 100 then raise exception 'Invalid value' using errcode='22023'; end if;
  elsif p_type = 'fixed' then
    if p_value is null or p_value not between 100 and 1000000 then raise exception 'Invalid value' using errcode='22023'; end if;
  else raise exception 'Invalid type' using errcode='22023'; end if;
  if coalesce(p_min, 0) not between 0 and 10000000 then raise exception 'Invalid minimum' using errcode='22023'; end if;
  if p_expires is not null and p_expires <= now() then raise exception 'Invalid expiry' using errcode='22023'; end if;
  if exists (select 1 from public.coupons c where upper(c.code) = v_code) then raise exception 'Code already used' using errcode='23505'; end if;
  insert into public.coupons(code, title, discount_type, discount_value, min_order_amount, expires_at)
    values(v_code, v_title, p_type, p_value, coalesce(p_min, 0), p_expires) returning id into made;
  insert into public.admin_audit_logs(actor_id,action,target_id,reason,before_data,after_data)
    values(auth.uid(),'coupon_create',made,'Coupon made',null,
      jsonb_build_object('title',v_title,'discount_type',p_type,'discount_value',p_value,'min_order_amount',coalesce(p_min, 0),'expires_at',p_expires));
  return made;
end $$;
revoke all on function public.admin_coupon_create(text, text, text, integer, integer, timestamptz) from public, anon;
grant execute on function public.admin_coupon_create(text, text, text, integer, integer, timestamptz) to authenticated;

create or replace function public.register_coupon(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare promo public.coupons; claimed uuid;
begin
  if auth.uid() is null then raise exception 'Login required' using errcode = '42501'; end if;
  if p_code is null or length(trim(p_code)) not between 1 and 64 then
    raise exception 'Invalid coupon code' using errcode = '22023';
  end if;
  select * into promo from public.coupons
    where upper(code) = upper(trim(p_code)) and is_active and (expires_at is null or expires_at > now())
    order by (code = trim(p_code)) desc limit 1;
  if not found then raise exception 'Invalid coupon code' using errcode = '22023'; end if;
  insert into public.user_coupons(user_id, coupon_id) values (auth.uid(), promo.id)
    returning id into claimed;
  return claimed;
end $$;
notify pgrst, 'reload schema';
commit;
