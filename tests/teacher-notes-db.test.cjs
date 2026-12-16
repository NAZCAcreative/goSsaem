const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createTestDb, asUser } = require('./helpers/local-db.cjs');

test('teachers write notes to each other; students and outsiders cannot read or send them', async () => {
  const db = await createTestDb();
  const [sender, colleague, third, student] = Array.from({ length: 4 }, () => randomUUID());
  async function login(id) {
    await db.exec('reset role');
    await asUser(db, id);
    await db.exec(id ? 'set role authenticated' : 'set role anon');
  }
  const first = async (sql, args = []) => (await db.query(sql, args)).rows[0].result;
  const send = (to, body) => first('select public.send_teacher_note($1,$2) as result', [to, body]);
  const thread = other => first('select public.teacher_note_thread($1) as result', [other]);
  const inbox = () => first('select public.teacher_note_inbox() as result');
  try {
    for (const [id, role, name] of [[sender, 'teacher', '보내는'], [colleague, 'teacher', '받는 쌤'], [third, 'teacher', '다른'], [student, 'student', '학생']]) {
      await db.query('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)', [id, id + '@example.test', { role, name }]);
    }
    await login(sender);
    const made = await send(colleague, '  안녕하세요!  ');
    assert.deepEqual([made.mine, made.body], [true, '안녕하세요!']);
    await send(colleague, '자료 잘 봤어요');
    await assert.rejects(send(sender, '나에게'), { code: '42501' });
    await assert.rejects(send(student, '학생에게'), { code: '42501' });
    await assert.rejects(send(colleague, '   '), { code: '22023' });
    await assert.rejects(send(colleague, 'x'.repeat(1001)), { code: '22023' });
    await assert.rejects(db.query("insert into public.teacher_notes(sender_id,recipient_id,body) values($1,$2,'직접')", [sender, colleague]), { code: '42501' });

    await login(colleague);
    assert.deepEqual((await inbox()).map(row => [row.id, row.count]), [[sender, 2]]);
    assert.deepEqual((await thread(sender)).map(row => [row.mine, row.body]), [[false, '안녕하세요!'], [false, '자료 잘 봤어요']]);
    assert.deepEqual(await inbox(), []);
    await send(sender, '고마워요');
    assert.equal((await db.query('select count(*)::int as count from public.teacher_notes')).rows[0].count, 3);

    await login(third);
    assert.deepEqual(await thread(sender), []);
    assert.equal((await db.query('select count(*)::int as count from public.teacher_notes')).rows[0].count, 0);

    await login(student);
    await assert.rejects(send(colleague, '학생이'), { code: '42501' });
    await assert.rejects(thread(sender), { code: '42501' });
    await assert.rejects(inbox(), { code: '42501' });
    assert.equal((await db.query('select count(*)::int as count from public.teacher_notes')).rows[0].count, 0);

    await db.exec('reset role');
    const { rows } = await db.query("select user_id,title,link_url from public.notifications where link_url like '/teacher/world?talk=%' order by created_at");
    assert.equal(rows.length, 3);
    assert.deepEqual([rows[0].user_id, rows[0].title, rows[0].link_url], [colleague, '보내는쌤의 새 메시지', '/teacher/world?talk=' + sender]);
    assert.equal(rows[2].title, '받는쌤의 새 메시지');
  } finally {
    await db.close();
  }
});
