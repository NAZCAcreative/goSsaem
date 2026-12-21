begin;
-- ── 1. Administrator grades ────────────────────────────────────────────────────────────────────────────────────────────
-- An administrator has a grade, and a grade opens areas of the console. The database decides: every administrator
-- function below now asks for its area, so a menu hidden in the browser is also closed on the server.
--   owner    최고 관리자   everything, and the only grade that gives grades and reads flagged messages
--   manager  운영 관리자   members, lessons, payments and settlements, support, site settings
--   support  회원·수업 담당  members, lessons, support (reports, questions, reviews): no money, no settings
--   finance  정산 담당     payments, settlements, withdrawals, refunds: nothing else
-- The overview (dashboard, who is on the site, error log) is open to every grade.
alter table public.admin_members add column grade text not null default 'owner'
  check (grade in ('owner','manager','support','finance'));
-- Those given rights on the member page (approved teachers) become managers: all they could do before, except giving
-- rights to others. Founding accounts stay owners. From now on a new administrator starts as support.
update public.admin_members m set grade='manager'
  where exists(select 1 from public.teacher_applications a where a.profile_id=m.profile_id and a.status='approved');
alter table public.admin_members alter column grade set default 'support';

create function public.admin_grade_of(p_id uuid) returns text language sql stable security definer set search_path='' as $$
  select case
    when exists(select 1 from auth.users where id=p_id and email_confirmed_at is not null and lower(email) in ('nazca4902@naver.com','parkdaegun@gmail.com'))
      or exists(select 1 from public.profiles where id=p_id and role='admin') then 'owner'
    else (select grade from public.admin_members where profile_id=p_id) end
$$;
create function public.admin_grade_areas(p_grade text) returns text[] language sql immutable set search_path='' as $$
  select case p_grade
    when 'owner' then array['overview','members','lessons','finance','support','settings','safety','admins']
    when 'manager' then array['overview','members','lessons','finance','support','settings']
    when 'support' then array['overview','members','lessons','support']
    when 'finance' then array['overview','finance']
    else array[]::text[] end
$$;
create function public.admin_can(p_area text) returns boolean language sql stable security definer set search_path='' as $$
  select public.admin_is_authorized() and p_area = any(public.admin_grade_areas(public.admin_grade_of(auth.uid())))
$$;
-- The area a list (by its section) or a change (by its action) belongs to. Anything unknown counts as a site setting.
create function public.admin_section_area(p_section text) returns text language sql immutable set search_path='' as $$
  select case
    when p_section in ('members','students','teachers','teacher_pending') then 'members'
    when p_section in ('lessons','sessions','bookings') then 'lessons'
    when p_section in ('payments','settlements','withdrawals') then 'finance'
    when p_section in ('reviews','tickets') then 'support'
    else 'settings' end
$$;
create function public.admin_action_area(p_action text) returns text language sql immutable set search_path='' as $$
  select case
    when p_action in ('profile','note','teacher_review','teacher_resubmit','teacher_verified') then 'members'
    when p_action in ('lesson_published') then 'lessons'
    when p_action in ('support_ticket') then 'support'
    else 'settings' end
$$;
revoke all on function public.admin_grade_of(uuid),public.admin_grade_areas(text),public.admin_can(text),public.admin_section_area(text),public.admin_action_area(text) from public,anon;
grant execute on function public.admin_can(text) to authenticated;

