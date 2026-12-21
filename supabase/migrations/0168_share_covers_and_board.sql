-- The sharing page gets pictures and a board: a shared file can carry a cover picture and counts who looked at it, and
-- teachers write posts (how a lesson went, a question, a tip) that others like and answer.
begin;

alter table public.staffroom_shares
  add column cover_url text check (cover_url is null or length(cover_url) between 10 and 200),
  add column views integer not null default 0;
alter table public.teacher_activity add column posts integer not null default 0, add column likes integer not null default 0;

create table public.staffroom_posts (
  id bigint generated always as identity primary key,
  author_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null default 'story' check (kind in ('story', 'question', 'tip', 'free')),
  title text not null check (length(trim(title)) between 2 and 80),
  body text not null check (length(trim(body)) between 1 and 4000),
  image_url text check (image_url is null or length(image_url) between 10 and 200),
  likes integer not null default 0,
  comments integer not null default 0,
  views integer not null default 0,
  created_at timestamptz not null default now()
);
create index staffroom_posts_new on public.staffroom_posts(created_at desc, id);
create index staffroom_posts_kind on public.staffroom_posts(kind, created_at desc);
create index staffroom_posts_author on public.staffroom_posts(author_id);
create table public.staffroom_post_likes (
  post_id bigint not null references public.staffroom_posts(id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  primary key (post_id, teacher_id)
);
create table public.staffroom_post_comments (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.staffroom_posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (length(trim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index staffroom_post_comments_of on public.staffroom_post_comments(post_id, created_at, id);
alter table public.staffroom_posts enable row level security;
alter table public.staffroom_post_likes enable row level security;
alter table public.staffroom_post_comments enable row level security;
revoke all on public.staffroom_posts, public.staffroom_post_likes, public.staffroom_post_comments from public, anon, authenticated;

-- A cover or a post's picture is read by teachers, like the shared file itself.
create or replace function public.can_read_staffroom_file(p_path text) returns boolean language sql stable security definer set search_path='' as $$
  select public.staffroom_member() and (exists(
    select 1 from public.staffroom_shares s join public.materials m on m.id=s.material_id
    where (m.file_url=p_path or s.cover_url=p_path) and split_part(p_path,'/',1)=m.teacher_id::text and public.account_is_active(m.teacher_id))
    or exists(select 1 from public.staffroom_posts q where q.image_url=p_path and split_part(p_path,'/',1)=q.author_id::text
      and public.account_is_active(q.author_id)))
$$;

drop function public.staffroom_share_save(uuid, text, text, text, text, bigint);
-- p_cover: a path in the teacher's own folder, '' to take the cover off, null to leave it as it is.
create function public.staffroom_share_save(p_material uuid, p_title text, p_note text, p_category text, p_level text default null,
  p_request bigint default null, p_cover text default null) returns void language plpgsql security definer set search_path='' as $$
declare me uuid := public.staffroom_need_member();
begin
  if not exists(select 1 from public.materials where id = p_material and teacher_id = me) then
    raise exception 'Own material required' using errcode='42501';
  end if;
  if coalesce(p_cover, '') <> '' and split_part(p_cover, '/', 1) <> me::text then
    raise exception 'Own picture required' using errcode='42501';
  end if;
  insert into public.staffroom_shares(material_id, title, note, category, level, cover_url)
    values(p_material, trim(p_title), trim(p_note), p_category, nullif(p_level, ''), nullif(p_cover, ''))
    on conflict(material_id) do update set title = excluded.title, note = excluded.note, category = excluded.category, level = excluded.level,
      cover_url = case when p_cover is null then public.staffroom_shares.cover_url else nullif(p_cover, '') end;
  if p_request is not null then
    update public.staffroom_requests set answer = p_material where id = p_request and answer is null;
  end if;
end $$;

create function public.staffroom_view(p_material uuid) returns void language plpgsql security definer set search_path='' as $$
declare me uuid := public.staffroom_need_member();
begin
  update public.staffroom_shares s set views = views + 1 from public.materials m
    where s.material_id = p_material and m.id = s.material_id and m.teacher_id <> me;
end $$;

create function public.staffroom_post_list(p_page integer default 1, p_size integer default 15, p_kind text default null,
  p_sort text default 'new', p_search text default '', p_mine boolean default false) returns jsonb
  language plpgsql stable security definer set search_path='' as $$
declare me uuid := public.staffroom_need_member();
  size integer := least(greatest(coalesce(p_size, 15), 1), 50);
  pat text := public.staffroom_like(p_search);
  result jsonb;
begin
  with hit as (
    select q.*, p.name,
      case when p_sort = 'hot' then (q.likes * 2 + q.comments * 2 + q.views * 0.1 + 1) / power(extract(epoch from now() - q.created_at) / 3600 + 6, 1.2) else 0 end as heat
    from public.staffroom_posts q join public.profiles p on p.id = q.author_id
    where public.account_is_active(p.id)
      and (p_kind is null or q.kind = p_kind)
      and (not coalesce(p_mine, false) or q.author_id = me)
      and (pat = '%%' or q.title ilike pat or q.body ilike pat or p.name ilike pat)
  ), picked as (
    select * from hit order by heat desc, created_at desc, id desc limit size offset (greatest(coalesce(p_page, 1), 1) - 1)::bigint * size
  )
  select jsonb_build_object('total', (select count(*) from hit), 'rows', coalesce((select jsonb_agg(jsonb_build_object(
      'id', id, 'kind', kind, 'title', title, 'excerpt', left(regexp_replace(body, '\s+', ' ', 'g'), 160), 'image', image_url,
      'author', name, 'authorLevel', public.teacher_level_of(author_id), 'own', author_id = me, 'likes', likes, 'comments', comments,
      'views', views, 'createdAt', created_at,
      'liked', exists(select 1 from public.staffroom_post_likes l where l.post_id = picked.id and l.teacher_id = me))
      order by heat desc, created_at desc, id desc) from picked), '[]'::jsonb))
    into result;
  return result;
end $$;

-- Opening a post counts as one look, except by its writer.
create function public.staffroom_post_open(p_post bigint) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid := public.staffroom_need_member(); result jsonb;
begin
  update public.staffroom_posts set views = views + 1 where id = p_post and author_id <> me;
  select jsonb_build_object('id', q.id, 'kind', q.kind, 'title', q.title, 'body', q.body, 'image', q.image_url, 'author', p.name,
      'authorLevel', public.teacher_level_of(q.author_id), 'own', q.author_id = me, 'likes', q.likes, 'comments', q.comments,
      'views', q.views, 'createdAt', q.created_at,
      'liked', exists(select 1 from public.staffroom_post_likes l where l.post_id = q.id and l.teacher_id = me))
    into result from public.staffroom_posts q join public.profiles p on p.id = q.author_id
    where q.id = p_post and public.account_is_active(p.id);
  if result is null then raise exception 'Post not found' using errcode='P0002'; end if;
  return result;
end $$;

create function public.staffroom_post_save(p_post bigint, p_kind text, p_title text, p_body text, p_image text default null) returns bigint
  language plpgsql security definer set search_path='' as $$
declare me uuid := public.staffroom_need_member(); made bigint;
begin
  if coalesce(p_image, '') <> '' and split_part(p_image, '/', 1) <> me::text then
    raise exception 'Own picture required' using errcode='42501';
  end if;
  if p_post is null then
    if (select count(*) from public.staffroom_posts where author_id = me and created_at > now() - interval '10 minutes') >= 5 then
      raise exception 'Too many posts' using errcode='54000';
    end if;
    insert into public.staffroom_posts(author_id, kind, title, body, image_url)
      values(me, p_kind, trim(p_title), trim(p_body), nullif(p_image, '')) returning id into made;
  else
    update public.staffroom_posts set kind = p_kind, title = trim(p_title), body = trim(p_body),
      image_url = case when p_image is null then image_url else nullif(p_image, '') end
      where id = p_post and author_id = me returning id into made;
    if made is null then raise exception 'Own post required' using errcode='42501'; end if;
  end if;
  return made;
end $$;

create function public.staffroom_post_remove(p_post bigint) returns void language plpgsql security definer set search_path='' as $$
declare me uuid := public.staffroom_need_member();
begin
  delete from public.staffroom_posts where id = p_post and author_id = me;
  if not found then raise exception 'Own post required' using errcode='42501'; end if;
end $$;

create function public.staffroom_post_like(p_post bigint) returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid := public.staffroom_need_member();
begin
  delete from public.staffroom_post_likes where post_id = p_post and teacher_id = me;
  if found then
    update public.staffroom_posts set likes = greatest(0, likes - 1) where id = p_post;
    return false;
  end if;
  if not exists(select 1 from public.staffroom_posts where id = p_post and author_id <> me) then
    raise exception 'Another teacher''s post required' using errcode='42501';
  end if;
  insert into public.staffroom_post_likes(post_id, teacher_id) values(p_post, me);
  update public.staffroom_posts set likes = likes + 1 where id = p_post;
  return true;
end $$;

create function public.staffroom_post_comment_list(p_post bigint, p_page integer default 1) returns jsonb
  language plpgsql stable security definer set search_path='' as $$
declare me uuid := public.staffroom_need_member();
begin
  return jsonb_build_object(
    'total', (select count(*) from public.staffroom_post_comments where post_id = p_post),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'body', c.body, 'createdAt', c.created_at, 'author', p.name,
        'authorLevel', public.teacher_level_of(c.author_id), 'own', c.author_id = me) order by c.created_at, c.id)
      from (select * from public.staffroom_post_comments where post_id = p_post order by created_at, id
        limit 20 offset (greatest(coalesce(p_page, 1), 1) - 1) * 20) c join public.profiles p on p.id = c.author_id), '[]'::jsonb));
