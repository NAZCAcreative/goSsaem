const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createTestDb, asUser } = require('./helpers/local-db.cjs');

test('only the chosen public flag is shared and the remembered country stays private', async () => {
  const db = await createTestDb();
  const owner = randomUUID(), peer = randomUUID(), teacher = randomUUID();
  // Classmates receive the flag through the plaza and lesson views, not by reading each other's profile rows (0078),
  // so the shared value is read the way the server does.
  const flagOf = async id => { await db.exec('reset role'); try { return (await db.query('select display_flag from public.profiles where id=$1', [id])).rows[0].display_flag; } finally { await db.exec('set role authenticated'); } };
  const publicChoice = () => flagOf(owner);
  const privateCountry = async () => (await db.query('select flag_country from public.account_preferences where user_id=$1', [owner])).rows;
  const save = (mode, country) => db.query("select public.save_student_profile('봄 학생', 'beginner', 'ja', $1, $2)", [mode, country]);
  try {
    for (const [id, role] of [[owner, 'student'], [peer, 'student'], [teacher, 'teacher']]) {
      await db.query('insert into auth.users(id,email,raw_user_meta_data) values ($1,$2,$3)', [id, id+'@example.test', { role, name: role, ...(id === owner ? { country_code: 'kr' } : {}) }]);
    }
    await db.exec('set role authenticated');
    await asUser(db, owner);
    const look = { model:'ken', face:'bright', skin:'peach', hair:'curtains', hairColor:'original',
      top:'varsity', bottom:'cocoa', shoes:'loafers', hat:'olive', accessory:'bookbag' };
    await db.query('select public.save_student_avatar($1)', [look]);
    assert.equal(await publicChoice(), 'KR');
    assert.equal(await flagOf(peer), null);
    await db.query("select public.save_student_flag('hidden',null)");
    assert.equal(await publicChoice(), 'hidden');
    assert.deepEqual(await privateCountry(), [{ flag_country: 'KR' }]);
    await db.query("select public.save_student_flag('country','JP')");
    assert.equal(await publicChoice(), 'JP');
    assert.equal((await db.query('select name from public.profiles where id=$1', [owner])).rows[0].name, 'student');
    await assert.rejects(db.query("select public.save_student_flag('country',null)"));
    for (const [mode, expected] of [['country', 'JP'], ['school', 'school'], ['hidden', 'hidden']]) {
      await save(mode, 'JP');
      assert.deepEqual(await privateCountry(), [{ flag_country: 'JP' }]);
      await asUser(db, peer);
      assert.equal(await publicChoice(), expected);
      assert.deepEqual(await privateCountry(), []);
      await asUser(db, owner);
    }
    const ownLook = async () => (await db.query('select campus_appearance from public.account_preferences where user_id=$1', [owner])).rows[0].campus_appearance;
    assert.deepEqual(await ownLook(), look);
    const bare = { ...look, hat:'none' };
    await db.query('select public.save_student_avatar($1)', [bare]);
    assert.deepEqual(await ownLook(), bare);
    await assert.rejects(db.query('select public.save_student_avatar($1)', [{ model:'broken' }]));
    assert.deepEqual(await ownLook(), bare);
    await assert.rejects(save('country', null));
    await assert.rejects(save('country', 'ZZ'));
    await assert.rejects(save('hidden', 'invalid'));
    assert.equal(await publicChoice(), 'hidden');
    assert.deepEqual(await privateCountry(), [{flag_country:'JP'}]);
    await asUser(db, teacher);
    await assert.rejects(db.query("select public.save_student_flag('country','US')"));
    await assert.rejects(save('country','US'));
    await assert.rejects(db.query('select public.save_student_avatar($1)', [bare]));
    await db.exec('set role anon');
    await asUser(db, null, 'anon');
    await assert.rejects(db.query("select public.save_student_flag('country','US')"));
    await assert.rejects(save('country','US'));
    assert.equal(await publicChoice(), 'hidden');
  } finally { await db.close(); }
});