-- Each administrator function asks for its area in place of "any administrator". The installed bodies are patched in
-- place (they differ between deployments), and a function that has no such check stops the migration.
do $do$
declare f record; body text;
begin
  for f in select p.oid,p.proname,m.ask from (values
      ('admin_member','public.admin_can(''members'')'),('admin_teacher_checks','public.admin_can(''members'')'),
      ('admin_review_teacher_credential','public.admin_can(''members'')'),('admin_review_teacher_identity','public.admin_can(''members'')'),
      ('admin_set_restriction','public.admin_can(''members'')'),('admin_set_teacher_categories','public.admin_can(''members'')'),
      ('admin_mark_demo','public.admin_can(''members'')'),('admin_lesson_capacity','public.admin_can(''members'')'),
      ('admin_lesson_capacity_set','public.admin_can(''members'')'),
      ('admin_class_list','public.admin_can(''lessons'')'),('admin_lesson_detail','public.admin_can(''lessons'')'),('admin_lesson_change','public.admin_can(''lessons'')'),
      ('admin_checkout_orders','public.admin_can(''finance'')'),('admin_operations','public.admin_can(''finance'')'),
      ('admin_prepare_refund','public.admin_can(''finance'')'),('admin_record_payout','public.admin_can(''finance'')'),
      ('admin_mock_checkout','public.admin_can(''finance'')'),('admin_run_test_settlement','public.admin_can(''finance'')'),
      ('admin_resolve_booking','public.admin_can(''finance'')'),('admin_review_request','public.admin_can(''finance'')'),
      ('admin_call_relay_set','public.admin_can(''settings'')'),('admin_coupon_create','public.admin_can(''settings'')'),
      ('admin_one_on_one_set','public.admin_can(''settings'')'),('admin_platform_settings_set','public.admin_can(''settings'')'),
      ('admin_policies','public.admin_can(''settings'')'),('admin_policy','public.admin_can(''settings'')'),
      ('admin_policy_archive','public.admin_can(''settings'')'),('admin_policy_draft_drop','public.admin_can(''settings'')'),
      ('admin_policy_publish','public.admin_can(''settings'')'),('admin_policy_save','public.admin_can(''settings'')'),
      ('admin_set_avatar_builds','public.admin_can(''settings'')'),('admin_set_gate_season','public.admin_can(''settings'')'),
      ('admin_usd_rate_set','public.admin_can(''settings'')'),('admin_lesson_options_set','public.admin_can(''settings'')'),
      ('admin_lesson_capacity_apply_all','public.admin_can(''settings'')'),
      ('admin_list','public.admin_can(public.admin_section_area(p_section))'),('admin_member_list','public.admin_can(public.admin_section_area(p_section))'),
      ('admin_mutate','public.admin_can(public.admin_action_area(p_action))'),('admin_mutate_legacy','public.admin_can(public.admin_action_area(p_action))'),
      ('admin_mutate_legacy2','public.admin_can(public.admin_action_area(p_action))')
    ) as m(name,ask) join pg_proc p on p.proname=m.name join pg_namespace n on n.oid=p.pronamespace and n.nspname='public' loop
    body := pg_get_functiondef(f.oid);
    if position('public.admin_is_authorized()' in body)=0 then raise exception 'No administrator check found in %', f.proname; end if;
    execute replace(body,'public.admin_is_authorized()',f.ask);
  end loop;
end $do$;

-- What the signed-in administrator may open; the console draws its menu from this.
create function public.admin_my_access() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare g text;
begin
  if not public.admin_is_authorized() then raise exception 'Admin required' using errcode='42501'; end if;
  g := public.admin_grade_of(auth.uid());
  return jsonb_build_object('grade',g,'areas',to_jsonb(public.admin_grade_areas(g)),
    'openFlags',case when 'safety'=any(public.admin_grade_areas(g)) then (select count(*) from public.message_flags where status='open') end);
end $$;

