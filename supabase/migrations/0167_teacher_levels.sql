-- Teachers get one of twenty levels from what they do: sharing files that others take and recommend, answering
-- requests, writing how a file went in class, and teaching lessons. The level is kept in a table and recounted for the
-- one teacher whenever something that counts changes, so that a list never has to add it up.
begin;

create table public.teacher_activity (
  teacher_id uuid primary key references public.profiles(id) on delete cascade,
  points integer not null default 0,
  level smallint not null default 1 check (level between 1 and 20),
  shares integer not null default 0,
  downloads integer not null default 0,
  votes integer not null default 0,
  notes integer not null default 0,
  answers integer not null default 0,
  lessons integer not null default 0,
  updated_at timestamptz not null default now()
);
create index teacher_activity_rank on public.teacher_activity(points desc, teacher_id);
alter table public.teacher_activity enable row level security;
revoke all on public.teacher_activity from public, anon, authenticated;
create index staffroom_comments_author on public.staffroom_comments(author_id);
create index staffroom_recommendations_teacher on public.staffroom_recommendations(teacher_id);
create index staffroom_requests_answer on public.staffroom_requests(answer) where answer is not null;
create index lesson_sessions_teacher_done on public.lesson_sessions(teacher_id) where status = 'completed';

-- The points at which each level starts. Level 1 starts at nothing; level 20 takes years of steady work.
create function public.teacher_level_steps() returns integer[] language sql immutable set search_path='' as $$
  select array[0, 10, 30, 60, 100, 150, 220, 300, 400, 520, 660, 820, 1000, 1200, 1450, 1750, 2100, 2500, 3000, 3600]
$$;
create function public.teacher_level_for(p_points integer) returns smallint language sql immutable set search_path='' as $$
  select count(*)::smallint from unnest(public.teacher_level_steps()) step where step <= greatest(coalesce(p_points, 0), 0)
$$;
create function public.teacher_level_of(p_teacher uuid) returns smallint language sql stable security definer set search_path='' as $$
  select coalesce((select level from public.teacher_activity where teacher_id = p_teacher), 1::smallint)
$$;

-- Counts one teacher again. What counts: a shared file 10, each teacher who took one 2, each recommendation 5, a note on
-- another teacher's file 2 (once for each file), a request answered 15, a lesson taught 3.
create function public.teacher_activity_refresh(p_teacher uuid) returns void language plpgsql security definer set search_path='' as $$
declare n record; total integer;
begin
  if p_teacher is null or not exists(select 1 from public.profiles where id = p_teacher and role = 'teacher') then return; end if;
  select
    (select count(*) from public.staffroom_shares s join public.materials m on m.id = s.material_id where m.teacher_id = p_teacher)::int as shares,
    (select coalesce(sum(s.downloads), 0) from public.staffroom_shares s join public.materials m on m.id = s.material_id where m.teacher_id = p_teacher)::int as downloads,
    (select count(*) from public.staffroom_recommendations where teacher_id = p_teacher)::int as votes,
    (select count(distinct c.material_id) from public.staffroom_comments c join public.materials m on m.id = c.material_id
      where c.author_id = p_teacher and m.teacher_id <> p_teacher)::int as notes,
    (select count(*) from public.staffroom_requests q join public.materials m on m.id = q.answer
      where m.teacher_id = p_teacher and q.author_id <> p_teacher)::int as answers,
    (select count(*) from public.lesson_sessions where teacher_id = p_teacher and status = 'completed')::int as lessons
    into n;
  total := n.shares * 10 + n.downloads * 2 + n.votes * 5 + n.notes * 2 + n.answers * 15 + n.lessons * 3;
  insert into public.teacher_activity(teacher_id, points, level, shares, downloads, votes, notes, answers, lessons)
    values(p_teacher, total, public.teacher_level_for(total), n.shares, n.downloads, n.votes, n.notes, n.answers, n.lessons)
    on conflict(teacher_id) do update set points = excluded.points, level = excluded.level, shares = excluded.shares,
      downloads = excluded.downloads, votes = excluded.votes, notes = excluded.notes, answers = excluded.answers,
      lessons = excluded.lessons, updated_at = now();
