const test = require("node:test");
const assert = require("node:assert/strict");
const { createTestDb, asUser } = require("./helpers/local-db.cjs");
const teacher = "10000000-0000-4000-8000-000000000001",
  student = "20000000-0000-4000-8000-000000000001",
  other = "20000000-0000-4000-8000-000000000002",
  admin = "3429c1b9-9b35-45dd-87fb-64fccf769a9a";
async function fixture(run) {
  const db = await createTestDb();
  try {
    for (const [id, role] of [
      [teacher, "teacher"],
      [student, "student"],
      [other, "student"],
      [admin, "student"],
    ])
      await db.query(
        `insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)`,
        [id, `${id}@example.test`, JSON.stringify({ name: role, role })],
      );
    await db.exec(
      `insert into public.admin_members(profile_id,grade) values('${admin}','owner');update public.teacher_applications set status='review_pending';update public.teacher_applications set status='approved';insert into public.teacher_availability(teacher_id,weekday,start_time,end_time) select '${teacher}',i,'00:00','23:59' from generate_series(0,6) i;`,
    );
    const lesson = (
      await db.query(
        `insert into public.teacher_lessons(teacher_id,title,type,category,price,capacity,is_published,scheduling_mode,duration_minutes,availability) values($1,'Korean lesson','1on1','conversation',10000,1,true,'request',50,(select jsonb_agg(jsonb_build_object('weekday',i,'start','00:00','end','23:59')) from generate_series(0,6) i)) returning id`,
        [teacher],
      )
    ).rows[0].id;
    const start = (
      await db.query(
        `select date_trunc('day',now())+interval '2 days 9 hours' as start`,
      )
    ).rows[0].start;
    await asUser(db, student);
    await run(db, { lesson, start, teacher, student, other, admin });
  } finally {
    await db.close();
  }
}
async function reserve(db, f) {
  return (
    await db.query(`select public.reserve_lesson($1,$2) as value`, [
      f.lesson,
      f.start,
    ])
  ).rows[0].value.enrollmentId;
}

test('integrated lesson discovery excludes demo and restricted teachers', () => fixture(async (db, f) => {
  const catalog = async () => (await db.query(`select public.public_lesson_catalog('{"type":"all"}') value`)).rows[0].value;
  assert.equal((await catalog()).total, 1);
  await db.query(`insert into public.teacher_launch_flags(teacher_id,is_demo) values($1,true) on conflict(teacher_id) do update set is_demo=true`, [f.teacher]);
  assert.equal((await catalog()).total, 0);
  assert.deepEqual((await db.query(`select public.my_lesson_recommendations() value`)).rows[0].value, []);
  await db.query(`update public.teacher_launch_flags set is_demo=false where teacher_id=$1`, [f.teacher]);
  await asUser(db, f.admin);
  await db.exec(`select set_config('request.jwt.claim.aal','aal2',false)`);
  await db.query(`select public.admin_set_restriction($1,true,null,'Integration restriction check')`, [f.teacher]);
  await asUser(db, f.student);
  assert.equal((await catalog()).total, 0);
}));

test('integrated request lessons preserve duration and fixed lessons reject invented slots', () => fixture(async (db, f) => {
  await db.query(`delete from public.teacher_availability where teacher_id=$1`, [f.teacher]);
  assert.equal((await db.query(`select public.search_teachers(p_periods=>array['evening']) value`)).rows[0].value.total, 1);
  await db.query(`update public.teacher_lessons set duration_minutes=70 where id=$1`, [f.lesson]);
  const enrollment = await reserve(db, f);
  assert.equal((await db.query(`select s.duration_minutes n from public.enrollments e join public.lesson_sessions s on s.id=e.session_id where e.id=$1`, [enrollment])).rows[0].n, 70);
  await db.query(`update public.teacher_lessons set scheduling_mode='fixed' where id=$1`, [f.lesson]);
  await assert.rejects(db.query(`select public.reserve_lesson($1,$2::timestamptz+interval '1 day')`, [f.lesson, f.start]), /unavailable/);
}));

test('remote meeting editor stores private credentials and booked products retain history', () => fixture(async (db, f) => {
  const enrollment = await reserve(db, f);
  const session = (await db.query(`select session_id from public.enrollments where id=$1`, [enrollment])).rows[0].session_id;
  await asUser(db, f.teacher);
  await db.query(`select public.update_teacher_meeting_link($1,'https://meet.google.com/abc-defg-hij')`, [session]);
  assert.equal((await db.query(`select meeting_link from public.lesson_sessions where id=$1`, [session])).rows[0].meeting_link, null);
  assert.equal((await db.query(`select count(*)::int n from public.session_meetings where session_id=$1`, [session])).rows[0].n, 1);
  await assert.rejects(db.query(`update public.lesson_sessions set meeting_link='https://meet.example.test/leaked' where id=$1`, [session]), /private session/);
  await assert.rejects(db.query(`select public.delete_teacher_lesson($1)`, [f.lesson]), /Booked lesson/);
  await asUser(db, f.other);
  await assert.rejects(db.query(`select public.update_teacher_meeting_link($1,'https://meet.example.test/other')`, [session]), /access denied/);
}));
async function prepare(db, f) {
  const enrollment = await reserve(db, f);
  await db.query(`select public.accept_service_policies('2026-11-16')`);
  const order = (
    await db.query(`select public.prepare_checkout($1) as value`, [enrollment])
  ).rows[0].value;
  return { enrollment, order };
}
function payment(order, status = "DONE") {
  return {
    orderId: order.orderId,
    paymentKey: `key-${order.orderId}`,
    totalAmount: 10000,
    balanceAmount: status === "CANCELED" ? 0 : 10000,
    currency: "KRW",
    status,
  };
}
async function record(db, order, status = "DONE") {
  await asUser(db, null, "service_role");
  return (
    await db.query(`select public.record_provider_payment($1,$2) as value`, [
      order.orderId,
      JSON.stringify(payment(order, status)),
    ])
  ).rows[0].value;
}

test('the temporary test payment confirms a student booking as a test receipt and free bookings send no payment notice', () => fixture(async (db, f) => {
  const booking = await reserve(db, f);
  await asUser(db, null, 'service_role');
  await assert.rejects(db.query(`select public.test_mock_checkout($1,$2)`, [f.other, booking]), /Own reservation/);
  const paid = (await db.query(`select public.test_mock_checkout($1,$2) value`, [f.student, booking])).rows[0].value;
  assert.equal(paid.status, 'paid'); assert.equal(paid.mode, 'mock');
  assert.equal((await db.query(`select public.test_mock_checkout($1,$2) value`, [f.student, booking])).rows[0].value.enrollmentId, booking);
  const receipts = (await db.query(`select payment_environment from public.payments where enrollment_id=$1`, [booking])).rows;
  assert.deepEqual(receipts, [{ payment_environment: 'test' }]);
  assert.equal((await db.query(`select status from public.enrollments where id=$1`, [booking])).rows[0].status, 'confirmed');
  const source = (await db.query(`select pg_get_functiondef('public.notify_payment_succeeded()'::regprocedure) a, pg_get_functiondef('public.notify_teacher_booking()'::regprocedure) b`)).rows[0];
  assert.match(source.a, /new\.amount > 0/); assert.match(source.b, /reserved_price=0/);
}));
test('keyless simulation requires admin ownership and confirms a test booking exactly once', () => fixture(async (db, f) => {
  const studentBooking = await reserve(db, f);
  await assert.rejects(db.query(`select public.admin_mock_checkout($1)`, [studentBooking]), /Admin required/);
  await asUser(db, f.admin);
  await assert.rejects(db.query(`select public.admin_mock_checkout($1)`, [studentBooking]), /Own reservation/);
  const ownBooking = await reserve(db, { ...f, start: (await db.query(`select $1::timestamptz+interval '1 day' start`, [f.start])).rows[0].start });
  const first = (await db.query(`select public.admin_mock_checkout($1) value`, [ownBooking])).rows[0].value;
  assert.equal(first.status, 'paid'); assert.equal(first.mode, 'mock');
  assert.equal((await db.query(`select public.admin_mock_checkout($1) value`, [ownBooking])).rows[0].value.enrollmentId, ownBooking);
  const receipts = (await db.query(`select payment_environment,pg_transaction_id from public.payments where enrollment_id=$1`, [ownBooking])).rows;
  assert.equal(receipts.length, 1); assert.equal(receipts[0].payment_environment, 'test'); assert.match(receipts[0].pg_transaction_id, /^mock_/);
  assert.equal((await db.query(`select status from public.enrollments where id=$1`, [ownBooking])).rows[0].status, 'confirmed');
  assert.equal((await db.query(`select count(*)::int n from public.admin_audit_logs where action='mock_checkout' and target_id=$1`, [ownBooking])).rows[0].n, 1);
  const order = (await db.query(`select * from public.checkout_orders where enrollment_id=$1`, [ownBooking])).rows[0];
  await db.exec(`select set_config('request.jwt.claims','{"aal":"aal2"}',false)`);
  await db.query(`select public.admin_prepare_refund($1,'Mock checkout cancellation')`, [order.id]);
  const cancelled = (await db.query(`select public.record_provider_payment($1,$2) value`, [order.id, JSON.stringify({ orderId: order.id, paymentKey: order.payment_key, totalAmount: order.amount, balanceAmount: 0, currency: order.currency, status: 'CANCELED' })])).rows[0].value;
  assert.equal(cancelled.status, 'refunded');
}));

test('sandbox checkout works before policy publication and never bypasses consent for live checkout', () => fixture(async (db, f) => {
  const enrollment = await reserve(db, f);
  await assert.rejects(db.query(`select public.prepare_checkout($1)`, [enrollment]), /consent/);
  const order = (await db.query(`select public.prepare_test_checkout($1) value`, [enrollment])).rows[0].value;
  assert.equal(order.mode, 'test');
  assert.equal(order.amount, 10000);
  assert.equal((await db.query(`select public.prepare_test_checkout($1) value`, [enrollment])).rows[0].value.orderId, order.orderId);
  await assert.rejects(db.query(`select public.prepare_checkout($1)`, [enrollment]), /consent/);
  await db.query(`select public.accept_service_policies('2026-11-16')`);
  await assert.rejects(db.query(`select public.prepare_checkout($1)`, [enrollment]), /environment mismatch/);
  await asUser(db, f.other);
  await assert.rejects(db.query(`select public.prepare_test_checkout($1)`, [enrollment]), /not found/);
}));

