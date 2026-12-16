-- A student's own photo for the snapshot at their room's door. Each student writes only under their own folder; the
-- pictures are public, as the snapshot is shown to whoever visits the room.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('student-photos', 'student-photos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
drop policy if exists student_photos_select_own on storage.objects;
create policy student_photos_select_own on storage.objects for select to authenticated
  using (bucket_id = 'student-photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists student_photos_insert_own on storage.objects;
create policy student_photos_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'student-photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists student_photos_delete_own on storage.objects;
create policy student_photos_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'student-photos' and (storage.foldername(name))[1] = auth.uid()::text);
