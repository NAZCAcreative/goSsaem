begin;
-- The school gate is painted in four seasons. By default it follows the Korean calendar;
-- an admin can pin one season (for a campaign, or simply because spring looks best).
create table if not exists public.campus_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null
);
alter table public.campus_settings enable row level security;
revoke all on table public.campus_settings from public, anon, authenticated;

insert into public.campus_settings(key, value) values ('gate_season', 'spring')
on conflict (key) do nothing;

-- Anyone may read which season the gate shows: it is drawn for visitors who are not signed in.
create or replace function public.campus_gate_season() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select value from public.campus_settings where key = 'gate_season'), 'auto');
$$;
revoke all on function public.campus_gate_season() from public;
grant execute on function public.campus_gate_season() to anon, authenticated, service_role;

create or replace function public.admin_set_gate_season(p_season text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not public.admin_is_authorized() then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_season is null or p_season not in ('auto', 'spring', 'summer', 'autumn', 'winter') then
    raise exception 'unknown season' using errcode = '22023';
  end if;
  insert into public.campus_settings(key, value, updated_at, updated_by)
  values ('gate_season', p_season, now(), auth.uid())
  on conflict (key) do update set value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by;
  return p_season;
end;
$$;
revoke all on function public.admin_set_gate_season(text) from public, anon;
grant execute on function public.admin_set_gate_season(text) to authenticated;

commit;
