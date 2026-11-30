begin;

-- Trade RPCs lock their request before the instance and equipment rows.
-- Drain in-flight purchases/listings before snapshotting their release.
lock table public.avatar_trade_requests in share row exclusive mode;
lock table public.avatar_instances in exclusive mode;

insert into public.avatar_parts(slot,value,starter_item)
  values ('model','ken-picnic-v2',false) on conflict do nothing;

insert into public.avatar_product_versions(id,product_id,version,name,price,base_look,included,assets)
select 'ken-picnic-v2',product_id,2,name,price,
  jsonb_set(base_look,'{model}','"ken-picnic-v2"'),included,
  '{"model":"/campus/avatars/ken-picnic/v2/model.r2.json","texture":"/campus/avatars/ken-picnic/v2/materials.json","animation":"/campus/avatars/ken-picnic/v2/greeting.json","thumbnail":"/campus/avatars/ken-picnic/v2/portrait.webp","renderer":"/campus/avatars/ken-picnic/v2/renderer.r2.mjs","integrity":"/campus/avatars/ken-picnic/v2/integrity.r2.json"}'::jsonb
from public.avatar_product_versions where id='ken-picnic-v1'
on conflict (id) do nothing;

-- A receipt describes the release agreed at purchase even after an art update
-- or a subsequent resale. Wallets, ledger entries and receipt IDs stay intact.
alter table public.avatar_receipts add column if not exists product_version_id text
  references public.avatar_product_versions;
update public.avatar_receipts r
set product_version_id=coalesce(
  (select l.product_version_id from public.avatar_listings l where l.id=r.listing_id),
  i.product_version_id)
from public.avatar_instances i where i.id=r.instance_id and r.product_version_id is null;

create or replace function public.snapshot_avatar_receipt_version() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.instance_id is not null then
    select product_version_id into strict new.product_version_id
      from public.avatar_instances where id=new.instance_id;
  end if;
  return new;
end $$;
revoke all on function public.snapshot_avatar_receipt_version() from public,anon,authenticated;
create or replace trigger avatar_receipt_version before insert on public.avatar_receipts
  for each row execute function public.snapshot_avatar_receipt_version();

update public.avatar_instances set product_version_id='ken-picnic-v2',
  saved_look=jsonb_set(saved_look,'{model}','"ken-picnic-v2"')
where product_version_id='ken-picnic-v1';

update public.account_preferences p set campus_appearance=coalesce(i.saved_look,v.base_look),
  avatar_updated_at=greatest(clock_timestamp(),p.avatar_updated_at+interval '1 microsecond')
from public.avatar_instances i join public.avatar_product_versions v on v.id=i.product_version_id
where p.equipped_avatar_id=i.id and p.user_id=i.owner_id and i.product_version_id='ken-picnic-v2'
  and p.campus_appearance->>'model'='ken-picnic-v1';

-- Only a freshly viewed v2 offer may be bought. Preserve the original seller,
-- price, priority and escrowed instance; close the already-advertised v1 URL.
with replaced as (
  update public.avatar_listings set status='cancelled',closed_at=clock_timestamp()
  where product_version_id='ken-picnic-v1' and status='active'
  returning instance_id,seller_id,price,created_at
)
insert into public.avatar_listings(instance_id,product_version_id,seller_id,price,created_at)
select instance_id,'ken-picnic-v2',seller_id,price,created_at from replaced;

-- AFTER INSERT fires only for a new idempotency key. Replaying a completed
-- official purchase from the v1 storefront still returns its original receipt.
create or replace function public.reject_retired_picnic_offer() returns trigger
language plpgsql set search_path='' as $$
begin
  raise exception '상품이 업데이트되었습니다. 상점을 새로고침하고 다시 선택해주세요.' using errcode='22023';
end $$;
revoke all on function public.reject_retired_picnic_offer() from public,anon,authenticated;
create or replace trigger avatar_reject_retired_offer after insert on public.avatar_trade_requests
  for each row when (new.action='official' and new.target='ken-picnic-v1')
  execute function public.reject_retired_picnic_offer();

create or replace function public.avatar_market() returns jsonb language plpgsql security definer set search_path='' as $$
declare
  student uuid := auth.uid();
  market jsonb;
begin
  perform public.initialize_student_wardrobe(student);
  select jsonb_build_object(
    'bagPrice',(select price from public.avatar_shop_items where slot='accessory' and value='bookbag'),
    'listings',coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'instanceId',l.instance_id,
      'productVersionId',l.product_version_id,'price',l.price,'sellerId',l.seller_id,'sellerName',p.name)
      order by l.created_at desc,l.id) from public.avatar_listings l join public.profiles p on p.id=l.seller_id
      where l.status='active'),'[]'::jsonb),
    'receipts',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'kind',r.kind,'price',r.price,
      'instanceId',r.instance_id,'productVersionId',r.product_version_id,'version',v.version,
      'createdAt',r.created_at,'buyerId',r.buyer_id,'sellerId',r.seller_id)
      order by r.created_at desc,r.id) from public.avatar_receipts r
      left join public.avatar_product_versions v on v.id=r.product_version_id
      where r.buyer_id=student or r.seller_id=student),'[]'::jsonb)
  ) into market;
  return market;
end $$;

notify pgrst,'reload schema';
commit;
