-- A lesson's cover picture is a file, not text in the lesson's row. Pictures typed into the row as data (up to
-- megabytes each) made every list of lessons megabytes long and slow for everyone at once. Each teacher writes only
-- under their own folder; the pictures are public, as the lessons are.
begin;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lesson-covers', 'lesson-covers', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
drop policy if exists lesson_covers_select_own on storage.objects;
create policy lesson_covers_select_own on storage.objects for select to authenticated
  using (bucket_id = 'lesson-covers' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists lesson_covers_insert_own on storage.objects;
create policy lesson_covers_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'lesson-covers' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists lesson_covers_delete_own on storage.objects;
create policy lesson_covers_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'lesson-covers' and (storage.foldername(name))[1] = auth.uid()::text);
-- From now on the row holds an address only. Rows written before are moved to files and the rule is then checked for all.
alter table public.teacher_lessons drop constraint if exists teacher_lessons_image_is_address;
alter table public.teacher_lessons add constraint teacher_lessons_image_is_address check (image_url is null or length(image_url) <= 2048) not valid;
commit;
