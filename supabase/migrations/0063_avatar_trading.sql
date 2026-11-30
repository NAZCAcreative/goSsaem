begin;

create table public.avatar_listings (
  id uuid primary key default gen_random_uuid(),
  instance_id uuid not null references public.avatar_instances,
  product_version_id text not null references public.avatar_product_versions,
  seller_id uuid not null references public.profiles,
  buyer_id uuid references public.profiles,
  price integer not null check (price > 0),
  status text not null default 'active' check(status in ('active','cancelled','sold')),
  created_at timestamptz not null default clock_timestamp(),
  closed_at timestamptz,
  check ((status='active')=(closed_at is null)),
  check ((status='sold')=(buyer_id is not null)),
  check (seller_id<>buyer_id)
);
create unique index avatar_one_active_listing on public.avatar_listings(instance_id) where status='active';
create index avatar_live_market on public.avatar_listings(created_at desc) where status='active';
create table public.avatar_receipts (
  id uuid primary key default gen_random_uuid(),
  kind text not null check(kind in ('official','bag','resale')),
  buyer_id uuid not null references public.profiles,
  seller_id uuid references public.profiles,
  instance_id uuid references public.avatar_instances,
  listing_id uuid unique references public.avatar_listings,
  price integer not null check(price>0),
  created_at timestamptz not null default clock_timestamp(),
  check ((kind='resale')=(seller_id is not null)),
  check ((kind='resale')=(listing_id is not null)),
  check ((kind='bag')=(instance_id is null)),
  check (seller_id<>buyer_id)
);
create index avatar_receipts_buyer on public.avatar_receipts(buyer_id,created_at desc);
create index avatar_receipts_seller on public.avatar_receipts(seller_id,created_at desc);
create table public.avatar_trade_requests (
  student_id uuid not null references public.profiles,
  request_id uuid not null, action text not null, target text not null,
  price integer, result jsonb,
  primary key(student_id,request_id)
);
create table public.avatar_shop_items (
  slot text not null, value text not null, price integer not null check(price>0),
  primary key(slot,value), foreign key(slot,value) references public.avatar_parts
);
insert into public.avatar_shop_items values('accessory','bookbag',90);
alter table public.avatar_listings enable row level security;
alter table public.avatar_receipts enable row level security;
alter table public.avatar_trade_requests enable row level security;
alter table public.avatar_shop_items enable row level security;
revoke all on public.avatar_listings,public.avatar_receipts,public.avatar_trade_requests,public.avatar_shop_items
  from public,anon,authenticated;

create function public.avatar_market() returns jsonb language plpgsql security definer set search_path='' as $$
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
      'instanceId',r.instance_id,'createdAt',r.created_at,'buyerId',r.buyer_id,'sellerId',r.seller_id)
      order by r.created_at desc,r.id) from public.avatar_receipts r
      where r.buyer_id=student or r.seller_id=student),'[]'::jsonb)
  ) into market;
  return market;
end $$;

-- Caller has locked wallet rows in student_id order. Both the mutation and its
-- ledger entry run inside the enclosing trade transaction.
create function public.post_avatar_coins(p_student uuid,p_operation uuid,p_delta bigint,p_reason text)
returns void language plpgsql set search_path='' as $$
declare amount bigint;
begin
  update public.campus_wallets set balance=balance+p_delta
    where student_id=p_student and balance+p_delta>=0 returning balance into amount;
  if not found then raise exception '코인이 부족합니다.' using errcode='P0001'; end if;
  insert into public.campus_coin_ledger(operation_id,student_id,delta,balance_after,reason)
    values(p_operation,p_student,p_delta,amount,p_reason);
end $$;

