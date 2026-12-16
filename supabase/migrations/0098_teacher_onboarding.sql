begin;

-- The teacher application becomes a short form filled in step by step, and credentials earn badges.
-- What the form asks is kept where the public profile already reads it (profiles, teacher_profiles, matching_profiles,
-- account_preferences); only what is new gets a column here. Joining is approved apart from each credential:
-- a teacher without a certificate can still be approved, and a badge can be asked for at any time later.
alter table public.teacher_profiles add column online_experience boolean;
alter table public.teacher_applications
  add column terms_agreed_at timestamptz, add column media_consent_at timestamptz, add column submitted_at timestamptz;

create table public.teacher_credentials(
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teacher_profiles(profile_id) on delete cascade,
  kind text not null check(kind in ('korean_teacher_license','degree','training_course')),
  detail text not null default '' check(char_length(detail)<=80),
  file_path text not null,
  status text not null default 'pending' check(status in ('pending','approved','rejected')),
  feedback text not null default '' check(char_length(feedback)<=500),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique(teacher_id,kind),
  check(file_path ~ ('^'||teacher_id::text||'/[0-9a-f-]{36}\.(pdf|jpg|png|webp)$'))
);
alter table public.teacher_credentials enable row level security;
-- Anyone may see that a badge was approved, never the evidence or the reviewer's words: those columns are not granted.
revoke all on public.teacher_credentials from public,anon,authenticated;
grant select(id,teacher_id,kind,detail,status) on public.teacher_credentials to anon,authenticated;
create policy teacher_credentials_read on public.teacher_credentials for select using(status='approved' or teacher_id=(select auth.uid()));

-- Evidence files: the teacher's own folder, read back only by the teacher and the administrators.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
  ('teacher-credentials','teacher-credentials',false,10485760,array['application/pdf','image/jpeg','image/png','image/webp'])
  on conflict(id) do nothing;
create policy teacher_credential_file_insert on storage.objects for insert to authenticated with check
  (bucket_id='teacher-credentials' and (storage.foldername(name))[1]=auth.uid()::text and exists(select 1 from public.teacher_profiles where profile_id=auth.uid()));
create policy teacher_credential_file_select on storage.objects for select to authenticated using
  (bucket_id='teacher-credentials' and ((storage.foldername(name))[1]=auth.uid()::text or public.admin_is_authorized()));
create policy teacher_credential_file_delete on storage.objects for delete to authenticated using
  (bucket_id='teacher-credentials' and (storage.foldername(name))[1]=auth.uid()::text);

-- Everything the form shows, in one read.
create function public.my_teacher_application_form() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if auth.uid() is null or not exists(select 1 from public.profiles where id=auth.uid() and role='teacher') then
    raise exception 'Teacher account required' using errcode='42501';
  end if;
  select jsonb_build_object(
    'status',a.status,'feedback',a.feedback,'reviewed_at',a.reviewed_at,'updated_at',a.updated_at,
    'name',p.name,'avatarUrl',p.avatar_url,'avatarIsGenerated',p.avatar_is_generated,
    'country',coalesce(t.country,''),'timeZone',coalesce(f.time_zone,''),
    'languages',coalesce(m.languages,'[]'::jsonb),'teachingLevels',coalesce(to_jsonb(m.teaching_levels),'[]'::jsonb),
    'specialties',to_jsonb(t.specialties),'yearsExperience',t.years_experience,'onlineExperience',t.online_experience,
    'headline',coalesce(t.headline,''),'bio',coalesce(t.bio,''),'introVideoUrl',coalesce(t.intro_video_url,''),
    'termsAgreed',a.terms_agreed_at is not null,'mediaConsent',a.media_consent_at is not null,
    'credentials',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'kind',c.kind,'detail',c.detail,'status',c.status,
      'feedback',c.feedback,'filePath',c.file_path) order by c.created_at) from public.teacher_credentials c where c.teacher_id=t.profile_id),'[]'::jsonb))
    into result
    from public.teacher_profiles t join public.profiles p on p.id=t.profile_id
    join public.teacher_applications a on a.profile_id=t.profile_id
    left join public.matching_profiles m on m.profile_id=t.profile_id
    left join public.account_preferences f on f.user_id=t.profile_id
    where t.profile_id=auth.uid();
  if result is null then raise exception 'Teacher not found' using errcode='P0002'; end if;
  return result;
end $$;

