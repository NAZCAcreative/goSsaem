-- Set the member's position as part of admission so the first snapshot, including
-- snapshots read by classmates, already places the student outside the right door.
do $do$
declare
  body text := pg_get_functiondef('public.campus_plaza(uuid,uuid,jsonb)'::regprocedure);
  insert_member text := 'insert into public.campus_plaza_members(student_id,x,y,channel)';
  doorway text := $sql$
      -- World coordinates of the entrance arrows in src/lib/campus/plaza-map.ts.
      start_point := case p_action->>'entrance'
        when 'classroom' then point(770,368)
        when 'cafe' then point(1090,640)
        when 'library' then point(400,660)
        when 'learning' then point(400,240)
        when 'living' then point(1160,240)
        else start_point
      end;
      $sql$;
begin
  if position(doorway in body) = 0 then
    if position(insert_member in body) = 0 then raise exception 'campus_plaza member insertion not found'; end if;
    execute replace(body, insert_member, doorway || insert_member);
  end if;
end $do$;
