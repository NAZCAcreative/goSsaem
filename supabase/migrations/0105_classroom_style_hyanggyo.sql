begin;
-- A fifth furnishing: the old lecture hall, with faded red panels, a dark floor and painted beams.
alter table public.teacher_classrooms drop constraint if exists teacher_classrooms_style_check;
alter table public.teacher_classrooms add constraint teacher_classrooms_style_check
  check (style in ('seodang', 'dancheong', 'dalbit', 'cheongja', 'hyanggyo'));

create or replace function public.classroom_style_set(p_style text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_style is null or p_style not in ('seodang', 'dancheong', 'dalbit', 'cheongja', 'hyanggyo') then return false; end if;
  if not exists (select 1 from public.lesson_sessions s where s.teacher_id = auth.uid())
    and not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'teacher') then return false; end if;
  insert into public.teacher_classrooms(teacher_id, style) values (auth.uid(), p_style)
  on conflict (teacher_id) do update set style = excluded.style, updated_at = now();
  return true;
end;
$$;

commit;
