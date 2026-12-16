-- The rug may be made larger or smaller: its size is kept with its place, as a step from 0 (small) to 3 (largest).
create or replace function public.my_room_layout_set(p_layout jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare thing text; place jsonb; clean jsonb := '{}'::jsonb; one jsonb;
begin
  if auth.uid() is null or p_layout is null or jsonb_typeof(p_layout) <> 'object' then return false; end if;
  for thing, place in select key, value from jsonb_each(p_layout) loop
    if thing not in ('bed', 'lamp', 'desk', 'table', 'rug', 'cushion', 'plant') or jsonb_typeof(place) <> 'object'
      or jsonb_typeof(place -> 'u') is distinct from 'number' or jsonb_typeof(place -> 'v') is distinct from 'number'
      or (place ->> 'u')::numeric not between 0 and 1 or (place ->> 'v')::numeric not between 0 and 1
      or (place ? 'r' and (jsonb_typeof(place -> 'r') <> 'number' or (place ->> 'r')::numeric not in (0, 1, 2, 3)))
      or (place ? 's' and (thing <> 'rug' or jsonb_typeof(place -> 's') <> 'number' or (place ->> 's')::numeric not in (0, 1, 2, 3))) then return false; end if;
    one := jsonb_build_object('u', round((place ->> 'u')::numeric, 4), 'v', round((place ->> 'v')::numeric, 4), 'r', coalesce((place ->> 'r')::int, 0));
    if place ? 's' then one := one || jsonb_build_object('s', (place ->> 's')::int); end if;
    clean := clean || jsonb_build_object(thing, one);
  end loop;
  insert into public.student_rooms as r (student_id, layout) values (auth.uid(), clean)
  on conflict (student_id) do update set layout = excluded.layout, updated_at = now();
  return true;
end $$;
notify pgrst, 'reload schema';