end $$;

create function public.staffroom_post_comment_add(p_post bigint, p_body text) returns void language plpgsql security definer set search_path='' as $$
declare me uuid := public.staffroom_need_member();
begin
  if not exists(select 1 from public.staffroom_posts where id = p_post) then raise exception 'Post not found' using errcode='P0002'; end if;
  if (select count(*) from public.staffroom_post_comments where author_id = me and created_at > now() - interval '1 minute') >= 5 then
    raise exception 'Too many comments' using errcode='54000';
  end if;
  insert into public.staffroom_post_comments(post_id, author_id, body) values(p_post, me, trim(p_body));
  update public.staffroom_posts set comments = comments + 1 where id = p_post;
end $$;

create function public.staffroom_post_comment_remove(p_comment bigint) returns void language plpgsql security definer set search_path='' as $$
declare me uuid := public.staffroom_need_member(); target bigint;
begin
  delete from public.staffroom_post_comments where id = p_comment and author_id = me returning post_id into target;
  if target is null then raise exception 'Own comment required' using errcode='42501'; end if;
  update public.staffroom_posts set comments = greatest(0, comments - 1) where id = target;
end $$;

revoke all on function public.staffroom_share_save(uuid, text, text, text, text, bigint, text), public.staffroom_view(uuid),
  public.staffroom_post_list(integer, integer, text, text, text, boolean), public.staffroom_post_open(bigint),
  public.staffroom_post_save(bigint, text, text, text, text), public.staffroom_post_remove(bigint), public.staffroom_post_like(bigint),
  public.staffroom_post_comment_list(bigint, integer), public.staffroom_post_comment_add(bigint, text),
  public.staffroom_post_comment_remove(bigint) from public, anon;
