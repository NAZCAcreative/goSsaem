begin;
-- The site's settings could not be saved from the admin screens: requests that come through the API run with the
-- "safeupdate" guard, which refuses an UPDATE that has no WHERE, also inside a function. Every function that writes
-- the one row of platform_settings now names that row (its key, id, is the boolean true).
do $$
declare fn record; body text;
begin
  for fn in select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.prokind = 'f' and p.prosrc ~ 'update public\.platform_settings set [^;]*updated_by = auth\.uid\(\);' loop
    body := regexp_replace(pg_get_functiondef(fn.oid), '(update public\.platform_settings set [^;]*updated_by = auth\.uid\(\));', '\1 where id;', 'g');
    execute body;
  end loop;
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.prosrc ~ 'update public\.platform_settings set [^;]*;' and p.prosrc !~ 'update public\.platform_settings set [^;]* where id;') then
    raise exception 'A settings function still updates without naming the row';
  end if;
end $$;
notify pgrst, 'reload schema';
commit;
