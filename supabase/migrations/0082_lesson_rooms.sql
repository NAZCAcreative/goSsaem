begin;
-- Every lesson session has its own classroom on campus. The students who booked it (and its teacher) can
-- leave a guestbook line, say what they want to learn, and see who their partner is.
-- All access goes through the functions below; the tables themselves are closed.

create table if not exists public.lesson_room_notes (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.lesson_sessions(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('guestbook','wish')),
  body text not null check (char_length(btrim(body)) between 1 and 200 and body !~ '[<>]'),
  created_at timestamptz not null default now()
);
-- One "what I want to learn" per student and lesson: writing again replaces it.
create unique index if not exists lesson_room_notes_wish on public.lesson_room_notes(session_id, author_id) where kind = 'wish';
create index if not exists lesson_room_notes_session on public.lesson_room_notes(session_id, created_at);

-- The partner chart. Students with the same `pair` number in a session are partners (two, or three when the class is odd).
-- The key is a number of its own on purpose: a primary key made of the two references would make the API read
-- this table as a second link between lessons and profiles, and every query that embeds one in the other would fail.
create table if not exists public.lesson_room_partners (
  id bigint generated always as identity primary key,
  session_id uuid not null references public.lesson_sessions(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  pair smallint not null,
  unique (session_id, student_id)
);

alter table public.lesson_room_notes enable row level security;
alter table public.lesson_room_partners enable row level security;
revoke all on table public.lesson_room_notes, public.lesson_room_partners from public, anon, authenticated;

-- 'teacher' for the session's teacher, 'student' for a student whose booking is confirmed or completed, else null.
create or replace function public.lesson_room_role(p_session uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.lesson_sessions s where s.id = p_session and s.teacher_id = auth.uid()) then 'teacher'
    when exists (select 1 from public.enrollments e where e.session_id = p_session and e.student_id = auth.uid()
      and e.status in ('confirmed','completed')) then 'student'
  end;
$$;
revoke all on function public.lesson_room_role(uuid) from public, anon, authenticated;

-- Fills in the partner chart. The two students who share the most interests on their public cards are paired
-- first, then the next two, and so on; ties fall in an order that is fixed for the session. Pairs already made are kept, so a late booking or a
-- cancellation only touches the students it has to.
create or replace function public.lesson_room_pair(p_session uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  one uuid; other uuid; number_now int; trio smallint;
begin
  perform pg_advisory_xact_lock(hashtextextended('lesson-room:' || p_session::text, 0));
  delete from public.lesson_room_partners pr where pr.session_id = p_session and not exists (
    select 1 from public.enrollments e where e.session_id = p_session and e.student_id = pr.student_id and e.status in ('confirmed','completed'));
  -- Someone whose partner left is matched again.
  delete from public.lesson_room_partners pr where pr.session_id = p_session
    and (select count(*) from public.lesson_room_partners o where o.session_id = p_session and o.pair = pr.pair) = 1;
  select coalesce(max(pr.pair), 0) into number_now from public.lesson_room_partners pr where pr.session_id = p_session;
  loop
    one := null; other := null;
    -- Of everyone still without a partner, the two who share the most come next.
    with waiting as (
      select e.student_id, coalesce(c.interests, '{}'::text[]) as likes
      from public.enrollments e left join public.student_cards c on c.student_id = e.student_id and c.is_public
      where e.session_id = p_session and e.status in ('confirmed','completed')
        and not exists (select 1 from public.lesson_room_partners pr where pr.session_id = p_session and pr.student_id = e.student_id)
    )
    select x.student_id, y.student_id into one, other from waiting x join waiting y on x.student_id < y.student_id
    order by (select count(*) from unnest(x.likes) liked where liked = any (y.likes)) desc,
      md5(p_session::text || x.student_id::text || y.student_id::text) limit 1;
    if one is null then
      -- At most one student is left: the odd one out joins a pair, making three.
      select e.student_id into one from public.enrollments e
      where e.session_id = p_session and e.status in ('confirmed','completed')
        and not exists (select 1 from public.lesson_room_partners pr where pr.session_id = p_session and pr.student_id = e.student_id);
      trio := null;
      select pr.pair into trio from public.lesson_room_partners pr where pr.session_id = p_session
      group by pr.pair having count(*) = 2 order by md5(p_session::text || pr.pair::text) limit 1;
      if one is not null and trio is not null then
        insert into public.lesson_room_partners(session_id, student_id, pair) values (p_session, one, trio) on conflict do nothing;
      elsif one is not null then
        -- No pair to join, only threes: one of a three comes over, so nobody sits alone.
        select pr.student_id into other from public.lesson_room_partners pr where pr.session_id = p_session
          and (select count(*) from public.lesson_room_partners o where o.session_id = p_session and o.pair = pr.pair) = 3
        order by md5(p_session::text || pr.student_id::text) limit 1;
        if other is not null then
          update public.lesson_room_partners pr set pair = number_now + 1 where pr.session_id = p_session and pr.student_id = other;
          insert into public.lesson_room_partners(session_id, student_id, pair) values (p_session, one, number_now + 1) on conflict do nothing;
        end if;
      end if;
      exit;
    end if;
    number_now := number_now + 1;
    insert into public.lesson_room_partners(session_id, student_id, pair) values (p_session, one, number_now), (p_session, other, number_now)
    on conflict do nothing;
  end loop;
end;
$$;
revoke all on function public.lesson_room_pair(uuid) from public, anon, authenticated;

-- Everything the classroom shows. Null when the reader has no place in this lesson.
-- Partners are made a day before the lesson and never for a one-to-one lesson.
create or replace function public.lesson_room(p_session uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  place text := public.lesson_room_role(p_session);
  lesson record;
  paired boolean;
begin
  if place is null then return null; end if;
  select s.id, s.title, s.type::text as type, s.scheduled_at, s.duration_minutes, s.capacity, s.status::text as status, p.name as teacher_name
  into lesson from public.lesson_sessions s join public.profiles p on p.id = s.teacher_id where s.id = p_session;
  paired := lesson.type <> '1on1' and lesson.capacity > 1 and lesson.status <> 'cancelled' and now() >= lesson.scheduled_at - interval '24 hours';
  if paired then perform public.lesson_room_pair(p_session); end if;
  return jsonb_build_object(
    'role', place, 'me', auth.uid(),
    'session', jsonb_build_object('id', lesson.id, 'title', lesson.title, 'type', lesson.type, 'scheduledAt', lesson.scheduled_at,
      'durationMinutes', lesson.duration_minutes, 'status', lesson.status, 'teacherName', lesson.teacher_name),
    'partners', case when lesson.type = '1on1' or lesson.capacity <= 1 then 'none' when paired then 'open' else 'soon' end,
    'partnersAt', lesson.scheduled_at - interval '24 hours',
    'members', coalesce((select jsonb_agg(jsonb_build_object(
        'id', e.student_id, 'name', coalesce(nullif(btrim(c.nickname), ''), p.name), 'flag', coalesce(p.display_flag::text, ''),
        'card', coalesce(c.is_public, false), 'interests', case when c.is_public then to_jsonb(c.interests) else '[]'::jsonb end,
        'pair', (select pr.pair from public.lesson_room_partners pr where pr.session_id = p_session and pr.student_id = e.student_id)
      ) order by e.created_at, e.student_id)
      from public.enrollments e join public.profiles p on p.id = e.student_id
        left join public.student_cards c on c.student_id = e.student_id
      where e.session_id = p_session and e.status in ('confirmed','completed')), '[]'::jsonb),
    'notes', coalesce((select jsonb_agg(jsonb_build_object(
        'id', n.id, 'kind', n.kind, 'body', n.body, 'author', n.author_id, 'at', n.created_at, 'teacher', p.role = 'teacher',
        'name', coalesce((select nullif(btrim(c.nickname), '') from public.student_cards c where c.student_id = n.author_id), p.name)
      ) order by n.created_at, n.id)
      from public.lesson_room_notes n join public.profiles p on p.id = n.author_id where n.session_id = p_session), '[]'::jsonb));
end;
$$;
revoke all on function public.lesson_room(uuid) from public, anon;
grant execute on function public.lesson_room(uuid) to authenticated;

-- Leaves a guestbook line (students and the teacher, up to ten each) or the student's one "what I want to learn".
create or replace function public.lesson_room_write(p_session uuid, p_kind text, p_body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  place text := public.lesson_room_role(p_session);
  line text := btrim(regexp_replace(coalesce(p_body, ''), '[[:cntrl:]]+', ' ', 'g'));
begin
  if place is null or (p_kind = 'wish' and place <> 'student') then return jsonb_build_object('status', 403); end if;
  if p_kind not in ('guestbook','wish') or line = '' or char_length(line) > 200 or line ~ '[<>]' then return jsonb_build_object('status', 400); end if;
  if exists (select 1 from public.lesson_sessions s where s.id = p_session and s.status = 'cancelled') then return jsonb_build_object('status', 409); end if;
  if p_kind = 'wish' then
    insert into public.lesson_room_notes(session_id, author_id, kind, body) values (p_session, auth.uid(), 'wish', line)
    on conflict (session_id, author_id) where kind = 'wish' do update set body = excluded.body, created_at = now();
  else
    if (select count(*) from public.lesson_room_notes n where n.session_id = p_session and n.author_id = auth.uid() and n.kind = 'guestbook') >= 10 then
      return jsonb_build_object('status', 429);
    end if;
    insert into public.lesson_room_notes(session_id, author_id, kind, body) values (p_session, auth.uid(), 'guestbook', line);
  end if;
  return jsonb_build_object('status', 200);
end;
$$;
revoke all on function public.lesson_room_write(uuid, text, text) from public, anon;
grant execute on function public.lesson_room_write(uuid, text, text) to authenticated;

-- Takes a line down: its author, or the teacher of that lesson.
create or replace function public.lesson_room_erase(p_note uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.lesson_room_notes n where n.id = p_note and (n.author_id = auth.uid()
    or exists (select 1 from public.lesson_sessions s where s.id = n.session_id and s.teacher_id = auth.uid()));
  return found;
end;
$$;
revoke all on function public.lesson_room_erase(uuid) from public, anon;
grant execute on function public.lesson_room_erase(uuid) to authenticated;

commit;
