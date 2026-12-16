-- Where a student has put the things in their own room: for each thing a place on the floor (as parts of the room's
-- width and depth, so it holds on any screen) and how many quarter turns it was given. Things not listed stay where the room puts them.
create table public.student_rooms (
  student_id uuid primary key references public.profiles(id) on delete cascade,
  layout jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.student_rooms enable row level security;
revoke all on table public.student_rooms from anon, authenticated;

create function public.my_room_layout() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is not null then coalesce((select layout from public.student_rooms where student_id = auth.uid()), '{}'::jsonb) end;
$$;

-- Only known things, each with a place inside the room, are kept; anything else refuses the whole layout.
create function public.my_room_layout_set(p_layout jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare thing text; place jsonb; clean jsonb := '{}'::jsonb;
begin
  if auth.uid() is null or p_layout is null or jsonb_typeof(p_layout) <> 'object' then return false; end if;
  for thing, place in select key, value from jsonb_each(p_layout) loop
    if thing not in ('bed', 'table', 'rug', 'cushion', 'plant') or jsonb_typeof(place) <> 'object'
      or jsonb_typeof(place -> 'u') is distinct from 'number' or jsonb_typeof(place -> 'v') is distinct from 'number'
      or (place ->> 'u')::numeric not between 0 and 1 or (place ->> 'v')::numeric not between 0 and 1
      or (place ? 'r' and (jsonb_typeof(place -> 'r') <> 'number' or (place ->> 'r')::numeric not in (0, 1, 2, 3))) then return false; end if;
    clean := clean || jsonb_build_object(thing, jsonb_build_object('u', round((place ->> 'u')::numeric, 4), 'v', round((place ->> 'v')::numeric, 4), 'r', coalesce((place ->> 'r')::int, 0)));
  end loop;
  insert into public.student_rooms as r (student_id, layout) values (auth.uid(), clean)
  on conflict (student_id) do update set layout = excluded.layout, updated_at = now();
  return true;
end $$;

revoke all on function public.my_room_layout(), public.my_room_layout_set(jsonb) from public, anon;
grant execute on function public.my_room_layout(), public.my_room_layout_set(jsonb) to authenticated;
notify pgrst, 'reload schema';
