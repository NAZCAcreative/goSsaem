-- The video a teacher links when opening a lesson is shown on the lesson's own page, as the form promises.
do $$ declare definition text; begin
  select pg_get_functiondef('public.public_lesson_catalog(jsonb,uuid)'::regprocedure) into definition;
  if position('as lesson_video' in definition) = 0 then
    definition := replace(definition, ' as teacher_video,', ' as teacher_video,' || chr(10) || ' case when l.video_url ~* ''^https://'' then l.video_url end as lesson_video,');
    if position('as lesson_video' in definition) = 0 then raise exception 'public_lesson_catalog has changed: the video was not added'; end if;
    execute definition;
  end if;
end $$;
