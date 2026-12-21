-- The teachers' sharing page: a shared file gets a title, a subject and a level, people take it, keep it, recommend it
-- and say how it went in class, and a teacher who cannot find something asks for it.
begin;

alter table public.staffroom_shares
  add column title text check (title is null or length(trim(title)) between 2 and 80),
  add column category text not null default 'etc'
    check (category in ('grammar','speaking','vocabulary','pronunciation','reading','topik','culture','activity','classroom','etc')),
  add column level text check (level is null or level in ('beginner','elementary','intermediate','advanced')),
  add column votes integer not null default 0,
  add column downloads integer not null default 0,
  add column comments integer not null default 0,
  add column saves integer not null default 0;
update public.staffroom_shares s set votes = (select count(*) from public.staffroom_recommendations r where r.material_id = s.material_id) where true;
create index staffroom_shares_new on public.staffroom_shares(shared_at desc, material_id);
create index staffroom_shares_category on public.staffroom_shares(category, shared_at desc);
create index staffroom_shares_votes on public.staffroom_shares(votes desc, shared_at desc);
create index staffroom_shares_downloads on public.staffroom_shares(downloads desc, shared_at desc);
create index staffroom_recommendations_recent on public.staffroom_recommendations(material_id, created_at);

create table public.staffroom_downloads (
  material_id uuid not null references public.staffroom_shares(material_id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (material_id, teacher_id)
);
create index staffroom_downloads_recent on public.staffroom_downloads(created_at);
create table public.staffroom_saves (
  material_id uuid not null references public.staffroom_shares(material_id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (teacher_id, material_id)
);
create table public.staffroom_comments (
  id bigint generated always as identity primary key,
  material_id uuid not null references public.staffroom_shares(material_id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (length(trim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index staffroom_comments_of on public.staffroom_comments(material_id, created_at desc, id);
create table public.staffroom_requests (
  id bigint generated always as identity primary key,
  author_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (length(trim(title)) between 2 and 80),
  body text not null default '' check (length(body) <= 500),
  category text not null default 'etc'
    check (category in ('grammar','speaking','vocabulary','pronunciation','reading','topik','culture','activity','classroom','etc')),
  level text check (level is null or level in ('beginner','elementary','intermediate','advanced')),
  wants integer not null default 0,
  answer uuid references public.staffroom_shares(material_id) on delete set null,
  created_at timestamptz not null default now()
);
create index staffroom_requests_open on public.staffroom_requests(wants desc, created_at desc, id);
create index staffroom_requests_author on public.staffroom_requests(author_id);
create table public.staffroom_request_wants (
  request_id bigint not null references public.staffroom_requests(id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  primary key (request_id, teacher_id)
);
alter table public.staffroom_downloads enable row level security;
alter table public.staffroom_saves enable row level security;
alter table public.staffroom_comments enable row level security;
alter table public.staffroom_requests enable row level security;
alter table public.staffroom_request_wants enable row level security;
revoke all on public.staffroom_downloads, public.staffroom_saves, public.staffroom_comments, public.staffroom_requests,
  public.staffroom_request_wants from public, anon, authenticated;

-- The number of recommendations is kept on the share, so that a list of thousands can be put in order without counting.
create function public.staffroom_count_vote() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op = 'INSERT' then
    update public.staffroom_shares set votes = votes + 1 where material_id = new.material_id;
  elsif old.material_id is not null then
    update public.staffroom_shares set votes = greatest(0, votes - 1) where material_id = old.material_id;
  end if;
  return null;
end $$;
revoke all on function public.staffroom_count_vote() from public, anon, authenticated;
create trigger staffroom_count_vote after insert or delete on public.staffroom_recommendations
  for each row execute function public.staffroom_count_vote();

create function public.staffroom_need_member() returns uuid language plpgsql stable security definer set search_path='' as $$
begin
  if not public.staffroom_member() then raise exception 'Teacher required' using errcode='42501'; end if;
  return auth.uid();
end $$;
revoke all on function public.staffroom_need_member() from public, anon, authenticated;

create function public.staffroom_like(p_text text) returns text language sql immutable set search_path='' as $$
  select '%' || replace(replace(replace(trim(coalesce(p_text, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%'
$$;

create function public.staffroom_share_save(p_material uuid, p_title text, p_note text, p_category text, p_level text default null,
  p_request bigint default null) returns void language plpgsql security definer set search_path='' as $$
declare me uuid := public.staffroom_need_member();
begin
  if not exists(select 1 from public.materials where id = p_material and teacher_id = me) then
    raise exception 'Own material required' using errcode='42501';
  end if;
  insert into public.staffroom_shares(material_id, title, note, category, level)
    values(p_material, trim(p_title), trim(p_note), p_category, nullif(p_level, ''))
    on conflict(material_id) do update set title = excluded.title, note = excluded.note, category = excluded.category, level = excluded.level;
  if p_request is not null then
    update public.staffroom_requests set answer = p_material where id = p_request and answer is null;
  end if;
end $$;

create function public.staffroom_unshare(p_material uuid) returns void language plpgsql security definer set search_path='' as $$
declare me uuid := public.staffroom_need_member();
begin
  delete from public.staffroom_shares s using public.materials m
    where s.material_id = p_material and m.id = s.material_id and m.teacher_id = me;
  if not found then raise exception 'Own shared material required' using errcode='42501'; end if;
end $$;

create function public.staffroom_browse(p_page integer default 1, p_size integer default 12, p_search text default '',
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
    select s.*, m.file_name, m.file_size, m.teacher_id, p.name,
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
      'note', note, 'category', category, 'level', level, 'sharedAt', shared_at, 'author', name, 'authorId', teacher_id,
      'own', teacher_id = me, 'votes', votes, 'downloads', downloads, 'comments', comments, 'saves', saves,
      'recommended', exists(select 1 from public.staffroom_recommendations r where r.material_id = picked.material_id and r.voter_id = me),
      'saved', exists(select 1 from public.staffroom_saves v where v.material_id = picked.material_id and v.teacher_id = me))
      order by case p_sort when 'top' then votes when 'downloads' then downloads when 'hot' then heat else 0 end desc,
        shared_at desc, material_id) from picked), '[]'::jsonb))
    into result;
  return result;
end $$;

-- What the top of the page shows: how much there is, how much under each subject, and what went round this week.
create function public.staffroom_overview() returns jsonb language plpgsql stable security definer set search_path='' as $$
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
    'weekTeachers', coalesce((select jsonb_agg(jsonb_build_object('id', teacher_id, 'name', name, 'points', points, 'shares', shares)
        order by points desc, name)
      from (select teacher_id, name, sum(points) as points, count(*) as shares from scored group by teacher_id, name
        order by sum(points) desc, name limit 3) t), '[]'::jsonb))
    into result;
  return result;
end $$;

-- Taking a file is counted once for each teacher, and never for the teacher who shared it.
create function public.staffroom_download(p_material uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid := public.staffroom_need_member(); file record; added integer;
begin
  select m.file_url, m.file_name, m.teacher_id into file from public.staffroom_shares s join public.materials m on m.id = s.material_id
    where s.material_id = p_material and public.account_is_active(m.teacher_id);
  if not found then raise exception 'Shared material required' using errcode='42501'; end if;
  if file.teacher_id <> me then
    insert into public.staffroom_downloads(material_id, teacher_id) values(p_material, me) on conflict do nothing;
    get diagnostics added = row_count;
    if added > 0 then update public.staffroom_shares set downloads = downloads + 1 where material_id = p_material; end if;
  end if;
  return jsonb_build_object('path', file.file_url, 'name', file.file_name);
end $$;

create function public.staffroom_save_toggle(p_material uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid := public.staffroom_need_member();
begin
  delete from public.staffroom_saves where material_id = p_material and teacher_id = me;
  if found then
    update public.staffroom_shares set saves = greatest(0, saves - 1) where material_id = p_material;
    return false;
  end if;
  if not exists(select 1 from public.staffroom_shares where material_id = p_material) then
    raise exception 'Shared material required' using errcode='42501';
  end if;
  insert into public.staffroom_saves(material_id, teacher_id) values(p_material, me);
  update public.staffroom_shares set saves = saves + 1 where material_id = p_material;
  return true;
end $$;

create function public.staffroom_comment_list(p_material uuid, p_page integer default 1) returns jsonb
  language plpgsql stable security definer set search_path='' as $$
declare me uuid := public.staffroom_need_member();
begin
  return jsonb_build_object(
    'total', (select count(*) from public.staffroom_comments where material_id = p_material),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'body', c.body, 'createdAt', c.created_at, 'author', p.name,
        'own', c.author_id = me) order by c.created_at desc, c.id)
      from (select * from public.staffroom_comments where material_id = p_material order by created_at desc, id
        limit 20 offset (greatest(coalesce(p_page, 1), 1) - 1) * 20) c join public.profiles p on p.id = c.author_id), '[]'::jsonb));
end $$;

create function public.staffroom_comment_add(p_material uuid, p_body text) returns void language plpgsql security definer set search_path='' as $$
declare me uuid := public.staffroom_need_member();
begin
  if not exists(select 1 from public.staffroom_shares where material_id = p_material) then
    raise exception 'Shared material required' using errcode='42501';
  end if;
  if (select count(*) from public.staffroom_comments where author_id = me and created_at > now() - interval '1 minute') >= 5 then
    raise exception 'Too many comments' using errcode='54000';
  end if;
  insert into public.staffroom_comments(material_id, author_id, body) values(p_material, me, trim(p_body));
  update public.staffroom_shares set comments = comments + 1 where material_id = p_material;
end $$;

create function public.staffroom_comment_remove(p_comment bigint) returns void language plpgsql security definer set search_path='' as $$
declare me uuid := public.staffroom_need_member(); target uuid;
begin
  delete from public.staffroom_comments where id = p_comment and author_id = me returning material_id into target;
  if target is null then raise exception 'Own comment required' using errcode='42501'; end if;
  update public.staffroom_shares set comments = greatest(0, comments - 1) where material_id = target;
end $$;

create function public.staffroom_request_list(p_page integer default 1, p_size integer default 10, p_state text default 'open')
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
      'author', name, 'own', author_id = me,
      'wanted', exists(select 1 from public.staffroom_request_wants w where w.request_id = picked.id and w.teacher_id = me),
      'answer', (select jsonb_build_object('id', s.material_id, 'title', coalesce(s.title, m.file_name))
        from public.staffroom_shares s join public.materials m on m.id = s.material_id where s.material_id = picked.answer))
      order by wants desc, created_at desc, id) from picked), '[]'::jsonb))
    into result;
  return result;
