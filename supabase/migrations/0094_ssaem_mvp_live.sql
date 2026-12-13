begin;

-- Tell open MVP boards that the standings moved. The signal carries nothing: each board reads the ranking itself,
-- so a forged signal costs one extra lookup. A failed signal never blocks a recommendation or a vote.
create function public.announce_ssaem_mvp() returns trigger language plpgsql security definer set search_path='' as $$
begin
  begin
    perform realtime.send('{}'::jsonb,'changed','ssaem-mvp-board',false);
  exception when others then null;
  end;
  return null;
end $$;
revoke all on function public.announce_ssaem_mvp() from public,anon,authenticated;
create trigger announce_ssaem_mvp after insert or update or delete on public.staffroom_recommendations
  for each statement execute function public.announce_ssaem_mvp();
create trigger announce_ssaem_mvp after insert or update or delete on public.student_teacher_votes
  for each statement execute function public.announce_ssaem_mvp();
commit;
