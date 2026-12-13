const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createTestDb, asUser } = require('./helpers/local-db.cjs');

test('staff room files and votes stay private and Seoul month-end publishes both award categories', async () => {
  const db = await createTestDb();
  const [author, peer, student] = Array.from({ length: 3 }, () => randomUUID());
  const file = randomUUID(), second = randomUUID();
  async function login(id) {
    await db.exec('reset role');
    await asUser(db, id);
    await db.exec(id ? 'set role authenticated' : 'set role anon');
  }
  const first = async (sql, args = []) => (await db.query(sql, args)).rows[0].result;
  const awards = () => first('select public.monthly_ssaem_awards() as result');
  try {
    for (const [id, role] of [[author, 'teacher'], [peer, 'teacher'], [student, 'student']]) {
      await db.query('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)', [id, id+'@example.test', {role, name: role}]);
    }
    await db.exec("update public.teacher_applications set status='review_pending'; update public.teacher_applications set status='approved'");
    for (const [id, owner] of [[file, author], [second, peer]]) {
      await db.query("insert into public.materials(id,teacher_id,file_name,file_url) values($1,$2,'수업.pdf',$3)", [id,owner,owner+'/lesson.pdf']);
    }
    await login(author);
    await db.query("select public.share_staffroom_material($1,'그림으로 단어를 익혀요')", [file]);
    await assert.rejects(db.query("select public.share_staffroom_material($1,'타인 자료')", [second]), {code:'42501'});
    await assert.rejects(db.query('select public.recommend_staffroom_material($1)', [file]), {code:'42501'});
    await login(peer);
    assert.equal(await first('select public.can_read_staffroom_file($1) as result', [author+'/lesson.pdf']),true);
    assert.equal(await first('select public.can_read_staffroom_file($1) as result', [peer+'/lesson.pdf']),false);
    await db.query("select public.share_staffroom_material($1,'두 번째 자료')", [second]);
    await db.query('select public.recommend_staffroom_material($1)', [file]);
    await db.query('select public.recommend_staffroom_material($1)', [file]);
    const [top] = await first('select public.staffroom_materials() as result');
    assert.deepEqual([top.id,top.votes,top.recommended], [file,1,true]);
    await assert.rejects(db.query('select public.vote_student_teacher($1)',[author]), {code:'42501'});
    await login(author);
    await db.query('select public.recommend_staffroom_material($1)', [second]);
    await login(student);
    assert.equal(await first('select public.can_read_staffroom_file($1) as result', [author+'/lesson.pdf']),false);
    await assert.rejects(db.query('select public.staffroom_materials()'), {code:'42501'});
    await assert.rejects(db.query('select public.recommend_staffroom_material($1)',[file]), {code:'42501'});
    await db.query('select public.vote_student_teacher($1)',[author]);
    await db.query('select public.vote_student_teacher($1)',[peer]);
    assert.equal(await first('select public.my_student_teacher_vote() as result'),peer);
    await login(null);
    await assert.rejects(db.query('select * from public.student_teacher_votes'), {code:'42501'});
    await assert.rejects(db.query('select public.staffroom_materials()'), {code:'42501'});
    assert.deepEqual((await first('select public.monthly_ssaem_awards(public.ssaem_award_month()) as result')).winners,[]);
    await db.exec('reset role');
    await db.exec("update public.student_teacher_votes set award_month=award_month-interval '1 month'; update public.staffroom_recommendations set award_month=award_month-interval '1 month'");
    await db.query('delete from public.materials where id=$1',[file]);
    await login(null);
    const {winners} = await awards();
    assert.deepEqual(winners.filter(w=>w.category==='peer').map(w=>w.id).sort(),[author,peer].sort());
    assert.deepEqual(winners.filter(w=>w.category==='student').map(w=>[w.id,w.votes]),[[peer,1]]);
    assert.deepEqual(Object.keys(winners[0]).sort(), ['category','id','name','votes']);
  } finally { await db.close(); }
});
