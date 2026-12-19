begin;
-- Which path each video connection took: directly between the two browsers, or through the relay (TURN). One row per
-- connected pair, written by the side that placed the call, so administrators can see how often the relay is needed
-- and what it carries. Nobody reads or writes the table itself; both go through the functions below.
create table public.call_paths (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  topic text not null check (char_length(topic) between 1 and 160),
  path text not null check (path in ('direct','relay')),
  mode text not null check (mode in ('auto','direct','relay'))
);
create index call_paths_created_at on public.call_paths(created_at desc);
create index call_paths_profile on public.call_paths(profile_id, created_at desc);
alter table public.call_paths enable row level security;
revoke all on table public.call_paths from public, anon, authenticated;

create function public.call_path_note(p_topic text, p_path text) returns void language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if p_path is null or p_path not in ('direct','relay') or p_topic is null or char_length(p_topic) not between 1 and 160 then
    raise exception 'Invalid request' using errcode='22023';
  end if;
  -- A person connects to a handful of people a lesson; far more than that in an hour is not a call, and is not kept.
  if (select count(*) from public.call_paths where profile_id = auth.uid() and created_at > now() - interval '1 hour') >= 120 then return; end if;
  insert into public.call_paths(profile_id, topic, path, mode) values(auth.uid(), p_topic, p_path, public.call_relay_mode());
end $$;

-- Day by day (Seoul time), newest first, and the last connections with who placed them.
create function public.admin_call_paths(p_days integer default 14) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare days integer := least(greatest(coalesce(p_days, 14), 1), 90);
begin
  if not public.admin_is_authorized() then raise exception 'Admin required' using errcode='42501'; end if;
  return jsonb_build_object(
    'days', coalesce((select jsonb_agg(jsonb_build_object('day', d.day, 'direct', d.direct, 'relay', d.relay) order by d.day desc) from (
      select to_char(c.created_at at time zone 'Asia/Seoul', 'YYYY-MM-DD') as day,
        count(*) filter (where c.path = 'direct') as direct, count(*) filter (where c.path = 'relay') as relay
      from public.call_paths c where c.created_at > now() - make_interval(days => days) group by 1) d), '[]'::jsonb),
    'recent', coalesce((select jsonb_agg(jsonb_build_object('at', r.noted, 'name', r.who, 'path', r.path, 'mode', r.mode) order by r.noted desc) from (
      select c.created_at as noted, coalesce(p.name, '') as who, c.path, c.mode
      from public.call_paths c left join public.profiles p on p.id = c.profile_id order by c.created_at desc limit 20) r), '[]'::jsonb));
end $$;
revoke all on function public.call_path_note(text, text), public.admin_call_paths(integer) from public, anon;
grant execute on function public.call_path_note(text, text), public.admin_call_paths(integer) to authenticated, service_role;
notify pgrst, 'reload schema';
commit;
