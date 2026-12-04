begin;
-- The student's own character, built from parts in the browser (src/lib/campus/character-look.ts).
-- It sits beside the earlier wardrobe appearance; the app checks every part name before saving and
-- again after reading, so the database only guards who may write and how large the value can be.
alter table public.account_preferences add column if not exists character_look jsonb;

create or replace function public.save_character_look(p_look jsonb) returns timestamptz
language plpgsql security definer set search_path='' as $$
declare
  student uuid := auth.uid();
  revision timestamptz := now();
begin
  if student is null or not exists(select 1 from public.profiles where id=student and role::text='student') then
    raise exception 'Students only' using errcode='42501';
  end if;
  if p_look is null or jsonb_typeof(p_look)<>'object' or length(p_look::text)>1200 or (p_look->>'v') is distinct from '1' then
    raise exception 'Invalid character' using errcode='22023';
  end if;
  insert into public.account_preferences(user_id,character_look) values(student,p_look)
    on conflict(user_id) do update set character_look=excluded.character_look,updated_at=revision;
  return revision;
end $$;
revoke all on function public.save_character_look(jsonb) from public,anon;
grant execute on function public.save_character_look(jsonb) to authenticated;
commit;