test('sandbox webhook receipts keep their environment before key binding and support verified refunds', () => fixture(async (db, f) => {
  const enrollment = await reserve(db, f);
  const order = (await db.query(`select public.prepare_test_checkout($1) value`, [enrollment])).rows[0].value;
  assert.equal((await record(db, order)).status, 'paid');
  const row = (await db.query(`select id,payment_environment from public.payments where enrollment_id=$1`, [enrollment])).rows[0];
  assert.equal(row.payment_environment, 'test');
  await assert.rejects(db.query(`update public.payments set payment_environment='live' where id=$1`, [row.id]), /immutable/);
  await asUser(db, f.student);
  assert.equal((await db.query(`select public.my_payment_detail($1) value`, [row.id])).rows[0].value.mode, 'test');
  await asUser(db, f.admin);
  await db.query(`select set_config('request.jwt.claims','{"aal":"aal2"}',false)`);
  await db.query(`select public.admin_prepare_refund($1,'Sandbox refund test')`, [order.orderId]);
  assert.equal((await record(db, order, 'CANCELED')).status, 'refunded');
  assert.equal((await db.query(`select status from public.enrollments where id=$1`, [enrollment])).rows[0].status, 'cancelled');
}));

test('sandbox payments are settled as labelled practice money only while an administrator has switched test settlement on', () => fixture(async (db, f) => {
  const enrollment = await reserve(db, f);
  const order = (await db.query(`select public.prepare_test_checkout($1) value`, [enrollment])).rows[0].value;
  await record(db, order);
  await db.query(`update public.lesson_sessions set scheduled_at=now()-interval '3 days' where id=(select session_id from public.enrollments where id=$1)`, [enrollment]);
  await db.query(`update public.enrollments set status='completed' where id=$1`, [enrollment]);
  await db.query(`update public.platform_settings set settle_test_payments=true, fee_percent=10`);
  await db.exec(`select public.run_weekly_settlement(current_date-5,current_date-1)`);
  const kept = (await db.query(`select environment, gross_amount, platform_fee, net_amount from public.settlements`)).rows;
  assert.equal(kept.length, 1);
  assert.equal(kept[0].environment, 'test');
  assert.equal(kept[0].platform_fee, Math.round(kept[0].gross_amount * .1));
  await asUser(db, f.teacher);
  const on = (await db.query(`select public.my_balance() value`)).rows[0].value;
  assert.equal(on.availableBalance, kept[0].net_amount);
  assert.equal(on.testSettled, kept[0].net_amount);
  await assert.rejects(db.query(`select public.admin_platform_settings_set(0, true, '[]'::jsonb)`));
  await assert.rejects(db.query(`select public.admin_run_test_settlement()`));
  await db.exec(`reset role`);
  await db.query(`update public.platform_settings set settle_test_payments=false`);
  await asUser(db, f.teacher);
  assert.equal((await db.query(`select public.my_balance() value`)).rows[0].value.availableBalance, 0);
  await asUser(db, f.admin);
  assert.deepEqual((await db.query(`select public.admin_dashboard() value`)).rows[0].value.revenue, []);
}));

test('sandbox payments do not create settlements, withdrawable balances or real revenue', () => fixture(async (db, f) => {
  const enrollment = await reserve(db, f);
  const order = (await db.query(`select public.prepare_test_checkout($1) value`, [enrollment])).rows[0].value;
  await record(db, order);
  await db.query(`update public.lesson_sessions set scheduled_at=now()-interval '3 days' where id=(select session_id from public.enrollments where id=$1)`, [enrollment]);
  await db.query(`update public.enrollments set status='completed' where id=$1`, [enrollment]);
  await db.exec(`select public.run_weekly_settlement(current_date-5,current_date-1)`);
  assert.equal((await db.query(`select count(*)::int n from public.settlement_payment_items`)).rows[0].n, 0);
  await asUser(db, f.teacher);
  assert.equal((await db.query(`select public.my_balance() value`)).rows[0].value.availableBalance, 0);
  await asUser(db, f.admin);
  assert.deepEqual((await db.query(`select public.admin_dashboard() value`)).rows[0].value.revenue, []);

  // Positive control: the same settlement job still credits an actual receipt.
  await asUser(db, f.student);
  const start = (await db.query(`select $1::timestamptz+interval '1 day' start`, [f.start])).rows[0].start;
  const live = await prepare(db, { ...f, start });
  await record(db, live.order);
  await db.query(`update public.lesson_sessions set scheduled_at=now()-interval '2 days' where id=(select session_id from public.enrollments where id=$1)`, [live.enrollment]);
  await db.query(`update public.enrollments set status='completed' where id=$1`, [live.enrollment]);
  await db.exec(`select public.run_weekly_settlement(current_date-5,current_date-1)`);
  assert.equal((await db.query(`select sum(gross_amount)::int n from public.settlements`)).rows[0].n, 10000);
  assert.equal((await db.query(`select count(*)::int n from public.settlement_payment_items`)).rows[0].n, 1);
  await assert.rejects(db.query(`insert into public.settlement_payment_items(payment_id,settlement_id) select p.id,s.id from public.payments p cross join public.settlements s where p.enrollment_id=$1 limit 1`, [enrollment]), /Test payments cannot be settled/);
  await asUser(db, f.teacher);
  assert.equal((await db.query(`select public.my_balance() value`)).rows[0].value.availableBalance, 8000);
}));

test('a lesson completed after its week was settled is paid in the next run, exactly once', () => fixture(async (db, f) => {
  const { enrollment, order } = await prepare(db, f);
  await record(db, order);
  // The lesson ended 10 days ago, before the period this run covers.
  await db.query(`update public.lesson_sessions set scheduled_at=now()-interval '10 days' where id=(select session_id from public.enrollments where id=$1)`, [enrollment]);
  await db.exec(`select public.run_weekly_settlement(current_date-12,current_date-6)`);
  assert.equal((await db.query(`select count(*)::int n from public.settlement_payment_items`)).rows[0].n, 0, 'not completed yet');
  // Attendance is recorded late, after that week's batch already ran.
  await db.query(`update public.enrollments set status='completed' where id=$1`, [enrollment]);
  await db.exec(`select public.run_weekly_settlement(current_date-5,current_date-1)`);
  await db.exec(`select public.run_weekly_settlement(current_date-5,current_date-1)`);
  assert.equal((await db.query(`select count(*)::int n from public.settlement_payment_items`)).rows[0].n, 1);
  assert.equal((await db.query(`select sum(gross_amount)::int n from public.settlements`)).rows[0].n, 10000);
}));

test("API budgets are per-account and outbox claims do not duplicate active leases", () =>
  fixture(async (db, f) => {
    for (let i = 0; i < 20; i++)
      assert.equal(
        (
          await db.query(
            `select public.consume_action_budget('confirm') allowed`,
          )
        ).rows[0].allowed,
        true,
      );
    assert.equal(
      (await db.query(`select public.consume_action_budget('confirm') allowed`))
        .rows[0].allowed,
      false,
    );
    await asUser(db, f.other);
    assert.equal(
      (await db.query(`select public.consume_action_budget('confirm') allowed`))
        .rows[0].allowed,
      true,
    );
    await asUser(db, f.student);
    const { order } = await prepare(db, f);
    await record(db, order);
    const first = (
      await db.query(`select public.claim_notification_emails(20) value`)
    ).rows[0].value;
    assert.equal(first.length, 2);
    assert.equal(
      (await db.query(`select public.claim_notification_emails(20) value`))
        .rows[0].value.length,
      0,
    );
    await db.exec(
      `update public.delivery_outbox set lease_until=now()-interval '1 minute',first_attempt_at=now()-interval '25 hours'`,
    );
    assert.equal(
      (await db.query(`select public.claim_notification_emails(20) value`))
        .rows[0].value.length,
      0,
    );
    assert.equal(
      (
        await db.query(
          `select count(*)::int n from public.delivery_outbox where status='failed' and attempts=8`,
        )
      ).rows[0].n,
      2,
    );
  }));

test("payment details are private and the order key is never returned", () =>
  fixture(async (db, f) => {
    const { order } = await prepare(db, f);
    await record(db, order);
    const id = (await db.query(`select id from public.payments limit 1`))
      .rows[0].id;
    await asUser(db, f.student);
    const detail = (
      await db.query(`select public.my_payment_detail($1) value`, [id])
    ).rows[0].value;
    assert.equal(detail.amount, 10000);
    assert.equal(detail.verified, true);
    assert.equal("paymentKey" in detail, false);
    await asUser(db, f.other);
    await assert.rejects(
      db.query(`select public.my_payment_detail($1)`, [id]),
      /not found/,
    );
  }));

test('payout recording requires MFA, a processing step and a unique bank reference',()=>fixture(async(db,f)=>{
  await asUser(db,null,'service_role');await db.query(`insert into public.settlements(teacher_id,period_start,period_end,gross_amount,platform_fee,net_amount,status,currency,verified_settlement) values($1,current_date-7,current_date-1,20000,0,20000,'paid','KRW',true)`,[f.teacher]);
  await db.query(`insert into public.settlement_accounts(teacher_id,bank_name,account_holder,account_number) values($1,'Fixture bank','Teacher','1234567890')`,[f.teacher]);
  await asUser(db,f.teacher);const first='30000000-0000-4000-8000-000000000001',second='30000000-0000-4000-8000-000000000002';
  await db.query(`select public.request_withdrawal(5000,$1)`,[first]);await db.query(`select public.request_withdrawal(5000,$1)`,[second]);
  await asUser(db,f.admin);await assert.rejects(db.query(`select public.admin_record_payout($1,'processing','','Preparing transfer')`,[first]),/MFA/);
  await db.query(`select set_config('request.jwt.claims','{"aal":"aal2"}',false)`);
  await assert.rejects(db.query(`select public.admin_record_payout($1,'completed','bank-ref-001','Transfer confirmed')`,[first]),/transition/);
  for(const id of [first,second])await db.query(`select public.admin_record_payout($1,'processing','','Preparing transfer')`,[id]);
  await db.query(`select public.admin_record_payout($1,'completed','bank-ref-001','Transfer confirmed')`,[first]);
  await assert.rejects(db.query(`select public.admin_record_payout($1,'completed','bank-ref-001','Transfer confirmed')`,[second]),/unique constraint/);
  assert.equal((await db.query(`select status from public.withdrawal_requests where id=$1`,[second])).rows[0].status,'processing');
}));

