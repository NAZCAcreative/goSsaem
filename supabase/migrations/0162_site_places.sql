begin;
-- Which of the site's map worlds are open is the administrators' to choose: the teachers' GoSsaem World, and the
-- students' plaza (it was a constant in the code, off). Both start closed. While one is closed nothing in the menus
-- leads to it and its address sends the person back to their home. Everyone may read the choice, since menus depend on it.
alter table public.platform_settings
  add column teacher_world_open boolean not null default false,
  add column plaza_open boolean not null default false;
create function public.site_places() returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'teacherWorld', coalesce((select teacher_world_open from public.platform_settings), false),
    'plaza', coalesce((select plaza_open from public.platform_settings), false))
$$;
create function public.admin_site_place_set(p_place text, p_open boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare was jsonb := public.site_places();
begin
  if not public.admin_can('settings') then raise exception 'Admin required' using errcode='42501'; end if;
  if p_open is null or p_place is null or p_place not in ('teacherWorld','plaza') then raise exception 'Invalid value' using errcode='22023'; end if;
  if p_place = 'teacherWorld' then
    update public.platform_settings set teacher_world_open = p_open, updated_at = now(), updated_by = auth.uid() where id;
  else
    update public.platform_settings set plaza_open = p_open, updated_at = now(), updated_by = auth.uid() where id;
  end if;
  if (was ->> p_place)::boolean is distinct from p_open then
    insert into public.admin_audit_logs(actor_id,action,target_id,reason,before_data,after_data)
      values(auth.uid(),'site_place',auth.uid(),'Whether a map world is open: ' || p_place,was,public.site_places());
  end if;
  return public.site_places();
end $$;
revoke all on function public.site_places(), public.admin_site_place_set(text, boolean) from public;
grant execute on function public.site_places() to anon, authenticated, service_role;
grant execute on function public.admin_site_place_set(text, boolean) to authenticated;
notify pgrst, 'reload schema';
commit;
