begin;

-- Preserve price, issue dates, owners, inventory, escrow and receipt release snapshots.
lock table public.avatar_trade_requests in share row exclusive mode;
lock table public.avatar_instances in exclusive mode;
insert into public.avatar_parts(slot,value,starter_item)
  values ('model','ken-picnic-v3',false) on conflict do nothing;
insert into public.avatar_product_versions(id,product_id,version,name,price,base_look,included,assets)
select 'ken-picnic-v3',product_id,3,name,price,jsonb_set(base_look,'{model}','"ken-picnic-v3"'),included,
  '{"model":"/campus/avatars/ken-picnic/v3/ken.png","texture":"/campus/avatars/ken-picnic/v3/parts.png","animation":"/campus/avatars/ken-picnic/v3/animation.json","thumbnail":"/campus/avatars/ken-picnic/v3/reference.png","renderer":"/campus/avatars/ken-picnic/v3/renderer.mjs","integrity":"/campus/avatars/ken-picnic/v3/integrity.json"}'::jsonb
from public.avatar_product_versions where id='ken-picnic-v2'
on conflict(id) do nothing;
update public.avatar_instances set product_version_id='ken-picnic-v3',
  saved_look=jsonb_set(saved_look,'{model}','"ken-picnic-v3"') where product_version_id='ken-picnic-v2';
update public.account_preferences p set campus_appearance=coalesce(i.saved_look,v.base_look),
  avatar_updated_at=greatest(clock_timestamp(),p.avatar_updated_at+interval '1 microsecond')
from public.avatar_instances i join public.avatar_product_versions v on v.id=i.product_version_id
where p.equipped_avatar_id=i.id and p.user_id=i.owner_id and i.product_version_id='ken-picnic-v3'
  and p.campus_appearance->>'model'='ken-picnic-v2';
with replaced as (
  update public.avatar_listings set status='cancelled',closed_at=clock_timestamp()
    where product_version_id='ken-picnic-v2' and status='active'
    returning instance_id,seller_id,price,created_at
)
insert into public.avatar_listings(instance_id,product_version_id,seller_id,price,created_at)
  select instance_id,'ken-picnic-v3',seller_id,price,created_at from replaced;
create or replace trigger avatar_reject_retired_offer after insert on public.avatar_trade_requests
  for each row when (new.action='official' and new.target in ('ken-picnic-v1','ken-picnic-v2'))
  execute function public.reject_retired_picnic_offer();

alter table public.campus_plaza_members drop constraint campus_plaza_members_facing_check,
  add constraint campus_plaza_members_facing_check check(facing in
    ('front','left','back','right','front-left','front-right','back-left','back-right'));

