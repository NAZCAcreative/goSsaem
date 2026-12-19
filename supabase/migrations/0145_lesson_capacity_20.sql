begin;
-- A group lesson may now take up to 20 students (it was 7). The number each teacher may open is still set by the
-- administrators: everyone's number, or a teacher's own. Lessons already open keep their size.
alter table public.platform_settings drop constraint if exists platform_settings_lesson_capacity_check;
alter table public.platform_settings add constraint platform_settings_lesson_capacity_check check (lesson_capacity between 2 and 20);
alter table public.teacher_profiles drop constraint if exists teacher_profiles_lesson_capacity_check;
alter table public.teacher_profiles add constraint teacher_profiles_lesson_capacity_check check (lesson_capacity is null or lesson_capacity between 2 and 20);

create or replace function public.admin_lesson_capacity_set(p_teacher uuid, p_capacity integer) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if not public.admin_is_authorized() then raise exception 'Administrators only' using errcode='42501'; end if;
  if p_capacity is not null and p_capacity not between 2 and 20 then raise exception 'Invalid capacity' using errcode='22023'; end if;
  if p_teacher is null then
    if p_capacity is null then raise exception 'Invalid capacity' using errcode='22023'; end if;
    update public.platform_settings set lesson_capacity = p_capacity, updated_at = now(), updated_by = auth.uid();
  else
    update public.teacher_profiles set lesson_capacity = p_capacity where profile_id = p_teacher;
    if not found then raise exception 'No such teacher' using errcode='22023'; end if;
  end if;
  return public.admin_lesson_capacity(p_teacher);
end $$;
create or replace function public.admin_lesson_capacity_apply_all(p_capacity integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare was integer; cleared integer;
begin
  if not public.admin_is_authorized() then raise exception 'Administrators only' using errcode='42501'; end if;
  if p_capacity is null or p_capacity not between 2 and 20 then raise exception 'Invalid capacity' using errcode='22023'; end if;
  select lesson_capacity into was from public.platform_settings;
  update public.platform_settings set lesson_capacity = p_capacity, updated_at = now(), updated_by = auth.uid();
  update public.teacher_profiles set lesson_capacity = null where lesson_capacity is not null;
  get diagnostics cleared = row_count;
  insert into public.admin_audit_logs(actor_id,action,target_id,reason,before_data,after_data)
    values(auth.uid(),'lesson_capacity_all',auth.uid(),'One group lesson size for every teacher',
      jsonb_build_object('lesson_capacity',was,'teachers_with_own',cleared),jsonb_build_object('lesson_capacity',p_capacity,'teachers_with_own',0));
  return public.admin_lesson_capacity(null) || jsonb_build_object('cleared', cleared);
end $$;
notify pgrst, 'reload schema';
commit;
