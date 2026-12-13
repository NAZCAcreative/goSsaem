begin;

-- The MVP board in Ssaem-maru counts support by day, week, month and year, so each mark needs its time.
alter table public.staffroom_recommendations add column created_at timestamptz not null default now();
alter table public.student_teacher_votes add column voted_at timestamptz not null default now();

-- A student who moves their monthly vote to another teacher gives that teacher a new mark today.
create or replace function public.vote_student_teacher(p_teacher uuid) returns void language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from public.profiles where id=auth.uid() and role='student' and public.account_is_active(id))
    or not public.marketplace_teacher_visible(p_teacher) or not exists(select 1 from public.profiles where id=p_teacher and role='teacher') then
    raise exception 'Student and public teacher required' using errcode='42501';
  end if;
  insert into public.student_teacher_votes(student_id,teacher_id) values(auth.uid(),p_teacher)
    on conflict(award_month,student_id) do update set teacher_id=excluded.teacher_id,
      voted_at=case when public.student_teacher_votes.teacher_id=excluded.teacher_id then public.student_teacher_votes.voted_at else now() end;
end $$;

-- Running standings for teachers only: colleague recommendations plus student votes, in Seoul calendar periods.
create function public.ssaem_mvp_board() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare seoul timestamp := now() at time zone 'Asia/Seoul';
begin
  if not public.staffroom_member() then raise exception 'Teacher required' using errcode='42501'; end if;
  return (
    with spans(span,since) as (values
      ('today',date_trunc('day',seoul) at time zone 'Asia/Seoul'),('week',date_trunc('week',seoul) at time zone 'Asia/Seoul'),
      ('month',date_trunc('month',seoul) at time zone 'Asia/Seoul'),('year',date_trunc('year',seoul) at time zone 'Asia/Seoul')
    ), marks as (
      select teacher_id,created_at as marked from public.staffroom_recommendations
      union all select teacher_id,voted_at from public.student_teacher_votes
    ), ranked as (
      select span,teacher_id,count(*) as votes,row_number() over(partition by span order by count(*) desc,min(marked),teacher_id) as place
      from spans join marks on marked>=since where public.marketplace_teacher_visible(teacher_id) group by span,teacher_id
    )
    select coalesce(jsonb_object_agg(span,list),'{}'::jsonb) from (
      select span,jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'votes',votes) order by place) as list
      from ranked join public.profiles p on p.id=teacher_id where place<=5 group by span
    ) boards);
end $$;
revoke all on function public.ssaem_mvp_board() from public,anon;
grant execute on function public.ssaem_mvp_board() to authenticated;
notify pgrst,'reload schema';
commit;