end $$;

create function public.teacher_activity_touch() returns trigger language plpgsql security definer set search_path='' as $$
declare r record := case when tg_op = 'DELETE' then old else new end;
begin
  if tg_table_name = 'staffroom_shares' then
    if tg_op = 'UPDATE' and new.downloads = old.downloads then return null; end if;
    perform public.teacher_activity_refresh((select teacher_id from public.materials where id = r.material_id));
  elsif tg_table_name = 'materials' then
    perform public.teacher_activity_refresh(r.teacher_id);
  elsif tg_table_name = 'staffroom_recommendations' then
    perform public.teacher_activity_refresh(r.teacher_id);
  elsif tg_table_name = 'staffroom_comments' then
    perform public.teacher_activity_refresh(r.author_id);
  elsif tg_table_name = 'staffroom_requests' then
    if new.answer is distinct from old.answer then
      perform public.teacher_activity_refresh((select teacher_id from public.materials where id = coalesce(new.answer, old.answer)));
      if new.answer is not null and old.answer is not null then
        perform public.teacher_activity_refresh((select teacher_id from public.materials where id = old.answer));
      end if;
    end if;
  elsif tg_table_name = 'lesson_sessions' then
    if new.status is distinct from old.status and 'completed' in (new.status::text, old.status::text) then
      perform public.teacher_activity_refresh(new.teacher_id);
    end if;
  end if;
  return null;
end $$;
revoke all on function public.teacher_activity_refresh(uuid), public.teacher_activity_touch(), public.teacher_level_of(uuid) from public, anon, authenticated;
create trigger teacher_activity_touch after insert or delete or update of downloads on public.staffroom_shares for each row execute function public.teacher_activity_touch();
create trigger teacher_activity_touch after delete on public.materials for each row execute function public.teacher_activity_touch();
create trigger teacher_activity_touch after insert or delete on public.staffroom_recommendations for each row execute function public.teacher_activity_touch();
create trigger teacher_activity_touch after insert or delete on public.staffroom_comments for each row execute function public.teacher_activity_touch();
create trigger teacher_activity_touch after update of answer on public.staffroom_requests for each row execute function public.teacher_activity_touch();
create trigger teacher_activity_touch after update of status on public.lesson_sessions for each row execute function public.teacher_activity_touch();

-- A teacher's own level: where they stand, what it is made of, and how far the next level is.
create function public.my_teacher_level() returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid := public.staffroom_need_member(); a public.teacher_activity; steps integer[] := public.teacher_level_steps();
begin
  perform public.teacher_activity_refresh(me);
  select * into a from public.teacher_activity where teacher_id = me;
  return jsonb_build_object('points', a.points, 'level', a.level, 'steps', to_jsonb(steps),
    'floor', steps[a.level], 'next', case when a.level < 20 then steps[a.level + 1] end,
    'rank', (select count(*) + 1 from public.teacher_activity where points > a.points),
    'counts', jsonb_build_object('shares', a.shares, 'downloads', a.downloads, 'votes', a.votes, 'notes', a.notes, 'answers', a.answers, 'lessons', a.lessons));
end $$;

-- The teachers who have done most, a page at a time.
create function public.teacher_level_board(p_page integer default 1, p_size integer default 10) returns jsonb
  language plpgsql stable security definer set search_path='' as $$