-- Rights and grade of a member, as the member page shows them. Only an owner gives, takes back or changes them.
create or replace function public.admin_role(p_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare listed boolean; fixed boolean;
begin
  if not public.admin_is_authorized() then raise exception 'Admin required' using errcode='42501'; end if;
  listed := exists(select 1 from public.admin_members where profile_id=p_id);
  fixed := exists(select 1 from auth.users where id=p_id and email_confirmed_at is not null and lower(email) in ('nazca4902@naver.com','parkdaegun@gmail.com'))
    or exists(select 1 from public.profiles where id=p_id and role='admin');
  return jsonb_build_object('admin', listed or fixed, 'fixed', fixed, 'self', p_id=auth.uid(),
    'teacher', exists(select 1 from public.teacher_applications where profile_id=p_id and status='approved'),
    'grade', case when listed or fixed then public.admin_grade_of(p_id) end, 'canManage', public.admin_can('admins'));
end $$;

create or replace function public.admin_role_set(p_id uuid, p_on boolean, p_reason text) returns jsonb language plpgsql security definer set search_path='' as $$
declare was jsonb; why text := trim(coalesce(p_reason,''));
begin
  if not public.admin_can('admins') then raise exception 'Owner required' using errcode='42501'; end if;
  if p_id is null or p_on is null or length(why) not between 3 and 500 then raise exception 'Invalid request' using errcode='22023'; end if;
  perform 1 from public.profiles where id=p_id for update;
  if not found then raise exception 'No such member' using errcode='22023'; end if;
  was := public.admin_role(p_id);
  if (was->>'self')::boolean then raise exception 'Your own rights cannot be changed here' using errcode='42501'; end if;
  if (was->>'fixed')::boolean then raise exception 'This administrator cannot be changed here' using errcode='42501'; end if;
  if (was->>'admin')::boolean = p_on then return was; end if;
  if p_on then
    if not (was->>'teacher')::boolean then raise exception 'Only an approved teacher can be an administrator' using errcode='42501'; end if;
    if not public.account_is_active(p_id) then raise exception 'A restricted account cannot be an administrator' using errcode='42501'; end if;
    insert into public.admin_members(profile_id) values(p_id) on conflict do nothing;
  else
    delete from public.admin_members where profile_id=p_id;
  end if;
  insert into public.admin_audit_logs(actor_id,action,target_id,reason,before_data,after_data)
    values(auth.uid(),'admin_role',p_id,why,jsonb_build_object('admin',not p_on),jsonb_build_object('admin',p_on,'grade',case when p_on then 'support' end));
  return public.admin_role(p_id);
end $$;

create function public.admin_grade_set(p_id uuid, p_grade text, p_reason text) returns jsonb language plpgsql security definer set search_path='' as $$
declare was text; why text := trim(coalesce(p_reason,''));
begin
  if not public.admin_can('admins') then raise exception 'Owner required' using errcode='42501'; end if;
  if p_id is null or p_grade not in ('owner','manager','support','finance') or length(why) not between 3 and 500 then raise exception 'Invalid request' using errcode='22023'; end if;
  if p_id=auth.uid() then raise exception 'Your own grade cannot be changed here' using errcode='42501'; end if;
  select grade into was from public.admin_members where profile_id=p_id for update;
  if not found or (public.admin_role(p_id)->>'fixed')::boolean then raise exception 'This administrator cannot be changed here' using errcode='42501'; end if;
  if was=p_grade then return public.admin_role(p_id); end if;
  update public.admin_members set grade=p_grade where profile_id=p_id;
  insert into public.admin_audit_logs(actor_id,action,target_id,reason,before_data,after_data)
    values(auth.uid(),'admin_grade',p_id,why,jsonb_build_object('grade',was),jsonb_build_object('grade',p_grade));
  return public.admin_role(p_id);
end $$;

-- ── 2. Watching messages for danger ───────────────────────────────────────────────────────────────────────────────────
-- Every chat message (teacher–student, teacher–teacher) and every note between students is checked as it is written
-- against the words below. A match never stops the message: it only puts it on a list that an owner reads, with a few
-- lines around it. Each look at a conversation is written to the change history.
create table public.message_watch_terms (
  id bigint generated always as identity primary key,
  category text not null check (category in ('danger','abuse','operation','scam','contact')),
  pattern text not null check (length(pattern) between 2 and 200),
  is_regex boolean not null default false,
  severity smallint not null default 2 check (severity between 1 and 3),
  active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (category,pattern)
);
create table public.message_flags (
  id bigint generated always as identity primary key,
  source text not null check (source in ('chat','friend')),
  message_id text not null,
  room_id uuid,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid references public.profiles(id) on delete set null,
  body text not null,
  categories text[] not null,
  matched text[] not null,
  severity smallint not null,
  status text not null default 'open' check (status in ('open','confirmed','dismissed')),
  note text,
  handled_by uuid references public.profiles(id) on delete set null,
  handled_at timestamptz,
  created_at timestamptz not null default now(),
  unique (source,message_id)
);
create index message_flags_queue on public.message_flags(status,created_at desc);
create index message_flags_sender on public.message_flags(sender_id,created_at desc);
alter table public.message_watch_terms enable row level security;
alter table public.message_flags enable row level security;
revoke all on public.message_watch_terms,public.message_flags from public,anon,authenticated;

insert into public.message_watch_terms(category,pattern,is_regex,severity) values
  -- 위험: 자해·위해·성적 접근·비밀 만남
  ('danger','자살',false,3),('danger','죽고 싶',false,3),('danger','죽여버',false,3),('danger','죽일 거',false,3),('danger','죽인다',false,3),
  ('danger','집 주소 알려',false,3),('danger','혼자 살아',false,3),('danger','벗은 사진',false,3),('danger','야한 사진',false,3),('danger','성관계',false,3),
  ('danger','섹스',false,3),('danger','모텔',false,3),('danger','호텔로 와',false,3),('danger','몰래 만나',false,3),('danger','부모님한테 말하지',false,3),
  ('danger','비밀로 해',false,2),('danger','kill you',false,3),('danger','kill myself',false,3),('danger','suicide',false,3),('danger','hurt you',false,3),
  ('danger','know where you live',false,3),('danger','send nudes',false,3),('danger','naked',false,3),('danger','sex with',false,3),
  ('danger','come to my hotel',false,3),('danger','tell your parents',false,3),('danger','keep it secret',false,2),
  -- 욕설·혐오
  ('abuse','씨발',false,2),('abuse','시발',false,2),('abuse','병신',false,2),('abuse','개새끼',false,2),('abuse','미친년',false,2),('abuse','미친놈',false,2),
  ('abuse','꺼져',false,2),('abuse','fuck',false,2),('abuse','bitch',false,2),('abuse','asshole',false,2),('abuse','retard',false,2),
  ('abuse','go back to your country',false,2),
  -- 운영 위협: 플랫폼 밖 결제·이탈 유도, 리뷰·신고를 빌미로 한 압박
  ('operation','계좌이체',false,2),('operation','계좌번호',false,2),('operation','입금해',false,2),('operation','송금',false,2),('operation','직거래',false,2),
  ('operation','현금으로',false,2),('operation','수수료 없이',false,2),('operation','수수료 아끼',false,2),('operation','플랫폼 밖',false,2),('operation','고쌤 말고',false,2),
  ('operation','다른 사이트에서',false,2),('operation','따로 결제',false,2),('operation','직접 결제',false,2),('operation','개인적으로 결제',false,2),
  ('operation','학생들 데리고',false,2),('operation','별점 테러',false,2),('operation','리뷰 테러',false,2),('operation','계정 공유',false,2),('operation','계정 팔',false,2),
  ('operation','bank transfer',false,2),('operation','wire transfer',false,2),('operation','pay me directly',false,2),('operation','pay directly',false,2),
  ('operation','outside the platform',false,2),('operation','off the platform',false,2),('operation','outside gossaem',false,2),('operation','without the fee',false,2),
  ('operation','avoid the fee',false,2),('operation','venmo',false,2),('operation','western union',false,2),('operation','chargeback',false,2),('operation','fake review',false,2),
  -- 사기·금전 요구
  ('scam','수익 보장',false,2),('scam','코인 투자',false,2),('scam','비트코인',false,2),('scam','선입금',false,2),('scam','보증금 먼저',false,2),('scam','돈 빌려',false,2),
  ('scam','인증번호 알려',false,3),('scam','비밀번호 알려',false,3),('scam','guaranteed profit',false,2),('scam','crypto investment',false,2),('scam','invest with me',false,2),
  ('scam','lend me money',false,2),('scam','send me money',false,2),('scam','gift card',false,2),('scam','verification code',false,3),('scam','your password',false,3),
  -- 연락처 교환 (그 자체로 위반은 아니지만 플랫폼 밖 거래의 시작점)
  ('contact','카톡 아이디',false,1),('contact','카카오톡 아이디',false,1),('contact','오픈채팅',false,1),('contact','라인 아이디',false,1),('contact','텔레그램',false,1),
  ('contact','왓츠앱',false,1),('contact','위챗',false,1),('contact','my whatsapp',false,1),('contact','my telegram',false,1),('contact','kakaotalk id',false,1),
  ('contact','line id',false,1),('contact','wechat id',false,1),
  ('contact','(\+?82[- .]?)?0?1[016789][- .]?\d{3,4}[- .]?\d{4}',true,1),
  ('contact','[a-z0-9._%+-]+@[a-z0-9-]+\.[a-z]{2,}',true,1),
  ('contact','(open\.kakao\.com|t\.me/|wa\.me/|line\.me/|discord\.gg/)',true,1),
  ('operation','\m(?!01[016789]-)\d{2,6}-\d{2,6}-\d{2,8}',true,2);

-- The check itself. Words are looked for in the lowered text and again with the spaces taken out, so "계 좌 번 호"
-- is found too. Anything going wrong here is swallowed: a message is never refused or delayed by the watch.
create function public.watch_message() returns trigger language plpgsql security definer set search_path='' as $$
declare rec jsonb := to_jsonb(new); body text; plain text; tight text; cats text[]; hits text[]; worst smallint; room public.chat_rooms; sender uuid; recipient uuid;
begin
  body := case tg_argv[0] when 'chat' then rec->>'text' else rec->>'body' end;
  if body is null or length(trim(body))<2 then return new; end if;
  plain := lower(body); tight := regexp_replace(plain,'\s+','','g');
  select array_agg(distinct t.category),array_agg(distinct t.pattern),max(t.severity) into cats,hits,worst
    from public.message_watch_terms t
    where t.active and case when t.is_regex then plain ~ t.pattern
      else position(lower(t.pattern) in plain)>0 or position(regexp_replace(lower(t.pattern),'\s+','','g') in tight)>0 end;
  if cats is null then return new; end if;
  if tg_argv[0]='chat' then
    sender := (rec->>'sender_id')::uuid;
    select * into room from public.chat_rooms where id=(rec->>'room_id')::uuid;
    recipient := case when room.teacher_id=sender then room.student_id else room.teacher_id end;
  else
    sender := (rec->>'author_id')::uuid; recipient := (rec->>'room_id')::uuid;
  end if;
  insert into public.message_flags(source,message_id,room_id,sender_id,recipient_id,body,categories,matched,severity)
    values(tg_argv[0],rec->>'id',case when tg_argv[0]='chat' then room.id end,sender,recipient,left(body,4000),cats,hits,worst)
    on conflict do nothing;
  return new;
exception when others then
  return new;
end $$;
revoke all on function public.watch_message() from public,anon,authenticated;
create trigger chat_message_watch after insert on public.chat_messages for each row execute function public.watch_message('chat');
create trigger student_note_watch after insert on public.student_room_notes for each row execute function public.watch_message('friend');

-- The list an owner reads, a page of 20 at a time, the gravest and newest first.
create function public.admin_message_flags(p_status text default 'open',p_category text default '',p_query text default '',p_page integer default 1) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare q text := lower(trim(coalesce(p_query,'')));
begin
  if not public.admin_can('safety') then raise exception 'Owner required' using errcode='42501'; end if;
  if p_status not in ('open','confirmed','dismissed') or length(q)>100 then raise exception 'Invalid request' using errcode='22023'; end if;
  return jsonb_build_object(
    'counts',(select coalesce(jsonb_object_agg(s.status,s.n),'{}'::jsonb) from (select status,count(*) as n from public.message_flags group by status) s),
    'rows',(select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) from (
      select f.id,f.source,f.created_at as at,f.body,f.categories,f.matched,f.severity,f.status,f.note,f.handled_at as "handledAt",
        f.sender_id as "senderId",s.name as "senderName",s.role::text as "senderRole",
        f.recipient_id as "recipientId",r2.name as "recipientName",r2.role::text as "recipientRole",h.name as "handlerName",
        (select count(*) from public.message_flags o where o.sender_id=f.sender_id) as "senderFlags"
      from public.message_flags f join public.profiles s on s.id=f.sender_id
        left join public.profiles r2 on r2.id=f.recipient_id left join public.profiles h on h.id=f.handled_by
      where f.status=p_status and (coalesce(p_category,'')='' or p_category=any(f.categories))
        and (q='' or position(q in lower(s.name))>0 or position(q in lower(coalesce(r2.name,'')))>0 or position(q in lower(f.body))>0)
      order by case when p_status='open' then f.severity end desc nulls last,f.created_at desc,f.id desc
      limit 20 offset (greatest(1,least(coalesce(p_page,1),100000))-1)*20) r));
