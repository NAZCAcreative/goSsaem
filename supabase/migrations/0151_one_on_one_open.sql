begin;
-- Whether one-to-one lessons are offered is the administrators' to choose (it was fixed in the code, off). While off,
-- teachers cannot open one and the lesson finder leaves them out; lessons that already exist are not touched.
-- Everyone may read the choice, since the public lesson list depends on it.
alter table public.platform_settings add column one_on_one_open boolean not null default false;
create function public.one_on_one_open() returns boolean language sql stable security definer set search_path='' as $$
  select coalesce((select one_on_one_open from public.platform_settings), false)
$$;
create function public.admin_one_on_one_set(p_open boolean) returns boolean language plpgsql security definer set search_path='' as $$
declare was boolean;
begin
  if not public.admin_is_authorized() then raise exception 'Admin required' using errcode='42501'; end if;
  if p_open is null then raise exception 'Invalid value' using errcode='22023'; end if;
  select one_on_one_open into was from public.platform_settings;
  update public.platform_settings set one_on_one_open = p_open, updated_at = now(), updated_by = auth.uid();
  if was is distinct from p_open then
    insert into public.admin_audit_logs(actor_id,action,target_id,reason,before_data,after_data)
      values(auth.uid(),'one_on_one_open',auth.uid(),'Whether one-to-one lessons are offered',jsonb_build_object('one_on_one_open',was),jsonb_build_object('one_on_one_open',p_open));
  end if;
  return p_open;
end $$;
revoke all on function public.one_on_one_open(), public.admin_one_on_one_set(boolean) from public;
grant execute on function public.one_on_one_open() to anon, authenticated, service_role;
grant execute on function public.admin_one_on_one_set(boolean) to authenticated;

-- A teacher cannot open a one-to-one lesson while they are not offered. Administrators' own edits are not held to it.
create function public.teacher_lessons_keep_one_on_one() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.type = '1on1' and auth.uid() = new.teacher_id and not public.admin_is_authorized() and not public.one_on_one_open() then
    raise exception 'One-to-one lessons are not offered now' using errcode='22023';
  end if;
  return new;
end $$;
create trigger teacher_lessons_keep_one_on_one before insert on public.teacher_lessons
  for each row execute function public.teacher_lessons_keep_one_on_one();
notify pgrst, 'reload schema';
commit;
