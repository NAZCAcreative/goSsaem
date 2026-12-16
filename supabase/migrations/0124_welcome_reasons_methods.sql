-- Two more things a new student may tell the school: why they learn Korean and how they learn it now.
-- Like the rest of the welcome answers, only the student reads them back; the school reads totals through the admin function.
alter table public.student_welcome
  add column reasons text[] not null default '{}',
  add column methods text[] not null default '{}';

create function public.student_welcome_more(p_reasons text[], p_methods text[]) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  reasons text[] := coalesce(p_reasons, '{}');
  methods text[] := coalesce(p_methods, '{}');
begin
  if auth.uid() is null then return false; end if;
  if not reasons <@ array['culture', 'travel', 'work_study', 'topik', 'family', 'interest'] then return false; end if;
  if not methods <@ array['apps', 'videos', 'private', 'group', 'books', 'none'] then return false; end if;
  insert into public.student_welcome (student_id, reasons, methods) values (auth.uid(), reasons, methods)
  on conflict (student_id) do update set
    reasons = case when cardinality(excluded.reasons) > 0 then excluded.reasons else public.student_welcome.reasons end,
    methods = case when cardinality(excluded.methods) > 0 then excluded.methods else public.student_welcome.methods end;
  return true;
end;
$$;

-- How many students gave each answer, for the people who run the school. No student is named.
create function public.admin_welcome_totals() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.admin_is_authorized() then raise exception 'Not allowed' using errcode = '42501'; end if;
  return jsonb_build_object(
    'students', (select count(*) from public.student_welcome),
    'reasons', coalesce((select jsonb_object_agg(one, many) from (select one, count(*) as many from public.student_welcome w, unnest(w.reasons) one group by one) r), '{}'::jsonb),
    'methods', coalesce((select jsonb_object_agg(one, many) from (select one, count(*) as many from public.student_welcome w, unnest(w.methods) one group by one) m), '{}'::jsonb));
end;
$$;

revoke all on function public.student_welcome_more(text[], text[]), public.admin_welcome_totals() from public, anon;
grant execute on function public.student_welcome_more(text[], text[]), public.admin_welcome_totals() to authenticated;
