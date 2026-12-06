const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createTestDb, asUser } = require('./helpers/local-db.cjs');
const { openLessonRoomFixture } = require('./helpers/lesson-room-fixture.cjs');
const { teacher, student, plazaStudents } = require('./helpers/campus-fixture.cjs');

test('reserving a place opens its campus room before checkout and only while the hold is valid', async () => {
  const outsider = plazaStudents[0];
  const fixture = await openLessonRoomFixture({ teacher, students: [student, outsider] });
  const { db, rpc } = fixture;
  const [, session] = fixture.sessions;
  const room = id => rpc(id, 'lesson_room', { p_session: session.id });
  const write = () => rpc(student.id, 'lesson_room_write', { p_session: session.id, p_kind: 'guestbook', p_body: 'Hello classmates!' });
  const reserve = () => rpc(student.id, 'reserve_lesson', { p_lesson: session.lessonId, p_start: session.start });
  try {
    assert.equal(await room(student.id), null);
    const { enrollmentId } = await reserve();
    const { rows: [booking] } = await db.query('select status, expires_at > now() as active from enrollments where id=$1', [enrollmentId]);
    assert.deepEqual(booking, { status: 'pending_payment', active: true });
    const early = await room(student.id);
    assert.equal(early?.role, 'student');
    assert.ok(!early.members.some(member => member.id === student.id));
    assert.equal((await write()).status, 200);
    assert.equal(await room(outsider.id), null);
    await assert.rejects(rpc(student.id, 'session_access', { p_session: session.id }), { code: '42501' });

    await db.query("update enrollments set expires_at=now()-interval '1 second' where id=$1", [enrollmentId]);
    assert.equal(await room(student.id), null);
    assert.equal((await write()).status, 403);
    await reserve();
    assert.equal((await room(student.id))?.role, 'student');
    await db.query("update enrollments set status='cancelled' where id=$1", [enrollmentId]);
    assert.equal(await room(student.id), null);
    await reserve();
    for (const status of ['cancelled', 'completed']) {
      await db.query('update lesson_sessions set status=$2 where id=$1', [session.id, status]);
      assert.equal(await room(student.id), null);
      assert.equal((await write()).status, 403);
    }
  } finally {
    await fixture.close();
  }
});