test("all migrations apply to a clean PostgreSQL database", async () => {
  const db = await createTestDb();
  try {
    const { rows } = await db.query(
      `select proname from pg_proc where proname in ('search_teachers','prepare_checkout','session_access','admin_operations')`,
    );
    assert.equal(rows.length, 4);
  } finally {
    await db.close();
  }
});

test("server search is paged and public counts exclude pending reservations", () =>
  fixture(async (db, f) => {
    await reserve(db, f);
    await asUser(db, null, "anon");
    const search = (await db.query(`select public.search_teachers() as value`))
      .rows[0].value;
    assert.equal(search.total, 1);
    assert.equal(search.items[0].recentBookings, 0);
    assert.deepEqual(
      (await db.query(`select public.public_booking_counts() as value`)).rows[0]
        .value,
      [],
    );
    await db.exec("set role anon");
    assert.equal(
      (await db.query(`select count(*)::int as n from public.teacher_profiles`))
        .rows[0].n,
      1,
    );
    await db.exec("reset role");
  }));

test("checkout requires consent, ignores client prices and is idempotent", () =>
  fixture(async (db, f) => {
    const enrollment = await reserve(db, f);
    await assert.rejects(
      db.query(`select public.prepare_checkout($1)`, [enrollment]),
      /consent/,
    );
    await db.query(`select public.accept_service_policies('2026-11-16')`);
    const first = (
      await db.query(`select public.prepare_checkout($1) value`, [enrollment])
    ).rows[0].value;
    const second = (
      await db.query(`select public.prepare_checkout($1) value`, [enrollment])
    ).rows[0].value;
    assert.equal(first.orderId, second.orderId);
    assert.equal(first.amount, 10000);
    await asUser(db, f.other);
    await assert.rejects(
      db.query(`select public.my_checkout_order($1)`, [first.orderId]),
      /access denied/,
    );
    await db.exec("set role authenticated");
    await assert.rejects(
      db.query(`select public.begin_payment_confirmation($1,'key')`, [
        first.orderId,
      ]),
      /permission denied/,
    );
    await db.exec("reset role");
  }));

test("provider amount mismatch is rejected and duplicate DONE creates one payment", () =>
  fixture(async (db, f) => {
    const { enrollment, order } = await prepare(db, f);
    await asUser(db, null, "service_role");
    await assert.rejects(
      db.query(`select public.record_provider_payment($1,$2)`, [
        order.orderId,
        JSON.stringify({ ...payment(order), totalAmount: 1 }),
      ]),
      /mismatch/,
    );
    assert.equal((await record(db, order)).status, "paid");
    assert.equal((await record(db, order)).status, "paid");
    assert.equal(
      (await db.query(`select count(*)::int n from public.payments`)).rows[0].n,
      1,
    );
    assert.equal(
      (
        await db.query(`select status from public.enrollments where id=$1`, [
          enrollment,
        ])
      ).rows[0].status,
      "confirmed",
    );
    assert.equal(
      (await db.query(`select count(*)::int n from public.delivery_outbox`))
        .rows[0].n,
      2,
    );
  }));

test("late approved payment is queued for refund and stale DONE never resurrects it", () =>
  fixture(async (db, f) => {
    const { enrollment, order } = await prepare(db, f);
    await db.query(
      `update public.enrollments set status='cancelled' where id=$1`,
      [enrollment],
    );
    assert.equal((await record(db, order)).status, "refund_pending");
    assert.equal((await record(db, order, "CANCELED")).status, "refunded");
    assert.equal((await record(db, order)).status, "refunded");
    assert.equal(
      (await db.query(`select status from public.payments`)).rows[0].status,
      "refunded",
    );
  }));

test("full refund requires operator MFA and cancels booking after provider verification", () =>
  fixture(async (db, f) => {
    const { enrollment, order } = await prepare(db, f);
    await record(db, order);
    await asUser(db, f.admin);
    await assert.rejects(
      db.query(`select public.admin_prepare_refund($1,'Approved refund')`, [
        order.orderId,
      ]),
      /MFA/,
    );
    await db.query(
      `select set_config('request.jwt.claims','{"aal":"aal2"}',false)`,
    );
    await db.query(`select public.admin_prepare_refund($1,'Approved refund')`, [
      order.orderId,
    ]);
    assert.equal((await record(db, order, "CANCELED")).status, "refunded");
    assert.equal(
      (
        await db.query(`select status from public.enrollments where id=$1`, [
          enrollment,
        ])
      ).rows[0].status,
      "cancelled",
    );
  }));

test("meeting links require booking membership and an open entry window", () =>
  fixture(async (db, f) => {
    const { enrollment, order } = await prepare(db, f);
    await record(db, order);
    const session = (
      await db.query(`select session_id from public.enrollments where id=$1`, [
        enrollment,
      ])
    ).rows[0].session_id;
    await asUser(db, f.teacher);
    await db.query(
      `select public.set_session_meeting($1,'https://meet.google.com/abc-defg-hij')`,
      [session],
    );
    await assert.rejects(
      db.query(
        `select public.set_session_meeting($1,'https://evil.example/meeting')`,
        [session],
      ),
      /check constraint/,
    );
    await asUser(db, f.student);
    const closed = (
      await db.query(`select public.session_access($1) value`, [session])
    ).rows[0].value;
    assert.equal(closed.meetingUrl, null);
    assert.equal(closed.canJoin, false);
    await db.query(
      `update public.lesson_sessions set scheduled_at=now()+interval '5 minutes' where id=$1`,
      [session],
    );
    const opened = (
      await db.query(`select public.session_access($1) value`, [session])
    ).rows[0].value;
    assert.equal(opened.canJoin, true);
    await asUser(db, f.other);
    await assert.rejects(
      db.query(`select public.session_access($1)`, [session]),
      /access denied/,
    );
    assert.equal(
      (
        await db.query(
          `select meeting_link from public.lesson_sessions where id=$1`,
          [session],
        )
      ).rows[0].meeting_link,
      null,
    );
  }));

test("attendance recorded before ending completes after ending and absence can be corrected", () =>
  fixture(async (db, f) => {
    const { enrollment, order } = await prepare(db, f);
    await record(db, order);
    await asUser(db, f.teacher);
    await db.query(
      `insert into public.attendance_records(enrollment_id,status,recorded_by) values($1,'absent',$2)`,
      [enrollment, f.teacher],
    );
    assert.equal(
      (
        await db.query(`select status from public.enrollments where id=$1`, [
          enrollment,
        ])
      ).rows[0].status,
      "confirmed",
    );
    await db.query(
      `update public.lesson_sessions set scheduled_at=now()-interval '2 hours' where id=(select session_id from public.enrollments where id=$1)`,
      [enrollment],
    );
    await asUser(db, null, "service_role");
    await db.exec(`select public.maintain_reservations()`);
    assert.equal(
      (
        await db.query(`select status from public.enrollments where id=$1`, [
          enrollment,
        ])
      ).rows[0].status,
      "no_show",
    );
    await asUser(db, f.teacher);
    await db.query(
      `update public.attendance_records set status='present' where enrollment_id=$1`,
      [enrollment],
    );
    assert.equal(
      (
        await db.query(`select status from public.enrollments where id=$1`, [
          enrollment,
        ])
      ).rows[0].status,
      "completed",
    );
  }));

test("holiday blocks new reservations and invalid availability changes roll back atomically", () =>
  fixture(async (db, f) => {
    await asUser(db, f.teacher);
    await assert.rejects(
      db.query(`select public.save_teacher_availability($1,'{}')`, [
        JSON.stringify([
          { weekday: 1, start_time: "09:00", end_time: "12:00" },
          { weekday: 1, start_time: "11:00", end_time: "13:00" },
        ]),
      ]),
      /Overlapping/,
    );
    assert.equal(
      (
        await db.query(
          `select count(*)::int n from public.teacher_availability`,
        )
      ).rows[0].n,
      7,
    );
    await db.query(
      `insert into public.teacher_days_off(teacher_id,day) values($1,($2::timestamptz at time zone 'Asia/Seoul')::date)`,
      [f.teacher, f.start],
    );
    await asUser(db, f.student);
    await assert.rejects(reserve(db, f), /unavailable/);
  }));

test("demo and unapproved sellers are excluded from sale and anonymous search", () =>
  fixture(async (db, f) => {
    await asUser(db, f.admin);
    await db.query(
      `select public.admin_mark_demo($1,true,'Demo identity confirmed')`,
      [f.teacher],
    );
    await asUser(db, null, "anon");
    assert.equal(
      (await db.query(`select public.search_teachers() value`)).rows[0].value
        .total,
      0,
    );
    await db.exec("set role anon");
    assert.equal(
      (await db.query(`select count(*)::int n from public.teacher_profiles`))
        .rows[0].n,
      0,
    );
    await db.exec("reset role");
    await asUser(db, f.student);
    await assert.rejects(reserve(db, f), /not available/);
  }));

test("pending reservation cancellation is idempotent and closure is a request, not false erasure", () =>
  fixture(async (db, f) => {
    const id = await reserve(db, f);
    const args = [id, "cancel", "I no longer need this booking"];
    await db.query(`select public.request_booking_action($1,$2,$3)`, args);
    assert.equal(
      (
        await db.query(`select status from public.enrollments where id=$1`, [
          id,
        ])
      ).rows[0].status,
      "cancelled",
    );
    const closure = (
      await db.query(
        `select public.request_account_closure('Please close my account') id`,
      )
    ).rows[0].id;
    assert.equal(
      (
        await db.query(
          `select public.request_account_closure('Please close my account') id`,
        )
      ).rows[0].id,
      closure,
    );
    assert.equal(
      (
        await db.query(
          `select count(*)::int n from public.profiles where id=$1`,
          [f.student],
        )
      ).rows[0].n,
      1,
    );
  }));