end $$;

-- The few lines around a flagged message (five before, five after, between the same two people). Reading them is
-- written to the change history with the reader's name.
create function public.admin_message_flag_context(p_id bigint) returns jsonb language plpgsql security definer set search_path='' as $$
declare f public.message_flags; result jsonb;
begin
  if not public.admin_can('safety') then raise exception 'Owner required' using errcode='42501'; end if;
  select * into f from public.message_flags where id=p_id;
  if not found then raise exception 'No such flag' using errcode='22023'; end if;
  if f.source='chat' then
    select coalesce(jsonb_agg(to_jsonb(x) order by x.at,x.id),'[]'::jsonb) into result from (
      (select m.id::text as id,m.created_at as at,m.sender_id as "senderId",p.name as "senderName",coalesce(m.text,'(파일)') as body
        from public.chat_messages m join public.profiles p on p.id=m.sender_id
        where m.room_id=f.room_id and m.created_at<=f.created_at order by m.created_at desc,m.id desc limit 6)
      union all
      (select m.id::text,m.created_at,m.sender_id,p.name,coalesce(m.text,'(파일)')
        from public.chat_messages m join public.profiles p on p.id=m.sender_id
        where m.room_id=f.room_id and m.created_at>f.created_at order by m.created_at,m.id limit 5)) x;
  else
    select coalesce(jsonb_agg(to_jsonb(x) order by x.at,x.id),'[]'::jsonb) into result from (
      (select n.id::text as id,n.created_at as at,n.author_id as "senderId",p.name as "senderName",n.body
        from public.student_room_notes n join public.profiles p on p.id=n.author_id
        where ((n.author_id=f.sender_id and n.room_id=f.recipient_id) or (n.author_id=f.recipient_id and n.room_id=f.sender_id)) and n.created_at<=f.created_at
        order by n.created_at desc limit 6)
      union all
      (select n.id::text,n.created_at,n.author_id,p.name,n.body
        from public.student_room_notes n join public.profiles p on p.id=n.author_id
        where ((n.author_id=f.sender_id and n.room_id=f.recipient_id) or (n.author_id=f.recipient_id and n.room_id=f.sender_id)) and n.created_at>f.created_at
        order by n.created_at limit 5)) x;
  end if;
  insert into public.admin_audit_logs(actor_id,action,target_id,reason,before_data,after_data)
    values(auth.uid(),'message_view',f.sender_id,'Read the lines around flagged message #'||f.id,null,jsonb_build_object('flag',f.id,'source',f.source));
  return jsonb_build_object('flagMessageId',f.message_id,'lines',result);
