begin;
-- How video calls find their path is the administrators' to choose: 'auto' tries a direct path between the two
-- browsers and falls back to the relay where that fails, 'direct' never uses the relay (as before there was one),
-- and 'relay' sends every call through it (for checking the relay, or when direct paths give trouble).
alter table public.platform_settings add column call_relay text not null default 'auto' check (call_relay in ('auto','direct','relay'));
create function public.call_relay_mode() returns text language sql stable security definer set search_path='' as $$
  select coalesce((select call_relay from public.platform_settings), 'auto')
$$;
create function public.admin_call_relay_set(p_mode text) returns text language plpgsql security definer set search_path='' as $$
declare was text;
begin
  if not public.admin_is_authorized() then raise exception 'Admin required' using errcode='42501'; end if;
  if p_mode is null or p_mode not in ('auto','direct','relay') then raise exception 'Invalid mode' using errcode='22023'; end if;
  select call_relay into was from public.platform_settings;
  update public.platform_settings set call_relay = p_mode, updated_at = now(), updated_by = auth.uid();
  if was is distinct from p_mode then
    insert into public.admin_audit_logs(actor_id,action,target_id,reason,before_data,after_data)
      values(auth.uid(),'call_relay',auth.uid(),'How video calls connect',jsonb_build_object('call_relay',was),jsonb_build_object('call_relay',p_mode));
  end if;
  return p_mode;
end $$;
revoke all on function public.call_relay_mode(), public.admin_call_relay_set(text) from public, anon;
grant execute on function public.call_relay_mode(), public.admin_call_relay_set(text) to authenticated, service_role;
notify pgrst, 'reload schema';
commit;
