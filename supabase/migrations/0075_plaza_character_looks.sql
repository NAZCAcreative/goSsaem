begin;
-- Characters are what other students see on the campus, so a signed-in account may read the
-- character (and nothing else) of the students it names. Asking for many at once is cut short.
create or replace function public.plaza_character_looks(p_ids uuid[]) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_object_agg(a.user_id::text, a.character_look), '{}'::jsonb)
  from public.account_preferences a join public.profiles p on p.id=a.user_id
  where auth.uid() is not null and a.user_id=any(p_ids[1:80]) and a.character_look is not null and p.role::text='student';
$$;
revoke all on function public.plaza_character_looks(uuid[]) from public,anon;
grant execute on function public.plaza_character_looks(uuid[]) to authenticated;
commit;