end $$;

-- An owner's decision on a flag: a real problem (confirmed) or nothing to act on (dismissed), with a note.
create function public.admin_message_flag_set(p_id bigint,p_status text,p_note text) returns void language plpgsql security definer set search_path='' as $$
declare was public.message_flags; why text := trim(coalesce(p_note,''));
begin
  if not public.admin_can('safety') then raise exception 'Owner required' using errcode='42501'; end if;
  if p_status not in ('open','confirmed','dismissed') or length(why)>500 or (p_status='confirmed' and length(why)<3) then raise exception 'Invalid request' using errcode='22023'; end if;
  select * into was from public.message_flags where id=p_id for update;
  if not found then raise exception 'No such flag' using errcode='22023'; end if;
  update public.message_flags set status=p_status,note=nullif(why,''),handled_by=auth.uid(),handled_at=now() where id=p_id;
  insert into public.admin_audit_logs(actor_id,action,target_id,reason,before_data,after_data)
    values(auth.uid(),'message_flag',was.sender_id,coalesce(nullif(why,''),'Flag #'||p_id||' '||p_status),jsonb_build_object('status',was.status),jsonb_build_object('status',p_status,'flag',p_id));
end $$;

-- The watched words, a page of 50 at a time, and adding one or switching one off.
create function public.admin_watch_terms(p_page integer default 1) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not public.admin_can('safety') then raise exception 'Owner required' using errcode='42501'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) from (
    select id,category,pattern,is_regex as "isRegex",severity,active from public.message_watch_terms
    order by category,active desc,id limit 50 offset (greatest(1,least(coalesce(p_page,1),100000))-1)*50) r);
