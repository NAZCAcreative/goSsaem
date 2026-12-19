begin;
-- Who comes most: over the last 30 days, the twenty students and the twenty teachers seen on the most days (Korean
-- calendar), then in the most hours. An hour counts once however long the person stayed in it.
create or replace function public.admin_presence(p_hours integer default 24, p_days integer default 14) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare h integer := least(greatest(coalesce(p_hours, 24), 1), 72); d integer := least(greatest(coalesce(p_days, 14), 1), 90);
begin
  if not public.admin_is_authorized() then raise exception 'Admin required' using errcode='42501'; end if;
  return jsonb_build_object(
    'now', (select count(*) from public.presence_seen where seen_at > now() - interval '3 minutes'),
    'teachersNow', (select count(*) from public.presence_seen s join public.profiles p on p.id = s.profile_id where s.seen_at > now() - interval '3 minutes' and p.role = 'teacher'),
    'today', (select count(distinct profile_id) from public.presence_hours where (hour at time zone 'Asia/Seoul')::date = (now() at time zone 'Asia/Seoul')::date),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'role', r.role, 'seen', r.seen_at) order by r.seen_at desc), '[]'::jsonb) from (
      select p.id, p.name, p.role::text as role, s.seen_at from public.presence_seen s join public.profiles p on p.id = s.profile_id
      where s.seen_at > now() - interval '3 minutes' order by s.seen_at desc limit 100) r),
    'ranking', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'role', r.role, 'days', r.days, 'hours', r.hours, 'seen', r.seen_at)
        order by r.days desc, r.hours desc, r.seen_at desc nulls last), '[]'::jsonb) from (
      select q.*, row_number() over (partition by q.role order by q.days desc, q.hours desc, q.seen_at desc nulls last) as place from (
        select p.id, p.name, p.role::text as role, count(distinct (c.hour at time zone 'Asia/Seoul')::date) as days, count(*) as hours, s.seen_at
        from public.presence_hours c join public.profiles p on p.id = c.profile_id left join public.presence_seen s on s.profile_id = c.profile_id
        where c.hour > now() - interval '30 days' group by p.id, p.name, p.role, s.seen_at) q) r where r.place <= 20),
    'hours', (select coalesce(jsonb_agg(jsonb_build_object('at', g.slot, 'users', coalesce(c.users, 0)) order by g.slot), '[]'::jsonb)
      from generate_series(date_trunc('hour', now()) - make_interval(hours => h - 1), date_trunc('hour', now()), interval '1 hour') as g(slot)
      left join (select hour, count(*) as users from public.presence_hours where hour >= date_trunc('hour', now()) - make_interval(hours => h - 1) group by hour) c on c.hour = g.slot),
    'days', (select coalesce(jsonb_agg(jsonb_build_object('day', to_char(g.day, 'YYYY-MM-DD'), 'users', coalesce(c.users, 0)) order by g.day), '[]'::jsonb)
      from generate_series((now() at time zone 'Asia/Seoul')::date - (d - 1), (now() at time zone 'Asia/Seoul')::date, interval '1 day') as g(day)
      left join (select (hour at time zone 'Asia/Seoul')::date as day, count(distinct profile_id) as users from public.presence_hours
        where hour >= now() - make_interval(days => d + 1) group by 1) c on c.day = g.day::date));
end $$;
notify pgrst, 'reload schema';
commit;
