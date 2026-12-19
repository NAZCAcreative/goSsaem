begin;
-- Lessons and teachers that have something to do with the person looking come first: a lesson explained in their own
-- language (the one in their profile, or the one of their country), at their Korean level, about what they said they
-- like or want to learn. It only changes the order of "for me" and "recommended"; nothing is hidden, and a visitor who
-- is not signed in sees the order as before. Each card also says why it came first.
create function public.language_names(p_code text) returns text[] language sql immutable set search_path='' as $$
 select case lower(coalesce(p_code,''))
  when 'en' then array['en','영어','english'] when 'zh' then array['zh','중국어','chinese'] when 'ja' then array['ja','일본어','japanese']
  when 'es' then array['es','스페인어','spanish'] when 'vi' then array['vi','베트남어','vietnamese'] when 'th' then array['th','태국어','thai']
  when 'fr' then array['fr','프랑스어','french'] when 'de' then array['de','독일어','german'] when 'ru' then array['ru','러시아어','russian']
  when 'pt' then array['pt','포르투갈어','portuguese'] when 'id' then array['id','인도네시아어','indonesian'] when 'it' then array['it','이탈리아어','italian']
  when 'sv' then array['sv','스웨덴어','swedish'] when 'ar' then array['ar','아랍어','arabic'] when 'hi' then array['hi','힌디어','hindi']
  when 'tr' then array['tr','터키어','turkish'] when 'mn' then array['mn','몽골어','mongolian'] when 'tl' then array['tl','필리핀어','타갈로그어','filipino','tagalog']
  else '{}'::text[] end
$$;
-- The language most people of a country are at home in, for a profile that names a country and no language.
create function public.country_language(p_country text) returns text language sql immutable set search_path='' as $$
 select case
  when upper(coalesce(p_country,'')) in ('US','GB','AU','CA','NZ','IE','SG','IN','PH','ZA','NG','MY') then 'en'
  when upper(p_country) in ('CN','TW','HK','MO') then 'zh' when upper(p_country)='JP' then 'ja'
  when upper(p_country) in ('ES','MX','AR','CO','CL','PE','VE','EC','GT','CU','BO','DO','UY','PY','CR','PA') then 'es'
  when upper(p_country)='VN' then 'vi' when upper(p_country)='TH' then 'th' when upper(p_country) in ('FR','BE') then 'fr'
  when upper(p_country) in ('DE','AT','CH') then 'de' when upper(p_country) in ('RU','KZ','BY') then 'ru'
  when upper(p_country) in ('BR','PT') then 'pt' when upper(p_country)='ID' then 'id' when upper(p_country)='IT' then 'it'
  when upper(p_country)='SE' then 'sv' when upper(p_country) in ('SA','AE','EG') then 'ar' when upper(p_country)='TR' then 'tr' when upper(p_country)='MN' then 'mn'
  else null end
$$;
-- What is known of the person looking, from their own profile only. Null for a visitor.
create function public.viewer_taste() returns jsonb language sql stable security definer set search_path='' as $$
 select (select jsonb_build_object(
   'langs', coalesce((select jsonb_agg(distinct code) from (
       select lower(p.native_language) as code
       union all select nullif(m.communication_language,'')
       union all select x->>'language' from jsonb_array_elements(coalesce(m.languages,'[]'::jsonb)) x where x->>'level' in ('B2','C1','C2','native')
       union all select public.country_language(p.display_flag::text)) c
     where code is not null and code not in ('','ko')),'[]'::jsonb),
   'level', case p.korean_level::text when 'beginner' then '입문' when 'elementary' then '초급' when 'intermediate' then '중급' when 'advanced' then '고급' when 'topik1' then '초급' when 'topik2' then '중급' end,
   'interests', coalesce(to_jsonb(m.interests),'[]'::jsonb), 'goals', coalesce(to_jsonb(m.goals),'[]'::jsonb))
  from public.profiles p left join public.matching_profiles m on m.profile_id=p.id where p.id=auth.uid())
