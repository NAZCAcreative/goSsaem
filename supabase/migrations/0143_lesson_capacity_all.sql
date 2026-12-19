begin;
-- One number for every teacher at once: sets everyone's number and takes away each teacher's own, so nobody is left
-- on a different one. Lessons that are already open keep their size, as with every change of these numbers.
-- The administrators' screen is also told how many teachers have a number of their own.
create or replace function public.admin_lesson_capacity(p_teacher uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.admin_is_authorized() then raise exception 'Administrators only' using errcode='42501'; end if;
  return jsonb_build_object('everyone', (select s.lesson_capacity from public.platform_settings s),
    'own', (select t.lesson_capacity from public.teacher_profiles t where t.profile_id = p_teacher),
    'others', (select count(*) from public.teacher_profiles t where t.lesson_capacity is not null));
end $$;
create function public.admin_lesson_capacity_apply_all(p_capacity integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare was integer; cleared integer;
begin
  if not public.admin_is_authorized() then raise exception 'Administrators only' using errcode='42501'; end if;
  if p_capacity is null or p_capacity not between 2 and 7 then raise exception 'Invalid capacity' using errcode='22023'; end if;
  select lesson_capacity into was from public.platform_settings;
  update public.platform_settings set lesson_capacity = p_capacity, updated_at = now(), updated_by = auth.uid();
  update public.teacher_profiles set lesson_capacity = null where lesson_capacity is not null;
  get diagnostics cleared = row_count;
  insert into public.admin_audit_logs(actor_id,action,target_id,reason,before_data,after_data)
    values(auth.uid(),'lesson_capacity_all',auth.uid(),'One group lesson size for every teacher',
      jsonb_build_object('lesson_capacity',was,'teachers_with_own',cleared),jsonb_build_object('lesson_capacity',p_capacity,'teachers_with_own',0));
  return public.admin_lesson_capacity(null) || jsonb_build_object('cleared', cleared);
end $$;
revoke all on function public.admin_lesson_capacity_apply_all(integer) from public, anon;
grant execute on function public.admin_lesson_capacity_apply_all(integer) to authenticated;
notify pgrst, 'reload schema';
commit;
