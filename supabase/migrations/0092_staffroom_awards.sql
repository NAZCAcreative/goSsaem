begin;

create function public.ssaem_award_month() returns date language sql stable set search_path='' as $$
  select date_trunc('month', now() at time zone 'Asia/Seoul')::date
$$;

create table public.staffroom_shares (
  material_id uuid primary key references public.materials(id) on delete cascade,
  note text not null check (length(trim(note)) between 1 and 500),
  shared_at timestamptz not null default now()
);
-- Keep past recommendations when the original file is removed.
create table public.staffroom_recommendations (
  id bigint generated always as identity primary key,
  material_id uuid references public.materials(id) on delete set null,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  voter_id uuid references public.profiles(id) on delete set null,
  award_month date not null default public.ssaem_award_month(),
  unique(material_id, voter_id), check (teacher_id <> voter_id)
);
create index staffroom_month_teacher on public.staffroom_recommendations(award_month, teacher_id);
create table public.student_teacher_votes (
  id bigint generated always as identity primary key,
  award_month date not null default public.ssaem_award_month(),
  student_id uuid references public.profiles(id) on delete set null,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  unique(award_month, student_id), check (teacher_id <> student_id)
);
alter table public.staffroom_shares enable row level security;
alter table public.staffroom_recommendations enable row level security;
alter table public.student_teacher_votes enable row level security;
revoke all on public.staffroom_shares,public.staffroom_recommendations,public.student_teacher_votes from public,anon,authenticated;

create function public.staffroom_member() returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.profiles where id=auth.uid() and role='teacher' and public.account_is_active(id))
$$;
create function public.share_staffroom_material(p_material uuid,p_note text) returns void language plpgsql security definer set search_path='' as $$
begin
  if not public.staffroom_member() or not exists(select 1 from public.materials where id=p_material and teacher_id=auth.uid()) then
    raise exception 'Teacher and own material required' using errcode='42501';
  end if;
  insert into public.staffroom_shares(material_id,note) values(p_material,trim(p_note))
    on conflict(material_id) do update set note=excluded.note;
end $$;

create function public.can_read_staffroom_file(p_path text) returns boolean language sql stable security definer set search_path='' as $$
  select public.staffroom_member() and exists(
    select 1 from public.staffroom_shares s join public.materials m on m.id=s.material_id
    where m.file_url=p_path and split_part(p_path,'/',1)=m.teacher_id::text and public.account_is_active(m.teacher_id))
$$;
create policy staffroom_shared_files on storage.objects for select to authenticated
  using(bucket_id='materials' and public.can_read_staffroom_file(name));

create function public.staffroom_materials(p_page integer default 0) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not public.staffroom_member() then raise exception 'Teacher required' using errcode='42501'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(item) order by item.votes desc,item.shared_at desc,item.id),'[]'::jsonb) from (
    select m.id,m.file_name,m.file_url,s.note,s.shared_at,p.name,p.id=auth.uid() as own,
      count(r.id) as votes,coalesce(bool_or(r.voter_id=auth.uid()),false) as recommended
    from public.staffroom_shares s join public.materials m on m.id=s.material_id join public.profiles p on p.id=m.teacher_id
    left join public.staffroom_recommendations r on r.material_id=m.id
    where public.account_is_active(p.id) group by m.id,s.material_id,p.id
    order by votes desc,s.shared_at desc,m.id limit 20 offset greatest(0,p_page)::bigint*20
  ) item);
end $$;
create function public.recommend_staffroom_material(p_material uuid) returns void language plpgsql security definer set search_path='' as $$
declare author uuid;
begin
  select m.teacher_id into author from public.staffroom_shares s join public.materials m on m.id=s.material_id where s.material_id=p_material;
  if not public.staffroom_member() or author is null or author=auth.uid() or not public.account_is_active(author) then
    raise exception 'Another teacher shared material required' using errcode='42501';
  end if;
  insert into public.staffroom_recommendations(material_id,teacher_id,voter_id) values(p_material,author,auth.uid())
    on conflict(material_id,voter_id) do nothing;
end $$;

create function public.my_student_teacher_vote() returns uuid language sql stable security definer set search_path='' as $$
  select teacher_id from public.student_teacher_votes where student_id=auth.uid() and award_month=public.ssaem_award_month()
$$;
create function public.vote_student_teacher(p_teacher uuid) returns void language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from public.profiles where id=auth.uid() and role='student' and public.account_is_active(id))
    or not public.marketplace_teacher_visible(p_teacher) or not exists(select 1 from public.profiles where id=p_teacher and role='teacher') then
    raise exception 'Student and public teacher required' using errcode='42501';
  end if;
  insert into public.student_teacher_votes(student_id,teacher_id) values(auth.uid(),p_teacher)
    on conflict(award_month,student_id) do update set teacher_id=excluded.teacher_id;
end $$;

-- The database supplies every ballot month. Only closed Seoul calendar months can be published.
create function public.monthly_ssaem_awards(p_month date default null) returns jsonb language sql stable security definer set search_path='' as $$
  with period as (
    select coalesce(date_trunc('month',p_month::timestamp)::date,(public.ssaem_award_month()-interval '1 month')::date) as month
  ), scores as (
    select 'peer' as category,teacher_id,count(*) as votes from public.staffroom_recommendations,period
      where award_month=month and month<public.ssaem_award_month() group by teacher_id
    union all
    select 'student',teacher_id,count(*) from public.student_teacher_votes,period
      where award_month=month and month<public.ssaem_award_month() group by teacher_id
  ), ranked as (
    select scores.*,rank() over(partition by category order by votes desc) as place from scores
    where public.marketplace_teacher_visible(teacher_id)
  )
  select jsonb_build_object('month',month,'winners',coalesce((select jsonb_agg(jsonb_build_object(
    'category',category,'id',p.id,'name',p.name,'votes',votes) order by category,p.name,p.id)
    from ranked join public.profiles p on p.id=teacher_id where place=1),'[]'::jsonb)) from period
$$;
revoke all on function public.staffroom_member(),public.share_staffroom_material(uuid,text),public.can_read_staffroom_file(text),
  public.staffroom_materials(integer),public.recommend_staffroom_material(uuid),public.my_student_teacher_vote(),public.vote_student_teacher(uuid) from public,anon;
grant execute on function public.staffroom_member(),public.share_staffroom_material(uuid,text),public.can_read_staffroom_file(text),
  public.staffroom_materials(integer),public.recommend_staffroom_material(uuid),public.my_student_teacher_vote(),public.vote_student_teacher(uuid) to authenticated;
revoke all on function public.monthly_ssaem_awards(date) from public;
grant execute on function public.monthly_ssaem_awards(date) to anon,authenticated;
notify pgrst,'reload schema';
commit;