end $$;

create function public.staffroom_request_add(p_title text, p_body text, p_category text, p_level text default null) returns bigint
  language plpgsql security definer set search_path='' as $$
declare me uuid := public.staffroom_need_member(); made bigint;
begin
  if (select count(*) from public.staffroom_requests where author_id = me and answer is null) >= 5 then
    raise exception 'Too many open requests' using errcode='54000';
  end if;
  insert into public.staffroom_requests(author_id, title, body, category, level)
    values(me, trim(p_title), trim(coalesce(p_body, '')), p_category, nullif(p_level, '')) returning id into made;
  return made;
end $$;

create function public.staffroom_request_want(p_request bigint) returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid := public.staffroom_need_member();
begin
  delete from public.staffroom_request_wants where request_id = p_request and teacher_id = me;
  if found then
    update public.staffroom_requests set wants = greatest(0, wants - 1) where id = p_request;
    return false;
  end if;
  if not exists(select 1 from public.staffroom_requests where id = p_request and author_id <> me) then
    raise exception 'Another teacher''s request required' using errcode='42501';
  end if;
  insert into public.staffroom_request_wants(request_id, teacher_id) values(p_request, me);
  update public.staffroom_requests set wants = wants + 1 where id = p_request;
  return true;
end $$;

create function public.staffroom_request_remove(p_request bigint) returns void language plpgsql security definer set search_path='' as $$
declare me uuid := public.staffroom_need_member();
begin
  delete from public.staffroom_requests where id = p_request and author_id = me;
  if not found then raise exception 'Own request required' using errcode='42501'; end if;
