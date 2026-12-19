begin;
-- Who came on each day, for the daily graph of students and of teachers and each day's ranking: for every day of the
-- last p_days (Korean calendar) and each of the two kinds, how many came and the twenty seen in the most hours that day.
create function public.admin_presence_daily(p_days integer default 14) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare d integer := least(greatest(coalesce(p_days, 14), 1), 60); today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if not public.admin_is_authorized() then raise exception 'Admin required' using errcode='42501'; end if;
  return (
    with seen as (
      select (c.hour at time zone 'Asia/Seoul')::date as day, case when p.role::text = 'teacher' then 'teacher' else 'student' end as kind,
             p.id, p.name, count(*) as hours, max(c.hour) as last_hour
      from public.presence_hours c join public.profiles p on p.id = c.profile_id
      where c.hour >= now() - make_interval(days => d + 1) group by 1, 2, p.id, p.name),
    placed as (select s.*, row_number() over (partition by s.day, s.kind order by s.hours desc, s.last_hour desc, s.name) as place from seen s)
    select coalesce(jsonb_agg(jsonb_build_object('day', to_char(g.day, 'YYYY-MM-DD'),
        'students', (select count(*) from seen s where s.day = g.day::date and s.kind = 'student'),
        'teachers', (select count(*) from seen s where s.day = g.day::date and s.kind = 'teacher'),
        'people', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'name', q.name, 'role', q.kind, 'hours', q.hours) order by q.kind, q.place), '[]'::jsonb)
                   from placed q where q.day = g.day::date and q.place <= 20)) order by g.day), '[]'::jsonb)
    from generate_series(today - (d - 1), today, interval '1 day') as g(day));
end $$;
revoke all on function public.admin_presence_daily(integer) from public, anon;
grant execute on function public.admin_presence_daily(integer) to authenticated, service_role;
notify pgrst, 'reload schema';
commit;