-- Saves the answers that are given and leaves the rest alone, so each step saves only its own.
create function public.save_teacher_application_form(p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid := auth.uid(); words text; list text[]; years integer;
begin
  if me is null or not exists(select 1 from public.teacher_profiles t join public.profiles p on p.id=t.profile_id where t.profile_id=me and p.role='teacher') then
    raise exception 'Teacher account required' using errcode='42501';
  end if;
  if not public.account_is_active(me) then raise exception 'Account restricted; contact support' using errcode='42501'; end if;
  if jsonb_typeof(p_data) is distinct from 'object' then raise exception 'Form data required' using errcode='22023'; end if;
  if p_data ? 'name' then
    words := btrim(coalesce(p_data->>'name',''));
    if char_length(words) not between 1 and 40 then raise exception '이름을 1~40자로 입력해주세요.' using errcode='22023'; end if;
    update public.profiles set name=words where id=me and name is distinct from words;
  end if;
  if p_data ? 'country' then
    words := coalesce(p_data->>'country','');
    if words !~ '^[A-Z]{2}$' then raise exception '거주 국가를 선택해주세요.' using errcode='22023'; end if;
    update public.teacher_profiles set country=words where profile_id=me;
  end if;
  if p_data ? 'timeZone' then
    words := coalesce(p_data->>'timeZone','');
    if not exists(select 1 from pg_catalog.pg_timezone_names where name=words) then raise exception '시간대를 선택해주세요.' using errcode='22023'; end if;
    insert into public.account_preferences(user_id,time_zone) values(me,words)
      on conflict(user_id) do update set time_zone=excluded.time_zone,updated_at=now();
  end if;
  if p_data ? 'languages' then
    if not coalesce(public.valid_matching_languages(p_data->'languages'),false) then raise exception '언어와 수준을 다시 선택해주세요.' using errcode='22023'; end if;
    -- A teacher's languages are part of the public profile from the start; the teacher can hide them later.
    insert into public.matching_profiles(profile_id,languages,languages_public) values(me,p_data->'languages',true)
      on conflict(profile_id) do update set languages=excluded.languages;
  end if;
  if p_data ? 'teachingLevels' then
    if jsonb_typeof(p_data->'teachingLevels') is distinct from 'array' then raise exception '지도 레벨을 선택해주세요.' using errcode='22023'; end if;
    select coalesce(array_agg(distinct x),'{}') into list from jsonb_array_elements_text(p_data->'teachingLevels') x;
    if not list <@ array['입문','초급','중급','고급'] then raise exception '지도 레벨을 다시 선택해주세요.' using errcode='22023'; end if;
    insert into public.matching_profiles(profile_id,teaching_levels,languages_public) values(me,list,true)
      on conflict(profile_id) do update set teaching_levels=excluded.teaching_levels;
  end if;
  if p_data ? 'specialties' then
    if jsonb_typeof(p_data->'specialties') is distinct from 'array' then raise exception '전문 분야를 선택해주세요.' using errcode='22023'; end if;
    select coalesce(array_agg(distinct btrim(x)),'{}') into list from jsonb_array_elements_text(p_data->'specialties') x where btrim(x)<>'';
    if cardinality(list)>8 or exists(select 1 from unnest(list) x where char_length(x)>30) then raise exception '전문 분야는 8개까지 선택할 수 있습니다.' using errcode='22023'; end if;
    update public.teacher_profiles set specialties=list where profile_id=me;
  end if;
  if p_data ? 'yearsExperience' then
    if jsonb_typeof(p_data->'yearsExperience') is distinct from 'number' then raise exception '교육 경력을 선택해주세요.' using errcode='22023'; end if;
    years := (p_data->>'yearsExperience')::numeric::integer;
    if years not between 0 and 60 then raise exception '교육 경력을 다시 선택해주세요.' using errcode='22023'; end if;
    update public.teacher_profiles set years_experience=years where profile_id=me;
  end if;
  if p_data ? 'onlineExperience' then
    if jsonb_typeof(p_data->'onlineExperience') is distinct from 'boolean' then raise exception '온라인 수업 경험을 선택해주세요.' using errcode='22023'; end if;
    update public.teacher_profiles set online_experience=(p_data->>'onlineExperience')::boolean where profile_id=me;
  end if;
  if p_data ? 'headline' then
    words := btrim(coalesce(p_data->>'headline',''));
    if char_length(words)>160 then raise exception '한 줄 소개는 160자까지 쓸 수 있습니다.' using errcode='22023'; end if;
    update public.teacher_profiles set headline=words where profile_id=me;
  end if;
  if p_data ? 'bio' then
    words := btrim(coalesce(p_data->>'bio',''));
    if char_length(words)>500 then raise exception '자기소개는 500자까지 쓸 수 있습니다.' using errcode='22023'; end if;
    update public.teacher_profiles set bio=words where profile_id=me;
  end if;
  if p_data ? 'introVideoUrl' then
    words := btrim(coalesce(p_data->>'introVideoUrl',''));
    if words<>'' and (char_length(words)>500 or words !~ '^https://[^\s@]+$') then raise exception '영상 주소는 https://로 시작하는 링크로 입력해주세요.' using errcode='22023'; end if;
    update public.teacher_profiles set intro_video_url=nullif(words,'') where profile_id=me;
  end if;
  -- An agreement keeps the moment it was first given; taking it back clears it.
  if p_data ? 'termsAgreed' then
    update public.teacher_applications set terms_agreed_at=case when (p_data->>'termsAgreed')::boolean then coalesce(terms_agreed_at,now()) end where profile_id=me;
  end if;
  if p_data ? 'mediaConsent' then
    update public.teacher_applications set media_consent_at=case when (p_data->>'mediaConsent')::boolean then coalesce(media_consent_at,now()) end where profile_id=me;
  end if;
  return public.my_teacher_application_form();
end $$;

-- Submitting now needs the whole form. What is missing is named, so the teacher knows which step to open.
create or replace function public.submit_teacher_application(p_expected timestamptz) returns jsonb
language plpgsql security definer set search_path='' as $$
declare previous public.teacher_applications; result public.teacher_applications; missing text[] := '{}';
  p public.profiles; t public.teacher_profiles; m public.matching_profiles;
begin
  if auth.uid() is null or not exists(select 1 from public.profiles where id=auth.uid() and role='teacher') then
    raise exception 'Teacher account required' using errcode='42501';
  end if;
  select * into previous from public.teacher_applications where profile_id=auth.uid() for update;
  if not found then raise exception 'Teacher not found' using errcode='P0002'; end if;
  if previous.updated_at is distinct from p_expected then raise exception '신청 정보가 변경되었습니다. 새로고침 후 다시 신청해주세요.' using errcode='40001'; end if;
  if previous.status not in ('not_applied','needs_changes','review_rejected') then raise exception '이미 신청했거나 승인된 상태입니다.'; end if;
  select * into p from public.profiles where id=auth.uid();
  select * into t from public.teacher_profiles where profile_id=auth.uid();
  select * into m from public.matching_profiles where profile_id=auth.uid();
  if btrim(coalesce(p.name,''))='' then missing := array_append(missing,'이름'); end if;
  if p.avatar_url is null then missing := array_append(missing,'프로필 사진'); end if;
  if coalesce(t.country,'') !~ '^[A-Z]{2}$' then missing := array_append(missing,'거주 국가'); end if;
  if not exists(select 1 from jsonb_array_elements(coalesce(m.languages,'[]'::jsonb)) x where x->>'language'='ko') then missing := array_append(missing,'한국어 수준'); end if;
  if cardinality(coalesce(m.teaching_levels,'{}'))=0 then missing := array_append(missing,'지도 레벨'); end if;
  if cardinality(t.specialties)=0 then missing := array_append(missing,'전문 분야'); end if;
  if t.years_experience is null then missing := array_append(missing,'교육 경력'); end if;
  if t.online_experience is null then missing := array_append(missing,'온라인 수업 경험'); end if;
  if btrim(coalesce(t.headline,''))='' then missing := array_append(missing,'한 줄 소개'); end if;
  if btrim(coalesce(t.bio,''))='' then missing := array_append(missing,'자기소개'); end if;
  if previous.terms_agreed_at is null or previous.media_consent_at is null then missing := array_append(missing,'약관·공개 동의'); end if;
  if cardinality(missing)>0 then
    raise exception '%', array_to_string(missing,', ')||' 항목을 채운 뒤 신청해주세요.' using errcode='22023';
  end if;
  update public.teacher_applications set status='review_pending',submitted_at=clock_timestamp(),updated_at=clock_timestamp()
    where profile_id=auth.uid() returning * into result;
  insert into public.admin_audit_logs(actor_id,action,target_id,reason,before_data,after_data)
    values(auth.uid(),case when previous.status='not_applied' then 'teacher_submit' else 'teacher_resubmit' end,auth.uid(),'Teacher submitted application',to_jsonb(previous),to_jsonb(result));
  return public.my_teacher_application();
end $$;

-- One piece of evidence per kind of badge. Sending a new file asks for the badge again.
create function public.submit_teacher_credential(p_kind text,p_detail text,p_path text) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid := auth.uid(); note text := btrim(coalesce(p_detail,''));
begin
  if me is null or not exists(select 1 from public.teacher_profiles t join public.profiles p on p.id=t.profile_id where t.profile_id=me and p.role='teacher')
    or not public.account_is_active(me) then
    raise exception 'Teacher account required' using errcode='42501';
  end if;
  if p_kind is null or p_kind not in ('korean_teacher_license','degree','training_course') then raise exception 'Unknown credential' using errcode='22023'; end if;
  if char_length(note)>80 then raise exception '설명은 80자까지 쓸 수 있습니다.' using errcode='22023'; end if;
  if p_path is null or p_path !~ ('^'||me::text||'/[0-9a-f-]{36}\.(pdf|jpg|png|webp)$') then raise exception 'Own evidence file required' using errcode='22023'; end if;
  insert into public.teacher_credentials(teacher_id,kind,detail,file_path) values(me,p_kind,note,p_path)
    on conflict(teacher_id,kind) do update set detail=excluded.detail,file_path=excluded.file_path,status='pending',feedback='',
      reviewed_by=null,reviewed_at=null,created_at=now();
  return public.my_teacher_application_form();
end $$;

create function public.remove_teacher_credential(p_kind text) returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Login required' using errcode='42501'; end if;
  delete from public.teacher_credentials where teacher_id=auth.uid() and kind=p_kind;
  return public.my_teacher_application_form();
end $$;

-- An administrator grants or refuses one badge. Refusing says why, and the teacher reads it.
create function public.admin_review_teacher_credential(p_id uuid,p_status text,p_feedback text) returns jsonb language plpgsql security definer set search_path='' as $$
declare previous public.teacher_credentials; result public.teacher_credentials; note text := btrim(coalesce(p_feedback,''));
begin
  if not public.admin_is_authorized() then raise exception 'Admin access required' using errcode='42501'; end if;
  if p_status is null or p_status not in ('approved','rejected') then raise exception 'Decision required' using errcode='22023'; end if;
  if p_status='rejected' and char_length(note)<3 then raise exception 'Feedback required' using errcode='22023'; end if;
  if char_length(note)>500 then raise exception 'Feedback too long' using errcode='22023'; end if;
  select * into previous from public.teacher_credentials where id=p_id for update;
  if not found then raise exception 'Credential not found' using errcode='P0002'; end if;
  update public.teacher_credentials set status=p_status,feedback=note,reviewed_by=auth.uid(),reviewed_at=clock_timestamp()
    where id=p_id returning * into result;
  insert into public.admin_audit_logs(actor_id,action,target_id,reason,before_data,after_data)
    values(auth.uid(),'teacher_credential',previous.teacher_id,case when p_status='approved' then 'Credential badge approved' else 'Credential badge refused: '||note end,
      to_jsonb(previous),to_jsonb(result));
  return jsonb_build_object('ok',true);
end $$;

-- The administrator's member view also carries the application form and the credentials.
create or replace function public.admin_member(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if not public.admin_is_authorized() then raise exception 'Admin access required' using errcode='42501'; end if;
  select jsonb_build_object('profile',to_jsonb(p),'email',u.email,'lastSignInAt',u.last_sign_in_at,
    'teacher',to_jsonb(t),'application',to_jsonb(a),'note',coalesce(n.note,''),'noteUpdatedAt',n.updated_at,
    'bookings',(select count(*) from public.enrollments where student_id=p.id),
    'lessons',(select count(*) from public.teacher_lessons where teacher_id=p.id),
    'sessions',(select count(*) from public.lesson_sessions where teacher_id=p.id),
    'reviews',(select count(*) from public.reviews where teacher_id=p.id or student_id=p.id),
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
$$;

revoke all on function public.my_teacher_application_form(),public.save_teacher_application_form(jsonb),public.submit_teacher_credential(text,text,text),
  public.remove_teacher_credential(text),public.admin_review_teacher_credential(uuid,text,text) from public,anon;
grant execute on function public.my_teacher_application_form(),public.save_teacher_application_form(jsonb),public.submit_teacher_credential(text,text,text),
  public.remove_teacher_credential(text),public.admin_review_teacher_credential(uuid,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
