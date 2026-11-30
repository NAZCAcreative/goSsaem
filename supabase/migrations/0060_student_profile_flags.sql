begin;

-- Some hosted installations have teacher workspace migrations through 0059 but
-- have not enabled the broader account-operations release. Install only its
-- owner-readable preferences table so that the campus has the same foundation.
do $$
begin
  if to_regclass('public.account_preferences') is null then
    create table public.account_preferences (
      user_id uuid primary key references public.profiles(id) on delete cascade,
      time_zone text not null default 'Asia/Seoul',
      updated_at timestamptz not null default now()
    );
    alter table public.account_preferences enable row level security;
    revoke all on public.account_preferences from public,anon,authenticated;
    grant select on public.account_preferences to authenticated;
    create policy account_preferences_own on public.account_preferences for select using(user_id=auth.uid());
  end if;
end $$;

-- Only the chosen public badge goes on the publicly readable profile. The
-- remembered country stays behind the existing owner-only preferences policy.
create domain public.student_flag_code as text check (
  value in ('school', 'hidden') or value = any(string_to_array('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW', ' '))
);
alter table public.profiles add column display_flag public.student_flag_code not null default 'school';
alter table public.account_preferences add column flag_country public.student_flag_code
  check (flag_country not in ('school', 'hidden'));
alter table public.account_preferences add column campus_appearance jsonb,
  add column avatar_updated_at timestamptz;

create function public.save_student_profile(
  p_name text, p_korean_level public.korean_level, p_native_language text,
  p_flag_mode text, p_country text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  student_id uuid := auth.uid();
  country public.student_flag_code := nullif(upper(btrim(p_country)), '');
begin
  if student_id is null then raise exception 'Sign in required' using errcode = '42501'; end if;
  if nullif(btrim(p_name), '') is null or p_korean_level is null or
     p_flag_mode is null or p_flag_mode not in ('country','school','hidden') or
     (p_flag_mode = 'country' and country is null) then
    raise exception 'Invalid student profile' using errcode = '22023';
  end if;
  update public.profiles set name = btrim(p_name), korean_level = p_korean_level,
    native_language = p_native_language,
    display_flag = case when p_flag_mode = 'country' then country::text else p_flag_mode end
    where id = student_id and role = 'student';
  if not found then raise exception 'Student profile required' using errcode = '42501'; end if;
  insert into public.account_preferences(user_id, flag_country) values (student_id, country)
    on conflict (user_id) do update set flag_country = excluded.flag_country, updated_at = now();
  return student_id;
end $$;

revoke all on function public.save_student_profile(text, public.korean_level, text, text, text) from public, anon;
grant execute on function public.save_student_profile(text, public.korean_level, text, text, text) to authenticated;

create function public.save_student_avatar(p_look jsonb) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  revision timestamptz;
  parts text[] := array['model','face','skin','hair','hairColor','top','bottom','shoes','hat','accessory'];
begin
  if not exists (select 1 from public.profiles where id = owner_id and role = 'student') then
    raise exception 'Student profile required' using errcode = '42501';
  end if;
  if p_look is null or jsonb_typeof(p_look) <> 'object' or octet_length(p_look::text) > 1024 then
    raise exception 'Invalid avatar' using errcode = '22023';
  end if;
  if not (p_look ?& parts) or p_look - parts <> '{}'::jsonb or
     exists(select 1 from jsonb_each(p_look) where jsonb_typeof(value) <> 'string') then
    raise exception 'Invalid avatar parts' using errcode = '22023';
  end if;
  insert into public.account_preferences(user_id, campus_appearance, avatar_updated_at) values (owner_id, p_look, clock_timestamp())
    on conflict (user_id) do update set campus_appearance = excluded.campus_appearance,
      avatar_updated_at = clock_timestamp(), updated_at = now()
    returning avatar_updated_at into revision;
  return revision;
end $$;
revoke all on function public.save_student_avatar(jsonb) from public, anon;
grant execute on function public.save_student_avatar(jsonb) to authenticated;
commit;
