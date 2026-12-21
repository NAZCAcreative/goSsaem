begin;
-- Every list and search in Messages is given a page at a time, filtered and ordered by the database, so a teacher with
-- many students or a school with many teachers never sends or scans a whole list for one screen.
drop function public.my_chat_people(text);
drop function public.chat_teacher_search(text);

-- One row for each person and lesson that connect them to the caller. Only used inside the function below.
create function public.chat_people_rows(p_role text) returns table(
  id uuid,name text,avatar_url text,flag text,level text,room uuid,lkey text,ltitle text,ltype text,sessions bigint,next timestamptz,last timestamptz
) language sql stable security definer set search_path='' as $$
  select p.id,p.name,p.avatar_url,p.display_flag::text,case when p_role='teacher' then p.korean_level::text end,
    (select c.id from public.chat_rooms c where c.teacher_id=s.teacher_id and c.student_id=e.student_id and not c.peer limit 1),
    coalesce(s.teacher_lesson_id::text,s.title),max(coalesce(l.title,s.title)),max(s.type::text),count(*),
    min(s.scheduled_at) filter (where e.status='confirmed' and s.status in ('scheduled','ongoing')
      and s.scheduled_at+make_interval(mins=>s.duration_minutes)>now()),
    max(s.scheduled_at) filter (where s.scheduled_at<=now())
  from public.enrollments e join public.lesson_sessions s on s.id=e.session_id
    left join public.teacher_lessons l on l.id=s.teacher_lesson_id
    join public.profiles p on p.id=case when p_role='teacher' then e.student_id else s.teacher_id end
  where ((p_role='teacher' and s.teacher_id=auth.uid()) or (p_role='student' and e.student_id=auth.uid()))
    and e.status in ('confirmed','completed','no_show')
  group by p.id,s.teacher_id,e.student_id,coalesce(s.teacher_lesson_id::text,s.title)
$$;
revoke all on function public.chat_people_rows(text) from public,anon,authenticated;

-- The people the caller has a lesson with, a page at a time. The words are looked for in the name, the Korean level
-- and the lesson titles. Views:
--   lesson  one row for each person and lesson, lessons with a class coming up first, each row carrying its lesson's
--           next and last class and number of people, so the page can be drawn under lesson headings
--   soon    people with a class to come, soonest first        recent  people by their last class, latest first
--   new     people never written to                           match   for a search beside the chats: people whose
--           chat is not already found there by their name
create function public.my_chat_people(p_role text,p_view text default 'lesson',p_query text default '',p_page integer default 1,p_size integer default 20) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare q text := lower(trim(coalesce(p_query,'')));
  size integer := greatest(1,least(coalesce(p_size,20),50));
  skip integer := (greatest(1,least(coalesce(p_page,1),100000))-1)*size;
begin
  if auth.uid() is null or p_role not in ('student','teacher') then raise exception 'Login and valid role required' using errcode='42501'; end if;
  if p_view not in ('lesson','soon','recent','new','match') then raise exception 'Unknown view' using errcode='22023'; end if;
  if length(q)>100 then raise exception 'Search too long'; end if;
  if p_view='lesson' then
    return (select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) from (
      select w.id,w.name,w.avatar_url as "avatarUrl",w.flag,w.level,w.room as "roomId",w.lkey as "lessonKey",w.ltitle as "lessonTitle",w.ltype as "lessonType",
        1 as lessons,w.sessions,w.next,w.last,w.lnext as "lessonNext",w.llast as "lessonLast",w.lmembers as "lessonMembers"
      from (select x.*,min(x.next) over l as lnext,max(x.last) over l as llast,count(*) over l as lmembers
        from public.chat_people_rows(p_role) x
        where q='' or position(q in lower(x.name))>0 or position(q in lower(x.ltitle))>0 or position(q in public.chat_level_words(x.level))>0
        window l as (partition by x.lkey)) w
      order by w.lnext nulls last,w.llast desc nulls last,w.lkey,w.name,w.id limit size offset skip
    ) r);
  end if;
  return (select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) from (
    select g.id,g.name,g.avatar_url as "avatarUrl",g.flag,g.level,g.room as "roomId",g.ltitle as "lessonTitle",g.lessons,g.next,g.last
    from (select x.id,x.name,x.avatar_url,x.flag,x.level,x.room,count(*) as lessons,min(x.next) as next,max(x.last) as last,
        (array_agg(x.ltitle order by x.next nulls last,x.last desc nulls last))[1] as ltitle,
        bool_or(position(q in lower(x.ltitle))>0) as lesson_hit
      from public.chat_people_rows(p_role) x group by x.id,x.name,x.avatar_url,x.flag,x.level,x.room) g
    where (q='' or position(q in lower(g.name))>0 or g.lesson_hit or position(q in public.chat_level_words(g.level))>0)
      and case p_view when 'soon' then g.next is not null when 'recent' then g.last is not null when 'new' then g.room is null
        else not (g.room is not null and position(q in lower(g.name))>0) end
    order by case when p_view='soon' then g.next end,case when p_view in ('recent','new') then g.last end desc nulls last,g.name,g.id
    limit size offset skip
  ) r);
end $$;

-- The words a Korean level can be searched by, in both languages.
create function public.chat_level_words(p_level text) returns text language sql immutable set search_path='' as $$
  select case p_level when 'beginner' then 'beginner 입문' when 'elementary' then 'elementary 초급' when 'intermediate' then 'intermediate 중급'
    when 'advanced' then 'advanced 고급' when 'topik1' then 'topik i topik1 토픽 1' when 'topik2' then 'topik ii topik2 토픽 2' else '' end
$$;
revoke all on function public.chat_level_words(text) from public,anon;
grant execute on function public.chat_level_words(text) to authenticated;

-- The school's teachers, a page at a time (see 0157 for what the words are looked for in).
create function public.chat_teacher_search(p_query text default '',p_page integer default 1,p_size integer default 20) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare q text := lower(trim(coalesce(p_query,'')));
  size integer := greatest(1,least(coalesce(p_size,20),50));
  skip integer := (greatest(1,least(coalesce(p_page,1),100000))-1)*size;
begin
  if auth.uid() is null then raise exception 'Login required' using errcode='42501'; end if;
  if length(q)>100 then raise exception 'Search too long'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) from (
    select p.id,p.name,p.avatar_url as "avatarUrl",t.headline,coalesce(t.specialties[1:3],'{}') as specialties,
      (select c.id from public.chat_rooms c where (c.teacher_id=p.id and c.student_id=auth.uid()) or (c.teacher_id=auth.uid() and c.student_id=p.id) limit 1) as "roomId"
    from public.profiles p join public.teacher_profiles t on t.profile_id=p.id
    where p.role='teacher' and p.id<>auth.uid() and public.marketplace_teacher_visible(p.id)
      and (q='' or position(q in lower(p.name))>0 or position(q in lower(coalesce(t.headline,'')))>0
        or exists(select 1 from unnest(t.specialties) s where position(q in lower(s))>0)
        or exists(select 1 from public.teacher_lessons l where l.teacher_id=p.id and l.is_published and position(q in lower(l.title))>0))
    order by t.featured_rank nulls last,t.rating_count desc,p.name,p.id limit size offset skip
  ) r);
end $$;

revoke all on function public.my_chat_people(text,text,text,integer,integer),public.chat_teacher_search(text,integer,integer) from public,anon;
grant execute on function public.my_chat_people(text,text,text,integer,integer),public.chat_teacher_search(text,integer,integer) to authenticated;
notify pgrst,'reload schema';
commit;