create function public.avatar_trade(p_action text,p_target text,p_request uuid,p_price integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  student uuid := auth.uid();
  previous public.avatar_trade_requests;
  product public.avatar_product_versions;
  item public.avatar_instances;
  listing public.avatar_listings;
  instance_key uuid;
  listing_key uuid;
  receipt_key uuid;
  price integer;
  trade_result jsonb;
begin
  perform public.initialize_student_wardrobe(student);
  if p_request is null or p_action is null or p_action not in ('official','bag','list','cancel','buy')
    or p_target is null or length(p_target) not between 1 and 64
    or (p_action='list' and (p_price is null or p_price<1)) or (p_action<>'list' and p_price is not null) then
    raise exception '거래 요청을 확인해 주세요.' using errcode='22023';
  end if;
  insert into public.avatar_trade_requests(student_id,request_id,action,target,price)
    values(student,p_request,p_action,p_target,p_price) on conflict do nothing;
  if not found then
    select * into strict previous from public.avatar_trade_requests where student_id=student and request_id=p_request;
    if (previous.action,previous.target,previous.price) is distinct from (p_action,p_target,p_price) then
      raise exception '이미 다른 거래에 사용한 요청입니다.' using errcode='22023';
    end if;
    return previous.result;
  end if;

  if p_action in ('official','bag') then
    perform 1 from public.campus_wallets where student_id=student for update;
    receipt_key := gen_random_uuid();
    if p_action='official' then
      select * into product from public.avatar_product_versions where id=p_target;
      if not found then raise exception '상품을 찾을 수 없어요.' using errcode='22023'; end if;
      price := product.price;
      perform public.post_avatar_coins(student,receipt_key,-price,'official');
      insert into public.avatar_instances(product_version_id,owner_id) values(product.id,student) returning id into instance_key;
      perform public.equip_student_avatar(instance_key,product.base_look);
    else
      select s.price into price from public.avatar_shop_items s where s.slot='accessory' and s.value=p_target;
      if not found then raise exception '구성품을 찾을 수 없어요.' using errcode='22023'; end if;
      insert into public.avatar_inventory(student_id,slot,value,source) values(student,'accessory',p_target,'purchase')
        on conflict do nothing;
      if not found then raise exception '이미 소유한 가방이에요.' using errcode='P0001'; end if;
      perform public.post_avatar_coins(student,receipt_key,-price,'bag');
    end if;
    insert into public.avatar_receipts(id,kind,buyer_id,instance_id,price)
      values(receipt_key,p_action,student,instance_key,price);
  elsif p_action='list' then
    select * into item from public.avatar_instances where id=p_target::uuid for update;
    if not found or item.owner_id<>student or not item.tradable or item.listed then
      raise exception '판매 등록할 수 없는 아바타예요.' using errcode='42501';
    end if;
    instance_key := item.id;
    update public.avatar_instances set listed=true where id=item.id;
    insert into public.avatar_listings(instance_id,product_version_id,seller_id,price)
      values(item.id,item.product_version_id,student,p_price) returning id into listing_key;
    update public.account_preferences set equipped_avatar_id=null,campus_appearance=starter_appearance,
      avatar_updated_at=greatest(clock_timestamp(),avatar_updated_at+interval '1 microsecond'),updated_at=now()
      where user_id=student and equipped_avatar_id=item.id;
  else
    -- Buy and cancel contend for the same active row before touching an instance or a wallet.
    select * into listing from public.avatar_listings where id=p_target::uuid for update;
    if not found or listing.status<>'active' then
      raise exception '거래가 종료된 매물이에요.' using errcode='P0001';
    end if;
    listing_key := listing.id;
    instance_key := listing.instance_id;
    select * into strict item from public.avatar_instances where id=instance_key for update;
    if not item.listed or item.owner_id<>listing.seller_id or item.product_version_id<>listing.product_version_id then
      raise exception '매물의 소유 상태를 확인해 주세요.' using errcode='P0001';
    end if;
    if p_action='cancel' then
      if listing.seller_id<>student then raise exception '내 매물만 취소할 수 있어요.' using errcode='42501'; end if;
      update public.avatar_listings set status='cancelled',closed_at=clock_timestamp() where id=listing_key;
      update public.avatar_instances set listed=false where id=instance_key;
    else
      if listing.seller_id=student then raise exception '내 매물은 구매할 수 없어요.' using errcode='42501'; end if;
      receipt_key := gen_random_uuid();
      perform 1 from public.campus_wallets where student_id in (student,listing.seller_id) order by student_id for update;
      perform public.post_avatar_coins(student,receipt_key,-listing.price,'resale_purchase');
      perform public.post_avatar_coins(listing.seller_id,receipt_key,listing.price,'resale_sale');
      update public.avatar_instances set owner_id=student,saved_look=null,listed=false where id=instance_key;
      select * into strict product from public.avatar_product_versions where id=item.product_version_id;
      perform public.equip_student_avatar(instance_key,product.base_look);
      update public.avatar_listings set status='sold',buyer_id=student,closed_at=clock_timestamp() where id=listing_key;
      insert into public.avatar_receipts(id,kind,buyer_id,seller_id,instance_id,listing_id,price)
        values(receipt_key,'resale',student,listing.seller_id,instance_key,listing_key,listing.price);
    end if;
  end if;
  trade_result := jsonb_build_object('receiptId',receipt_key,'listingId',listing_key,'instanceId',instance_key);
  update public.avatar_trade_requests r set result=trade_result where r.student_id=student and r.request_id=p_request;
  return trade_result;
end $$;
revoke all on function public.post_avatar_coins(uuid,uuid,bigint,text),public.avatar_market(),public.avatar_trade(text,text,uuid,integer)
  from public,anon,authenticated;
grant execute on function public.avatar_market(),public.avatar_trade(text,text,uuid,integer) to authenticated;
notify pgrst,'reload schema';
commit;
