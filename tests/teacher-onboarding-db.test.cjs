const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createTestDb, asUser } = require('./helpers/local-db.cjs');

test('a teacher fills the application step by step, submits it whole and earns badges only by an administrator', async () => {
  const db = await createTestDb();
  const [teacher, other, student, admin] = Array.from({ length: 4 }, () => randomUUID());
  async function login(id) {
    await db.exec('reset role');
    await asUser(db, id);
    await db.exec(id ? 'set role authenticated' : 'set role anon');
  }
  const first = async (sql, args = []) => (await db.query(sql, args)).rows[0].result;
  const save = data => first('select public.save_teacher_application_form($1) as result', [JSON.stringify(data)]);
  const form = () => first('select public.my_teacher_application_form() as result');
  const submit = stamp => db.query('select public.submit_teacher_application($1)', [stamp]);
  const file = (owner, type = 'pdf') => owner + '/' + randomUUID() + '.' + type;
  try {
    for (const [id, role] of [[teacher, 'teacher'], [other, 'teacher'], [student, 'student'], [admin, 'student']]) {
      await db.query('insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values($1,$2,now(),$3)', [id, id + '@example.test', { role, name: role }]);
    }
    await db.query('insert into public.admin_members(profile_id) values($1)', [admin]);

    await login(student);
    await assert.rejects(form(), { code: '42501' });
    await assert.rejects(save({ headline: '학생' }), { code: '42501' });

    await login(teacher);
    await db.query('select public.ensure_my_teacher_application()');
    const empty = await form();
    assert.deepEqual([empty.status, empty.languages, empty.credentials, empty.termsAgreed], ['not_applied', [], [], false]);
    await assert.rejects(submit(empty.updated_at), /프로필 사진.*거주 국가.*한국어 수준/);

    // Each step saves only its own answers.
    await save({ name: ' 김쌤 ', country: 'KR', timeZone: 'Asia/Seoul' });
    await save({ languages: [{ language: 'ko', level: 'native' }, { language: 'en', level: 'B2' }] });
    await save({ teachingLevels: ['입문', '초급'], specialties: ['회화', 'TOPIK'], yearsExperience: 3, onlineExperience: true });
    const written = await save({ headline: '편하게 말문을 여는 수업', bio: '안녕하세요. 회화를 가르칩니다.', introVideoUrl: '' });
    assert.deepEqual([written.name, written.country, written.timeZone, written.yearsExperience, written.onlineExperience, written.teachingLevels],
      ['김쌤', 'KR', 'Asia/Seoul', 3, true, ['입문', '초급']]);
    assert.equal(written.languages.length, 2);
    await assert.rejects(save({ country: 'Korea' }), { code: '22023' });
    await assert.rejects(save({ timeZone: 'Mars/Base' }), { code: '22023' });
    await assert.rejects(save({ languages: [{ language: 'xx', level: 'native' }] }), { code: '22023' });
    await assert.rejects(save({ teachingLevels: ['최상급'] }), { code: '22023' });
    await assert.rejects(save({ yearsExperience: 99 }), { code: '22023' });
    await assert.rejects(save({ introVideoUrl: 'javascript:alert(1)' }), { code: '22023' });
    await assert.rejects(submit(written.updated_at), /프로필 사진.*약관·공개 동의/);

    await db.exec('reset role');
    await db.query("update public.profiles set avatar_url='https://example.test/a.webp' where id=$1", [teacher]);
    await login(teacher);
    const agreed = await save({ termsAgreed: true, mediaConsent: true });
    assert.deepEqual([agreed.termsAgreed, agreed.mediaConsent], [true, true]);

    // Evidence: only the teacher's own folder, one file per kind of badge.
    await assert.rejects(db.query('select public.submit_teacher_credential($1,$2,$3)', ['degree', '국어국문학 학사', file(other)]), { code: '22023' });
    await assert.rejects(db.query('select public.submit_teacher_credential($1,$2,$3)', ['medal', '', file(teacher)]), { code: '22023' });
    const license = file(teacher);
    await db.query('select public.submit_teacher_credential($1,$2,$3)', ['korean_teacher_license', '2급', license]);
    await db.query('select public.submit_teacher_credential($1,$2,$3)', ['degree', '국어국문학 학사', file(teacher, 'jpg')]);
    const held = (await form()).credentials;
    assert.deepEqual(held.map(item => [item.kind, item.status]), [['korean_teacher_license', 'pending'], ['degree', 'pending']]);
    await assert.rejects(db.query("update public.teacher_credentials set status='approved' where teacher_id=$1", [teacher]), { code: '42501' });
    await assert.rejects(db.query('select public.admin_review_teacher_credential($1,$2,$3)', [held[0].id, 'approved', '']), { code: '42501' });
    await assert.rejects(db.query('select file_path from public.teacher_credentials'), { code: '42501' });

    await submit(agreed.updated_at);
    assert.equal((await form()).status, 'review_pending');

    // Nobody else sees a badge that has not been approved.
    await login(other);
    assert.equal((await db.query('select count(*)::int as count from public.teacher_credentials where teacher_id=$1', [teacher])).rows[0].count, 0);

    await login(admin);
    const member = await first('select public.admin_member($1) as result', [teacher]);
    assert.equal(member.credentials.length, 2);
    assert.equal(member.credentials[0].filePath, license);
    assert.deepEqual([member.form.timeZone, member.form.teachingLevels], ['Asia/Seoul', ['입문', '초급']]);
    await assert.rejects(db.query('select public.admin_review_teacher_credential($1,$2,$3)', [held[1].id, 'rejected', '']), { code: '22023' });
    await db.query('select public.admin_review_teacher_credential($1,$2,$3)', [held[0].id, 'approved', '']);
    await db.query('select public.admin_review_teacher_credential($1,$2,$3)', [held[1].id, 'rejected', '학위명이 보이지 않아요']);

    await login(null);
    const { rows: shown } = await db.query('select kind,detail,status from public.teacher_credentials where teacher_id=$1', [teacher]);
    assert.deepEqual(shown, [{ kind: 'korean_teacher_license', detail: '2급', status: 'approved' }]);

    // A new file asks for the badge again.
    await login(teacher);
    const after = (await form()).credentials;
    assert.deepEqual(after.map(item => [item.status, item.feedback]), [['approved', ''], ['rejected', '학위명이 보이지 않아요']]);
    await db.query('select public.submit_teacher_credential($1,$2,$3)', ['korean_teacher_license', '1급', file(teacher, 'png')]);
    assert.deepEqual((await form()).credentials.find(item => item.kind === 'korean_teacher_license').status, 'pending');
    await db.query('select public.remove_teacher_credential($1)', ['degree']);
    assert.equal((await form()).credentials.length, 1);
  } finally {
    await db.close();
  }
});
