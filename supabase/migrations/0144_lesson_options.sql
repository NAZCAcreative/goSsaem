begin;
-- The choices a teacher is offered when registering a lesson (languages, lengths, levels, topics: which exist, which
-- are on, and in what order) were kept only in the administrator's own browser, so no teacher ever saw a change.
-- They are now kept here, one set for the whole site: everyone signed in reads it, administrators write it.
-- Null means nothing has been saved yet and the built-in lists are used.
alter table public.platform_settings add column lesson_options jsonb check (lesson_options is null or (jsonb_typeof(lesson_options) = 'object' and pg_column_size(lesson_options) < 60000));
create function public.lesson_options() returns jsonb language sql stable security definer set search_path='' as $$
  select (select lesson_options from public.platform_settings)
$$;
create function public.admin_lesson_options_set(p_options jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare list text;
begin
  if not public.admin_is_authorized() then raise exception 'Admin required' using errcode='42501'; end if;
  if p_options is null or jsonb_typeof(p_options) <> 'object' or pg_column_size(p_options) >= 60000 then raise exception 'Invalid options' using errcode='22023'; end if;
  -- Each list must be there and hold something: a form with no language or no length to pick cannot be filled in.
  foreach list in array array['languages','supportedLanguages','durations','levels','categories'] loop
    if jsonb_typeof(p_options->list) is distinct from 'array' or jsonb_array_length(p_options->list) = 0 then raise exception 'Invalid options' using errcode='22023'; end if;
  end loop;
  update public.platform_settings set lesson_options = p_options, updated_at = now(), updated_by = auth.uid();
  return p_options;
end $$;
revoke all on function public.lesson_options(), public.admin_lesson_options_set(jsonb) from public, anon;
grant execute on function public.lesson_options(), public.admin_lesson_options_set(jsonb) to authenticated, service_role;
notify pgrst, 'reload schema';
commit;
