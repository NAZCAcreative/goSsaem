const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { createTestDb, asUser } = require('./helpers/local-db.cjs');

test('campus preferences on a selectively migrated database survive later account operations', async () => {
  const db = await createTestDb(undefined, undefined, '0035~');
  const directory = path.resolve('supabase/migrations');
  const migrations = fs.readdirSync(directory).filter(name => name.endsWith('.sql')).sort();
  async function applyRange(first, last) {
    for (const name of migrations) {
      const version = Number(name.slice(0, 4));
      if (version >= first && version <= last) await db.exec(fs.readFileSync(path.join(directory, name), 'utf8'));
    }
  }
  const student = randomUUID(), peer = randomUUID();
  try {
    await applyRange(53, 59);
    assert.equal((await db.query("select to_regclass('public.account_preferences') as t")).rows[0].t, null);
    await applyRange(60, 66);
    assert.equal((await db.query("select to_regclass('public.account_closure_requests') as t")).rows[0].t, null);
    const privileges = await db.query(`select relrowsecurity as rls,
      has_table_privilege('authenticated',oid,'select') as own_select,
      has_table_privilege('authenticated',oid,'update') as direct_update,
      has_table_privilege('anon',oid,'select') as anon_select
      from pg_class where oid = 'public.account_preferences'::regclass`);
    assert.deepEqual(privileges.rows[0], {rls:true,own_select:true,direct_update:false,anon_select:false});
    for (const id of [student, peer]) {
      await db.query('insert into auth.users(id,email) values($1,$2)', [id, id+'@qa.invalid']);
    }
    await db.query("insert into public.account_preferences(user_id,flag_country) values($1,'JP') on conflict(user_id) do update set flag_country='JP'", [student]);
    await db.exec('set role authenticated');
    const privateFlag = async () => (await db.query('select flag_country from public.account_preferences where user_id=$1', [student])).rows;
    await asUser(db, peer);
    assert.deepEqual(await privateFlag(), []);
    await asUser(db, student);
    assert.deepEqual(await privateFlag(), [{ flag_country:'JP' }]);
    const wardrobe = async () => (await db.query('select public.student_wardrobe() as value')).rows[0].value;
    const catalog = await wardrobe();
    assert.equal(catalog.balance,250);
    assert.equal(catalog.product.versionId,'ken-picnic-v2');
    assert.ok((await db.query('select public.avatar_market() as market')).rows[0].market);
    const purchase = (await db.query("select public.avatar_trade('official','ken-picnic-v2',$1,null) as receipt",[randomUUID()])).rows[0].receipt;
    await db.query('select public.equip_student_avatar($1,$2)',[purchase.instanceId,catalog.product.baseLook]);
    const saved = await wardrobe();
    assert.equal(saved.equippedId,purchase.instanceId);
    const joined = (await db.query("select public.campus_plaza($1,null,'{\"kind\":\"join\"}') as room",[randomUUID()])).rows[0].room;
    assert.equal(joined.status,200);
    assert.deepEqual(joined.members[0].look,saved.look);
    await db.exec('reset role');
    await applyRange(36, 38);
    assert.deepEqual(await privateFlag(), [{ flag_country:'JP' }]);
    const policies = await db.query("select count(*)::int as n from pg_policies where schemaname='public' and tablename='account_preferences' and policyname='account_preferences_own'");
    assert.equal(policies.rows[0].n, 1);
    const {rows} = await db.query("select assets->>'renderer' as renderer from public.avatar_product_versions where id='ken-picnic-v2'");
    assert.equal(rows[0].renderer, '/campus/avatars/ken-picnic/v2/renderer.r2.mjs');
  } finally {
    await db.close();
  }
});