-- Same authenticated room session and position checks as 0066; diagonal headings are valid on the wire.
create or replace function public.campus_plaza(p_client uuid,p_session uuid,p_action jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  student uuid := auth.uid();
  kind text := p_action->>'kind';
  student_name text;
  session_row public.campus_plaza_sessions%rowtype;
  message_row public.campus_plaza_messages%rowtype;
  token uuid;
  current_time_at timestamptz := clock_timestamp();
  cutoff timestamptz := current_time_at - interval '75 seconds';
  start_point point;
  pose jsonb; px numeric; py numeric; seq numeric;
  message_text text; request_nonce uuid;
  after_id bigint := 0;
begin
  select p.name into student_name from public.profiles p where p.id=student and p.role='student'
    and not coalesce((to_jsonb(p)->>'oauth_role_pending')::boolean,false);
  if not found then return '{"status":403}'; end if;
  if p_client is null or jsonb_typeof(p_action) is distinct from 'object' or octet_length(p_action::text)>4096 then
    return '{"status":400}';
  end if;
  if p_action ? 'expectedOwner' and (p_action->>'expectedOwner') is distinct from student::text then
    return '{"status":403}';
  end if;
  if kind='join' then
    if p_session is not null then return '{"status":400}'; end if;
    -- Serialize admissions so two workers cannot allocate the last place twice.
    perform pg_advisory_xact_lock(18687011,1);
    delete from public.campus_plaza_sessions where seen_at<=cutoff;
    delete from public.campus_plaza_members m where not exists
      (select 1 from public.campus_plaza_sessions s where s.student_id=m.student_id);
    delete from public.campus_plaza_messages where sent_at<=current_time_at-interval '24 hours';
    if not exists(select 1 from public.campus_plaza_members where student_id=student) then
      if (select count(*) from public.campus_plaza_members)>=20 then return '{"status":409,"kind":"full"}'; end if;
      perform public.initialize_student_wardrobe(student);
      select point(e.x,e.y) into start_point from (values
        (1,842,826),(2,600,833),(3,1020,866),(4,451,787),(5,743,920)) e(priority,x,y)
        where not exists(select 1 from public.campus_plaza_members m where (m.x-e.x)^2+(m.y-e.y)^2<=126^2)
        order by e.priority limit 1;
      start_point := coalesce(start_point,point(842,826));
      insert into public.campus_plaza_members(student_id,x,y) values(student,start_point[0],start_point[1]);
    end if;
    if (select count(*) from public.campus_plaza_sessions where student_id=student)>=8 and not exists
      (select 1 from public.campus_plaza_sessions where student_id=student and client_id=p_client) then
      return '{"status":429}';
    end if;
    insert into public.campus_plaza_sessions(student_id,client_id,seen_at) values(student,p_client,current_time_at)
      on conflict(student_id,client_id) do update set session_id=gen_random_uuid(),sequence=-1,seen_at=excluded.seen_at
      returning session_id into token;
    return public.campus_plaza_snapshot(token,cutoff,0);
  end if;
  if kind='leave' then
    perform pg_advisory_xact_lock(18687011,1);
    delete from public.campus_plaza_sessions where student_id=student and client_id=p_client and session_id=p_session;
    if found then
      delete from public.campus_plaza_members m where m.student_id=student and not exists
        (select 1 from public.campus_plaza_sessions s where s.student_id=student and s.seen_at>cutoff);
    end if;
    return '{"status":200}';
  end if;
  -- Preserve read-only polling between lease renewals. A concurrent replacement may
  -- complete alongside an old poll, but never authorizes an action from that old tab.
  if kind='snapshot' then
    if p_action ? 'after' then
      if coalesce(p_action->>'after','') !~ '^[0-9]{1,19}$' then return '{"status":400}'; end if;
      if (p_action->>'after')::numeric>9223372036854775807 then return '{"status":400}'; end if;
      after_id := (p_action->>'after')::bigint;
    end if;
    select * into session_row from public.campus_plaza_sessions where student_id=student and client_id=p_client
      and session_id=p_session and seen_at>cutoff;
    if not found then return '{"status":409}'; end if;
    if session_row.seen_at<=current_time_at-interval '12 seconds' then
      update public.campus_plaza_sessions set seen_at=current_time_at
        where student_id=student and client_id=p_client and session_id=p_session and seen_at<=current_time_at-interval '12 seconds';
    end if;
    return public.campus_plaza_snapshot(p_session,cutoff,after_id);
  end if;
  select * into session_row from public.campus_plaza_sessions where student_id=student and client_id=p_client
    and session_id=p_session and seen_at>cutoff for update;
  if not found then return '{"status":409}'; end if;
  case kind
    when 'heartbeat' then null;
    when 'pose' then
      pose := p_action->'pose';
      if jsonb_typeof(p_action->'sequence') is distinct from 'number' or jsonb_typeof(pose->'x') is distinct from 'number'
        or jsonb_typeof(pose->'y') is distinct from 'number' or coalesce(pose->>'facing','') not in ('front','left','back','right','front-left','front-right','back-left','back-right')
        or coalesce(pose->>'motion','') not in ('idle','walk','wave','bow','dance','sit') then return '{"status":400}'; end if;
      px:=(pose->>'x')::numeric; py:=(pose->>'y')::numeric; seq:=(p_action->>'sequence')::numeric;
      if px not between 0 and 1536 or py not between 0 and 1024 or seq not between 0 and 9007199254740991 or seq<>trunc(seq) then
        return '{"status":400}';
      end if;
      if not public.campus_plaza_walkable(px::double precision,py::double precision) then return '{"status":400}'; end if;
      if seq>session_row.sequence then
        update public.campus_plaza_sessions set sequence=seq::bigint,seen_at=current_time_at where student_id=student and client_id=p_client;
        update public.campus_plaza_members set x=px,y=py,facing=pose->>'facing',motion=pose->>'motion' where student_id=student;
      end if;
      return '{"status":200}';
    when 'message' then
      if jsonb_typeof(p_action->'text') is distinct from 'string' or coalesce(p_action->>'nonce','') !~*
        '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then return '{"status":400}'; end if;
      message_text:=btrim(regexp_replace(normalize(p_action->>'text', NFC),'[[:space:]]+',' ','g'));
      if char_length(message_text) not between 1 and 240 then return '{"status":400}'; end if;
      request_nonce := (p_action->>'nonce')::uuid;
      -- Keep nonce retries atomic across tabs and cap the stored room history.
      perform pg_advisory_xact_lock(18687011,2);
      select * into message_row from public.campus_plaza_messages where student_id=student and nonce=request_nonce;
      if not found then
        if (select count(*) from public.campus_plaza_messages where student_id=student and sent_at>current_time_at-interval '10 seconds')>=10
          then return '{"status":429}'; end if;
        insert into public.campus_plaza_messages(student_id,nonce,name,body) values(student,request_nonce,student_name,message_text) returning * into message_row;
        delete from public.campus_plaza_messages where id <=
          (select id from public.campus_plaza_messages order by id desc offset 512 limit 1)
          or sent_at<=current_time_at-interval '24 hours';
      end if;
    when 'equip' then
      begin
        perform public.equip_student_avatar((p_action->>'instanceId')::uuid,p_action->'look');
      exception when invalid_text_representation or invalid_parameter_value or insufficient_privilege or no_data_found then
        return '{"status":409}';
      end;
    else return '{"status":400}';
  end case;
  if session_row.seen_at<=current_time_at-interval '12 seconds' then
    update public.campus_plaza_sessions set seen_at=current_time_at where student_id=student and client_id=p_client;
  end if;
  if kind='message' then return jsonb_build_object('status',200,'message',public.campus_plaza_message_json(message_row)); end if;
  return '{"status":200}';
end $$;

notify pgrst,'reload schema';
commit;