test("late approval for an expired order cannot take over a later reservation version", () =>
  fixture(async (db, f) => {
    const { enrollment, order } = await prepare(db, f);
    await db.query(
      `update public.checkout_orders set status='expired' where id=$1`,
      [order.orderId],
    );
    await db.query(
      `update public.enrollments set status='cancelled' where id=$1`,
      [enrollment],
    );
    await asUser(db, f.student);
    const newId = await reserve(db, f);
    assert.equal(newId, enrollment);
    const newer = (
      await db.query(`select public.prepare_checkout($1) value`, [enrollment])
    ).rows[0].value;
    await record(db, newer);
    assert.equal((await record(db, order)).status, "refund_pending");
    assert.equal((await record(db, order, "CANCELED")).status, "refunded");
    assert.equal(
      (
        await db.query(`select status from public.enrollments where id=$1`, [
          enrollment,
        ])
      ).rows[0].status,
      "confirmed",
    );
    assert.equal(
      (
        await db.query(
          `select count(*)::int n from public.payments where status='succeeded'`,
        )
      ).rows[0].n,
      1,
    );
  }));

test("coupon holds prevent reuse while confirmation is in flight", () =>
  fixture(async (db, f) => {
    const enrollment = await reserve(db, f);
    await db.query(`select public.accept_service_policies('2026-11-16')`);
    const coupon = (
      await db.query(
        `insert into public.coupons(code,title,discount_type,discount_value) values('HALF','Half','percent',50) returning id`,
      )
    ).rows[0].id;
    const own = (
      await db.query(
        `insert into public.user_coupons(user_id,coupon_id) values($1,$2) returning id`,
        [f.student, coupon],
      )
    ).rows[0].id;
    const order = (
      await db.query(`select public.prepare_checkout($1,$2) value`, [
        enrollment,
        own,
      ])
    ).rows[0].value;
    assert.equal(order.amount, 5000);
    await assert.rejects(
      db.query(`update public.user_coupons set status='used' where id=$1`, [
        own,
      ]),
      /reserved/,
    );
    await asUser(db, null, "service_role");
    await db.query(
      `select public.begin_payment_confirmation($1,'coupon-key')`,
      [order.orderId],
    );
    await asUser(db, f.student);
    await assert.rejects(
      db.query(`update public.user_coupons set status='used' where id=$1`, [
        own,
      ]),
      /reserved/,
    );
    await asUser(db, null, "service_role");
    await db.query(`select public.record_provider_payment($1,$2)`, [
      order.orderId,
      JSON.stringify({
        ...payment(order),
        paymentKey: "coupon-key",
        totalAmount: 5000,
        balanceAmount: 5000,
      }),
    ]);
    assert.equal(
      (
        await db.query(`select status from public.user_coupons where id=$1`, [
          own,
        ])
      ).rows[0].status,
      "used",
    );
  }));

test("a provider-rejected confirmation frees the order for retry without extending the hold", () =>
  fixture(async (db, f) => {
    const { enrollment, order } = await prepare(db, f);
    const expiry = async () =>
      (await db.query(`select expires_at from public.enrollments where id=$1`, [enrollment])).rows[0].expires_at.getTime();
    const before = await expiry();
    await asUser(db, null, "service_role");
    await db.query(`select public.begin_payment_confirmation($1,'rejected-key')`, [order.orderId]);
    const extended = await expiry();
    // Repeating confirm on a 'confirming' order must not keep pushing the hold forward.
    await db.query(`select public.begin_payment_confirmation($1,'rejected-key')`, [order.orderId]);
    assert.equal(await expiry(), extended);
    // A different key cannot release someone else's attempt.
    assert.equal(
      (await db.query(`select public.release_payment_confirmation($1,'other-key') value`, [order.orderId])).rows[0].value.status,
      "confirming",
    );
    assert.equal(
      (await db.query(`select public.release_payment_confirmation($1,'rejected-key') value`, [order.orderId])).rows[0].value.status,
      "prepared",
    );
    assert.ok((await expiry()) <= before, "release restores the original hold");
    const row = (await db.query(`select status,payment_key from public.checkout_orders where id=$1`, [order.orderId])).rows[0];
    assert.deepEqual(row, { status: "prepared", payment_key: null });
    // The student can retry with a new payment key.
    await db.query(`select public.begin_payment_confirmation($1,'retry-key')`, [order.orderId]);
  }));

test("rescheduling changes both session counts and preserves the verified payment", () =>
  fixture(async (db, f) => {
    const { enrollment, order } = await prepare(db, f);
    await record(db, order);
    const original = (
      await db.query(`select session_id from public.enrollments where id=$1`, [
        enrollment,
      ])
    ).rows[0].session_id;
    await asUser(db, f.student);
    const request = (
      await db.query(
        `select public.request_booking_action($1,'reschedule','Please move this class by two hours') id`,
        [enrollment],
      )
    ).rows[0].id;
    await asUser(db, f.admin);
    await db.query(
      `select public.admin_resolve_booking($1,$2::timestamptz+interval '2 hours','Teacher and student agreed to the new time')`,
      [request, f.start],
    );
    const current = (
      await db.query(
        `select session_id,status from public.enrollments where id=$1`,
        [enrollment],
      )
    ).rows[0];
    assert.notEqual(current.session_id, original);
    assert.equal(current.status, "confirmed");
    assert.equal(
      (
        await db.query(
          `select enrolled_count from public.lesson_sessions where id=$1`,
          [original],
        )
      ).rows[0].enrolled_count,
      0,
    );
    assert.equal(
      (
        await db.query(
          `select enrolled_count from public.lesson_sessions where id=$1`,
          [current.session_id],
        )
      ).rows[0].enrolled_count,
      1,
    );
    assert.equal(
      (await db.query(`select status from public.payments`)).rows[0].status,
      "succeeded",
    );
  }));

test("shared materials are scoped to enrolled students and cannot spoof another owner path", () =>
  fixture(async (db, f) => {
    const { enrollment, order } = await prepare(db, f);
    await record(db, order);
    const session = (
      await db.query(`select session_id from public.enrollments where id=$1`, [
        enrollment,
      ])
    ).rows[0].session_id;
    await asUser(db, f.teacher);
    await assert.rejects(
      db.query(
        `insert into public.materials(teacher_id,file_name,file_url) values($1,'x.pdf','someone-else/private.pdf')`,
        [f.teacher],
      ),
      /owner mismatch/,
    );
    const path = `${f.teacher}/lesson.pdf`;
    const material = (
      await db.query(
        `insert into public.materials(teacher_id,file_name,file_url) values($1,'lesson.pdf',$2) returning id`,
        [f.teacher, path],
      )
    ).rows[0].id;
    await db.query(`select public.share_session_material($1,$2,true)`, [
      session,
      material,
    ]);
    await asUser(db, f.student);
    assert.equal(
      (
        await db.query(`select public.can_download_material($1) allowed`, [
          path,
        ])
      ).rows[0].allowed,
      true,
    );
    await asUser(db, f.other);
    assert.equal(
      (
        await db.query(`select public.can_download_material($1) allowed`, [
          path,
        ])
      ).rows[0].allowed,
      false,
    );
    await assert.rejects(
      db.query(`select public.session_material_list($1)`, [session]),
      /access denied/,
    );
  }));

test("restrictions block new activity and can be lifted without erasing transaction history", () =>
  fixture(async (db, f) => {
    await asUser(db, f.admin);
    await db.query(
      `select public.admin_set_restriction($1,true,null,'Verified abuse report')`,
      [f.student],
    );
    await asUser(db, f.student);
    await assert.rejects(reserve(db, f), /restricted/);
    assert.equal(
      (
        await db.query(`select public.account_is_active($1) active`, [
          f.student,
        ])
      ).rows[0].active,
      false,
    );
    await asUser(db, f.admin);
    await db.query(
      `select public.admin_set_restriction($1,false,null,'Appeal accepted and restriction lifted')`,
      [f.student],
    );
    await asUser(db, f.student);
    assert.ok(await reserve(db, f));
  }));

test("chat blocks enforce both directions and invalid attachments never become messages", () =>
  fixture(async (db, f) => {
    const room = (
      await db.query(
        `insert into public.chat_rooms(teacher_id,student_id) values($1,$2) returning id`,
        [f.teacher, f.student],
      )
    ).rows[0].id;
    await db.query(`select public.set_chat_block($1,true)`, [f.teacher]);
    await asUser(db, f.teacher);
    await assert.rejects(
      db.query(
        `insert into public.chat_messages(room_id,sender_id,text) values($1,$2,'hello')`,
        [room, f.teacher],
      ),
      /blocked/,
    );
    await asUser(db, f.student);
    await db.query(`select public.set_chat_block($1,false)`, [f.teacher]);
    await assert.rejects(
      db.query(
        `insert into public.chat_messages(room_id,sender_id,type,file_url) values($1,$2,'file','javascript:bad')`,
        [room, f.student],
      ),
      /Text messages/,
    );
    await db.query(
      `insert into public.chat_messages(room_id,sender_id,text) values($1,$2,'hello')`,
      [room, f.student],
    );
    assert.equal(
      (await db.query(`select count(*)::int n from public.chat_messages`))
        .rows[0].n,
      1,
    );
  }));

