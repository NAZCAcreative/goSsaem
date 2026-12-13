begin;
create or replace function public.save_character_look(p_look jsonb) returns timestamptz
language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid := auth.uid();
  actor_role text;
  teacher_outfits text[] := array['teacherBlazer','teacherCardigan','teacherApron','teacherTrack',
    'teacherSeodang','teacherInk','teacherStars','teacherTea','teacherPansori',
    'teacherNoble','teacherSaint','teacherAngel','teacherMoon','teacherGrove',
    'teacherGreyMaster','teacherBlueScholar','teacherBrushTutor',
    'teacherPracticum','teacherBookworm','teacherIntellectual'];
  revision timestamptz := now();
begin
  select role::text into actor_role from public.profiles where id=owner_id;
  if actor_role is null or actor_role not in ('student','teacher') then
    raise exception 'Account required' using errcode='42501';
  end if;
  if p_look is null or jsonb_typeof(p_look)<>'object' or length(p_look::text)>1200 or (p_look->>'v') is distinct from '1' then
    raise exception 'Invalid character' using errcode='22023';
  end if;
  if (actor_role='teacher') <> (coalesce(p_look->>'outfit','')=any(teacher_outfits)) then
    raise exception 'Outfit unavailable for this role' using errcode='42501';
  end if;
  if actor_role <> 'teacher' and p_look->>'hair' in ('teacherChignon','teacherPompadour','teacherStudioLob') then
    raise exception 'Hairstyle unavailable for this role' using errcode='42501';
  end if;
  if p_look ? 'effect' then
    if actor_role <> 'teacher' then
      raise exception 'Teacher effects require a teacher account' using errcode='42501';
    end if;
    if coalesce(p_look->>'effect','') not in ('starlight','blossoms','fireflies') then
      raise exception 'Invalid teacher effect' using errcode='22023';
    end if;
  end if;
  insert into public.account_preferences(user_id,character_look) values(owner_id,p_look)
    on conflict(user_id) do update set character_look=excluded.character_look,updated_at=revision;
  return revision;
end $$;
revoke all on function public.save_character_look(jsonb) from public,anon;
grant execute on function public.save_character_look(jsonb) to authenticated;
commit;
