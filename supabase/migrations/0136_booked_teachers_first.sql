begin;
-- In the teacher search, a teacher whose lesson the person has booked comes before everyone else in the recommended order,
-- and the card says so. Asked for by price, rating or popularity, the order is not touched.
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
        coalesce(l.langs,'{}'::text[]) || array(select x->>'language' from jsonb_array_elements(coalesce(m.languages,'[]'::jsonb)) x where m.languages_public and x->>'level' in ('B1','B2','C1','C2','native'))) as fit,
      exists(select 1 from public.enrollments mine join public.lesson_sessions held on held.id=mine.session_id where held.teacher_id=t.profile_id and mine.student_id=auth.uid()
        and (mine.status in ('confirmed','completed','no_show') or (mine.status='pending_payment' and mine.expires_at>now()))) as booked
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
      case when p_sort='recommended' then booked end desc nulls last,
      case when p_sort='recommended' then (fit->>'score')::int end desc nulls last,"ratingAvg" desc,"ratingCount" desc,id
    limit greatest(1,least(coalesce(p_size,8),50)) offset (greatest(1,least(coalesce(p_page,1),100000))-1)*greatest(1,least(coalesce(p_size,8),50))
  ) select jsonb_build_object('items',coalesce((select jsonb_agg((to_jsonb(page)-'fit')||jsonb_build_object('fit',case when page.booked then '["booked"]'::jsonb else '[]'::jsonb end||(page.fit->'reasons'))) from page),'[]'::jsonb),'total',(select count(*) from cards))
$$;
notify pgrst, 'reload schema';
commit;