grant execute on function public.staffroom_share_save(uuid, text, text, text, text, bigint, text), public.staffroom_view(uuid),
  public.staffroom_post_list(integer, integer, text, text, text, boolean), public.staffroom_post_open(bigint),
  public.staffroom_post_save(bigint, text, text, text, text), public.staffroom_post_remove(bigint), public.staffroom_post_like(bigint),
  public.staffroom_post_comment_list(bigint, integer), public.staffroom_post_comment_add(bigint, text),
  public.staffroom_post_comment_remove(bigint) to authenticated;

-- A post counts 3 towards its writer's level, and each like it gets 1.
create trigger teacher_activity_touch after insert or delete or update of likes on public.staffroom_posts for each row execute function public.teacher_activity_touch();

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
      'note', note, 'category', category, 'level', level, 'sharedAt', shared_at, 'author', name, 'authorId', teacher_id, 'authorLevel', author_level, 'cover', cover_url, 'views', views,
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
    'posts', (select count(*) from public.staffroom_posts),
    'hotPosts', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'kind', t.kind, 'title', t.title, 'author', t.name,
        'authorLevel', public.teacher_level_of(t.author_id), 'likes', t.likes, 'comments', t.comments, 'createdAt', t.created_at) order by t.heat desc, t.id desc)
      from (select q.*, p.name, (q.likes * 2 + q.comments * 2 + q.views * 0.1 + 1) / power(extract(epoch from now() - q.created_at) / 3600 + 6, 1.2) as heat
        from public.staffroom_posts q join public.profiles p on p.id = q.author_id
        where q.created_at > now() - interval '30 days' and public.account_is_active(p.id) order by heat desc, q.id desc limit 8) t), '[]'::jsonb),
    'openRequests', (select count(*) from public.staffroom_requests where answer is null),
    'categories', coalesce((select jsonb_object_agg(category, n) from (select category, count(*) as n from live group by category) c), '{}'::jsonb),
    'weekMaterials', coalesce((select jsonb_agg(jsonb_build_object('id', material_id, 'title', coalesce(title, file_name), 'author', name, 'cover', cover_url, 'category', category,
        'points', points) order by points desc, shared_at desc)
      from (select * from scored order by points desc, shared_at desc limit 3) t), '[]'::jsonb),
    'weekTeachers', coalesce((select jsonb_agg(jsonb_build_object('id', teacher_id, 'name', name, 'points', points, 'shares', shares, 'level', public.teacher_level_of(teacher_id))
        order by points desc, name)
      from (select teacher_id, name, sum(points) as points, count(*) as shares from scored group by teacher_id, name
        order by sum(points) desc, name limit 3) t), '[]'::jsonb))
    into result;
  return result;
