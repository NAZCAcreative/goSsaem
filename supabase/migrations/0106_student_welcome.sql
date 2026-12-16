-- What a student tells the school on their first visit: gender and age, kept for that student alone.
-- It is in a table of its own because other people can read a profile; nobody but the owner reads this, through the functions below.
create table public.student_welcome (
  student_id uuid primary key references public.profiles(id) on delete cascade,
  gender text check (gender in ('m', 'f')),
  age_group text check (age_group in ('teens', 'twenties', 'thirties', 'forties', 'fifties')),
  welcomed_at timestamptz not null default now()
);
alter table public.student_welcome enable row level security;

create function public.student_welcome_get() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when auth.uid() is null then null else coalesce(
    (select jsonb_build_object('welcomed', true, 'gender', w.gender, 'age', w.age_group) from student_welcome w where w.student_id = auth.uid()),
    jsonb_build_object('welcomed', false)) end;
$$;

-- Answers are optional: a question left out keeps what was there. The Korean level goes to the profile, where lessons read it.
create function public.student_welcome_set(p_gender text, p_age text, p_level text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return false; end if;
  if p_gender is not null and p_gender not in ('m', 'f') then return false; end if;
  if p_age is not null and p_age not in ('teens', 'twenties', 'thirties', 'forties', 'fifties') then return false; end if;
  if p_level is not null and not (p_level = any (enum_range(null::korean_level)::text[])) then return false; end if;
  insert into student_welcome (student_id, gender, age_group) values (auth.uid(), p_gender, p_age)
  on conflict (student_id) do update set gender = coalesce(excluded.gender, student_welcome.gender), age_group = coalesce(excluded.age_group, student_welcome.age_group);
  if p_level is not null then update profiles set korean_level = p_level::korean_level where id = auth.uid(); end if;
  return true;
end;
$$;

revoke all on function public.student_welcome_get() from public, anon;
revoke all on function public.student_welcome_set(text, text, text) from public, anon;
grant execute on function public.student_welcome_get() to authenticated;
grant execute on function public.student_welcome_set(text, text, text) to authenticated;
