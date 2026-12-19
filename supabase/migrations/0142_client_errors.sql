begin;
-- Errors that happen in people's browsers (a page that broke, a video call that could not connect) are written down
-- so administrators can read them: what went wrong, on which page, in which browser, for whom. Nobody reads or writes
-- the table itself; both go through the functions below. Rows older than 60 days are removed as new ones arrive.
create table public.client_errors (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  area text not null check (area in ('page','script','call')),
  message text not null check (char_length(message) between 1 and 500),
  detail text not null default '' check (char_length(detail) <= 2000),
  page text not null default '' check (char_length(page) <= 300),
  agent text not null default '' check (char_length(agent) <= 300)
);
create index client_errors_created_at on public.client_errors(created_at desc);
create index client_errors_profile on public.client_errors(profile_id, created_at desc);
alter table public.client_errors enable row level security;
revoke all on table public.client_errors from public, anon, authenticated;

create function public.client_error_note(p_area text, p_message text, p_detail text default '', p_page text default '', p_agent text default '') returns void
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if p_area is null or p_area not in ('page','script','call') or nullif(btrim(coalesce(p_message, '')), '') is null then
    raise exception 'Invalid request' using errcode='22023';
  end if;
  -- One browser stuck in a loop must not fill the record: thirty an hour for each person, the rest is dropped.
  if (select count(*) from public.client_errors where profile_id = auth.uid() and created_at > now() - interval '1 hour') >= 30 then return; end if;
  delete from public.client_errors where created_at < now() - interval '60 days';
  insert into public.client_errors(profile_id, area, message, detail, page, agent)
    values(auth.uid(), p_area, left(btrim(p_message), 500), left(coalesce(p_detail, ''), 2000), left(coalesce(p_page, ''), 300), left(coalesce(p_agent, ''), 300));
end $$;

create function public.admin_client_errors(p_area text default null, p_limit integer default 50) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not public.admin_is_authorized() then raise exception 'Admin required' using errcode='42501'; end if;
  return jsonb_build_object(
    'today', (select count(*) from public.client_errors where created_at > now() - interval '24 hours'),
    'week', (select count(*) from public.client_errors where created_at > now() - interval '7 days'),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'at', at, 'name', name, 'area', area, 'message', message, 'detail', detail, 'page', page, 'agent', agent) order by at desc) from (
      select e.id, e.created_at as at, coalesce(p.name, '') as name, e.area, e.message, e.detail, e.page, e.agent
      from public.client_errors e left join public.profiles p on p.id = e.profile_id
      where p_area is null or e.area = p_area order by e.created_at desc limit least(greatest(coalesce(p_limit, 50), 1), 200)) last), '[]'::jsonb));
end $$;
revoke all on function public.client_error_note(text, text, text, text, text), public.admin_client_errors(text, integer) from public, anon;
grant execute on function public.client_error_note(text, text, text, text, text), public.admin_client_errors(text, integer) to authenticated, service_role;
notify pgrst, 'reload schema';
commit;
