begin;
-- The weekly batch only took lessons that ended inside [period_start, period_end] AND were
-- already 'completed'. An enrollment only completes once attendance is recorded, so a teacher
-- who recorded attendance after Monday's run was never paid for that lesson. Every run now
-- also picks up older, still-unsettled completed lessons up to period_end. Payments already
-- linked in settlement_payment_items stay excluded, so nothing is settled twice.
-- Keeps 0049's live-only rule where payments.payment_environment exists; the hosted project
-- runs a sparse schema without it, so the filter is added only when the column is present.
do $do$
declare
  env_filter text := '';
  definition text;
begin
  if exists(select 1 from information_schema.columns
            where table_schema='public' and table_name='payments' and column_name='payment_environment') then
    env_filter := 'p.payment_environment=''live'' and ';
  end if;
  definition := $fn$
create or replace function public.run_weekly_settlement(period_start date,period_end date) returns void
language plpgsql security definer set search_path='' as $body$
declare group_row record; settlement_id uuid; gross bigint; fee bigint;
begin
  if $1 is null or $2 is null or $1>$2 or $2>=current_date then raise exception 'Invalid settlement period'; end if;
  perform pg_advisory_xact_lock(1313001);
  for group_row in select distinct s.teacher_id,p.currency from public.payments p join public.enrollments e on e.id=p.enrollment_id join public.lesson_sessions s on s.id=e.session_id
    where @ENV@p.verified_payment and p.status='succeeded' and e.status='completed' and (s.scheduled_at+make_interval(mins=>s.duration_minutes))::date <= $2
      and not exists(select 1 from public.settlement_payment_items i where i.payment_id=p.id)
  loop
    select sum(p.amount) into gross from public.payments p join public.enrollments e on e.id=p.enrollment_id join public.lesson_sessions s on s.id=e.session_id
      where @ENV@p.verified_payment and p.status='succeeded' and e.status='completed' and s.teacher_id=group_row.teacher_id and p.currency=group_row.currency
      and (s.scheduled_at+make_interval(mins=>s.duration_minutes))::date <= $2 and not exists(select 1 from public.settlement_payment_items i where i.payment_id=p.id);
    if coalesce(gross,0)=0 then continue; end if;
    fee:=round(gross*0.2);
    insert into public.settlements(teacher_id,period_start,period_end,gross_amount,platform_fee,net_amount,status,paid_at,currency,verified_settlement)
      values(group_row.teacher_id,$1,$2,gross,fee,gross-fee,'paid',now(),group_row.currency,true) returning id into settlement_id;
    insert into public.settlement_payment_items(payment_id,settlement_id)
      select p.id,settlement_id from public.payments p join public.enrollments e on e.id=p.enrollment_id join public.lesson_sessions s on s.id=e.session_id
      where @ENV@p.verified_payment and p.status='succeeded' and e.status='completed' and s.teacher_id=group_row.teacher_id and p.currency=group_row.currency
      and (s.scheduled_at+make_interval(mins=>s.duration_minutes))::date <= $2 and not exists(select 1 from public.settlement_payment_items i where i.payment_id=p.id);
    insert into public.notifications(user_id,type,title,body,link_url) values(group_row.teacher_id,'settlement','정산 잔액이 적립됐어요',(gross-fee)::text||' '||group_row.currency||' 적립. 실제 송금은 출금 처리 후 완료됩니다.','/teacher/profile/withdraw');
  end loop;
end $body$;
$fn$;
  execute replace(definition, '@ENV@', env_filter);
end $do$;
revoke all on function public.run_weekly_settlement(date,date) from public,anon,authenticated;
commit;
