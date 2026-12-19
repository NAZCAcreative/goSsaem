begin;
-- Who is on the site: each signed-in browser says "here" every couple of minutes while its page is in view. Kept are
-- when each person was last seen (for "on the site now") and one mark for each person and hour they were seen in
-- (for the graph of people by hour and by day). Nobody reads or writes the tables themselves.
create table public.presence_seen (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  seen_at timestamptz not null default now()
);
create index presence_seen_at on public.presence_seen(seen_at desc);
create table public.presence_hours (
  hour timestamptz not null,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  primary key (hour, profile_id)
);
alter table public.presence_seen enable row level security;
alter table public.presence_hours enable row level security;
revoke all on table public.presence_seen, public.presence_hours from public, anon, authenticated;

create function public.presence_ping() returns void language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then return; end if;
  insert into public.presence_seen(profile_id, seen_at) values(auth.uid(), now())
    on conflict (profile_id) do update set seen_at = excluded.seen_at;
  insert into public.presence_hours(hour, profile_id) values(date_trunc('hour', now()), auth.uid()) on conflict do nothing;
  -- Hours older than 90 days are of no use to the graph; cleared now and then as people come by.
  if random() < 0.005 then delete from public.presence_hours where hour < now() - interval '90 days'; end if;
exception when foreign_key_violation then null; -- signed in, but without a profile yet
end $$;

-- Now: seen in the last 3 minutes. Hours: the last p_hours. Days: the last p_days, by the Korean calendar.
create function public.admin_presence(p_hours integer default 24, p_days integer default 14) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare h integer := least(greatest(coalesce(p_hours, 24), 1), 72); d integer := least(greatest(coalesce(p_days, 14), 1), 90);
begin
  if not public.admin_is_authorized() then raise exception 'Admin required' using errcode='42501'; end if;
  return jsonb_build_object(
    'now', (select count(*) from public.presence_seen where seen_at > now() - interval '3 minutes'),
    'teachersNow', (select count(*) from public.presence_seen s join public.profiles p on p.id = s.profile_id where s.seen_at > now() - interval '3 minutes' and p.role = 'teacher'),
    'today', (select count(distinct profile_id) from public.presence_hours where (hour at time zone 'Asia/Seoul')::date = (now() at time zone 'Asia/Seoul')::date),
    'hours', (select coalesce(jsonb_agg(jsonb_build_object('at', g.slot, 'users', coalesce(c.users, 0)) order by g.slot), '[]'::jsonb)
      from generate_series(date_trunc('hour', now()) - make_interval(hours => h - 1), date_trunc('hour', now()), interval '1 hour') as g(slot)
      left join (select hour, count(*) as users from public.presence_hours where hour >= date_trunc('hour', now()) - make_interval(hours => h - 1) group by hour) c on c.hour = g.slot),
    'days', (select coalesce(jsonb_agg(jsonb_build_object('day', to_char(g.day, 'YYYY-MM-DD'), 'users', coalesce(c.users, 0)) order by g.day), '[]'::jsonb)
      from generate_series((now() at time zone 'Asia/Seoul')::date - (d - 1), (now() at time zone 'Asia/Seoul')::date, interval '1 day') as g(day)
      left join (select (hour at time zone 'Asia/Seoul')::date as day, count(distinct profile_id) as users from public.presence_hours
        where hour >= now() - make_interval(days => d + 1) group by 1) c on c.day = g.day::date));
end $$;
revoke all on function public.presence_ping(), public.admin_presence(integer, integer) from public, anon;
grant execute on function public.presence_ping(), public.admin_presence(integer, integer) to authenticated, service_role;
notify pgrst, 'reload schema';
commit;