end $$;

revoke all on function public.staffroom_like(text), public.staffroom_share_save(uuid, text, text, text, text, bigint), public.staffroom_unshare(uuid),
  public.staffroom_browse(integer, integer, text, text, text, text, text), public.staffroom_overview(), public.staffroom_download(uuid),
  public.staffroom_save_toggle(uuid), public.staffroom_comment_list(uuid, integer), public.staffroom_comment_add(uuid, text),
  public.staffroom_comment_remove(bigint), public.staffroom_request_list(integer, integer, text),
  public.staffroom_request_add(text, text, text, text), public.staffroom_request_want(bigint), public.staffroom_request_remove(bigint)
  from public, anon;
grant execute on function public.staffroom_share_save(uuid, text, text, text, text, bigint), public.staffroom_unshare(uuid),
  public.staffroom_browse(integer, integer, text, text, text, text, text), public.staffroom_overview(), public.staffroom_download(uuid),
  public.staffroom_save_toggle(uuid), public.staffroom_comment_list(uuid, integer), public.staffroom_comment_add(uuid, text),
  public.staffroom_comment_remove(bigint), public.staffroom_request_list(integer, integer, text),
  public.staffroom_request_add(text, text, text, text), public.staffroom_request_want(bigint), public.staffroom_request_remove(bigint)
  to authenticated;
notify pgrst, 'reload schema';
commit;
