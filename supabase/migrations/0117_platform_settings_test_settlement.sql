-- One row of settings the administrators keep: the platform's fee, the refund rules, and whether payments made in the
-- test environment are settled too. Real card payments are not connected yet, so until then the whole money flow
-- (payment, attendance, settlement, withdrawal) is tried out with test payments; their settlements are labelled 'test'
-- and stop counting the moment the switch is turned off. The switch starts off: an administrator turns it on.
begin;
create table if not exists public.platform_settings (
  id boolean primary key default true check (id),
  fee_percent integer not null default 20 check (fee_percent between 0 and 100),
  settle_test_payments boolean not null default false,
  refund_rules jsonb not null default '[{"hoursBefore":24,"percent":100},{"hoursBefore":1,"percent":90},{"hoursBefore":0,"percent":30}]'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id)
);
insert into public.platform_settings(id) values (true) on conflict do nothing;
alter table public.platform_settings enable row level security;
revoke all on table public.platform_settings from anon, authenticated;

alter table public.settlements add column if not exists environment text not null default 'live' check (environment in ('live','test'));

-- What every member may know: the fee, the refund rules, and whether money shown is test money.
create or replace function public.platform_terms() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('feePercent', fee_percent, 'refundRules', refund_rules, 'testSettlement', settle_test_payments) from public.platform_settings;
$$;

-- Refund rules are a list of steps: from `hoursBefore` hours before the lesson starts, `percent` of the price comes back.
-- Nothing comes back once the lesson has started. The steps are kept sorted, furthest from the lesson first.
create or replace function public.admin_platform_settings_set(p_fee integer, p_test boolean, p_rules jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare rules jsonb;
begin
  if not public.admin_is_authorized() then raise exception 'Administrators only' using errcode='42501'; end if;
  if p_fee is null or p_fee < 0 or p_fee > 100 or p_test is null or jsonb_typeof(p_rules) is distinct from 'array' or jsonb_array_length(p_rules) > 8 then raise exception 'Invalid settings' using errcode='22023'; end if;
  if exists(select 1 from jsonb_array_elements(p_rules) r where jsonb_typeof(r->'hoursBefore') is distinct from 'number' or jsonb_typeof(r->'percent') is distinct from 'number'
      or (r->>'hoursBefore')::numeric < 0 or (r->>'hoursBefore')::numeric > 720 or (r->>'percent')::numeric < 0 or (r->>'percent')::numeric > 100
      or (r->>'hoursBefore')::numeric <> trunc((r->>'hoursBefore')::numeric) or (r->>'percent')::numeric <> trunc((r->>'percent')::numeric)) then
    raise exception 'Invalid refund rules' using errcode='22023'; end if;
  if (select count(*) <> count(distinct (r->>'hoursBefore')::integer) from jsonb_array_elements(p_rules) r) then raise exception 'Invalid refund rules' using errcode='22023'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('hoursBefore', (r->>'hoursBefore')::integer, 'percent', (r->>'percent')::integer) order by (r->>'hoursBefore')::integer desc), '[]'::jsonb) into rules from jsonb_array_elements(p_rules) r;
  update public.platform_settings set fee_percent = p_fee, settle_test_payments = p_test, refund_rules = rules, updated_at = now(), updated_by = auth.uid();
  return public.platform_terms();
end $$;

-- A payment is settled only into a settlement of its own environment, and a test payment only while test settlement is on.
create or replace function public.guard_real_settlement_payment() returns trigger language plpgsql security definer set search_path='' as $$
declare paid text; kept text;
begin
  select payment_environment into paid from public.payments where id=new.payment_id;
  select environment into kept from public.settlements where id=new.settlement_id;
  if paid='test' and not coalesce((select settle_test_payments from public.platform_settings), false) then raise exception 'Test payments cannot be settled' using errcode='42501'; end if;
  if paid is distinct from kept then raise exception 'A payment is settled only in its own environment' using errcode='42501'; end if;
  return new;
end $$;

