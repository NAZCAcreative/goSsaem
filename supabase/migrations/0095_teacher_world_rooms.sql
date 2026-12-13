-- Teachers see each other walk around GoSsaem World. Each room is a private realtime topic
-- (teacher-room-<place>): only an active teacher may listen to it or send on it. Nothing is stored.
-- A database without Supabase Realtime (the test database) has no such table and skips this.
begin;
do $$ begin
  if to_regclass('realtime.messages') is null then return; end if;
  execute $sql$create policy "Teachers hear the teachers' world rooms" on realtime.messages for select to authenticated
    using (realtime.topic() like 'teacher-room-%' and realtime.messages.extension in ('broadcast','presence') and public.staffroom_member())$sql$;
  execute $sql$create policy "Teachers send in the teachers' world rooms" on realtime.messages for insert to authenticated
    with check (realtime.topic() like 'teacher-room-%' and realtime.messages.extension in ('broadcast','presence') and public.staffroom_member())$sql$;
end $$;
commit;