declare me uuid := public.staffroom_need_member(); size integer := least(greatest(coalesce(p_size, 10), 1), 50);
begin
  return jsonb_build_object(
    'total', (select count(*) from public.teacher_activity a where a.points > 0 and public.account_is_active(a.teacher_id)),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', t.teacher_id, 'name', t.name, 'level', t.level, 'points', t.points,
        'shares', t.shares, 'own', t.teacher_id = me, 'place', t.place) order by t.place, t.teacher_id)
      from (select a.*, p.name, rank() over (order by a.points desc) as place from public.teacher_activity a
          join public.profiles p on p.id = a.teacher_id where a.points > 0 and public.account_is_active(a.teacher_id)
        order by a.points desc, a.teacher_id limit size offset (greatest(coalesce(p_page, 1), 1) - 1)::bigint * size) t), '[]'::jsonb));
end $$;
revoke all on function public.my_teacher_level(), public.teacher_level_board(integer, integer) from public, anon;
grant execute on function public.my_teacher_level(), public.teacher_level_board(integer, integer) to authenticated;

create or replace function public.staffroom_browse(p_page integer default 1, p_size integer default 12, p_search text default '',
  p_category text default null, p_level text default null, p_sort text default 'new', p_view text default 'all')
  returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid := public.staffroom_need_member();
  size integer := least(greatest(coalesce(p_size, 12), 1), 48);
  skip bigint := (greatest(coalesce(p_page, 1), 1) - 1)::bigint * size;
  pat text := public.staffroom_like(p_search);
  week timestamptz := now() - interval '7 days';
  result jsonb;
begin
  with hit as (
    select s.*, m.file_name, m.file_size, m.teacher_id, p.name, public.teacher_level_of(m.teacher_id) as author_level,
      case when p_sort = 'hot' then
        (select count(*) from public.staffroom_recommendations r where r.material_id = s.material_id and r.created_at > week) * 2
        + (select count(*) from public.staffroom_downloads d where d.material_id = s.material_id and d.created_at > week)
      else 0 end as heat
    from public.staffroom_shares s
      join public.materials m on m.id = s.material_id
      join public.profiles p on p.id = m.teacher_id
    where public.account_is_active(p.id)
      and (p_category is null or s.category = p_category)
      and (coalesce(p_level, '') = '' or s.level = p_level or s.level is null)
      and (pat = '%%' or coalesce(s.title, m.file_name) ilike pat or s.note ilike pat or p.name ilike pat)
      and (case p_view when 'mine' then m.teacher_id = me
        when 'saved' then exists(select 1 from public.staffroom_saves v where v.material_id = s.material_id and v.teacher_id = me)
        else true end)
  ), picked as (
    select * from hit order by
      case p_sort when 'top' then votes when 'downloads' then downloads when 'hot' then heat else 0 end desc,
      shared_at desc, material_id
    limit size offset skip
  )
  select jsonb_build_object('total', (select count(*) from hit), 'rows', coalesce((select jsonb_agg(jsonb_build_object(
      'id', material_id, 'title', coalesce(title, file_name), 'fileName', file_name, 'fileSize', coalesce(file_size, ''),
      'note', note, 'category', category, 'level', level, 'sharedAt', shared_at, 'author', name, 'authorId', teacher_id, 'authorLevel', author_level,
      'own', teacher_id = me, 'votes', votes, 'downloads', downloads, 'comments', comments, 'saves', saves,
      'recommended', exists(select 1 from public.staffroom_recommendations r where r.material_id = picked.material_id and r.voter_id = me),
      'saved', exists(select 1 from public.staffroom_saves v where v.material_id = picked.material_id and v.teacher_id = me))
      order by case p_sort when 'top' then votes when 'downloads' then downloads when 'hot' then heat else 0 end desc,
        shared_at desc, material_id) from picked), '[]'::jsonb))
    into result;
  return result;
end $$;

create or replace function public.staffroom_overview() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid := public.staffroom_need_member();
  week timestamptz := now() - interval '7 days';
  result jsonb;
