begin;
-- A watched word belongs to a language, so the list can be kept language by language and a language the site adds
-- later gets its own words. Checking is unchanged: every active word of every language is looked for in every message,
-- because a message can be written in any language whatever the site is set to. 'any' is for patterns that are not
-- words of a language (telephone numbers, e-mail addresses, links).
-- When the site gains a language (UI_LANGUAGES in src/lib/i18n/locale.ts), a migration must add words for it and carry
-- a line like the two below; tests/message-watch-languages.test.cjs fails until it does.
-- watch terms language: ko
-- watch terms language: en
alter table public.message_watch_terms add column language text not null default 'any' check (language ~ '^(any|[a-z]{2,3})$');
update public.message_watch_terms set language=case when is_regex then 'any' when pattern ~ '[가-힣]' then 'ko' else 'en' end;
create index message_watch_terms_language on public.message_watch_terms(language,category);

drop function public.admin_watch_terms(integer);
drop function public.admin_watch_term_add(text,text,boolean,integer);

-- The watched words, a page of 50 at a time, of one language or of all; with how many active words each language has.
create function public.admin_watch_terms(p_language text default '',p_page integer default 1) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not public.admin_can('safety') then raise exception 'Owner required' using errcode='42501'; end if;
  return jsonb_build_object(
    'languages',(select coalesce(jsonb_object_agg(l.language,l.n),'{}'::jsonb) from (select language,count(*) filter (where active) as n from public.message_watch_terms group by language) l),
    'rows',(select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) from (
      select id,language,category,pattern,is_regex as "isRegex",severity,active from public.message_watch_terms
      where coalesce(p_language,'')='' or language=p_language
      order by language,category,active desc,id limit 50 offset (greatest(1,least(coalesce(p_page,1),100000))-1)*50) r));
end $$;
create function public.admin_watch_term_add(p_language text,p_category text,p_pattern text,p_regex boolean,p_severity integer) returns void language plpgsql security definer set search_path='' as $$
declare words text := trim(coalesce(p_pattern,''));
begin
  if not public.admin_can('safety') then raise exception 'Owner required' using errcode='42501'; end if;
  if coalesce(p_language,'') !~ '^(any|[a-z]{2,3})$' or p_category not in ('danger','abuse','operation','scam','contact')
    or length(words) not between 2 and 200 or p_severity not between 1 and 3 then raise exception 'Invalid request' using errcode='22023'; end if;
  if coalesce(p_regex,false) then begin perform '' ~ words; exception when others then raise exception 'Invalid pattern' using errcode='22023'; end; end if;
  insert into public.message_watch_terms(language,category,pattern,is_regex,severity,created_by) values(p_language,p_category,words,coalesce(p_regex,false),p_severity,auth.uid())
    on conflict(category,pattern) do update set active=true,severity=excluded.severity,language=excluded.language;
  insert into public.admin_audit_logs(actor_id,action,target_id,reason,before_data,after_data)
    values(auth.uid(),'watch_term',auth.uid(),'Added a watched word',null,jsonb_build_object('language',p_language,'category',p_category,'pattern',words));
end $$;
revoke all on function public.admin_watch_terms(text,integer),public.admin_watch_term_add(text,text,text,boolean,integer) from public,anon;
grant execute on function public.admin_watch_terms(text,integer),public.admin_watch_term_add(text,text,text,boolean,integer) to authenticated;
notify pgrst,'reload schema';
commit;
