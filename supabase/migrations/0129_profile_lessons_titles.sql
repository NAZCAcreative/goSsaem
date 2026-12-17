-- A teacher's search card lists each open lesson, so the public summary also carries its title, price and size.
begin;
create or replace function public.public_profile_lessons(p_teachers uuid[]) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('teacher_id',l.teacher_id,'lesson_id',l.id,'lesson_type',l.type,'title',l.title,'price',l.price,'capacity',l.capacity,
   'next_start',slot.value->>'start','remaining',(slot.value->>'remaining')::int)),'[]'::jsonb)
 from public.teacher_lessons l
 cross join lateral jsonb_array_elements(public.public_lesson_catalog('{}'::jsonb,l.id)->'items') listed
 left join lateral (select value from jsonb_array_elements(listed->'sessions') where (value->>'remaining')::integer>0
   order by (value->>'start')::timestamptz limit 1) slot on true
 where l.is_published and l.teacher_id=any(p_teachers[1:50]) and public.portfolio_teacher_approved(l.teacher_id)
$$;
revoke all on function public.public_profile_lessons(uuid[]) from public;
grant execute on function public.public_profile_lessons(uuid[]) to anon,authenticated;
notify pgrst,'reload schema';
commit;
