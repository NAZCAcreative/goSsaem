begin;

alter table public.lesson_room_notes drop constraint lesson_room_notes_kind_check;
alter table public.lesson_room_notes add check (kind in ('guestbook', 'wish', 'chalkboard'));
create unique index lesson_room_notes_chalkboard on public.lesson_room_notes(session_id) where kind = 'chalkboard';

-- Bring the teacher's latest welcome onto the board and keep the original guestbook intact.
insert into public.lesson_room_notes (session_id, author_id, kind, body, created_at)
select distinct on (n.session_id) n.session_id, n.author_id, 'chalkboard', n.body, n.created_at
from public.lesson_room_notes n join public.lesson_sessions s on s.id = n.session_id and s.teacher_id = n.author_id
where n.kind = 'guestbook'
order by n.session_id, n.created_at desc, n.id desc;

create or replace function public.lesson_room_write(p_session uuid, p_kind text, p_body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  place text := public.lesson_room_role(p_session);
  line text := btrim(regexp_replace(coalesce(p_body, ''), '[[:cntrl:]]+', ' ', 'g'));
begin
  if place is null or (p_kind = 'wish' and place <> 'student') or (p_kind = 'chalkboard' and place <> 'teacher') then
    return jsonb_build_object('status', 403);
  end if;
  if p_kind is null or p_kind not in ('guestbook', 'wish', 'chalkboard') or p_body is null then
    return jsonb_build_object('status', 400);
  end if;
  if p_kind = 'chalkboard' then
    line := btrim(replace(replace(replace(p_body, E'\r\n', E'\n'), E'\r', E'\n'), E'\t', ' '), E' \n');
  end if;
  if (line = '' and p_kind <> 'chalkboard') or char_length(line) > 200 or line ~ '[<>]'
    or replace(line, E'\n', '') ~ '[[:cntrl:]]' then
    return jsonb_build_object('status', 400);
  end if;
  if exists (select 1 from public.lesson_sessions s where s.id = p_session and s.status = 'cancelled') then
    return jsonb_build_object('status', 409);
  end if;
  if p_kind = 'chalkboard' then
    if line = '' then
      delete from public.lesson_room_notes where session_id = p_session and kind = 'chalkboard';
    else
      insert into public.lesson_room_notes(session_id, author_id, kind, body) values (p_session, auth.uid(), 'chalkboard', line)
      on conflict (session_id) where kind = 'chalkboard'
      do update set author_id = excluded.author_id, body = excluded.body, created_at = now();
    end if;
  elsif p_kind = 'wish' then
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

-- Clearing the board goes through the session teacher and cancelled-session checks above.
create or replace function public.lesson_room_erase(p_note uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.lesson_room_notes n where n.id = p_note and n.kind <> 'chalkboard' and (n.author_id = auth.uid()
    or exists (select 1 from public.lesson_sessions s where s.id = n.session_id and s.teacher_id = auth.uid()));
  return found;
end;
$$;

commit;
