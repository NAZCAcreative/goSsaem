begin;
-- The style a teacher chose for their classroom, for the picker shown when they open a lesson. Only their own.
create or replace function public.classroom_style_get() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select c.style from public.teacher_classrooms c where c.teacher_id = auth.uid()), 'seodang');
$$;
revoke all on function public.classroom_style_get() from public, anon;
grant execute on function public.classroom_style_get() to authenticated;
commit;
