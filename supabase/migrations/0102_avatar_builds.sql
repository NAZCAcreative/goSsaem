begin;
-- Every character is drawn with the slim build. An admin can open the other builds again;
-- what each person chose is kept either way, so opening shows their own build at once.
insert into public.campus_settings(key, value) values ('avatar_builds', 'slim')
on conflict (key) do nothing;

-- Anyone may read it: characters are drawn for visitors at the gate too.
create or replace function public.campus_avatar_builds() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select value from public.campus_settings where key = 'avatar_builds'), 'slim');
$$;
revoke all on function public.campus_avatar_builds() from public;
grant execute on function public.campus_avatar_builds() to anon, authenticated, service_role;

create or replace function public.admin_set_avatar_builds(p_mode text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not public.admin_is_authorized() then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_mode is null or p_mode not in ('slim', 'all') then
    raise exception 'unknown mode' using errcode = '22023';
  end if;
  insert into public.campus_settings(key, value, updated_at, updated_by)
  values ('avatar_builds', p_mode, now(), auth.uid())
  on conflict (key) do update set value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by;
  return p_mode;
end;
$$;
revoke all on function public.admin_set_avatar_builds(text) from public, anon;
grant execute on function public.admin_set_avatar_builds(text) to authenticated;

commit;
