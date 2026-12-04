-- The campus plaza was repainted as a hanok courtyard. The walking area and the
-- arrival spots must match src/lib/campus/plaza-map.ts and plaza-server.ts.
create or replace function public.campus_plaza_walkable(x double precision,y double precision)
returns boolean language sql immutable strict set search_path='' as $$
  select public.campus_plaza_inside(x,y,'{"(400,115)","(495,115)","(505,250)","(530,310)","(640,310)","(650,292)","(890,292)","(900,310)","(1030,310)","(1045,250)","(1050,115)","(1160,115)","(1175,150)","(1275,235)","(1170,330)","(1150,420)","(1150,560)","(1170,585)","(1250,585)","(1300,650)","(1516,660)","(1516,820)","(1380,820)","(1380,1004)","(160,1004)","(160,820)","(20,820)","(20,650)","(150,650)","(190,625)","(300,610)","(340,595)","(375,580)","(380,330)","(285,250)","(275,225)","(380,150)"}')
    and ((x-770)/147)^2+((y-462)/62)^2 > 1;
$$;

-- campus_plaza() keeps its current body (it differs between deployments); only the arrival spots change.
do $do$
declare
  body text;
  patched text;
begin
  select pg_get_functiondef(p.oid) into body from pg_proc p
    where p.pronamespace='public'::regnamespace and p.proname='campus_plaza';
  patched := replace(body,'(1,842,826),(2,600,833),(3,1020,866),(4,451,787),(5,743,920)',
    '(1,770,800),(2,530,805),(3,1010,820),(4,420,700),(5,770,930)');
  patched := replace(patched,'point(842,826)','point(770,800)');
  if patched = body or position('842,826' in patched) > 0 then
    raise exception 'campus_plaza arrival spots were not found';
  end if;
  execute patched;
end $do$;

-- Anyone standing on the old map could be outside the new one; their sessions go with them and they simply re-enter.
delete from public.campus_plaza_members;
