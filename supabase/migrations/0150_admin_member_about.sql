begin;
-- A member's page for the administrators shows what the member told us about themselves, in one place: where they
-- are (flag, time zone), the first-visit answers (gender, age, why and how they learn), their card (nickname,
-- introduction, favourite word, what they love about Korea) and their matching answers (languages, interests, goals,
-- lesson styles, traits, MBTI), with how they sign in and when they joined. Read-only, administrators only.
create or replace function public.admin_member(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path to '' as $function$
declare result jsonb;
begin
  if not public.admin_is_authorized() then raise exception 'Admin access required' using errcode='42501'; end if;
  select jsonb_build_object('profile',to_jsonb(p),'email',u.email,'lastSignInAt',u.last_sign_in_at,
    'teacher',to_jsonb(t),'application',to_jsonb(a),'note',coalesce(n.note,''),'noteUpdatedAt',n.updated_at,
    'bookings',(select count(*) from public.enrollments where student_id=p.id),
    'lessons',(select count(*) from public.teacher_lessons where teacher_id=p.id),
    'sessions',(select count(*) from public.lesson_sessions where teacher_id=p.id),
    'reviews',(select count(*) from public.reviews where teacher_id=p.id or student_id=p.id),
    'about',jsonb_build_object(
      'joinedAt',p.created_at,
      'providers',coalesce(u.raw_app_meta_data->'providers','[]'::jsonb),
      'timeZone',(select time_zone from public.account_preferences where user_id=p.id),
      'flagCountry',coalesce((select flag_country from public.account_preferences where user_id=p.id), p.display_flag),
      'welcome',(select jsonb_build_object('gender',w.gender,'ageGroup',w.age_group,'reasons',to_jsonb(w.reasons),'methods',to_jsonb(w.methods)) from public.student_welcome w where w.student_id=p.id),
      'card',(select jsonb_build_object('nickname',c.nickname,'intro',c.intro,'favoriteWord',c.favorite_word,'interests',to_jsonb(c.interests),'isPublic',c.is_public) from public.student_cards c where c.student_id=p.id),
      'matching',(select jsonb_build_object('languages',m.languages,'communicationLanguage',m.communication_language,'interests',to_jsonb(m.interests),'goals',to_jsonb(m.goals),
        'styles',to_jsonb(m.styles),'traits',to_jsonb(m.traits),'mbti',m.mbti,'enabled',m.matching_enabled) from public.matching_profiles m where m.profile_id=p.id),
      'lastSeenAt',(select seen_at from public.presence_seen where profile_id=p.id),
      'daysSeen',(select count(distinct (hour at time zone 'Asia/Seoul')::date) from public.presence_hours where profile_id=p.id and hour > now() - interval '30 days')),
    'form',case when t.profile_id is null then null else jsonb_build_object(
      'timeZone',(select time_zone from public.account_preferences where user_id=p.id),
      'languages',coalesce((select languages from public.matching_profiles where profile_id=p.id),'[]'::jsonb),
      'teachingLevels',coalesce((select to_jsonb(teaching_levels) from public.matching_profiles where profile_id=p.id),'[]'::jsonb)) end,
    'credentials',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'kind',c.kind,'detail',c.detail,'status',c.status,
      'feedback',c.feedback,'filePath',c.file_path,'createdAt',c.created_at,'reviewedAt',c.reviewed_at) order by c.created_at)
      from public.teacher_credentials c where c.teacher_id=p.id),'[]'::jsonb))
    into result from public.profiles p join auth.users u on u.id=p.id
    left join public.teacher_profiles t on t.profile_id=p.id left join public.admin_profile_notes n on n.profile_id=p.id left join public.teacher_applications a on a.profile_id=p.id where p.id=p_id;
  if result is null then raise exception 'Member not found' using errcode='P0002'; end if;
  return result;
end;
$function$;
notify pgrst, 'reload schema';
commit;