$$;
-- How much a lesson or a teacher has to do with that person, and why: "lang:en", "level:초급", "interest:여행", "goal:시험 준비".
create function public.viewer_fit(p_taste jsonb, p_text text, p_level text, p_langs text[]) returns jsonb language plpgsql immutable set search_path='' as $$
declare reasons text[] := '{}'; score int := 0; body text := lower(coalesce(p_text,'')); item text; found int := 0;
begin
 if p_taste is null then return jsonb_build_object('score',0,'reasons','[]'::jsonb); end if;
 for item in select jsonb_array_elements_text(p_taste->'langs') loop
  if exists(select 1 from unnest(coalesce(p_langs,'{}'::text[])) have where lower(trim(have))=any(public.language_names(item))) then
   reasons := reasons || ('lang:'||item); score := score+30; exit;
  end if;
 end loop;
 if coalesce(p_taste->>'level','')<>'' then
  if strpos(coalesce(p_level,''),p_taste->>'level')>0 then reasons := reasons || ('level:'||(p_taste->>'level')); score := score+20;
  elsif coalesce(p_level,'') ~ '^\s*$|누구나|전체' then score := score+5; end if;
 end if;
 for item in select jsonb_array_elements_text(p_taste->'interests') loop
  exit when found>=2;
  if body ~ (case item when '여행' then '여행|관광|travel|trip' when '음악' then '음악|k.?pop|노래|가사|music|song' when '드라마·영화' then '드라마|영화|drama|movie|film'
    when '음식' then '음식|요리|맛집|food|cook' when '문화·역사' then '문화|역사|culture|history' when '독서' then '독서|책|읽기|book|reading' when '게임' then '게임|game'
    when '운동' then '운동|스포츠|sport' when '일·비즈니스' then '비즈니스|직장|회사|업무|business|work' when '일상생활' then '일상|생활|daily|everyday'
    when '예술' then '예술|미술|그림' when '기술' then '기술|코딩|tech' else lower(item) end) then
   reasons := reasons || ('interest:'||item); score := score+10; found := found+1;
  end if;
 end loop;
 found := 0;
 for item in select jsonb_array_elements_text(p_taste->'goals') loop
  exit when found>=2;
  if body ~ (case item when '일상 회화' then '일상|회화|대화|말하기|conversation|speaking' when '여행 회화' then '여행|관광|travel' when '시험 준비' then '시험|topik|토픽|exam'
    when '취업·비즈니스' then '취업|면접|직장|비즈니스|business|interview' when '발음 개선' then '발음|pronunciation' when '문법·쓰기' then '문법|쓰기|작문|grammar|writing'
    else '문화|역사|culture|history' end) then
   reasons := reasons || ('goal:'||item); score := score+10; found := found+1;
  end if;
 end loop;
 return jsonb_build_object('score',score,'reasons',to_jsonb(reasons));
end $$;
revoke all on function public.viewer_taste() from public, anon;
grant execute on function public.viewer_taste() to authenticated, service_role;

