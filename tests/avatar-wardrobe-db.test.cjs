const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { PGlite } = require('@electric-sql/pglite');
const { student, plazaStudents, teacher } = require('./helpers/campus-fixture.cjs');
const { openAvatarFixture } = require('./helpers/avatar-fixture-db.cjs');
const { modelLook } = require('../src/lib/campus/plaza-avatar.ts');

test('teacher wardrobe saves on its owner and stays separate from student costumes', async () => {
  const { teacherWardrobe, teacherEffects, teacherHairstyles } = await import('../src/lib/campus/teacher-wardrobe.ts');
  const store = await openAvatarFixture({ accounts: [teacher, student], profiles: {} });
  const save = (account, outfit) => store.rpc(account.id, 'save_character_look', { p_look: { v: 1, outfit } });
  try {
    await save(student, 'suit');
    for (const outfit of teacherWardrobe) {
      await save(teacher, outfit.id);
      assert.equal((await store.appearance(teacher.id)).character_look.outfit, outfit.id);
      await assert.rejects(save(student, outfit.id), { code: '42501' });
    }
    await assert.rejects(save(teacher, 'suit'), { code: '42501' });
    assert.equal((await store.appearance(student.id)).character_look.outfit, 'suit');
    const withEffect = (account,outfit,effect) => store.rpc(account.id,'save_character_look',{p_look:{v:1,outfit,effect}});
    for (const {id} of teacherEffects) {
      await withEffect(teacher,'teacherSeodang',id);
      assert.equal((await store.appearance(teacher.id)).character_look.effect,id);
      await assert.rejects(withEffect(student,'suit',id), {code:'42501'});
    }
    await assert.rejects(withEffect(teacher,'teacherSeodang','unknown'), {code:'22023'});
    for (const { id: hair } of teacherHairstyles) {
      await store.rpc(teacher.id, 'save_character_look', { p_look: { v: 1, outfit: 'teacherSeodang', hair } });
      assert.equal((await store.appearance(teacher.id)).character_look.hair, hair);
      await assert.rejects(store.rpc(student.id, 'save_character_look', { p_look: { v: 1, outfit: 'suit', hair } }), { code: '42501' });
    }
    await save(teacher,'teacherSeodang');
    assert.equal((await store.appearance(teacher.id)).character_look.effect,undefined);
  } finally {
    await store.close();
  }
});

test('authenticated wardrobe restores the same issued Ken, outfit and balance from disk', async () => {
  const scratch = await fs.mkdtemp(path.join(os.tmpdir(),'gossaem-wardrobe-'));
  const base = { directory: path.join(scratch,'accounts'), accounts: [student,teacher,...plazaStudents],
    seedStudent: student, profiles: {}, legacyRoom: path.join(scratch,'old-room') };
  const legacy = { ...modelLook('hana'), hat: 'bunny' };
  const bob = plazaStudents[0];
  const file = await PGlite.create(base.legacyRoom);
  await file.exec('create table campus_avatars(student_id uuid primary key, appearance jsonb)');
  await file.query('insert into campus_avatars values($1,$2)', [bob.id,{version:2,look:legacy}]);
  await file.close();
  let store;
  try {
    store = await openAvatarFixture(base);
    const state = (id=student.id) => store.rpc(id,'student_wardrobe',{});
    const equip = (owner,id,look) => store.rpc(owner,'equip_student_avatar',{p_instance:id,p_look:look});
    const before = await state();
    assert.equal(before.instances.length,1);
    const instance = before.instances[0];
    assert.deepEqual(instance.look, before.product.baseLook);
    assert.equal(before.balance,250);
    assert.equal(before.equippedId,null);
    assert.deepEqual((await state(bob.id)).look,legacy);
    const customized = { ...instance.look, hat: 'none', hairColor:'chestnut', accessory:'bookbag' };
    await equip(student.id,instance.id,customized);
    const saved = await state();
    assert.equal(saved.equippedId,instance.id);
    assert.deepEqual(saved.instances[0].look,customized);
    await assert.rejects(equip(bob.id,instance.id,customized), /unavailable/);
    await assert.rejects(equip(bob.id,null,customized), /Owned avatar/);
    await assert.rejects(equip(student.id,instance.id,{...customized,hat:'unknown'}), /Invalid outfit/);
    await assert.rejects(equip(teacher.id,null,modelLook('ken')), /Student profile/);
    await assert.rejects(store.rpc(student.id,'save_student_avatar',{p_look:customized}), /Owned avatar/);
    // Starter models cannot carry paid accessories the student never bought.
    await assert.rejects(equip(bob.id,null,{...legacy,accessory:'satchel'}), /unowned part/);
    await assert.rejects(store.rpc(bob.id,'save_student_avatar',{p_look:{...legacy,accessory:'satchel'}}), /unowned part/);
    await equip(bob.id,null,legacy);
    assert.deepEqual(await state(),saved);
    await store.close();
    store = null;
    store = await openAvatarFixture(base);
    assert.deepEqual(await state(), saved, 'restart preserved instance, look, balance, individual items and revision');
    assert.deepEqual((await state(bob.id)).look,legacy);
    assert.equal((await state(bob.id)).instances.length,0, 'legacy appearances do not issue a paid Ken');
    assert.equal(saved.items.filter(item => item.slot === 'accessory' && item.value === 'bookbag').length,1);
    console.log(JSON.stringify({id:instance.id,balance:saved.balance,model:customized.model,hat:customized.hat,
      accessory:customized.accessory,restored:true}));
  } finally {
    if (store) await store.close();
    await fs.rm(scratch,{recursive:true,force:true});
  }
});
