-- A lesson already booked is not booked again: the student is told so instead of being led to the payment page of the booking they hold.
-- (A booking still waiting for its payment goes on to the payment, as before.)
do $$ declare definition text; begin
  select pg_get_functiondef('public.reserve_lesson_base(uuid,timestamptz)'::regprocedure) into definition;
  if position('Already booked' in definition) = 0 then
    definition := replace(definition,
      'if found and (e.status in (''confirmed'',''completed'') or (e.status=''pending_payment'' and e.expires_at>now())) then return',
      'if found and e.status in (''confirmed'',''completed'') then raise exception ''Already booked''; end if;' || chr(10) ||
      '  if found and (e.status=''pending_payment'' and e.expires_at>now()) then return');
    if position('Already booked' in definition) = 0 then raise exception 'reserve_lesson_base has changed: the rule was not added'; end if;
    execute definition;
  end if;
end $$;
