begin;
-- For the member lists: when each of the listed people was last on the site and on how many of the last 30 days
-- (Korean calendar) they came, so the mark before a name says how active the person is.
create function public.admin_presence_of(p_ids uuid[]) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not public.admin_is_authorized() then raise exception 'Admin required' using errcode='42501'; end if;
  if coalesce(array_length(p_ids, 1), 0) > 200 then raise exception 'Too many' using errcode='22023'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'seen', s.seen_at,
      'days', (select count(distinct (c.hour at time zone 'Asia/Seoul')::date) from public.presence_hours c where c.profile_id = p.id and c.hour > now() - interval '30 days'))), '[]'::jsonb)
    from public.profiles p left join public.presence_seen s on s.profile_id = p.id where p.id = any(coalesce(p_ids, '{}'::uuid[])));
end $$;
revoke all on function public.admin_presence_of(uuid[]) from public, anon;
grant execute on function public.admin_presence_of(uuid[]) to authenticated, service_role;
notify pgrst, 'reload schema';
commit;
