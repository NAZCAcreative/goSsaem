-- Visiting a classmate's room. A room may be visited only when its owner shares their student card; each visitor is
-- counted once a day (Korean time), and from a room the reader may ride on to the rooms of people connected to it.
begin;
create table if not exists public.student_room_visits (
  room_id uuid not null references public.profiles(id) on delete cascade,
  visitor_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  visited_at timestamptz not null default now(),
  primary key (room_id, visitor_id, day),
  check (room_id <> visitor_id)
);
create index if not exists student_room_visits_recent on public.student_room_visits (room_id, visited_at desc);
alter table public.student_room_visits enable row level security;
revoke all on table public.student_room_visits from public, anon, authenticated;

-- A student's room as the reader may see it: their own in full, another's only if that student shares their card.
-- Reading another student's room is the visit: it is written down once for the day. Null when the room is closed.
create or replace function public.student_room_of(p_student uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  mine boolean;
  today date := (now() at time zone 'Asia/Seoul')::date;
  owner record;
begin
  if me is null or p_student is null then return null; end if;
  mine := p_student = me;
  select p.id, coalesce(nullif(btrim(c.nickname), ''), p.name) as name, p.avatar_url, coalesce(p.display_flag::text, '') as flag, p.korean_level::text as level,
    coalesce(c.intro, '') as intro, coalesce(c.favorite_word, '') as word, coalesce(c.interests, '{}'::text[]) as interests, coalesce(c.is_public, false) as open
  into owner
  from public.profiles p left join public.student_cards c on c.student_id = p.id
  where p.id = p_student and p.role::text = 'student';
  if not found or (not mine and not owner.open) then return null; end if;
  if not mine and exists (select 1 from public.profiles where id = me and role::text = 'student') then
    insert into public.student_room_visits (room_id, visitor_id, day) values (p_student, me, today) on conflict do nothing;
  end if;
  return jsonb_build_object(
    'mine', mine, 'open', owner.open,
    'owner', jsonb_build_object('id', owner.id, 'name', owner.name, 'avatarUrl', owner.avatar_url, 'flag', owner.flag, 'level', owner.level,
      'intro', owner.intro, 'favoriteWord', owner.word, 'interests', to_jsonb(owner.interests)),
    'gender', (select w.gender from public.student_welcome w where w.student_id = p_student),
    'look', (select a.character_look from public.account_preferences a where a.user_id = p_student),
    'layout', coalesce((select r.layout from public.student_rooms r where r.student_id = p_student), '{}'::jsonb),
    'attended', (select count(*) from public.enrollments e join public.attendance_records a on a.enrollment_id = e.id and a.status in ('present','late')
      where e.student_id = p_student),
    'frames', (select count(*) from public.lesson_praises pr join public.lesson_sessions s on s.id = pr.session_id
        left join public.lesson_class_runs run on run.session_id = s.id
      where pr.student_id = p_student and (run.ended_at is not null or s.scheduled_at + make_interval(mins => s.duration_minutes) <= now())),
    'today', (select count(*) from public.student_room_visits v where v.room_id = p_student and v.day = today),
    'total', (select count(*) from public.student_room_visits v where v.room_id = p_student),
    -- Rooms to ride on to: the owner's classmates and the people who came by lately, if they share their cards.
    'surf', coalesce((select jsonb_agg(to_jsonb(r)) from (
      select f.id, coalesce(nullif(btrim(c.nickname), ''), p.name) as name, coalesce(p.display_flag::text, '') as flag, p.avatar_url as "avatarUrl", f.kind
      from (
        select distinct on (x.id) x.id, x.kind, x.at from (
          select e2.student_id as id, 'class' as kind, max(e2.created_at) as at
          from public.enrollments e1 join public.enrollments e2 on e2.session_id = e1.session_id and e2.student_id <> e1.student_id
          where e1.student_id = p_student and e1.status in ('confirmed','completed') and e2.status in ('confirmed','completed')
          group by e2.student_id
          union all
          select v.visitor_id, 'visitor', max(v.visited_at) from public.student_room_visits v where v.room_id = p_student group by v.visitor_id
        ) x order by x.id, x.kind
      ) f join public.profiles p on p.id = f.id and p.role::text = 'student'
        join public.student_cards c on c.student_id = f.id and c.is_public
      where f.id <> me and f.id <> p_student
      order by f.at desc limit 12) r), '[]'::jsonb),
    -- Somewhere new: any other open room.
    'random', (select c.student_id from public.student_cards c join public.profiles p on p.id = c.student_id and p.role::text = 'student'
      where c.is_public and c.student_id <> me and c.student_id <> p_student order by random() limit 1));
end $$;
revoke all on function public.student_room_of(uuid) from public, anon;
grant execute on function public.student_room_of(uuid) to authenticated;
commit;
notify pgrst, 'reload schema';
