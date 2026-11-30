begin;

create function public.avatar_product_json(p public.avatar_product_versions) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('id',p.product_id,'versionId',p.id,'name',p.name,'version',p.version,
    'price',p.price,'baseLook',p.base_look,'included',p.included,'assets',p.assets)
$$;
revoke all on function public.avatar_product_json(public.avatar_product_versions) from public,anon,authenticated;

-- A row contains personal overrides only while the owner is using a custom outfit.
-- This also covers existing deployments whose equip function writes the base JSON.
create function public.normalize_avatar_outfit() returns trigger language plpgsql set search_path='' as $$
begin
  if new.saved_look is not null and exists(select 1 from public.avatar_product_versions v
    where v.id=new.product_version_id and v.base_look=new.saved_look) then
    new.saved_look := null;
  end if;
  return new;
end $$;
revoke all on function public.normalize_avatar_outfit() from public,anon,authenticated;
create trigger avatar_normalize_outfit before insert or update of saved_look,product_version_id
  on public.avatar_instances for each row execute function public.normalize_avatar_outfit();
update public.avatar_instances i set saved_look=null from public.avatar_product_versions v
  where v.id=i.product_version_id and i.saved_look=v.base_look;

create or replace function public.student_wardrobe() returns jsonb language plpgsql security definer set search_path='' as $$
declare
  student uuid := auth.uid();
  result jsonb;
begin
  perform public.initialize_student_wardrobe(student);
  with featured as (
    select v.* from public.avatar_product_versions v where product_id='ken-picnic' order by version desc limit 1
  ), visible_ids as (
    select id from featured
    union select product_version_id from public.avatar_instances where owner_id=student
    union select product_version_id from public.avatar_listings where status='active'
  ), versions as (
    select jsonb_object_agg(v.id,public.avatar_product_json(v)) as products
    from visible_ids join public.avatar_product_versions v using(id)
  )
  select jsonb_build_object(
    'equippedId',pref.equipped_avatar_id,'look',pref.campus_appearance,
    'starterLook',pref.starter_appearance,'updatedAt',pref.avatar_updated_at,'balance',wallet.balance,
    'instances',coalesce((select jsonb_agg(jsonb_build_object(
      'id',i.id,'productVersionId',i.product_version_id,'issuedAt',i.issued_at,
      'look',coalesce(i.saved_look,v.base_look),'tradable',i.tradable,'listed',i.listed) order by i.issued_at,i.id)
      from public.avatar_instances i join public.avatar_product_versions v on v.id=i.product_version_id
      where i.owner_id=student),'[]'::jsonb),
    'items',coalesce((select jsonb_agg(jsonb_build_object('slot',slot,'value',value) order by slot,value)
      from public.avatar_inventory where student_id=student),'[]'::jsonb),
    'product',versions.products->featured.id,'versions',versions.products)
    into strict result from public.account_preferences pref join public.campus_wallets wallet on wallet.student_id=pref.user_id
    cross join featured cross join versions where pref.user_id=student;
  return result;
end $$;
notify pgrst,'reload schema';
commit;
