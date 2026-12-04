begin;
-- 0061's starter-model branch (p_instance is null) validated only the model, so any student
-- could wear the paid bookbag/satchel by calling equip_student_avatar(null, look) or the
-- legacy save_student_avatar(look). Each part must now be owned (avatar_inventory) or equal
-- to the student's own server-confirmed starter appearance (the default starter carries a
-- bookbag that was never written to inventory, so it must keep working).
create or replace function public.equip_student_avatar(p_instance uuid,p_look jsonb) returns timestamptz
language plpgsql security definer set search_path='' as $$
declare
  student uuid := auth.uid();
  instance public.avatar_instances;
  base jsonb;
  starter jsonb;
  revision timestamptz;
begin
  perform public.initialize_student_wardrobe(student);
  if not public.valid_avatar_look(p_look) then raise exception 'Invalid outfit' using errcode='22023'; end if;
  if p_instance is null then
    if p_look->>'model' not in ('hana','ken','miso','bomi') then raise exception 'Owned avatar required' using errcode='42501'; end if;
    select starter_appearance into starter from public.account_preferences where user_id=student for update;
    if starter is null then starter:='{}'::jsonb; end if;
    if exists(
      select 1 from jsonb_each_text(p_look) p where p.key<>'model'
      and p.value is distinct from starter->>p.key
      and not exists(select 1 from public.avatar_inventory it where it.student_id=student and it.slot=p.key and it.value=p.value)
    ) then raise exception 'Outfit contains an unowned part' using errcode='42501'; end if;
    -- Parts that came with the student's starter stay owned after they change outfits.
    insert into public.avatar_inventory(student_id,slot,value,source)
      select student,part.key,part.value,'starter' from jsonb_each_text(starter) part where part.key<>'model'
        and exists(select 1 from public.avatar_parts c where c.slot=part.key and c.value=part.value)
      on conflict do nothing;
  else
    select * into instance from public.avatar_instances where id=p_instance for update;
    if not found or instance.owner_id<>student or instance.listed then
      raise exception 'Avatar is unavailable' using errcode='42501';
    end if;
    select base_look into strict base from public.avatar_product_versions where id=instance.product_version_id;
    if p_look->>'model'<>base->>'model' or exists(
      select 1 from jsonb_each_text(p_look) p where p.value<>base->>p.key
      and not exists(select 1 from public.avatar_inventory it where it.student_id=student and it.slot=p.key and it.value=p.value)
    ) then raise exception 'Outfit contains an unowned part' using errcode='42501'; end if;
    update public.avatar_instances set saved_look=p_look where id=p_instance;
  end if;
  update public.account_preferences set equipped_avatar_id=p_instance,campus_appearance=p_look,
    starter_appearance=case when p_instance is null then p_look else starter_appearance end,
    avatar_updated_at=greatest(clock_timestamp(), avatar_updated_at+interval '1 microsecond'),updated_at=now()
    where user_id=student returning avatar_updated_at into strict revision;
  return revision;
end $$;
-- Backfill: every part already in a student's confirmed starter appearance becomes owned.
insert into public.avatar_inventory(student_id,slot,value,source)
  select pref.user_id,look.key,look.value,'starter'
  from public.account_preferences pref cross join lateral jsonb_each_text(pref.starter_appearance) look
  where pref.wardrobe_initialized_at is not null and jsonb_typeof(pref.starter_appearance)='object' and look.key<>'model'
    and exists(select 1 from public.avatar_parts c where c.slot=look.key and c.value=look.value)
  on conflict do nothing;
revoke all on function public.equip_student_avatar(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.equip_student_avatar(uuid,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
