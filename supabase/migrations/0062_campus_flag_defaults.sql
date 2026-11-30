begin;

-- A student without a declared country has no public badge until they choose one.
alter table public.profiles alter column display_flag drop default,
  alter column display_flag drop not null;

create function public.declared_student_country(metadata jsonb) returns public.student_flag_code
language plpgsql immutable set search_path = '' as $$
declare
  code text := upper(trim(metadata ->> 'country_code'));
begin
  if code is null or code !~ '^[A-Z]{2}$' then return null; end if;
  return code::public.student_flag_code;
exception when check_violation then return null;
end $$;

create function public.initialize_student_flag() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.role = 'student' and new.display_flag is null then
    select public.declared_student_country(u.raw_user_meta_data) into new.display_flag
      from auth.users u where u.id = new.id;
  end if;
  return new;
end $$;
create trigger initialize_student_flag before insert on public.profiles
  for each row execute function public.initialize_student_flag();

-- Saving a flag in the previous schema always created a preference row.
-- Preserve ambiguous rows, including an explicitly chosen school badge.
update public.profiles p set display_flag = public.declared_student_country(u.raw_user_meta_data)
from auth.users u where p.id = u.id and p.role = 'student' and p.display_flag = 'school'
and not exists (select 1 from public.account_preferences pref where pref.user_id = p.id);

create function public.save_student_flag(p_flag_mode text, p_country text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  country public.student_flag_code := nullif(upper(btrim(p_country)), '');
  prior public.student_flag_code;
  badge public.student_flag_code;
begin
  select p.display_flag into prior from public.profiles p
    where p.id = owner_id and p.role = 'student' for update;
  if not found then raise exception 'Student profile required' using errcode = '42501'; end if;
  if p_flag_mode is null or p_flag_mode not in ('country','school','hidden')
    or (p_flag_mode = 'country' and country is null) then
    raise exception 'Invalid flag selection' using errcode = '22023';
  end if;
  badge := case when p_flag_mode = 'country' then country::text else p_flag_mode end;
  if country is null and prior not in ('school','hidden') then country := prior; end if;
  update public.profiles set display_flag = badge where id = owner_id;
  insert into public.account_preferences(user_id, flag_country) values (owner_id, country)
    on conflict (user_id) do update set flag_country = coalesce(excluded.flag_country, account_preferences.flag_country),
      updated_at = now();
  return badge;
end $$;

revoke all on function public.initialize_student_flag() from public, anon, authenticated;
revoke all on function public.save_student_flag(text,text) from public, anon;
grant execute on function public.save_student_flag(text,text) to authenticated;
commit;
