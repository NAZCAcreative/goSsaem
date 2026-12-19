begin;
-- Prices are shown and entered in US dollars. They are still kept, paid, settled and withdrawn in won: one rate, set
-- by an administrator, turns one into the other. Everyone may read it, since every price on the site is shown with it.
alter table public.platform_settings add column usd_krw integer not null default 1400 check (usd_krw between 500 and 5000);
create function public.usd_rate() returns integer language sql stable security definer set search_path='' as $$
  select coalesce((select usd_krw from public.platform_settings), 1400)
$$;
create function public.admin_usd_rate_set(p_rate integer) returns integer language plpgsql security definer set search_path='' as $$
declare was integer;
begin
  if not public.admin_is_authorized() then raise exception 'Admin required' using errcode='42501'; end if;
  if p_rate is null or p_rate not between 500 and 5000 then raise exception 'Invalid rate' using errcode='22023'; end if;
  select usd_krw into was from public.platform_settings;
  update public.platform_settings set usd_krw = p_rate, updated_at = now(), updated_by = auth.uid();
  if was is distinct from p_rate then
    insert into public.admin_audit_logs(actor_id,action,target_id,reason,before_data,after_data)
      values(auth.uid(),'usd_rate',auth.uid(),'Dollar rate for showing prices',jsonb_build_object('usd_krw',was),jsonb_build_object('usd_krw',p_rate));
  end if;
  return p_rate;
end $$;
revoke all on function public.usd_rate(), public.admin_usd_rate_set(integer) from public;
grant execute on function public.usd_rate() to anon, authenticated, service_role;
grant execute on function public.admin_usd_rate_set(integer) to authenticated;
notify pgrst, 'reload schema';
commit;