end $$;

create or replace function public.teacher_activity_refresh(p_teacher uuid) returns void language plpgsql security definer set search_path='' as $$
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
    (select count(*) from public.lesson_sessions where teacher_id = p_teacher and status = 'completed')::int as lessons,
    (select count(*) from public.staffroom_posts where author_id = p_teacher)::int as posts,
    (select coalesce(sum(likes), 0) from public.staffroom_posts where author_id = p_teacher)::int as likes
    into n;
  total := n.shares * 10 + n.downloads * 2 + n.votes * 5 + n.notes * 2 + n.answers * 15 + n.lessons * 3 + n.posts * 3 + n.likes;
  insert into public.teacher_activity(teacher_id, points, level, shares, downloads, votes, notes, answers, lessons, posts, likes)
    values(p_teacher, total, public.teacher_level_for(total), n.shares, n.downloads, n.votes, n.notes, n.answers, n.lessons, n.posts, n.likes)
    on conflict(teacher_id) do update set points = excluded.points, level = excluded.level, shares = excluded.shares,
      downloads = excluded.downloads, votes = excluded.votes, notes = excluded.notes, answers = excluded.answers,
      lessons = excluded.lessons, posts = excluded.posts, likes = excluded.likes, updated_at = now();
end $$;

create or replace function public.teacher_activity_touch() returns trigger language plpgsql security definer set search_path='' as $$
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
  elsif tg_table_name = 'staffroom_posts' then
    if tg_op = 'UPDATE' and new.likes = old.likes then return null; end if;
    perform public.teacher_activity_refresh(r.author_id);
  elsif tg_table_name = 'lesson_sessions' then
    if new.status is distinct from old.status and 'completed' in (new.status::text, old.status::text) then
      perform public.teacher_activity_refresh(new.teacher_id);
    end if;
  end if;
  return null;
end $$;

create or replace function public.my_teacher_level() returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid := public.staffroom_need_member(); a public.teacher_activity; steps integer[] := public.teacher_level_steps();
begin
  perform public.teacher_activity_refresh(me);
  select * into a from public.teacher_activity where teacher_id = me;
  return jsonb_build_object('points', a.points, 'level', a.level, 'steps', to_jsonb(steps),
    'floor', steps[a.level], 'next', case when a.level < 20 then steps[a.level + 1] end,
    'rank', (select count(*) + 1 from public.teacher_activity where points > a.points),
    'counts', jsonb_build_object('shares', a.shares, 'downloads', a.downloads, 'votes', a.votes, 'notes', a.notes, 'answers', a.answers, 'lessons', a.lessons, 'posts', a.posts, 'likes', a.likes));
end $$;

notify pgrst, 'reload schema';
commit;