-- Settles, for each teacher, the payments of one environment whose lesson was attended and ended before `p_until`.
create or replace function public.settle_payments(p_start date, p_end date, p_env text, p_until timestamptz) returns integer
language plpgsql security definer set search_path='' as $$
declare group_row record; settlement_id uuid; gross bigint; fee bigint; rate integer; made integer := 0;
begin
  select fee_percent into rate from public.platform_settings;
  for group_row in select distinct s.teacher_id,p.currency from public.payments p join public.enrollments e on e.id=p.enrollment_id join public.lesson_sessions s on s.id=e.session_id
    where p.payment_environment=p_env and p.verified_payment and p.status='succeeded' and e.status='completed' and s.scheduled_at+make_interval(mins=>s.duration_minutes) < p_until
      and not exists(select 1 from public.settlement_payment_items i where i.payment_id=p.id)
  loop
    select sum(p.amount) into gross from public.payments p join public.enrollments e on e.id=p.enrollment_id join public.lesson_sessions s on s.id=e.session_id
      where p.payment_environment=p_env and p.verified_payment and p.status='succeeded' and e.status='completed' and s.teacher_id=group_row.teacher_id and p.currency=group_row.currency
      and s.scheduled_at+make_interval(mins=>s.duration_minutes) < p_until and not exists(select 1 from public.settlement_payment_items i where i.payment_id=p.id);
    if coalesce(gross,0)=0 then continue; end if;
    fee:=round(gross*coalesce(rate,20)/100.0);
    insert into public.settlements(teacher_id,period_start,period_end,gross_amount,platform_fee,net_amount,status,paid_at,currency,verified_settlement,environment)
      values(group_row.teacher_id,p_start,p_end,gross,fee,gross-fee,'paid',now(),group_row.currency,true,p_env) returning id into settlement_id;
    insert into public.settlement_payment_items(payment_id,settlement_id)
      select p.id,settlement_id from public.payments p join public.enrollments e on e.id=p.enrollment_id join public.lesson_sessions s on s.id=e.session_id
      where p.payment_environment=p_env and p.verified_payment and p.status='succeeded' and e.status='completed' and s.teacher_id=group_row.teacher_id and p.currency=group_row.currency
      and s.scheduled_at+make_interval(mins=>s.duration_minutes) < p_until and not exists(select 1 from public.settlement_payment_items i where i.payment_id=p.id);
    insert into public.notifications(user_id,type,title,body,link_url) values(group_row.teacher_id,'settlement',
      case when p_env='test' then '[테스트] 정산 잔액이 적립됐어요' else '정산 잔액이 적립됐어요' end,
      (gross-fee)::text||' '||group_row.currency||' 적립 (수수료 '||coalesce(rate,20)::text||'%). '||case when p_env='test' then '테스트 결제로 만든 연습용 금액이에요.' else '실제 송금은 출금 처리 후 완료됩니다.' end,'/teacher/settlement');
    made := made + 1;
  end loop;
  return made;
end $$;

create or replace function public.run_weekly_settlement(period_start date, period_end date) returns void
language plpgsql security definer set search_path='' as $$
begin
  if $1 is null or $2 is null or $1>$2 or $2>=current_date then raise exception 'Invalid settlement period'; end if;
  perform pg_advisory_xact_lock(1313001);
  perform public.settle_payments($1, $2, 'live', ($2 + 1)::timestamp);
  if (select settle_test_payments from public.platform_settings) then perform public.settle_payments($1, $2, 'test', ($2 + 1)::timestamp); end if;
end $$;

-- For trying the flow out: settles the test payments of every lesson that has ended by now, without waiting for Monday.
create or replace function public.admin_run_test_settlement() returns integer
language plpgsql security definer set search_path='' as $$
begin
  if not public.admin_is_authorized() then raise exception 'Administrators only' using errcode='42501'; end if;
  if not (select settle_test_payments from public.platform_settings) then raise exception 'Test settlement is switched off' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(1313001);
  return public.settle_payments(current_date, current_date, 'test', now());
end $$;

create or replace function public.my_balance() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare credited bigint; withdrawn bigint; gross bigint; fee bigint; month_total bigint; test_on boolean; test_part bigint; rate integer;
begin
  if auth.uid() is null then raise exception 'Login required' using errcode='42501'; end if;
  select settle_test_payments, fee_percent into test_on, rate from public.platform_settings;
  select coalesce(sum(net_amount),0),coalesce(sum(gross_amount),0),coalesce(sum(platform_fee),0),coalesce(sum(net_amount) filter(where period_start>=date_trunc('month',now() at time zone 'Asia/Seoul')::date),0),
      coalesce(sum(net_amount) filter(where environment='test'),0)
    into credited,gross,fee,month_total,test_part from public.settlements
    where teacher_id=auth.uid() and status='paid' and verified_settlement and currency='KRW' and (environment='live' or (environment='test' and coalesce(test_on,false)));
  select coalesce(sum(greatest(amount,0)),0) into withdrawn from public.withdrawal_requests where teacher_id=auth.uid() and status<>'rejected';
  return jsonb_build_object('totalSettled',credited,'totalWithdrawn',withdrawn,'availableBalance',greatest(0,credited-withdrawn),'totalGross',gross,'totalFee',fee,'thisMonthSettled',month_total,
    'testSettled',test_part,'feePercent',coalesce(rate,20));
end $$;

revoke all on function public.platform_terms(), public.admin_platform_settings_set(integer, boolean, jsonb), public.settle_payments(date, date, text, timestamptz), public.admin_run_test_settlement() from public, anon;
revoke all on function public.settle_payments(date, date, text, timestamptz) from authenticated;
grant execute on function public.platform_terms(), public.admin_platform_settings_set(integer, boolean, jsonb), public.admin_run_test_settlement() to authenticated;
commit;
notify pgrst, 'reload schema';