test('a lesson has its own room: only its class gets in, leaves notes and is paired a day before', async () => {
  const db = await createTestDb(undefined, undefined, '0083_lesson_room_reservations.sql');
  const teacher = randomUUID(), outsider = randomUUID(), students = Array.from({ length: 5 }, () => randomUUID());
  const [a, b, c, d, e] = students;
  async function as(id, sql, params) {
    await db.exec('set role authenticated');
    await asUser(db, id);
    try { return (await db.query(sql, params)).rows[0]; } finally { await db.exec('reset role'); }
  }
  const room = async (id, session) => (await as(id, 'select public.lesson_room($1) as r', [session])).r;
  const write = async (id, session, kind, body) => (await as(id, 'select public.lesson_room_write($1,$2,$3) as r', [session, kind, body])).r.status;
  try {
    for (const [id, role] of [[teacher, 'teacher'], [outsider, 'student'], ...students.map(id => [id, 'student'])])
      await db.query('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)', [id, id + '@qa.invalid', { role, name: role + ' ' + id.slice(0, 4) }]);
    await db.exec("update public.teacher_applications set status='review_pending';update public.teacher_applications set status='approved';");
    const add = async (when, type = 'group', capacity = 6) => (await db.query(
      'insert into public.lesson_sessions(teacher_id,title,type,scheduled_at,duration_minutes,capacity) values($1,$2,$3,now()+$4::interval,50,$5) returning id',
      [teacher, 'Korean ' + when, type, when, capacity])).rows[0].id;
    const enrol = (session, id, status = 'confirmed') => db.query('insert into public.enrollments(session_id,student_id,status) values($1,$2,$3)', [session, id, status]);
    const far = await add('3 days'), near = await add('5 hours'), solo = await add('2 hours', '1on1', 1);
    for (const id of [a, b]) await enrol(far, id);
    for (const id of [a, b, c, d, e]) await enrol(near, id);
    await enrol(near, outsider, 'cancelled');
    await enrol(solo, a);
    await db.query("insert into public.student_cards(student_id,nickname,interests) values($1,'Dal',array['kpop','kfood']),($2,null,array['kpop','kfood','jeju']),($3,null,array['hiking'])", [a, c, b]);
    await db.query("insert into public.student_cards(student_id,interests,is_public) values($1,array['kpop','kfood'],false)", [d]);

    // A primary key made of both references would turn this table into a second lesson-profile link for the API,
    // and every query embedding profiles in lesson_sessions would then be refused as ambiguous.
    const key = await db.query("select array_agg(a.attname::text) as cols from pg_constraint c join pg_attribute a on a.attrelid=c.conrelid and a.attnum=any(c.conkey) where c.conrelid='public.lesson_room_partners'::regclass and c.contype='p'");
    assert.deepEqual(key.rows[0].cols, ['id']);

    // The tables are closed; the room is the only way in, and only for this lesson's class.
    await db.exec('set role authenticated');
    await assert.rejects(db.query('select * from public.lesson_room_notes'), /permission denied/);
    await assert.rejects(db.query('select * from public.lesson_room_partners'), /permission denied/);
    await assert.rejects(db.query('select public.lesson_room_pair($1)', [near]), /permission denied/);
    await db.exec('set role anon');
    await assert.rejects(db.query('select public.lesson_room($1)', [near]), /permission denied/);
    await db.exec('reset role');
    assert.equal(await room(outsider, near), null);
    assert.equal(await room(c, far), null);
    assert.equal(await write(outsider, near, 'guestbook', 'hi'), 403);

    // More than a day ahead: the class is listed, partners are not made yet.
    const early = await room(a, far);
    assert.equal(early.role, 'student');
    assert.equal(early.partners, 'soon');
    assert.deepEqual(early.members.map(member => member.pair), [null, null]);
    assert.equal(early.members.find(member => member.id === a).name, 'Dal');
    assert.equal((await room(a, solo)).partners, 'none');

    // An existing class already has student notes and two teacher guestbook entries before the upgrade.
    assert.equal(await write(a, far, 'wish', 'Ordering food'), 200);
    assert.equal(await write(a, far, 'wish', '  Ordering food in Korean  '), 200);
    assert.equal(await write(b, far, 'guestbook', 'Nice to meet you'), 200);
    assert.equal(await write(teacher, far, 'guestbook', 'Welcome!'), 200);
    await db.query("update lesson_room_notes set created_at=now()-interval '1 hour' where session_id=$1 and author_id=$2", [far, teacher]);
    assert.equal(await write(teacher, far, 'guestbook', 'Bring your questions!'), 200);
    await createTestDb(undefined, db);
    const chalk = snapshot => snapshot.notes.filter(note => note.kind === 'chalkboard');
    const migrated = await room(a, far);
    assert.deepEqual(chalk(migrated).map(note => [note.body, note.author, note.teacher]), [['Bring your questions!', teacher, true]]);
    assert.deepEqual(migrated.notes.filter(note => note.kind === 'guestbook' && note.teacher).map(note => note.body).sort(),
      ['Bring your questions!', 'Welcome!']);
    assert.deepEqual(chalk(await room(a, near)), []);
    assert.equal(await write(outsider, far, 'chalkboard', 'Outsider message'), 403);
    assert.equal(await write(a, far, 'chalkboard', 'Student message'), 403);
    assert.equal(await write(a, far, 'chalkboard', ''), 403);
    assert.equal((await as(a, 'select public.lesson_room_erase($1) as r', [chalk(migrated)[0].id])).r, false);
    assert.equal(await write(teacher, far, 'chalkboard', '<b>hello</b>'), 400);
    assert.equal(await write(teacher, far, 'chalkboard', 'x'.repeat(201)), 400);
    assert.equal(await write(teacher, far, 'chalkboard', '오늘은 시장에 가요!'), 200);
    assert.equal(await write(teacher, far, 'chalkboard', '오늘은 카페에 가요!'), 200);
    assert.deepEqual(chalk(await room(b, far)).map(note => note.body), ['오늘은 카페에 가요!']);
    assert.equal(await write(teacher, far, 'chalkboard', ''), 200);
    assert.deepEqual(chalk(await room(b, far)), []);
    assert.deepEqual(chalk(await room(a, near)), []);
    assert.equal(await write(teacher, far, 'wish', 'x'), 403);
    assert.equal(await write(a, far, 'guestbook', '<b>x</b>'), 400);
    assert.equal(await write(a, far, 'guestbook', '   '), 400);
    for (let i = 0; i < 9; i++) assert.equal(await write(b, far, 'guestbook', 'line ' + i), 200);
    assert.equal(await write(b, far, 'guestbook', 'one too many'), 429);
    const seen = await room(teacher, far);
    assert.equal(seen.role, 'teacher');
    assert.deepEqual(seen.notes.filter(note => note.kind === 'wish').map(note => note.body), ['Ordering food in Korean']);
    assert.equal(seen.notes.find(note => note.body === 'Welcome!').teacher, true);
    const mine = seen.notes.find(note => note.body === 'Nice to meet you');
    assert.equal((await as(a, 'select public.lesson_room_erase($1) as r', [mine.id])).r, false);
    assert.equal((await as(b, 'select public.lesson_room_erase($1) as r', [mine.id])).r, true);
    assert.equal((await as(teacher, 'select public.lesson_room_erase($1) as r', [seen.notes.find(note => note.body === 'line 0').id])).r, true);

    // Within a day: everyone has a partner, shared public interests come first, the odd one makes three.
    const open = await room(a, near);
    assert.equal(open.partners, 'open');
    assert.equal(open.members.length, 5);
    const pairOf = (snapshot, id) => snapshot.members.find(member => member.id === id).pair;
    assert.ok(open.members.every(member => member.pair > 0));
    assert.equal(pairOf(open, a), pairOf(open, c));
    const sizes = Object.values(Object.groupBy(open.members, member => member.pair)).map(group => group.length).sort();
    assert.deepEqual(sizes, [2, 3]);
    assert.deepEqual(open.members.find(member => member.id === d).interests, []);
    // Asking again, or as the teacher, changes nothing.
    assert.deepEqual((await room(teacher, near)).members.map(member => member.pair), open.members.map(member => member.pair));

    // A cancellation only moves the student left alone.
    await db.query("update public.enrollments set status='cancelled' where session_id=$1 and student_id=$2", [near, c]);
    const after = await room(a, near);
    assert.equal(after.members.length, 4);
    assert.ok(after.members.every(member => member.pair > 0));
    assert.deepEqual(Object.values(Object.groupBy(after.members, member => member.pair)).map(group => group.length).sort(), [2, 2]);
    assert.equal(await room(c, near), null);
  } finally {
    await db.close();
  }
});
