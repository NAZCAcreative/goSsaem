// Regression tests for 0078: profile visibility, chat read marks, plaza movement, settled attendance, coupons.
const test = require("node:test");
const assert = require("node:assert/strict");
const { createTestDb, asUser } = require("./helpers/local-db.cjs");
const teacher = "10000000-0000-4000-8000-000000000001",
  student = "20000000-0000-4000-8000-000000000001",
  other = "20000000-0000-4000-8000-000000000002";
async function fixture(run) {
  const db = await createTestDb();
  try {
    for (const [id, role] of [[teacher, "teacher"], [student, "student"], [other, "student"]])
      await db.query(`insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)`, [id, `${id}@example.test`, JSON.stringify({ name: role, role })]);
    await db.exec(`update public.teacher_applications set status='review_pending';update public.teacher_applications set status='approved';`);
    const lesson = (await db.query(
      `insert into public.teacher_lessons(teacher_id,title,type,category,price,capacity,is_published,scheduling_mode,duration_minutes,availability) values($1,'Korean lesson','1on1','conversation',10000,1,true,'request',50,(select jsonb_agg(jsonb_build_object('weekday',i,'start','00:00','end','23:59')) from generate_series(0,6) i)) returning id`, [teacher])).rows[0].id;
    await db.exec(`insert into public.teacher_availability(teacher_id,weekday,start_time,end_time) select '${teacher}',i,'00:00','23:59' from generate_series(0,6) i`);
    const start = (await db.query(`select date_trunc('day',now())+interval '2 days 9 hours' as start`)).rows[0].start;
    await run(db, { lesson, start });
  } finally { await db.close(); }
}
const as = async (db, id, role = "authenticated") => { await db.exec("reset role"); await asUser(db, id, role === "anon" ? "anon" : "authenticated"); await db.exec(`set role ${role}`); };
const names = async db => (await db.query(`select id from public.profiles order by id`)).rows.map(row => row.id);

test("profiles are visible only to people with a reason to see them", () => fixture(async (db, f) => {
  await as(db, "", "anon");
  assert.deepEqual(await names(db), [teacher]);
  await assert.rejects(db.query(`select native_language from public.profiles`), /permission denied/);
  await as(db, student);
  assert.deepEqual(await names(db), [teacher, student]);
  assert.equal((await db.query(`select korean_level is null as own from public.profiles where id=$1`, [student])).rows.length, 1);
  await as(db, teacher);
  assert.deepEqual(await names(db), [teacher]);
  await as(db, student);
  await db.query(`select public.reserve_lesson($1,$2)`, [f.lesson, f.start]);
  await as(db, teacher);
  assert.deepEqual(await names(db), [teacher, student]);
  await db.exec("reset role");
}));

test("only the recipient marks a chat message as read", () => fixture(async db => {
  const room = (await db.query(`insert into public.chat_rooms(teacher_id,student_id) values($1,$2) returning id`, [teacher, student])).rows[0].id;
  await as(db, student);
  await db.query(`insert into public.chat_messages(room_id,sender_id,text) values($1,$2,'Hello')`, [room, student]);
  assert.equal((await db.query(`update public.chat_messages set read_at=now() where room_id=$1`, [room])).affectedRows, 0);
  await as(db, teacher);
  assert.equal((await db.query(`update public.chat_messages set read_at=now() where room_id=$1`, [room])).affectedRows, 1);
  await db.exec("reset role");
}));

test("attendance cannot flip between attended and absent after settlement", () => fixture(async (db, f) => {
  await asUser(db, student);
  const booking = (await db.query(`select public.reserve_lesson($1,$2) value`, [f.lesson, f.start])).rows[0].value.enrollmentId;
  await asUser(db, null, "service_role");
  await db.query(`select public.test_mock_checkout($1,$2)`, [student, booking]);
  await db.exec(`alter table public.lesson_sessions disable trigger user; update public.lesson_sessions set scheduled_at=now()-interval '2 hours'; alter table public.lesson_sessions enable trigger user;`);
  await asUser(db, teacher);
  await db.query(`insert into public.attendance_records(enrollment_id,status) values($1,'present')`, [booking]);
  await db.query(`update public.attendance_records set status='absent' where enrollment_id=$1`, [booking]);
  await db.query(`update public.attendance_records set status='present' where enrollment_id=$1`, [booking]);
  await asUser(db, null, "service_role");
  await db.exec(`alter table public.settlement_payment_items disable trigger user;
    with made as (insert into public.settlements(teacher_id,period_start,period_end) values('${teacher}',current_date-7,current_date) returning id)
    insert into public.settlement_payment_items(payment_id,settlement_id) select p.id,made.id from public.payments p,made where p.enrollment_id='${booking}';
    alter table public.settlement_payment_items enable trigger user;`);
  await asUser(db, teacher);
  await db.query(`update public.attendance_records set status='late' where enrollment_id=$1`, [booking]);
  await assert.rejects(db.query(`update public.attendance_records set status='absent' where enrollment_id=$1`, [booking]), /locked after settlement/);
  assert.equal((await db.query(`select status from public.enrollments where id=$1`, [booking])).rows[0].status, "completed");
}));

test("plaza movement and automatic refunds carry their guards", () => fixture(async db => {
  const source = (await db.query(`select pg_get_functiondef('public.campus_plaza(uuid,uuid,jsonb)'::regprocedure) plaza, pg_get_functiondef('public.record_provider_payment(uuid,jsonb)'::regprocedure) pay`)).rows[0];
  assert.match(source.plaza, /160\+480\*greatest/); assert.match(source.plaza, /moved_at=current_time_at/);
  assert.match(source.pay, /user_coupon_id is not null and can_confirm/);
}));