end $$;
create function public.admin_watch_term_add(p_category text,p_pattern text,p_regex boolean,p_severity integer) returns void language plpgsql security definer set search_path='' as $$
declare words text := trim(coalesce(p_pattern,''));
begin
  if not public.admin_can('safety') then raise exception 'Owner required' using errcode='42501'; end if;
  if p_category not in ('danger','abuse','operation','scam','contact') or length(words) not between 2 and 200 or p_severity not between 1 and 3 then raise exception 'Invalid request' using errcode='22023'; end if;
  if coalesce(p_regex,false) then begin perform '' ~ words; exception when others then raise exception 'Invalid pattern' using errcode='22023'; end; end if;
  insert into public.message_watch_terms(category,pattern,is_regex,severity,created_by) values(p_category,words,coalesce(p_regex,false),p_severity,auth.uid())
    on conflict(category,pattern) do update set active=true,severity=excluded.severity;
  insert into public.admin_audit_logs(actor_id,action,target_id,reason,before_data,after_data)
    values(auth.uid(),'watch_term',auth.uid(),'Added a watched word',null,jsonb_build_object('category',p_category,'pattern',words));
end $$;
create function public.admin_watch_term_set(p_id bigint,p_active boolean) returns void language plpgsql security definer set search_path='' as $$
begin
  if not public.admin_can('safety') then raise exception 'Owner required' using errcode='42501'; end if;
  update public.message_watch_terms set active=coalesce(p_active,false) where id=p_id;
  if not found then raise exception 'No such word' using errcode='22023'; end if;
  insert into public.admin_audit_logs(actor_id,action,target_id,reason,before_data,after_data)
    values(auth.uid(),'watch_term',auth.uid(),case when p_active then 'Switched a watched word on' else 'Switched a watched word off' end,null,jsonb_build_object('term',p_id,'active',p_active));
end $$;

revoke all on function public.admin_my_access(),public.admin_grade_set(uuid,text,text),public.admin_message_flags(text,text,text,integer),
  public.admin_message_flag_context(bigint),public.admin_message_flag_set(bigint,text,text),public.admin_watch_terms(integer),
  public.admin_watch_term_add(text,text,boolean,integer),public.admin_watch_term_set(bigint,boolean) from public,anon;
grant execute on function public.admin_my_access(),public.admin_grade_set(uuid,text,text),public.admin_message_flags(text,text,text,integer),
  public.admin_message_flag_context(bigint),public.admin_message_flag_set(bigint,text,text),public.admin_watch_terms(integer),
  public.admin_watch_term_add(text,text,boolean,integer),public.admin_watch_term_set(bigint,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
