-- Two things the school checks about a teacher, both private to the teacher and the administrators:
-- 1. an identity document (passport or another ID), sent as a file and never shown to anyone else;
-- 2. the subjects the teacher may open lessons in. Empty means every subject, as it was before.
begin;

create table public.teacher_identity_documents (
  teacher_id uuid primary key references public.profiles(id) on delete cascade,
  doc_type text not null check (doc_type in ('passport', 'national_id', 'driver_license', 'residence_card')),
  file_path text not null check (length(file_path) between 10 and 300),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  feedback text not null default '' check (length(feedback) <= 500),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default clock_timestamp()
);
alter table public.teacher_identity_documents enable row level security;
revoke all on public.teacher_identity_documents from public, anon, authenticated;

alter table public.teacher_profiles add column allowed_categories text[];

-- The teacher's own document, as they sent it.
create function public.my_teacher_identity() returns jsonb
language sql stable security definer set search_path = '' as $$
  select (select jsonb_build_object('docType', d.doc_type, 'filePath', d.file_path, 'status', d.status, 'feedback', d.feedback, 'at', d.created_at)
    from public.teacher_identity_documents d where d.teacher_id = auth.uid());
$$;

-- Sends or replaces the document. The file must lie in the teacher's own folder; a new file is checked again.
create function public.submit_teacher_identity(p_type text, p_path text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.teacher_profiles where profile_id = auth.uid()) then raise exception 'Teacher required' using errcode = '42501'; end if;
  if p_type is null or p_type not in ('passport', 'national_id', 'driver_license', 'residence_card') then raise exception 'Unknown document' using errcode = '22023'; end if;
  if p_path is null or split_part(p_path, '/', 1) <> auth.uid()::text or length(p_path) not between 10 and 300 then raise exception 'Invalid file' using errcode = '22023'; end if;
  insert into public.teacher_identity_documents (teacher_id, doc_type, file_path) values (auth.uid(), p_type, p_path)
  on conflict (teacher_id) do update set doc_type = excluded.doc_type, file_path = excluded.file_path, status = 'pending', feedback = '', reviewed_by = null, reviewed_at = null, created_at = clock_timestamp();
  return public.my_teacher_identity();
end $$;

create function public.remove_teacher_identity() returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return false; end if;
  delete from public.teacher_identity_documents where teacher_id = auth.uid();
  return true;
end $$;

-- What an administrator checks about one teacher: the identity document and the subjects allowed.
create function public.admin_teacher_checks(p_teacher uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.admin_is_authorized() then raise exception 'Not allowed' using errcode = '42501'; end if;
  return jsonb_build_object(
    'identity', (select jsonb_build_object('docType', d.doc_type, 'filePath', d.file_path, 'status', d.status, 'feedback', d.feedback, 'at', d.created_at)
      from public.teacher_identity_documents d where d.teacher_id = p_teacher),
    'categories', (select to_jsonb(t.allowed_categories) from public.teacher_profiles t where t.profile_id = p_teacher));
end $$;

create function public.admin_review_teacher_identity(p_teacher uuid, p_status text, p_feedback text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare note text := btrim(coalesce(p_feedback, ''));
begin
  if not public.admin_is_authorized() then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_status is null or p_status not in ('approved', 'rejected') then raise exception 'Unknown status' using errcode = '22023'; end if;
  if p_status = 'rejected' and char_length(note) < 3 then raise exception 'A reason is needed' using errcode = '22023'; end if;
  update public.teacher_identity_documents set status = p_status, feedback = left(note, 500), reviewed_by = auth.uid(), reviewed_at = clock_timestamp() where teacher_id = p_teacher;
  return found;
end $$;

-- Sets the subjects a teacher may open lessons in. An empty list gives every subject back.
create function public.admin_set_teacher_categories(p_teacher uuid, p_categories text[]) returns boolean
language plpgsql security definer set search_path = '' as $$
declare list text[] := (select array_agg(distinct btrim(one)) from unnest(coalesce(p_categories, '{}')) one where btrim(one) <> '' and length(one) <= 60);
begin
  if not public.admin_is_authorized() then raise exception 'Not allowed' using errcode = '42501'; end if;
  if coalesce(cardinality(list), 0) > 20 then raise exception 'Too many subjects' using errcode = '22023'; end if;
  update public.teacher_profiles set allowed_categories = case when coalesce(cardinality(list), 0) = 0 then null else list end where profile_id = p_teacher;
  return found;
end $$;

-- The subjects the teacher may choose from when opening a lesson; null when every subject is open to them.
create function public.my_lesson_categories() returns jsonb
language sql stable security definer set search_path = '' as $$
  select (select to_jsonb(t.allowed_categories) from public.teacher_profiles t where t.profile_id = auth.uid());
$$;

-- A lesson is opened, or moved to another subject, only within the subjects allowed.
create function public.guard_lesson_category() returns trigger
language plpgsql security definer set search_path = '' as $$
declare allowed text[];
begin
  if tg_op = 'UPDATE' and new.category is not distinct from old.category then return new; end if;
  select t.allowed_categories into allowed from public.teacher_profiles t where t.profile_id = new.teacher_id;
  if allowed is not null and not (new.category = any (allowed)) then raise exception 'This subject is not open to this teacher yet' using errcode = '22023'; end if;
  return new;
end $$;
create trigger teacher_lesson_category before insert or update on public.teacher_lessons for each row execute function public.guard_lesson_category();

revoke all on function public.my_teacher_identity(), public.submit_teacher_identity(text, text), public.remove_teacher_identity(), public.admin_teacher_checks(uuid),
  public.admin_review_teacher_identity(uuid, text, text), public.admin_set_teacher_categories(uuid, text[]), public.my_lesson_categories() from public, anon;
revoke all on function public.guard_lesson_category() from public, anon, authenticated;
grant execute on function public.my_teacher_identity(), public.submit_teacher_identity(text, text), public.remove_teacher_identity(), public.admin_teacher_checks(uuid),
  public.admin_review_teacher_identity(uuid, text, text), public.admin_set_teacher_categories(uuid, text[]), public.my_lesson_categories() to authenticated;
commit;
notify pgrst, 'reload schema';
