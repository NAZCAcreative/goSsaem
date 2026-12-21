begin;
-- A flag remembers the languages of the words it matched, so the list can be read language by language, and its rows
-- carry the country flags the two people show on their profiles. The words come with a count for each language and
-- kind, and can be listed by kind as well as by language.
alter table public.message_flags add column languages text[] not null default '{}';
update public.message_flags f set languages=coalesce((select array_agg(distinct t.language) from public.message_watch_terms t where t.pattern=any(f.matched)),'{}');
create index message_flags_languages on public.message_flags using gin(languages);

create or replace function public.watch_message() returns trigger language plpgsql security definer set search_path='' as $$
declare rec jsonb := to_jsonb(new); body text; plain text; tight text; cats text[]; hits text[]; langs text[]; worst smallint; room public.chat_rooms; sender uuid; recipient uuid;
begin
  body := case tg_argv[0] when 'chat' then rec->>'text' else rec->>'body' end;
  if body is null or length(trim(body))<2 then return new; end if;
  plain := lower(body); tight := regexp_replace(plain,'\s+','','g');
  select array_agg(distinct t.category),array_agg(distinct t.pattern),array_agg(distinct t.language),max(t.severity) into cats,hits,langs,worst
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
  insert into public.message_flags(source,message_id,room_id,sender_id,recipient_id,body,categories,matched,languages,severity)
    values(tg_argv[0],rec->>'id',case when tg_argv[0]='chat' then room.id end,sender,recipient,left(body,4000),cats,hits,langs,worst)
    on conflict do nothing;
  return new;
exception when others then
  return new;
end $$;
revoke all on function public.watch_message() from public,anon,authenticated;

drop function public.admin_message_flags(text,text,text,integer);
create function public.admin_message_flags(p_status text default 'open',p_category text default '',p_query text default '',p_page integer default 1,p_language text default '') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare q text := lower(trim(coalesce(p_query,'')));
begin
  if not public.admin_can('safety') then raise exception 'Owner required' using errcode='42501'; end if;
  if p_status not in ('open','confirmed','dismissed') or length(q)>100 then raise exception 'Invalid request' using errcode='22023'; end if;
  return jsonb_build_object(
    'counts',(select coalesce(jsonb_object_agg(s.status,s.n),'{}'::jsonb) from (select status,count(*) as n from public.message_flags group by status) s),
    'languages',(select coalesce(jsonb_object_agg(l.language,l.n),'{}'::jsonb) from (select u.language,count(*) as n from public.message_flags f,unnest(f.languages) u(language) where f.status=p_status group by u.language) l),
    'rows',(select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) from (
      select f.id,f.source,f.created_at as at,f.body,f.categories,f.matched,f.languages,f.severity,f.status,f.note,f.handled_at as "handledAt",
        f.sender_id as "senderId",s.name as "senderName",s.role::text as "senderRole",s.display_flag::text as "senderFlag",
        f.recipient_id as "recipientId",r2.name as "recipientName",r2.role::text as "recipientRole",r2.display_flag::text as "recipientFlag",h.name as "handlerName",
        (select count(*) from public.message_flags o where o.sender_id=f.sender_id) as "senderFlags"
      from public.message_flags f join public.profiles s on s.id=f.sender_id
        left join public.profiles r2 on r2.id=f.recipient_id left join public.profiles h on h.id=f.handled_by
      where f.status=p_status and (coalesce(p_category,'')='' or p_category=any(f.categories))
        and (coalesce(p_language,'')='' or p_language=any(f.languages))
        and (q='' or position(q in lower(s.name))>0 or position(q in lower(coalesce(r2.name,'')))>0 or position(q in lower(f.body))>0)
      order by case when p_status='open' then f.severity end desc nulls last,f.created_at desc,f.id desc
      limit 20 offset (greatest(1,least(coalesce(p_page,1),100000))-1)*20) r));
end $$;

drop function public.admin_watch_terms(text,integer);
create function public.admin_watch_terms(p_language text default '',p_page integer default 1,p_category text default '') returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not public.admin_can('safety') then raise exception 'Owner required' using errcode='42501'; end if;
  return jsonb_build_object(
    'summary',(select coalesce(jsonb_agg(to_jsonb(l)),'[]'::jsonb) from (select language,category,count(*) filter (where active) as active,count(*) as total from public.message_watch_terms group by language,category order by language,category) l),
    'rows',(select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) from (
      select id,language,category,pattern,is_regex as "isRegex",severity,active from public.message_watch_terms
      where (coalesce(p_language,'')='' or language=p_language) and (coalesce(p_category,'')='' or category=p_category)
      order by language,category,active desc,severity desc,id limit 50 offset (greatest(1,least(coalesce(p_page,1),100000))-1)*50) r));
end $$;
revoke all on function public.admin_message_flags(text,text,text,integer,text),public.admin_watch_terms(text,integer,text) from public,anon;
grant execute on function public.admin_message_flags(text,text,text,integer,text),public.admin_watch_terms(text,integer,text) to authenticated;
notify pgrst,'reload schema';
commit;
