-- How many students a group lesson may take is the administrators' decision, not each teacher's:
-- one number for every teacher (it starts at 2 and can be made 4, or anything from 2 to 7: a video classroom seats
-- eight with the teacher), and, when needed, a different number for one teacher. A teacher opens lessons up to
-- that number. Lessons that already exist keep their size; only a teacher making one larger is stopped.
begin;
alter table public.platform_settings add column if not exists lesson_capacity integer not null default 2 check (lesson_capacity between 2 and 7);
alter table public.teacher_profiles add column if not exists lesson_capacity integer check (lesson_capacity is null or lesson_capacity between 2 and 7);

-- The largest group lesson a teacher may open: their own number if an administrator gave them one, else everyone's.
create or replace function public.lesson_capacity_limit(p_teacher uuid default auth.uid()) returns integer
language sql stable security definer set search_path='' as $$
  select coalesce((select t.lesson_capacity from public.teacher_profiles t where t.profile_id = p_teacher), (select s.lesson_capacity from public.platform_settings s), 2);
$$;
revoke all on function public.lesson_capacity_limit(uuid) from public, anon;
grant execute on function public.lesson_capacity_limit(uuid) to authenticated;

-- For the administrators' screens: everyone's number, and one teacher's own (null when they follow everyone's).
create or replace function public.admin_lesson_capacity(p_teacher uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.admin_is_authorized() then raise exception 'Administrators only' using errcode='42501'; end if;
  return jsonb_build_object('everyone', (select s.lesson_capacity from public.platform_settings s),
    'own', (select t.lesson_capacity from public.teacher_profiles t where t.profile_id = p_teacher));
end $$;
revoke all on function public.admin_lesson_capacity(uuid) from public, anon;
grant execute on function public.admin_lesson_capacity(uuid) to authenticated;

-- Without a teacher: sets everyone's number. With one: sets that teacher's, or with null puts them back on everyone's.
create or replace function public.admin_lesson_capacity_set(p_teacher uuid, p_capacity integer) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if not public.admin_is_authorized() then raise exception 'Administrators only' using errcode='42501'; end if;
  if p_capacity is not null and p_capacity not between 2 and 7 then raise exception 'Invalid capacity' using errcode='22023'; end if;
  if p_teacher is null then
    if p_capacity is null then raise exception 'Invalid capacity' using errcode='22023'; end if;
    update public.platform_settings set lesson_capacity = p_capacity, updated_at = now(), updated_by = auth.uid();
  else
    update public.teacher_profiles set lesson_capacity = p_capacity where profile_id = p_teacher;
    if not found then raise exception 'No such teacher' using errcode='22023'; end if;
  end if;
  return public.admin_lesson_capacity(p_teacher);
end $$;
revoke all on function public.admin_lesson_capacity_set(uuid, integer) from public, anon;
grant execute on function public.admin_lesson_capacity_set(uuid, integer) to authenticated;

-- A teacher cannot open, or enlarge, a group lesson beyond their number. Administrators' own edits are not held to it.
create or replace function public.teacher_lessons_keep_capacity() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.type <> '1on1' and auth.uid() = new.teacher_id and not public.admin_is_authorized()
     and (tg_op = 'INSERT' or new.capacity > old.capacity) and new.capacity > public.lesson_capacity_limit(new.teacher_id) then
    raise exception 'A group lesson may take up to % students', public.lesson_capacity_limit(new.teacher_id) using errcode='22023';
  end if;
  return new;
end $$;
drop trigger if exists teacher_lessons_keep_capacity on public.teacher_lessons;
create trigger teacher_lessons_keep_capacity before insert or update of capacity on public.teacher_lessons
  for each row execute function public.teacher_lessons_keep_capacity();
commit;
