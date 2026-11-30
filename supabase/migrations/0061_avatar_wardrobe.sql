begin;

create table public.avatar_product_versions (
  id text primary key,
  product_id text not null,
  version integer not null check (version > 0),
  name text not null,
  price integer not null check (price > 0),
  base_look jsonb not null,
  included jsonb not null,
  assets jsonb not null,
  unique (product_id, version)
);
with product(base_look) as (values
  ('{"model":"ken-picnic-v1","skin":"peach","face":"bright","hair":"curtains","hairColor":"original","top":"daisy","bottom":"skirt","shoes":"loafers","hat":"beret","accessory":"satchel"}'::jsonb)
)
insert into public.avatar_product_versions
select 'ken-picnic-v1','ken-picnic',1,'켄 · 봄날의 소풍',120,base_look,
  (select jsonb_agg(jsonb_build_object('slot',key,'value',value) order by key)
     from jsonb_each_text(base_look) where key in ('hair','hat','top','bottom','shoes','accessory')),
  '{"model":"/campus/avatars/ken-picnic/v1/model.json","texture":"/campus/avatars/ken-picnic/v1/materials.json","animation":"/campus/avatars/ken-picnic/v1/greeting.json","thumbnail":"/campus/avatars/ken-picnic/v1/portrait.webp"}'::jsonb
from product;
create function public.freeze_avatar_product() returns trigger language plpgsql set search_path='' as $$
begin
  raise exception 'Publish a new avatar product version' using errcode='55000';
end $$;
create trigger avatar_product_immutable before update or delete on public.avatar_product_versions
for each row execute function public.freeze_avatar_product();

create table public.avatar_instances (
  id uuid primary key default gen_random_uuid(),
  product_version_id text not null references public.avatar_product_versions,
  owner_id uuid not null references public.profiles,
  issued_at timestamptz not null default clock_timestamp(),
  tradable boolean not null default true,
  listed boolean not null default false,
  -- Null means the product's exact included appearance. Clear this on transfer.
  saved_look jsonb
);
create index avatar_instances_owner on public.avatar_instances(owner_id,issued_at);

create table public.avatar_parts (
  slot text not null, value text not null, starter_item boolean not null, primary key(slot,value)
);
insert into public.avatar_parts(slot,value,starter_item)
select slot, value, slot <> 'model' and not (slot='accessory' and value in ('bookbag','satchel'))
from (values
  ('model',array['hana','ken','miso','bomi','ken-picnic-v1']),
  ('skin',array['peach','honey','umber','mocha']),
  ('face',array['bright','merry','curious','dreamy']),
  ('hair',array['curtains','signature','tied','curls','braids']),
  ('hairColor',array['original','chestnut','auburn','ink','rose','lavender']),
  ('top',array['varsity','spring','mint','jacket','sailor','daisy']),
  ('bottom',array['cocoa','skirt','shorts','denim']),
  ('shoes',array['loafers','sneakers','boots']),
  ('hat',array['none','olive','beret','bear','bunny']),
  ('accessory',array['none','bookbag','glasses','blossom','satchel','scarf'])
) choices(slot,parts) cross join lateral unnest(parts) value;
create table public.avatar_inventory (
  student_id uuid not null references public.profiles on delete cascade,
  slot text not null check(slot <> 'model'),
  value text not null,
  source text not null,
  acquired_at timestamptz not null default clock_timestamp(),
  primary key(student_id,slot,value),
  foreign key(slot,value) references public.avatar_parts
);
alter table public.account_preferences
  add column equipped_avatar_id uuid references public.avatar_instances,
  add column starter_appearance jsonb,
  add column wardrobe_initialized_at timestamptz;
create unique index avatar_equipped_once on public.account_preferences(equipped_avatar_id) where equipped_avatar_id is not null;

create table public.campus_wallets (
  student_id uuid primary key references public.profiles,
  balance bigint not null check(balance >= 0)
);
create table public.campus_coin_ledger (
  id bigint generated always as identity primary key,
  operation_id uuid not null,
  student_id uuid not null references public.campus_wallets,
  delta bigint not null check(delta <> 0),
  balance_after bigint not null check(balance_after >= 0),
  reason text not null,
  created_at timestamptz not null default clock_timestamp(),
  unique(operation_id,student_id)
);
alter table public.avatar_product_versions enable row level security;
alter table public.avatar_instances enable row level security;
alter table public.avatar_parts enable row level security;
alter table public.avatar_inventory enable row level security;
alter table public.campus_wallets enable row level security;
alter table public.campus_coin_ledger enable row level security;
revoke all on public.avatar_product_versions,public.avatar_instances,public.avatar_parts,
  public.avatar_inventory,public.campus_wallets,public.campus_coin_ledger from public,anon,authenticated;