test("an administrator gives administrator rights to an approved teacher only, and takes them back", () =>
  fixture(async (db, f) => {
    const set = (id, on, reason = "Runs teacher support with us") => db.query(`select public.admin_role_set($1,$2,$3) value`, [id, on, reason]);
    const authorized = async () => (await db.query(`select public.admin_is_authorized() ok`)).rows[0].ok;
    // Nobody but an administrator can give the rights, to themselves or anyone.
    await asUser(db, f.teacher);
    // Only the owner grade gives or takes administrator rights.
    await assert.rejects(set(f.teacher, true), /Owner required/);
    await assert.rejects(db.query(`select public.admin_role($1)`, [f.teacher]), /Admin required/);
    assert.equal(await authorized(), false);
    await asUser(db, f.admin);
    await db.exec(`select set_config('request.jwt.claim.aal','aal2',false)`);
    // A student cannot be given them; nor can the administrator change their own; a reason is required.
    await assert.rejects(set(f.student, true), /Only an approved teacher/);
    await assert.rejects(set(f.admin, false), /own rights/);
    await assert.rejects(set(f.teacher, true, " "), /Invalid request/);
    // A teacher who is not approved is not eligible, and a restricted one is not either.
    await db.exec(`update public.teacher_applications set status='needs_changes' where profile_id='${f.teacher}'`);
    await assert.rejects(set(f.teacher, true), /Only an approved teacher/);
    await db.exec(`update public.teacher_applications set status='review_pending' where profile_id='${f.teacher}';update public.teacher_applications set status='approved' where profile_id='${f.teacher}'`);
    await db.query(`select public.admin_set_restriction($1,true,null,'Under review for a report')`, [f.teacher]);
    await assert.rejects(set(f.teacher, true), /restricted account/);
    await db.query(`select public.admin_set_restriction($1,false,null,'Report was unfounded')`, [f.teacher]);
    // A new administrator starts at the lowest grade; the owner raises it afterwards.
    const given = (await set(f.teacher, true)).rows[0].value;
    assert.deepEqual([given.admin, given.fixed, given.self, given.teacher, given.grade], [true, false, false, true, 'support']);
    await asUser(db, f.teacher);
    await db.exec(`select set_config('request.jwt.claim.aal','aal2',false)`);
    assert.equal(await authorized(), true);
    await asUser(db, f.admin);
    await db.exec(`select set_config('request.jwt.claim.aal','aal2',false)`);
    assert.equal((await set(f.teacher, false, "Left the team")).rows[0].value.admin, false);
    const log = (await db.query(`select action,reason,after_data from public.admin_audit_logs where target_id=$1 and action='admin_role' order by created_at`, [f.teacher])).rows;
    assert.deepEqual(log.map(row => [row.reason, row.after_data.admin]), [["Runs teacher support with us", true], ["Left the team", false]]);
    await asUser(db, f.teacher);
    assert.equal(await authorized(), false);
  }));

test("lessons and teachers that fit the person looking come first, and a visitor sees the usual order", () =>
  fixture(async (db, f) => {
    const second = "10000000-0000-4000-8000-000000000002";
    await db.query(`insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)`, [second, `${second}@example.test`, JSON.stringify({ name: "second", role: "teacher" })]);
    await db.exec(`update public.teacher_applications set status='review_pending' where profile_id='${second}';update public.teacher_applications set status='approved' where profile_id='${second}'`);
    // The first teacher's lesson is plain; the second's is explained in Japanese, for beginners, about travel.
    await db.query(`update public.teacher_lessons set type='group',capacity=4,supported_languages=array['한국어','영어'],level='중급',created_at=now() where id=$1`, [f.lesson]);
    const fitting = (await db.query(`insert into public.teacher_lessons(teacher_id,title,type,category,price,capacity,is_published,scheduling_mode,duration_minutes,availability,supported_languages,level,created_at)
      select $1,'여행 회화 첫걸음','group','회화',10000,4,true,'request',50,availability,array['한국어','일본어'],'입문',now()-interval '1 day' from public.teacher_lessons where id=$2 returning id`, [second, f.lesson])).rows[0].id;
    const lessons = async () => (await db.query(`select public.public_lesson_catalog('{"type":"all","sort":"fit"}') value`)).rows[0].value.items;
    const teachers = async () => (await db.query(`select public.search_teachers() value`)).rows[0].value.items;
    // A visitor: newest first, as before, and no reasons.
    await asUser(db, "", "anon");
    assert.deepEqual((await lessons()).map(item => [item.id, item.fit]), [[f.lesson, []], [fitting, []]]);
    assert.deepEqual((await teachers()).map(item => item.fit), [[], []]);
    // A beginner from Japan who likes travel.
    await db.query(`update public.profiles set native_language=null,display_flag='JP',korean_level='beginner' where id=$1`, [f.student]);
    await db.query(`insert into public.matching_profiles(profile_id,interests) values($1,array['여행'])`, [f.student]);
    await asUser(db, f.student);
    const mine = await lessons();
    assert.deepEqual(mine.map(item => item.id), [fitting, f.lesson]);
    assert.deepEqual(mine[0].fit, ["lang:ja", "level:입문", "interest:여행"]);
    assert.deepEqual(mine[1].fit, []);
    const found = await teachers();
    assert.equal(found[0].id, second);
    assert.deepEqual(found[0].fit, ["lang:ja", "level:입문", "interest:여행"]);
    // A teacher whose lesson the student has booked comes before the better fit, and says so.
    await reserve(db, f);
    const after = await teachers();
    assert.deepEqual(after.map(item => item.id), [f.teacher, second]);
    assert.equal(after[0].fit[0], "booked");
    assert.equal(after[1].fit.includes("booked"), false);
    assert.equal((await db.query(`select public.search_teachers(p_sort=>'price') value`)).rows[0].value.items.length, 2);
    // Asked for by date or price, the order is not touched.
    const dated = (await db.query(`select public.public_lesson_catalog('{"type":"all","sort":"recent"}') value`)).rows[0].value.items;
    assert.deepEqual(dated.map(item => item.id), [f.lesson, fitting]);
    // What is known of the person is theirs alone.
    await asUser(db, f.other);
    assert.deepEqual((await db.query(`select public.viewer_taste() value`)).rows[0].value.interests, []);
  }));

test("a lesson for several levels is found under each of them", () =>
  fixture(async (db, f) => {
    await db.query(`update public.teacher_lessons set type='group',capacity=4,level='입문, 초급' where id=$1`, [f.lesson]);
    const find = async level => (await db.query(`select public.public_lesson_catalog($1) value`, [JSON.stringify({ type: "all", level })])).rows[0].value;
    assert.equal((await find("입문")).total, 1);
    assert.equal((await find("초급")).total, 1);
    assert.equal((await find("중급")).total, 0);
    assert.equal((await find("누구나")).total, 0);
    assert.deepEqual((await find("")).levels, ["입문", "초급"]);
    // A lesson with no level is for everyone, as before.
    await db.query(`update public.teacher_lessons set level=null where id=$1`, [f.lesson]);
    assert.equal((await find("누구나")).total, 1);
    assert.deepEqual((await find("")).levels, ["누구나"]);
  }));

test("only an administrator chooses how video calls connect, and everyone signed in can read the choice", () =>
  fixture(async (db, f) => {
    const mode = async () => (await db.query(`select public.call_relay_mode() mode`)).rows[0].mode;
    const set = (value) => db.query(`select public.admin_call_relay_set($1) mode`, [value]);
    await asUser(db, f.student);
    assert.equal(await mode(), "auto");
    await assert.rejects(set("relay"), /Admin required/);
    await asUser(db, f.admin);
    await db.exec(`select set_config('request.jwt.claim.aal','aal2',false)`);
    await assert.rejects(set("fast"), /Invalid mode/);
    assert.equal((await set("relay")).rows[0].mode, "relay");
    assert.equal((await set("direct")).rows[0].mode, "direct");
    await asUser(db, f.teacher);
    assert.equal(await mode(), "direct");
    const log = (await db.query(`select after_data from public.admin_audit_logs where action='call_relay' order by created_at`)).rows;
    assert.deepEqual(log.map((row) => row.after_data.call_relay), ["relay", "direct"]);
  }));

test("each video connection's path is kept, and only administrators read the record", () =>
  fixture(async (db, f) => {
    const note = (path, topic = "lesson-call-1") => db.query(`select public.call_path_note($1,$2)`, [topic, path]);
    await asUser(db, f.student);
    await note("direct");
    await note("relay");
    await assert.rejects(note("fast"), /Invalid request/);
    await assert.rejects(db.query(`select public.admin_call_paths(14)`), /Admin required/);
    await asUser(db, f.admin);
    await db.exec(`select set_config('request.jwt.claim.aal','aal2',false)`);
    const got = (await db.query(`select public.admin_call_paths(14) value`)).rows[0].value;
    assert.deepEqual(got.days.map((day) => [Number(day.direct), Number(day.relay)]), [[1, 1]]);
    assert.deepEqual(got.recent.map((row) => [row.path, row.mode]).sort(), [["direct", "auto"], ["relay", "auto"]]);
  }));

test("errors from a browser are kept for administrators, thirty an hour for each person at most", () =>
  fixture(async (db, f) => {
    const note = (area, message) => db.query(`select public.client_error_note($1,$2,$3,$4,$5)`, [area, message, "at x.js:1", "/student/home", "Chrome"]);
    await asUser(db, f.student);
    await assert.rejects(note("other", "Broke"), /Invalid request/);
    await assert.rejects(note("call", "  "), /Invalid request/);
    for (let i = 0; i < 32; i += 1) await note(i ? "script" : "call", "Broke " + i);
    await assert.rejects(db.query(`select public.admin_client_errors()`), /Admin required/);
    await asUser(db, f.admin);
    await db.exec(`select set_config('request.jwt.claim.aal','aal2',false)`);
    const all = (await db.query(`select public.admin_client_errors(null, 200) value`)).rows[0].value;
    assert.equal(all.rows.length, 30);
    assert.equal(Number(all.today), 30);
    const calls = (await db.query(`select public.admin_client_errors('call', 50) value`)).rows[0].value.rows;
    assert.deepEqual(calls.map((row) => [row.message, row.page, row.agent]), [["Broke 0", "/student/home", "Chrome"]]);
  }));

test("one group lesson size is applied to every teacher, taking away each teacher's own", () =>
  fixture(async (db, f) => {
    await asUser(db, f.teacher);
    await assert.rejects(db.query(`select public.admin_lesson_capacity_apply_all(5)`), /Administrators only/);
    await asUser(db, f.admin);
    await db.exec(`select set_config('request.jwt.claim.aal','aal2',false)`);
    await db.query(`select public.admin_lesson_capacity_set($1,4)`, [f.teacher]);
    assert.equal(Number((await db.query(`select public.admin_lesson_capacity(null) value`)).rows[0].value.others), 1);
    await assert.rejects(db.query(`select public.admin_lesson_capacity_apply_all(21)`), /Invalid capacity/);
    assert.equal((await db.query(`select public.admin_lesson_capacity_set(null,20) value`)).rows[0].value.everyone, 20);
    const done = (await db.query(`select public.admin_lesson_capacity_apply_all(5) value`)).rows[0].value;
    assert.deepEqual([done.everyone, Number(done.others), done.cleared], [5, 0, 1]);
    assert.equal((await db.query(`select public.lesson_capacity_limit($1) n`, [f.teacher])).rows[0].n, 5);
    assert.equal((await db.query(`select count(*)::int n from public.admin_audit_logs where action='lesson_capacity_all'`)).rows[0].n, 1);
  }));