begin
  with live as (
    select s.*, m.file_name, m.teacher_id, p.name from public.staffroom_shares s
      join public.materials m on m.id = s.material_id join public.profiles p on p.id = m.teacher_id
    where public.account_is_active(p.id)
  ), moved as (
    select material_id, sum(points) as points from (
      select r.material_id, 2 as points from public.staffroom_recommendations r where r.created_at > week and r.material_id is not null
      union all
      select d.material_id, 1 from public.staffroom_downloads d where d.created_at > week
    ) x group by material_id
  ), scored as (
    select live.*, moved.points from live join moved using (material_id)
  )
  select jsonb_build_object(
    'shares', (select count(*) from live),
    'teachers', (select count(distinct teacher_id) from live),
    'downloads', (select coalesce(sum(downloads), 0) from live),
    'openRequests', (select count(*) from public.staffroom_requests where answer is null),
    'categories', coalesce((select jsonb_object_agg(category, n) from (select category, count(*) as n from live group by category) c), '{}'::jsonb),
    'weekMaterials', coalesce((select jsonb_agg(jsonb_build_object('id', material_id, 'title', coalesce(title, file_name), 'author', name,
        'points', points) order by points desc, shared_at desc)
      from (select * from scored order by points desc, shared_at desc limit 3) t), '[]'::jsonb),
    'weekTeachers', coalesce((select jsonb_agg(jsonb_build_object('id', teacher_id, 'name', name, 'points', points, 'shares', shares, 'level', public.teacher_level_of(teacher_id))
        order by points desc, name)
      from (select teacher_id, name, sum(points) as points, count(*) as shares from scored group by teacher_id, name
        order by sum(points) desc, name limit 3) t), '[]'::jsonb))
    into result;
  return result;
end $$;

create or replace function public.staffroom_comment_list(p_material uuid, p_page integer default 1) returns jsonb
  language plpgsql stable security definer set search_path='' as $$
declare me uuid := public.staffroom_need_member();
begin
  return jsonb_build_object(
    'total', (select count(*) from public.staffroom_comments where material_id = p_material),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'body', c.body, 'createdAt', c.created_at, 'author', p.name, 'authorLevel', public.teacher_level_of(c.author_id),
        'own', c.author_id = me) order by c.created_at desc, c.id)
      from (select * from public.staffroom_comments where material_id = p_material order by created_at desc, id
        limit 20 offset (greatest(coalesce(p_page, 1), 1) - 1) * 20) c join public.profiles p on p.id = c.author_id), '[]'::jsonb));
end $$;

create or replace function public.staffroom_request_list(p_page integer default 1, p_size integer default 10, p_state text default 'open')
  returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid := public.staffroom_need_member();
  size integer := least(greatest(coalesce(p_size, 10), 1), 50);
  result jsonb;
begin
  with hit as (
    select q.*, p.name from public.staffroom_requests q join public.profiles p on p.id = q.author_id
    where public.account_is_active(p.id)
      and (case p_state when 'open' then q.answer is null when 'answered' then q.answer is not null else true end)
  ), picked as (
    select * from hit order by wants desc, created_at desc, id limit size offset (greatest(coalesce(p_page, 1), 1) - 1)::bigint * size
  )
  select jsonb_build_object('total', (select count(*) from hit), 'rows', coalesce((select jsonb_agg(jsonb_build_object(
      'id', id, 'title', title, 'body', body, 'category', category, 'level', level, 'wants', wants, 'createdAt', created_at,
      'author', name, 'authorLevel', public.teacher_level_of(author_id), 'own', author_id = me,
      'wanted', exists(select 1 from public.staffroom_request_wants w where w.request_id = picked.id and w.teacher_id = me),
      'answer', (select jsonb_build_object('id', s.material_id, 'title', coalesce(s.title, m.file_name))
        from public.staffroom_shares s join public.materials m on m.id = s.material_id where s.material_id = picked.answer))
      order by wants desc, created_at desc, id) from picked), '[]'::jsonb))
    into result;
  return result;
end $$;

-- Everyone who has already done something starts at the level that it comes to.
select public.teacher_activity_refresh(id) from public.profiles where role = 'teacher';
notify pgrst, 'reload schema';
commit;