create function public.valid_avatar_look(p_look jsonb) returns boolean language sql stable set search_path='' as $$
  select case when jsonb_typeof(p_look) <> 'object' or p_look is null then false else
    p_look ?& array['model','skin','face','hair','hairColor','top','bottom','shoes','hat','accessory']
    and not exists(select 1 from jsonb_each_text(p_look) p
      where not exists(select 1 from public.avatar_parts c where c.slot=p.key and c.value=p.value))
  end
$$;

-- The only migration input is the student's previously server-confirmed appearance.
-- The wardrobe marker and row lock cover repeated calls and concurrent first sign-ins.
create function public.initialize_student_wardrobe(p_student uuid) returns void
language plpgsql security definer set search_path='' as $$
declare
  pref public.account_preferences;
  legacy jsonb;
  starter jsonb := '{"model":"ken","skin":"peach","face":"bright","hair":"curtains","hairColor":"original","top":"varsity","bottom":"cocoa","shoes":"loafers","hat":"olive","accessory":"bookbag"}'::jsonb;
begin
  if not exists(select 1 from public.profiles where id=p_student and role='student' and not oauth_role_pending) then
    raise exception 'Student profile required' using errcode='42501';
  end if;
  if exists(select 1 from public.account_preferences where user_id=p_student and wardrobe_initialized_at is not null) then return; end if;
  insert into public.account_preferences(user_id) values (p_student) on conflict do nothing;
  select * into strict pref from public.account_preferences where user_id=p_student for update;
  if pref.wardrobe_initialized_at is not null then return; end if;
  legacy := pref.campus_appearance;
  if legacy->>'version'='2' then legacy := legacy->'look'; end if;
  legacy := jsonb_build_object('face','bright','hat',case when legacy->>'model'='hana' then 'beret' else 'none' end) || legacy;
  if public.valid_avatar_look(legacy) and legacy->>'model' in ('hana','ken','miso','bomi') then
    starter := legacy;
    insert into public.avatar_inventory(student_id,slot,value,source)
      select p_student,key,value,'legacy' from jsonb_each_text(legacy) where key<>'model' on conflict do nothing;
  end if;
  insert into public.avatar_inventory(student_id,slot,value,source)
    select p_student,slot,value,'starter' from public.avatar_parts where starter_item on conflict do nothing;
  insert into public.campus_wallets(student_id,balance) values(p_student,250) on conflict do nothing;
  if found then
    insert into public.campus_coin_ledger(operation_id,student_id,delta,balance_after,reason)
      values(gen_random_uuid(),p_student,250,250,'welcome');
  end if;
  update public.account_preferences set starter_appearance=starter,campus_appearance=starter,
    avatar_updated_at=coalesce(avatar_updated_at, clock_timestamp()),wardrobe_initialized_at=clock_timestamp() where user_id=p_student;
end $$;

create function public.student_wardrobe() returns jsonb language plpgsql security definer set search_path='' as $$
declare
  student uuid := auth.uid();
  result jsonb;
begin
  perform public.initialize_student_wardrobe(student);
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
    'product',jsonb_build_object('id',product.product_id,'versionId',product.id,'name',product.name,
      'version',product.version,'price',product.price,'baseLook',product.base_look,'included',product.included,'assets',product.assets))
    into strict result from public.account_preferences pref join public.campus_wallets wallet on wallet.student_id=pref.user_id
    cross join public.avatar_product_versions product where pref.user_id=student and product.id='ken-picnic-v1';
  return result;
end $$;

create function public.equip_student_avatar(p_instance uuid,p_look jsonb) returns timestamptz
language plpgsql security definer set search_path='' as $$
declare
  student uuid := auth.uid();
  instance public.avatar_instances;
  base jsonb;
  revision timestamptz;
begin
  perform public.initialize_student_wardrobe(student);
  if not public.valid_avatar_look(p_look) then raise exception 'Invalid outfit' using errcode='22023'; end if;
  if p_instance is null then
    if p_look->>'model' not in ('hana','ken','miso','bomi') then raise exception 'Owned avatar required' using errcode='42501'; end if;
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

-- Old clients can still save their four starter models. A paid model always needs an instance ID.
create or replace function public.save_student_avatar(p_look jsonb) returns timestamptz
language sql security definer set search_path='' as $$
  select public.equip_student_avatar(null,p_look)
$$;
revoke all on function public.freeze_avatar_product(),public.valid_avatar_look(jsonb),
  public.initialize_student_wardrobe(uuid),public.student_wardrobe(),public.equip_student_avatar(uuid,jsonb)
  from public,anon,authenticated;
grant execute on function public.student_wardrobe(),public.equip_student_avatar(uuid,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