test("the lesson registration choices are kept for the whole site, and only administrators change them", () =>
  fixture(async (db, f) => {
    const lists = (first) => JSON.stringify({ languages: [{ id: "ko", label: "한국어" }], supportedLanguages: [{ id: "s", label: "영어" }], durations: [{ id: "d", label: "50분", minutes: 50 }], levels: [{ id: "l", label: "누구나" }], categories: first });
    const set = (value) => db.query(`select public.admin_lesson_options_set($1::jsonb) value`, [value]);
    await asUser(db, f.teacher);
    assert.equal((await db.query(`select public.lesson_options() value`)).rows[0].value, null);
    await assert.rejects(set(lists([{ id: "a", label: "회화" }])), /Admin required/);
    await asUser(db, f.admin);
    await db.exec(`select set_config('request.jwt.claim.aal','aal2',false)`);
    await assert.rejects(set(lists([])), /Invalid options/);
    await assert.rejects(set(`{"languages":[]}`), /Invalid options/);
    await set(lists([{ id: "b", label: "K-POP" }, { id: "a", label: "회화" }]));
    await asUser(db, f.student);
    assert.deepEqual((await db.query(`select public.lesson_options() value`)).rows[0].value.categories.map((one) => one.label), ["K-POP", "회화"]);
  }));

test("people on the site are counted once each, and only administrators see the numbers", () =>
  fixture(async (db, f) => {
    for (const who of [f.student, f.student, f.teacher]) { await asUser(db, who); await db.query(`select public.presence_ping()`); }
    await assert.rejects(db.query(`select public.admin_presence()`), /Admin required/);
    await asUser(db, f.admin);
    await db.exec(`select set_config('request.jwt.claim.aal','aal2',false)`);
    const got = (await db.query(`select public.admin_presence(24, 14) value`)).rows[0].value;
    assert.deepEqual([Number(got.now), Number(got.teachersNow), Number(got.today)], [2, 1, 2]);
    assert.deepEqual([got.hours.length, got.days.length], [24, 14]);
    assert.equal(Number(got.hours.at(-1).users), 2);
    assert.equal(Number(got.days.at(-1).users), 2);
    assert.deepEqual(got.ranking.map((row) => [Number(row.days), Number(row.hours)]), [[1, 1], [1, 1]]);
    assert.deepEqual(got.ranking.map((row) => row.role).sort(), ["student", "teacher"]);
    const daily = (await db.query(`select public.admin_presence_daily(14) value`)).rows[0].value;
    assert.equal(daily.length, 14);
    assert.deepEqual([Number(daily.at(-1).students), Number(daily.at(-1).teachers), Number(daily[0].students)], [1, 1, 0]);
    assert.deepEqual(daily.at(-1).people.map((row) => [row.role, Number(row.hours)]), [["student", 1], ["teacher", 1]]);
    const of = (await db.query(`select public.admin_presence_of($1::uuid[]) value`, [[f.student, f.teacher]])).rows[0].value;
    assert.deepEqual(of.map((row) => [Number(row.days), typeof row.seen]), [[1, "string"], [1, "string"]]);
    await asUser(db, f.student);
    await assert.rejects(db.query(`select public.admin_presence_daily(14)`), /Admin required/);
    await assert.rejects(db.query(`select public.admin_presence_of($1::uuid[])`, [[f.student]]), /Admin required/);
  }));

test("an administrator makes a coupon, and a student claims it by its code in any capitals", () =>
  fixture(async (db, f) => {
    const make = (code, title = "Welcome", type = "fixed", value = 5000, min = 0, expires = null) => db.query(`select public.admin_coupon_create($1,$2,$3,$4,$5,$6) id`, [code, title, type, value, min, expires]);
    await asUser(db, f.student);
    await assert.rejects(make("WELCOME1"), /Admin required/);
    await asUser(db, f.admin);
    await db.exec(`select set_config('request.jwt.claim.aal','aal2',false)`);
    await assert.rejects(make("ab"), /Invalid code/);
    await assert.rejects(make("WELCOME1", " "), /Invalid title/);
    await assert.rejects(make("WELCOME1", "Welcome", "percent", 101), /Invalid value/);
    await assert.rejects(make("WELCOME1", "Welcome", "fixed", 50), /Invalid value/);
    await assert.rejects(make("WELCOME1", "Welcome", "fixed", 5000, 0, "2020-01-01T00:00:00Z"), /Invalid expiry/);
    const id = (await make(" welcome1 ")).rows[0].id;
    await assert.rejects(make("Welcome1"), /Code already used/);
    assert.equal((await db.query(`select code from public.coupons where id=$1`, [id])).rows[0].code, "WELCOME1");
    assert.equal((await db.query(`select count(*)::int n from public.admin_audit_logs where action='coupon_create' and target_id=$1`, [id])).rows[0].n, 1);
    await asUser(db, f.student);
    await db.query(`select public.register_coupon('welcome1')`);
    assert.equal((await db.query(`select count(*)::int n from public.user_coupons where coupon_id=$1 and user_id=$2`, [id, f.student])).rows[0].n, 1);
  }));

test("one-to-one lessons are offered only when an administrator says so", () =>
  fixture(async (db, f) => {
    const open = async () => (await db.query(`select public.one_on_one_open() open`)).rows[0].open;
    await asUser(db, f.teacher);
    assert.equal(await open(), false);
    await assert.rejects(db.query(`select public.admin_one_on_one_set(true)`), /Admin required/);
    await asUser(db, f.admin);
    await db.exec(`select set_config('request.jwt.claim.aal','aal2',false)`);
    assert.equal((await db.query(`select public.admin_one_on_one_set(true) open`)).rows[0].open, true);
    await asUser(db, f.student);
    assert.equal(await open(), true);
    assert.equal((await db.query(`select count(*)::int n from public.admin_audit_logs where action='one_on_one_open'`)).rows[0].n, 1);
  }));