CREATE OR REPLACE FUNCTION public.public_lesson_catalog(p_filters jsonb DEFAULT '{}'::jsonb, p_lesson uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
with viewer as materialized (select public.viewer_taste() as taste), catalog as (
 select l.id,l.teacher_id,l.title,l.description,l.category,l.level,l.type,l.price,l.currency,
 l.duration_minutes,l.capacity,l.image_url,l.scheduling_mode,l.supported_languages,l.created_at,
 l.language,
 p.name as teacher_name,
 coalesce((select m.languages from public.matching_profiles m where m.profile_id=l.teacher_id and m.languages_public),'[]'::jsonb) as teacher_languages,
 (select t.intro_video_url from public.teacher_profiles t where t.profile_id=l.teacher_id and t.intro_video_url ~* '^https://') as teacher_video,
 case when l.video_url ~* '^https://' then l.video_url end as lesson_video,
 coalesce(sl.sessions,'[]'::jsonb) as sessions,sl.next_start
 from public.teacher_lessons l join public.profiles p on p.id=l.teacher_id
 join public.teacher_applications a on a.profile_id=l.teacher_id and a.status='approved'
 left join lateral (
   select jsonb_agg(jsonb_build_object('id',x.id,'start',x.scheduled_at,'duration',x.duration_minutes,'capacity',x.capacity,'remaining',x.remaining) order by x.scheduled_at,x.id) as sessions,
   min(x.scheduled_at) filter(where x.remaining>0) as next_start
   from (select s.id,s.scheduled_at,s.duration_minutes,s.capacity,
     greatest(0,s.capacity-(select count(*) from public.enrollments e where e.session_id=s.id and (e.status in ('confirmed','completed') or (e.status='pending_payment' and e.expires_at>now())))) as remaining
     from public.lesson_sessions s where s.teacher_lesson_id=l.id and s.teacher_id=l.teacher_id
     and s.status='scheduled' and s.scheduled_at>now()
     and (s.scheduled_at at time zone 'Asia/Seoul')::date <= (now() at time zone 'Asia/Seoul')::date+180
   ) x
 ) sl on true
 where l.is_published and p.role='teacher' and public.marketplace_teacher_visible(l.teacher_id)
), filtered as (
 select c.*, (select min((s->>'start')::timestamptz) from jsonb_array_elements(c.sessions) s
   where (s->>'remaining')::int>0 and (coalesce(p_filters->>'day','')='' or ((s->>'start')::timestamptz at time zone 'Asia/Seoul')::date::text=p_filters->>'day')) as matching_start,
   public.viewer_fit(v.taste, concat_ws(' ',c.title,c.category,c.description), c.level,
     c.supported_languages || array[coalesce(c.language,'')] || array(select x->>'language' from jsonb_array_elements(c.teacher_languages) x where x->>'level' in ('B1','B2','C1','C2','native'))) as fit
 from catalog c cross join viewer v where (p_lesson is null or c.id=p_lesson)
 and (p_lesson is not null or (
   (coalesce(p_filters->>'type','group')='all' or c.type::text=coalesce(p_filters->>'type','group'))
   and (coalesce(p_filters->>'no1on1','')<>'true' or c.type<>'1on1')
   and (coalesce(p_filters->>'category','')='' or c.category=p_filters->>'category')
   and (coalesce(p_filters->>'level','')='' or coalesce(nullif(c.level,''),'누구나')=p_filters->>'level')
   and not exists(select 1 from regexp_split_to_table(lower(trim(coalesce(p_filters->>'q',''))), '\s+') term
     where term<>'' and strpos(lower(concat_ws(' ',c.title,c.category,c.description)),term)=0)
   and (coalesce(p_filters->>'price','all')='all' or (c.currency='KRW' and (
     (p_filters->>'price'='free' and c.price=0) or (p_filters->>'price'='low' and c.price<=20000)
     or (p_filters->>'price'='mid' and c.price>20000 and c.price<=40000) or (p_filters->>'price'='high' and c.price>40000))))
   and (coalesce(p_filters->>'day','')='' or exists(select 1 from jsonb_array_elements(c.sessions) s
     where ((s->>'start')::timestamptz at time zone 'Asia/Seoul')::date::text=p_filters->>'day' and (s->>'remaining')::int>0))
   and (coalesce(p_filters->>'scheduled','false')<>'true' or c.next_start is not null)
 ))
), page as (
 select * from filtered order by
 case when p_filters->>'sort'='fit' then (fit->>'score')::int end desc nulls last,
 case when p_filters->>'sort'='price' then currency end asc,
 case when p_filters->>'sort'='price' then price end asc,
 case when coalesce(p_filters->>'sort','upcoming') in ('upcoming','fit') then matching_start end asc nulls last,
 created_at desc,id
 limit 12 offset ((greatest(1,least(coalesce(nullif(p_filters->>'page','')::int,1),100000))-1)*12)
)
select jsonb_build_object('items',coalesce((select jsonb_agg((to_jsonb(p)-'created_at'-'matching_start')||jsonb_build_object('fit',p.fit->'reasons')) from page p),'[]'::jsonb),
 'total',(select count(*) from filtered),
 'categories',coalesce((select jsonb_agg(category order by category) from (select distinct category from catalog where category is not null and category<>'') q),'[]'::jsonb),
 'levels',coalesce((select jsonb_agg(level order by level) from (select distinct coalesce(nullif(level,''),'누구나') as level from catalog) q),'[]'::jsonb));
$$;

CREATE OR REPLACE FUNCTION public.search_teachers(p_query text DEFAULT ''::text, p_specialty text DEFAULT NULL::text, p_price text DEFAULT 'all'::text, p_periods text[] DEFAULT '{}'::text[], p_sort text DEFAULT 'recommended'::text, p_page integer DEFAULT 1, p_size integer DEFAULT 8)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  with viewer as materialized (select public.viewer_taste() as taste), cards as (
    select t.profile_id as id,p.name,p.avatar_url as "avatarUrl",p.avatar_is_generated as "avatarIsGenerated",t.headline,
      t.rating_avg as "ratingAvg",t.rating_count as "ratingCount",t.is_verified as "isVerified",t.specialties,
      l.min_price as "minPrice",coalesce(b.bookings,0) as "recentBookings",
      public.viewer_fit(v.taste, concat_ws(' ',t.headline,array_to_string(t.specialties,' '),l.titles,l.categories), concat_ws(' ',l.levels,array_to_string(m.teaching_levels,' ')),
        coalesce(l.langs,'{}'::text[]) || array(select x->>'language' from jsonb_array_elements(coalesce(m.languages,'[]'::jsonb)) x where m.languages_public and x->>'level' in ('B1','B2','C1','C2','native'))) as fit
    from public.teacher_profiles t join public.profiles p on p.id=t.profile_id cross join viewer v
    left join public.matching_profiles m on m.profile_id=t.profile_id
    join lateral (select min(price) as min_price,string_agg(title,' ') as titles,string_agg(distinct category,' ') as categories,string_agg(distinct coalesce(nullif(level,''),'누구나'),' ') as levels,
      (select array_agg(distinct x) from public.teacher_lessons tl cross join lateral unnest(tl.supported_languages || array[coalesce(tl.language,'')]) x where tl.teacher_id=t.profile_id and tl.is_published) as langs
      from public.teacher_lessons where teacher_id=t.profile_id and is_published) l on l.min_price is not null
    left join lateral (select count(*) as bookings from public.enrollments e join public.lesson_sessions s on s.id=e.session_id where s.teacher_id=t.profile_id and e.status in ('confirmed','completed','no_show') and e.created_at>=now()-interval '30 days') b on true
    where public.marketplace_teacher_visible(t.profile_id) and (p_specialty is null or p_specialty=any(t.specialties))
    and not exists(select 1 from unnest(regexp_split_to_array(lower(trim(left(coalesce(p_query,''),200))),'\s+')) term
      where term<>'' and position(term in lower(concat_ws(' ',p.name,t.headline,array_to_string(t.specialties,' '),l.titles)))=0)
    and (p_price='all' or (p_price='low' and l.min_price<=20000) or (p_price='mid' and l.min_price>20000 and l.min_price<=40000) or (p_price='high' and l.min_price>40000))
    and (coalesce(cardinality(p_periods),0)=0 or exists(select 1 from (
      select start_time,end_time from public.teacher_availability where teacher_id=t.profile_id
      union all select (w->>'start')::time,(w->>'end')::time from public.teacher_lessons product cross join lateral jsonb_array_elements(product.availability) w where product.teacher_id=t.profile_id and product.is_published and product.scheduling_mode='request'
      union all select (session.scheduled_at at time zone 'Asia/Seoul')::time,((session.scheduled_at+make_interval(mins=>session.duration_minutes)) at time zone 'Asia/Seoul')::time from public.lesson_sessions session join public.teacher_lessons product on product.id=session.teacher_lesson_id where session.teacher_id=t.profile_id and product.is_published and product.scheduling_mode='fixed' and session.status='scheduled' and session.scheduled_at>now()
    ) a where (
      ('morning'=any(p_periods) and a.start_time<'12:00' and a.end_time>'06:00') or
      ('afternoon'=any(p_periods) and a.start_time<'18:00' and a.end_time>'12:00') or
      ('evening'=any(p_periods) and a.start_time<'24:00' and a.end_time>'18:00'))))
  ), page as (
    select * from cards order by case when p_sort='price' then "minPrice" end asc nulls last,
      case when p_sort='popular' then "recentBookings" end desc nulls last,
      case when p_sort='recommended' then (fit->>'score')::int end desc nulls last,"ratingAvg" desc,"ratingCount" desc,id
    limit greatest(1,least(coalesce(p_size,8),50)) offset (greatest(1,least(coalesce(p_page,1),100000))-1)*greatest(1,least(coalesce(p_size,8),50))
  ) select jsonb_build_object('items',coalesce((select jsonb_agg((to_jsonb(page)-'fit')||jsonb_build_object('fit',page.fit->'reasons')) from page),'[]'::jsonb),'total',(select count(*) from cards))
$$;
notify pgrst, 'reload schema';
commit;
