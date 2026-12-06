begin;
-- The plaza becomes several servers. Each holds 20 students, as before; a newcomer is seated on the
-- first server with room, so a second one opens only when the first is full, and anyone may move to
-- a server of their choice while it has room. Ten servers: 200 students at once.
-- The plaza also shows a student's campus nickname (student_cards) in place of the account name.
alter table public.campus_plaza_members add column if not exists channel smallint not null default 1 check (channel between 1 and 10);
alter table public.campus_plaza_messages add column if not exists channel smallint not null default 1;
create index if not exists campus_plaza_members_channel on public.campus_plaza_members(channel);

create or replace function public.campus_plaza_snapshot(token uuid,cutoff timestamptz,after_id bigint)
returns jsonb language sql stable set search_path='' as $$
  with me as (select m.channel from public.campus_plaza_sessions s
    join public.campus_plaza_members m on m.student_id=s.student_id where s.session_id=token limit 1)
  select jsonb_build_object('status',200,'kind','snapshot','session',token,
    'channel',(select channel from me),'capacity',20,
    'channels',(select jsonb_agg(jsonb_build_object('id',c,'count',(select count(*) from public.campus_plaza_members m where m.channel=c
      and exists(select 1 from public.campus_plaza_sessions s where s.student_id=m.student_id and s.seen_at>cutoff))) order by c) from generate_series(1,10) c),
    'members',coalesce((select jsonb_agg(jsonb_build_object('id',m.student_id,'x',m.x,'y',m.y,'facing',m.facing,
      'motion',m.motion,'name',coalesce((select nullif(btrim(c.nickname),'') from public.student_cards c where c.student_id=m.student_id),p.name),
      'displayFlag',coalesce(p.display_flag::text,''),'look',pref.campus_appearance) order by m.student_id)
      from public.campus_plaza_members m join public.profiles p on p.id=m.student_id and p.role='student'
      join public.account_preferences pref on pref.user_id=m.student_id
      where m.channel=(select channel from me)
        and exists(select 1 from public.campus_plaza_sessions s where s.student_id=m.student_id and s.seen_at>cutoff)), '[]'::jsonb),
    'messages',coalesce((select jsonb_agg(public.campus_plaza_message_json(r) order by r.id) from
      (select m.* from public.campus_plaza_messages m where m.id>after_id and m.channel=(select channel from me)
        and m.sent_at>statement_timestamp()-interval '24 hours'
       order by m.id desc limit 80) r), '[]'::jsonb));
$$;
revoke all on function public.campus_plaza_snapshot(uuid,timestamptz,bigint) from public,anon,authenticated;

do $do$
declare body text; patched text; step int := 0;
  targets text[] := array[
    $a$after_id bigint := 0;$a$,
    $a$select p.name into student_name from public.profiles p where p.id=student and p.role='student'$a$,
    $a$if not exists(select 1 from public.campus_plaza_members where student_id=student) then$a$,
    $a$if (select count(*) from public.campus_plaza_members)>=20 then return '{"status":409,"kind":"full"}'; end if;$a$,
    $a$where not exists(select 1 from public.campus_plaza_members m where (m.x-e.x)^2+(m.y-e.y)^2<=126^2)$a$,
    $a$insert into public.campus_plaza_members(student_id,x,y) values(student,start_point[0],start_point[1]);$a$,
    $a$insert into public.campus_plaza_messages(student_id,nonce,name,body) values(student,request_nonce,student_name,message_text)$a$
  ];
  replacements text[] := array[
    $a$after_id bigint := 0; wanted int; mine int;$a$,
    $a$select coalesce((select nullif(btrim(c.nickname),'') from public.student_cards c where c.student_id=p.id),p.name) into student_name from public.profiles p where p.id=student and p.role='student'$a$,
    $a$if p_action ? 'channel' then
      if coalesce(p_action->>'channel','') !~ '^(10|[1-9])$' then return '{"status":400}'; end if;
      wanted := (p_action->>'channel')::int;
    end if;
    select m.channel into mine from public.campus_plaza_members m where m.student_id=student;
    if mine is not null and wanted is not null and wanted<>mine then
      if (select count(*) from public.campus_plaza_members m where m.channel=wanted)>=20 then return '{"status":409,"kind":"full"}'; end if;
      update public.campus_plaza_members set channel=wanted where student_id=student;
    end if;
    if not exists(select 1 from public.campus_plaza_members where student_id=student) then$a$,
    $a$if wanted is null then
        select c into wanted from generate_series(1,10) c
          where (select count(*) from public.campus_plaza_members m where m.channel=c)<20 order by c limit 1;
      elsif (select count(*) from public.campus_plaza_members m where m.channel=wanted)>=20 then wanted := null; end if;
      if wanted is null then return '{"status":409,"kind":"full"}'; end if;$a$,
    $a$where not exists(select 1 from public.campus_plaza_members m where m.channel=wanted and (m.x-e.x)^2+(m.y-e.y)^2<=126^2)$a$,
    $a$insert into public.campus_plaza_members(student_id,x,y,channel) values(student,start_point[0],start_point[1],wanted);$a$,
    $a$insert into public.campus_plaza_messages(student_id,nonce,name,body,channel) values(student,request_nonce,student_name,message_text,coalesce((select m.channel from public.campus_plaza_members m where m.student_id=student),1))$a$
  ];
begin
  select pg_get_functiondef('public.campus_plaza(uuid,uuid,jsonb)'::regprocedure) into body;
  if position('wanted int' in body)=0 then
    for step in 1..array_length(targets,1) loop
      patched := replace(body, targets[step], replacements[step]);
      if patched=body then raise exception 'campus_plaza server patch % was not applied', step; end if;
      body := patched;
    end loop;
    execute body;
  end if;
end $do$;
notify pgrst,'reload schema';
commit;
