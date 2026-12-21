begin;
-- For Messages: the people a member has a lesson with (booked, taken or missed), one row for each person and lesson,
-- so they can be found without knowing a name: by lesson, by when the next or the last class is, or by whether a chat exists.
-- A teacher gets students (with their Korean level), a student gets teachers.
create function public.my_chat_people(p_role text) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null or p_role not in ('student','teacher') then raise exception 'Login and valid role required' using errcode='42501'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) from (
    select p.id,p.name,p.avatar_url as "avatarUrl",p.display_flag as flag,
      case when p_role='teacher' then p.korean_level end as level,
      coalesce(s.teacher_lesson_id::text,s.title) as "lessonKey",
      max(coalesce(l.title,s.title)) as "lessonTitle",max(s.type::text) as "lessonType",
      count(*) as sessions,
      min(s.scheduled_at) filter (where e.status='confirmed' and s.status in ('scheduled','ongoing')
        and s.scheduled_at+make_interval(mins=>s.duration_minutes)>now()) as next,
      max(s.scheduled_at) filter (where s.scheduled_at<=now()) as last,
      (select c.id from public.chat_rooms c where c.teacher_id=s.teacher_id and c.student_id=e.student_id limit 1) as "roomId"
    from public.enrollments e join public.lesson_sessions s on s.id=e.session_id
      left join public.teacher_lessons l on l.id=s.teacher_lesson_id
      join public.profiles p on p.id=case when p_role='teacher' then e.student_id else s.teacher_id end
    where ((p_role='teacher' and s.teacher_id=auth.uid()) or (p_role='student' and e.student_id=auth.uid()))
      and e.status in ('confirmed','completed','no_show')
    group by p.id,s.teacher_id,e.student_id,coalesce(s.teacher_lesson_id::text,s.title)
    order by max(s.scheduled_at) desc,p.id limit 500
  ) r);
end $$;
revoke all on function public.my_chat_people(text) from public,anon;
grant execute on function public.my_chat_people(text) to authenticated;
notify pgrst,'reload schema';
commit;