test("every write to the site's settings names its row, as the API's guard against an UPDATE without WHERE asks", () =>
  fixture(async (db) => {
    const loose = (await db.query(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace, lateral regexp_matches(p.prosrc, '((?:update|delete from)\\s+public\\.[a-z_]+[^;]*;)', 'gi') m
      where n.nspname = 'public' and p.prokind = 'f' and m[1] !~* '\\mwhere\\M'`)).rows.map((row) => row.proname);
    assert.deepEqual(loose, []);
  }));

test("administrators write the site's policies as drafts and publish versions; everyone reads the one in effect", () =>
  fixture(async (db, f) => {
    const one = async (sql, args) => (await db.query(sql, args)).rows[0].value;
    const today = (await db.query(`select to_char((now() at time zone 'Asia/Seoul')::date, 'YYYY-MM-DD') d, to_char((now() at time zone 'Asia/Seoul')::date + 7, 'YYYY-MM-DD') later`)).rows[0];
    await asUser(db, f.student);
    const listed = await one(`select public.public_policies() value`);
    assert.deepEqual(listed.map((doc) => doc.slug), ["terms", "privacy", "refunds", "teachers", "community"]);
    assert.equal(await one(`select public.public_policy('overseas') value`), null);
    assert.equal((await one(`select public.public_policy('terms') value`)).version, 1);
    await assert.rejects(db.query(`select public.admin_policies()`), /Admin required/);
    await assert.rejects(db.query(`select public.admin_policy_save('terms', '{"title":"x"}', '[{"h":"a","b":"b"}]')`), /Admin required/);
    await asUser(db, f.admin);
    await db.exec(`select set_config('request.jwt.claim.aal','aal2',false)`);
    assert.equal((await one(`select public.admin_policies() value`)).length, 18);
    const doc = JSON.stringify({ title: "이용약관", titleEn: "Terms of Service", category: "service", consent: "required", audience: "all", purpose: "" });
    await assert.rejects(db.query(`select public.admin_policy_save('terms', $1, '[]')`, [doc]), /Invalid sections/);
    await assert.rejects(db.query(`select public.admin_policy_save('terms', $1, '[{"h":"a","b":"b"}]')`, [doc.replace("service", "nowhere")]), /Invalid document/);
    const sections = JSON.stringify([{ h: "새 조항", b: "새 내용", h_en: "New clause", b_en: "New text" }]);
    assert.equal(await one(`select public.admin_policy_save('terms', $1, $2, '조항 추가') value`, [doc, sections]), 2);
    assert.equal(await one(`select public.admin_policy_save('terms', $1, $2, '조항 추가') value`, [doc, sections]), 2);
    assert.equal((await one(`select public.public_policy('terms') value`)).version, 1);
    await assert.rejects(db.query(`select public.admin_policy_publish('terms', current_date - 30)`), /Invalid day/);
    assert.equal(await one(`select public.admin_policy_publish('terms', $1::date) value`, [today.later]), 2);
    const announced = await one(`select public.public_policy('terms') value`);
    assert.deepEqual([announced.version, announced.next.version, announced.next.effectiveOn], [1, 2, today.later]);
    await assert.rejects(db.query(`select public.admin_policy_publish('terms', $1::date)`, [today.later]), /No draft/);
    assert.equal(await one(`select public.admin_policy_publish('overseas', $1::date) value`, [today.d]), 1);
    assert.equal((await one(`select public.public_policy('overseas') value`)).sections.length, 3);
    assert.equal(await one(`select public.admin_policy_save('house-rules', $1, $2) value`, [doc, sections]), 1);
    assert.equal(await one(`select public.admin_policy_draft_drop('house-rules') value`), true);
    assert.equal(await one(`select public.admin_policy('house-rules') value`), null);
    await db.query(`select public.admin_policy_archive('overseas', true)`);
    assert.equal(await one(`select public.public_policy('overseas') value`), null);
    assert.equal((await one(`select public.admin_policy('terms') value`)).versions.length, 2);
  }));

test("the map worlds start closed, and only an administrator with the settings area opens or closes them", () =>
  fixture(async (db, f) => {
    const places = async () => (await db.query(`select public.site_places() value`)).rows[0].value;
    const set = (place, open) => db.query(`select public.admin_site_place_set($1,$2) value`, [place, open]);
    // Everyone reads the choice; both worlds start closed.
    assert.deepEqual(await places(), { teacherWorld: false, plaza: false });
    await assert.rejects(set("teacherWorld", true), /Admin required/);
    await asUser(db, f.teacher);
    await assert.rejects(set("plaza", true), /Admin required/);
    await asUser(db, f.admin);
    await db.exec(`select set_config('request.jwt.claim.aal','aal2',false)`);
    await assert.rejects(set("garden", true), /Invalid value/);
    await assert.rejects(set("plaza", null), /Invalid value/);
    assert.deepEqual((await set("teacherWorld", true)).rows[0].value, { teacherWorld: true, plaza: false });
    assert.deepEqual((await set("plaza", true)).rows[0].value, { teacherWorld: true, plaza: true });
    // Saying the same again changes nothing and is not written down twice.
    await set("plaza", true);
    assert.deepEqual((await set("teacherWorld", false)).rows[0].value, { teacherWorld: false, plaza: true });
    const log = (await db.query(`select after_data from public.admin_audit_logs where action='site_place' order by created_at`)).rows;
    assert.equal(log.length, 3);
    // A grade without the settings area is refused.
    await db.exec(`reset role; update public.admin_members set grade='support' where profile_id='${f.admin}'`);
    await asUser(db, f.admin);
    await db.exec(`select set_config('request.jwt.claim.aal','aal2',false)`);
    await assert.rejects(set("plaza", false), /Admin required/);
    await asUser(db, f.student);
    assert.deepEqual(await places(), { teacherWorld: false, plaza: true });
  }));

test("a teacher cancels a session: free bookings end at once, paid ones go to the operators, and students are told", () =>
  fixture(async (db, f) => {
    const preview = async id => (await db.query(`select public.teacher_session_cancel_preview($1) value`, [id])).rows[0].value;
    const cancel = (id, why) => db.query(`select public.teacher_cancel_session($1,$2) value`, [id, why]);
    const enrollment = await reserve(db, f);
    const session = (await db.query(`select session_id from public.enrollments where id=$1`, [enrollment])).rows[0].session_id;
    // Nobody but the teacher of the session.
    await assert.rejects(cancel(session, "I cannot make it that day"), /Session access denied/);
    await asUser(db, f.teacher);
    assert.deepEqual([(await preview(session)).booked, (await preview(session)).paid, (await preview(session)).open], [1, 0, true]);
    // Someone has booked, so a reason is needed.
    await assert.rejects(cancel(session, ""), /Reason required/);
    await assert.rejects(cancel(session, "sorry"), /Reason required/);
    assert.deepEqual((await cancel(session, "I am ill and cannot teach that day")).rows[0].value, { students: 1, refunds: 0 });
    assert.equal((await db.query(`select status from public.lesson_sessions where id=$1`, [session])).rows[0].status, "cancelled");
    assert.equal((await db.query(`select status from public.enrollments where id=$1`, [enrollment])).rows[0].status, "cancelled");
    const told = (await db.query(`select title,body,link_url from public.notifications where user_id=$1 and title like '선생님 사정%'`, [f.student])).rows;
    assert.equal(told.length, 1); assert.match(told[0].body, /I am ill/); assert.equal(told[0].link_url, "/student/bookings/" + enrollment);
    assert.deepEqual((await db.query(`select students,refunds from public.session_cancellations where session_id=$1`, [session])).rows, [{ students: 1, refunds: 0 }]);
    // Once cancelled it cannot be cancelled again.
    await assert.rejects(cancel(session, "I am ill and cannot teach that day"), /cannot be cancelled/);

    // A paid booking: the session is cancelled, the money waits for the operators, and it can never count as taught.
    await asUser(db, f.student);
    const start = (await db.query(`select date_trunc('day',now())+interval '3 days 9 hours' as start`)).rows[0].start;
    const paid = (await db.query(`select public.reserve_lesson($1,$2) as value`, [f.lesson, start])).rows[0].value.enrollmentId;
    const paidSession = (await db.query(`select session_id from public.enrollments where id=$1`, [paid])).rows[0].session_id;
    await db.exec(`select set_config('request.jwt.claim.sub','',false)`);
    await db.query(`update public.enrollments set status='confirmed',expires_at=null where id=$1`, [paid]);
    await db.query(`insert into public.payments(enrollment_id,student_id,amount,currency,method,status,verified_payment,pg_transaction_id) values($1,$2,10000,'KRW','card','succeeded',true,'test-paid-1')`, [paid, f.student]);
    await asUser(db, f.teacher);
    assert.equal((await preview(paidSession)).paid, 1);
    assert.deepEqual((await cancel(paidSession, "The classroom is closed that morning")).rows[0].value, { students: 1, refunds: 1 });
    assert.equal((await db.query(`select status from public.enrollments where id=$1`, [paid])).rows[0].status, "confirmed");
    const request = (await db.query(`select kind,status,reason,requester_id from public.booking_requests where enrollment_id=$1`, [paid])).rows;
    assert.equal(request.length, 1); assert.deepEqual([request[0].kind, request[0].status, request[0].requester_id], ["cancel", "requested", f.teacher]);
    assert.match((await db.query(`select body from public.notifications where user_id=$1 and link_url=$2`, [f.student, "/student/bookings/" + paid])).rows[0].body, /전액 환불/);
    await db.exec(`select set_config('request.jwt.claim.sub','',false)`);
    await assert.rejects(db.query(`update public.enrollments set status='completed' where id=$1`, [paid]), /Session was cancelled/);
  }));

test("a lesson never booked is deleted, one with bookings in its past is put away, and one still booked is refused", () =>
  fixture(async (db, f) => {
    const preview = async () => (await db.query(`select public.teacher_lesson_remove_preview($1) value`, [f.lesson])).rows[0].value;
    const remove = id => db.query(`select public.teacher_remove_lesson($1) value`, [id]);
    await assert.rejects(remove(f.lesson), /Lesson access denied/);
    const enrollment = await reserve(db, f);
    const session = (await db.query(`select session_id from public.enrollments where id=$1`, [enrollment])).rows[0].session_id;
    await asUser(db, f.teacher);
    // A student still holds a seat.
    assert.deepEqual([(await preview()).booked, (await preview()).history], [1, true]);
    await assert.rejects(remove(f.lesson), /Cancel booked sessions first/);
    await db.query(`select public.teacher_cancel_session($1,$2)`, [session, "This lesson is being closed for good"]);
    assert.equal((await preview()).booked, 0);
    // It has a booking in its past: put away, not deleted, and no longer on sale.
    assert.equal((await remove(f.lesson)).rows[0].value, "archived");
    const kept = (await db.query(`select is_published, archived_at is not null as away from public.teacher_lessons where id=$1`, [f.lesson])).rows[0];
    assert.deepEqual([kept.is_published, kept.away], [false, true]);
    await assert.rejects(db.query(`update public.teacher_lessons set is_published=true where id=$1`, [f.lesson]), /teacher_lessons_archived_unpublished/);
    await db.query(`select public.teacher_restore_lesson($1)`, [f.lesson]);
    assert.equal((await db.query(`select archived_at from public.teacher_lessons where id=$1`, [f.lesson])).rows[0].archived_at, null);
    await asUser(db, f.student);
    await assert.rejects(db.query(`select public.teacher_restore_lesson($1)`, [f.lesson]), /Lesson access denied/);
    // A lesson nobody ever booked goes for good.
    await asUser(db, f.teacher);
    const fresh = (await db.query(`insert into public.teacher_lessons(teacher_id,title,type,category,price,capacity,is_published,scheduling_mode,duration_minutes,availability) select teacher_id,'Never booked','group',category,price,2,false,scheduling_mode,duration_minutes,availability from public.teacher_lessons where id=$1 returning id`, [f.lesson])).rows[0].id;
    assert.equal((await remove(fresh)).rows[0].value, "deleted");
    assert.equal((await db.query(`select count(*)::int n from public.teacher_lessons where id=$1`, [fresh])).rows[0].n, 0);
  }));


test("teachers share a file with a subject and level, and others find, take, keep, recommend and discuss it", () =>
  fixture(async (db, f) => {
    f.other = require("node:crypto").randomUUID();
    await db.exec(`reset role`);
    await db.query(`insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)`, [f.other, `${f.other}@example.test`, JSON.stringify({ name: "colleague", role: "teacher" })]);
    const value = async (sql, args = []) => (await db.query(`select ${sql} value`, args)).rows[0].value;
    // A student has no way in.
    await asUser(db, f.student);
    await assert.rejects(db.query(`select public.staffroom_browse()`), /Teacher required/);
    await asUser(db, f.teacher);
    const file = (await db.query(`insert into public.materials(teacher_id,file_name,file_url,file_size) values($1,'particles.pdf',$2,'1.0 MB') returning id`,
      [f.teacher, `${f.teacher}/particles.pdf`])).rows[0].id;
    await db.query(`select public.staffroom_share_save($1,$2,$3,$4,$5)`, [file, "Particle practice cards", "Used with beginners in week 3", "grammar", "beginner"]);
    // Someone else's file cannot be shared, and a subject outside the list is refused.
    await asUser(db, f.other);
    await assert.rejects(db.query(`select public.staffroom_share_save($1,'Mine now','x','grammar')`, [file]), /Own material required/);
    const ask = await value(`public.staffroom_request_add('Listening scripts for TOPIK','Level 3 and 4','topik',null)`);
    assert.equal((await value(`public.staffroom_browse(1,12,'particle')`)).total, 1);
    assert.equal((await value(`public.staffroom_browse(1,12,'100%')`)).total, 0);
    assert.equal((await value(`public.staffroom_browse(1,12,'','speaking')`)).total, 0);
    assert.equal((await value(`public.staffroom_browse(1,12,'','grammar','advanced')`)).total, 0);
    // Taking it twice counts once; recommending, keeping and writing are counted on the share.
    const taken = await value(`public.staffroom_download($1)`, [file]);
    await value(`public.staffroom_download($1)`, [file]);
    assert.equal(taken.path, `${f.teacher}/particles.pdf`);
    await db.query(`select public.recommend_staffroom_material($1)`, [file]);
    assert.equal(await value(`public.staffroom_save_toggle($1)`, [file]), true);
    await db.query(`select public.staffroom_comment_add($1,'Worked well with a class of six')`, [file]);
    const row = (await value(`public.staffroom_browse(1,12,'','grammar','beginner','hot')`)).rows[0];
    assert.deepEqual([row.title, row.votes, row.downloads, row.comments, row.saves, row.recommended, row.saved, row.own],
      ["Particle practice cards", 1, 1, 1, 1, true, true, false]);
    assert.equal((await value(`public.staffroom_browse(1,12,'',null,null,'new','saved')`)).total, 1);
    assert.equal((await value(`public.staffroom_browse(1,12,'',null,null,'new','mine')`)).total, 0);
    const top = await value(`public.staffroom_overview()`);
    assert.deepEqual([top.shares, top.teachers, top.downloads, top.openRequests, top.categories.grammar, top.weekMaterials[0].points, top.weekTeachers[0].points],
      [1, 1, 1, 1, 1, 3, 3]);
    const said = (await value(`public.staffroom_comment_list($1)`, [file])).rows[0];
    assert.equal(said.own, true);
    // The sharer's own download is not counted, a comment belongs to its writer, and the sharer answers the request.
    await asUser(db, f.teacher);
    await value(`public.staffroom_download($1)`, [file]);
    await assert.rejects(db.query(`select public.staffroom_comment_remove($1)`, [said.id]), /Own comment required/);
    assert.equal(await value(`public.staffroom_request_want($1)`, [ask]), true);
    await db.query(`select public.staffroom_share_save($1,$2,$3,$4,null,$5)`, [file, "Particle practice cards", "Also fits TOPIK prep", "topik", ask]);
    const open = await value(`public.staffroom_request_list(1,10,'open')`), done = (await value(`public.staffroom_request_list(1,10,'answered')`)).rows[0];
    assert.deepEqual([open.total, done.wants, done.wanted, done.answer.title], [0, 1, true, "Particle practice cards"]);
    assert.equal((await value(`public.staffroom_browse()`)).rows[0].downloads, 1);
    // Taking it down removes what hung on it, and the request is open again.
    await asUser(db, f.other);
    await assert.rejects(db.query(`select public.staffroom_unshare($1)`, [file]), /Own shared material required/);
    await asUser(db, f.teacher);
    await db.query(`select public.staffroom_unshare($1)`, [file]);
    assert.equal((await value(`public.staffroom_browse()`)).total, 0);
    assert.equal((await value(`public.staffroom_request_list(1,10,'open')`)).total, 1);
    await db.exec(`reset role`);
    assert.equal((await db.query(`select count(*)::int n from public.staffroom_comments`)).rows[0].n, 0);
  }));

test("a teacher's level comes from what they share and teach, and is recounted when that changes", () =>
  fixture(async (db, f) => {
    const value = async (sql, args = []) => (await db.query(`select ${sql} value`, args)).rows[0].value;
    const peer = require("node:crypto").randomUUID();
    await db.exec(`reset role`);
    await db.query(`insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)`, [peer, `${peer}@example.test`, JSON.stringify({ name: "colleague", role: "teacher" })]);
    assert.deepEqual((await db.query(`select public.teacher_level_for(0) a, public.teacher_level_for(9) b, public.teacher_level_for(10) c, public.teacher_level_for(3599) d, public.teacher_level_for(99999) e`)).rows[0], { a: 1, b: 1, c: 2, d: 19, e: 20 });
    await asUser(db, f.student);
    await assert.rejects(db.query(`select public.my_teacher_level()`), /Teacher required/);
    await asUser(db, f.teacher);
    assert.deepEqual([(await value(`public.my_teacher_level()`)).level, (await value(`public.my_teacher_level()`)).next], [1, 10]);
    const file = (await db.query(`insert into public.materials(teacher_id,file_name,file_url) values($1,'cards.pdf',$2) returning id`, [f.teacher, `${f.teacher}/cards.pdf`])).rows[0].id;
    await db.query(`select public.staffroom_share_save($1,'Practice cards','Week 3','grammar')`, [file]);
    // Sharing is 10 points: level 2. Its own download and note count for nothing.
    await value(`public.staffroom_download($1)`, [file]);
    await db.query(`select public.staffroom_comment_add($1,'My own note')`, [file]);
    assert.deepEqual([(await value(`public.my_teacher_level()`)).points, (await value(`public.my_teacher_level()`)).level], [10, 2]);
    // A colleague takes it (2), recommends it (5) and writes a note (2 for the writer).
    await asUser(db, peer);
    await value(`public.staffroom_download($1)`, [file]);
    await db.query(`select public.recommend_staffroom_material($1)`, [file]);
    await db.query(`select public.staffroom_comment_add($1,'Went well')`, [file]);
    await db.query(`select public.staffroom_comment_add($1,'Used it again')`, [file]);
    const row = (await value(`public.staffroom_browse()`)).rows[0];
    assert.equal(row.authorLevel, 2);
    assert.equal((await value(`public.my_teacher_level()`)).points, 2);
    const ask = await value(`public.staffroom_request_add('Cards for particles','','grammar',null)`);
    await asUser(db, f.teacher);
    await db.query(`select public.staffroom_share_save($1,'Practice cards','Week 3','grammar',null,$2)`, [file, ask]);
    const mine = await value(`public.my_teacher_level()`);
    assert.deepEqual([mine.points, mine.level, mine.rank, mine.counts], [32, 3, 1, { shares: 1, downloads: 1, votes: 1, notes: 0, answers: 1, lessons: 0, posts: 0, likes: 0 }]);
    const board = await value(`public.teacher_level_board()`);
    assert.deepEqual([board.total, board.rows[0].own, board.rows[0].place, board.rows[1].points], [2, true, 1, 2]);
    // Taking the file down takes its points away; the recommendation already given stays.
    await db.query(`select public.staffroom_unshare($1)`, [file]);
    assert.equal((await value(`public.my_teacher_level()`)).points, 5);
    await db.exec(`reset role`);
    assert.equal((await db.query(`select points from public.teacher_activity where teacher_id=$1`, [peer])).rows[0].points, 0);
  }));

test("teachers write posts that others like and answer, and a shared file carries a cover and counts its readers", () =>
  fixture(async (db, f) => {
    const value = async (sql, args = []) => (await db.query(`select ${sql} value`, args)).rows[0].value;
    const peer = require("node:crypto").randomUUID();
    await db.exec(`reset role`);
    await db.query(`insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)`, [peer, `${peer}@example.test`, JSON.stringify({ name: "colleague", role: "teacher" })]);
    await asUser(db, f.student);
    await assert.rejects(db.query(`select public.staffroom_post_list()`), /Teacher required/);
    await asUser(db, f.teacher);
    const file = (await db.query(`insert into public.materials(teacher_id,file_name,file_url) values($1,'cards.pdf',$2) returning id`, [f.teacher, `${f.teacher}/cards.pdf`])).rows[0].id;
    // A cover has to be the teacher's own picture.
    await assert.rejects(db.query(`select public.staffroom_share_save($1,'Practice cards','Week 3','grammar',null,null,$2)`, [file, `${peer}/cover.jpg`]), /Own picture required/);
    await db.query(`select public.staffroom_share_save($1,'Practice cards','Week 3','grammar',null,null,$2)`, [file, `${f.teacher}/cover.jpg`]);
    await db.query(`select public.staffroom_share_save($1,'Practice cards','Week 4','grammar')`, [file]);
    await db.query(`select public.staffroom_view($1)`, [file]);
    const post = await value(`public.staffroom_post_save(null,'tip','Warm up with a song','Five minutes of a song before grammar works well.',$1)`, [`${f.teacher}/post.jpg`]);
    await assert.rejects(db.query(`select public.staffroom_post_like($1)`, [post]), /Another teacher's post required/);
    await asUser(db, peer);
    assert.equal((await db.query(`select public.can_read_staffroom_file($1) a, public.can_read_staffroom_file($2) b, public.can_read_staffroom_file($3) c`,
      [`${f.teacher}/cover.jpg`, `${f.teacher}/post.jpg`, `${f.teacher}/private.jpg`])).rows.map(r => [r.a, r.b, r.c]).join(), "true,true,false");
    await db.query(`select public.staffroom_view($1)`, [file]);
    const row = (await value(`public.staffroom_browse()`)).rows[0];
    assert.deepEqual([row.cover, row.views, row.note], [`${f.teacher}/cover.jpg`, 1, "Week 4"]);
    assert.equal(await value(`public.staffroom_post_like($1)`, [post]), true);
    await db.query(`select public.staffroom_post_comment_add($1,'Which song?')`, [post]);
    await assert.rejects(db.query(`select public.staffroom_post_save($1,'tip','Changed','by someone else')`, [post]), /Own post required/);
    const opened = await value(`public.staffroom_post_open($1)`, [post]);
    assert.deepEqual([opened.views, opened.likes, opened.comments, opened.liked, opened.own], [1, 1, 1, true, false]);
    const listed = await value(`public.staffroom_post_list(1,15,'tip','hot','song')`);
    assert.deepEqual([listed.total, listed.rows[0].authorLevel, listed.rows[0].image], [1, 2, `${f.teacher}/post.jpg`]);
    assert.equal((await value(`public.staffroom_post_list(1,15,'question')`)).total, 0);
    assert.equal((await value(`public.staffroom_overview()`)).hotPosts[0].title, "Warm up with a song");
    // The writer: a file shared (10), a post (3) and a like on it (1).
    await asUser(db, f.teacher);
    const mine = await value(`public.my_teacher_level()`);
    assert.deepEqual([mine.points, mine.counts.posts, mine.counts.likes], [14, 1, 1]);
    assert.equal((await value(`public.staffroom_post_comment_list($1)`, [post])).rows[0].body, "Which song?");
    await db.query(`select public.staffroom_post_remove($1)`, [post]);
    assert.equal((await value(`public.my_teacher_level()`)).points, 10);
  }));
