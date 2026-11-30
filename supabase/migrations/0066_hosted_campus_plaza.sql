begin;

-- The optional Google role-selection migration adds oauth_role_pending. Older
-- installations only have confirmed roles. Preserve the pending-account guard
-- whenever the field exists, including when that migration is enabled later.
create or replace function public.initialize_student_wardrobe(p_student uuid) returns void
language plpgsql security definer set search_path='' as $$
declare
  pref public.account_preferences;
  legacy jsonb;
  starter jsonb := '{"model":"ken","skin":"peach","face":"bright","hair":"curtains","hairColor":"original","top":"varsity","bottom":"cocoa","shoes":"loafers","hat":"olive","accessory":"bookbag"}'::jsonb;
begin
  if not exists(select 1 from public.profiles p where p.id=p_student and p.role='student'
    and not coalesce((to_jsonb(p)->>'oauth_role_pending')::boolean,false)) then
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

create table public.campus_plaza_members (
  student_id uuid primary key references public.profiles(id) on delete cascade,
  x double precision not null,
  y double precision not null,
  facing text not null default 'front' check(facing in ('front','left','back','right')),
  motion text not null default 'idle' check(motion in ('idle','walk','wave','bow','dance','sit'))
);
create table public.campus_plaza_sessions (
  student_id uuid not null references public.campus_plaza_members(student_id) on delete cascade,
  client_id uuid not null,
  session_id uuid not null default gen_random_uuid(),
  sequence bigint not null default -1,
  seen_at timestamptz not null default clock_timestamp(),
  primary key(student_id,client_id)
);
create table public.campus_plaza_messages (
  id bigint generated always as identity primary key,
  student_id uuid not null references public.profiles(id) on delete cascade,
  nonce uuid not null,
  name text not null,
  body text not null check(char_length(body) between 1 and 240),
  sent_at timestamptz not null default clock_timestamp(),
  unique(student_id,nonce)
);
create index campus_plaza_message_rate on public.campus_plaza_messages(student_id,sent_at desc);
alter table public.campus_plaza_members enable row level security;
alter table public.campus_plaza_sessions enable row level security;
alter table public.campus_plaza_messages enable row level security;
revoke all on public.campus_plaza_members,public.campus_plaza_sessions,public.campus_plaza_messages
  from public,anon,authenticated;
revoke all on sequence public.campus_plaza_messages_id_seq from public,anon,authenticated;

-- Same ray crossing and edge convention as inPolygon in plaza-map.ts.
create function public.campus_plaza_inside(x double precision,y double precision,outline point[])
returns boolean language plpgsql immutable strict set search_path='' as $$
declare a point; b point := outline[array_upper(outline,1)]; inside boolean := false;
begin
  foreach a in array outline loop
    if (a[1]>y) <> (b[1]>y) then
      if x < (b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0] then inside := not inside; end if;
    end if;
    b:=a;
  end loop;
  return inside;
end $$;

create function public.campus_plaza_walkable(x double precision,y double precision)
returns boolean language sql immutable strict set search_path='' as $$
  select public.campus_plaza_inside(x,y,'{"(23,627)","(104,576)","(79,548)","(63,403)","(150,380)","(262,312)","(292,234)","(267,152)","(339,122)","(422,102)","(535,96)","(566,32)","(862,30)","(986,107)","(1063,181)","(1220,215)","(1281,230)","(1455,298)","(1512,333)","(1513,764)","(1411,810)","(1310,867)","(1238,922)","(1083,969)","(1046,1005)","(421,1007)","(394,959)","(343,948)","(322,921)","(208,897)","(153,897)","(110,866)","(111,836)","(26,734)"}')
    and not exists(select 1 from (values (666,666,120,61),(310,611,35,19),(996,748,24,14),(1140,632,33,22),(1301,691,33,21),(1397,243,63,27),(1048,186,33,18)) o(cx,cy,rx,ry)
      where ((x-cx)/rx)^2+((y-cy)/ry)^2 <= 1)
    and not public.campus_plaza_inside(x,y,'{"(550,383)","(678,296)","(769,291)","(893,270)","(1197,334)","(1225,363)","(1210,408)","(1102,499)","(1043,503)","(1018,497)","(917,473)","(810,453)","(790,448)","(756,444)","(649,429)","(560,424)"}')
    and not public.campus_plaza_inside(x,y,'{"(1131,565)","(1265,480)","(1480,497)","(1536,537)","(1536,623)","(1410,719)","(1337,704)","(1285,681)","(1277,659)","(1198,632)","(1149,623)"}')
    and not public.campus_plaza_inside(x,y,'{"(49,498)","(167,431)","(205,463)","(217,498)","(117,552)","(72,540)"}');
$$;

create function public.campus_plaza_message_json(m public.campus_plaza_messages)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',m.id::text,'studentId',m.student_id,'name',m.name,'text',m.body,
    'sentAt',floor(extract(epoch from m.sent_at)*1000)::bigint);
$$;

create function public.campus_plaza_snapshot(token uuid,cutoff timestamptz,after_id bigint)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('status',200,'kind','snapshot','session',token,
    'members',coalesce((select jsonb_agg(jsonb_build_object('id',m.student_id,'x',m.x,'y',m.y,'facing',m.facing,
      'motion',m.motion,'name',p.name,'displayFlag',coalesce(p.display_flag::text,''),'look',pref.campus_appearance) order by m.student_id)
      from public.campus_plaza_members m join public.profiles p on p.id=m.student_id and p.role='student'
      join public.account_preferences pref on pref.user_id=m.student_id
      where exists(select 1 from public.campus_plaza_sessions s where s.student_id=m.student_id and s.seen_at>cutoff)), '[]'::jsonb),
    'messages',coalesce((select jsonb_agg(public.campus_plaza_message_json(r) order by r.id) from
      (select m.* from public.campus_plaza_messages m where m.id>after_id and m.sent_at>statement_timestamp()-interval '24 hours'
       order by m.id desc limit 80) r), '[]'::jsonb));
$$;

create function public.campus_plaza(p_client uuid,p_session uuid,p_action jsonb)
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
        or jsonb_typeof(pose->'y') is distinct from 'number' or coalesce(pose->>'facing','') not in ('front','left','back','right')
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

revoke all on function public.campus_plaza_inside(double precision,double precision,point[]),
  public.campus_plaza_walkable(double precision,double precision),public.campus_plaza_message_json(public.campus_plaza_messages),
  public.campus_plaza_snapshot(uuid,timestamptz,bigint),public.campus_plaza(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.campus_plaza(uuid,uuid,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
