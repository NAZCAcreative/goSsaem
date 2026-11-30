const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createTestDb, asUser } = require('./helpers/local-db.cjs');

test('official issue, private bag and fixed-price resale conserve coins and clear personal styling', async () => {
  const db = await createTestDb();
  const a=randomUUID(), b=randomUUID(), c=randomUUID();
  const rpc = async (sql,args=[]) => (await db.query(sql,args)).rows[0].result;
  const wardrobe = () => rpc('select public.student_wardrobe() as result');
  const market = () => rpc('select public.avatar_market() as result');
  const trade = (action,target,key=randomUUID(),price=null) =>
    rpc('select public.avatar_trade($1,$2,$3,$4) as result',[action,target,key,price]);
  const equip = (id,look) => rpc('select public.equip_student_avatar($1,$2) as result',[id,look]);
  try {
    for (const id of [a,b,c]) await db.query('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)',
      [id,id+'@campus.invalid',{role:'student',name:id}]);
    await db.exec('set role authenticated');
    await asUser(db,a);
    const initial = await wardrobe();
    const key = randomUUID();
    const sale = await trade('official',initial.product.versionId,key);
    assert.deepEqual(await trade('official',initial.product.versionId,key),sale);
    assert.equal((await wardrobe()).balance,130);
    const personalized = {...initial.product.baseLook, accessory:'bookbag',hat:'none'};
    await assert.rejects(equip(sale.instanceId,personalized), /unowned/);
    await assert.rejects(trade('bag','bookbag',key));
    const bag = await trade('bag','bookbag');
    assert.ok(bag.receiptId);
    await equip(sale.instanceId,personalized);
    assert.equal((await wardrobe()).balance,40);
    await assert.rejects(trade('official',initial.product.versionId), /코인이 부족/);

    const first = await trade('list',sale.instanceId,randomUUID(),120);
    assert.equal((await wardrobe()).equippedId,null);
    assert.deepEqual((await wardrobe()).look,initial.starterLook);
    await assert.rejects(equip(sale.instanceId,personalized), /unavailable/);
    await assert.rejects(trade('list',sale.instanceId,randomUUID(),120));
    await asUser(db,b);
    await assert.rejects(trade('cancel',first.listingId));
    await asUser(db,a);
    await trade('cancel',first.listingId);
    await equip(sale.instanceId,personalized);
    const listing = await trade('list',sale.instanceId,randomUUID(),120);

    await asUser(db,b);
    const beforeB = await wardrobe();
    assert.equal(beforeB.balance,250);
    assert.equal((await market()).listings[0].price,120);
    const replay = randomUUID();
    const receipt = await trade('buy',listing.listingId,replay);
    assert.deepEqual(await trade('buy',listing.listingId,replay),receipt);
    assert.equal(receipt.instanceId,sale.instanceId);
    const afterB = await wardrobe();
    assert.equal(afterB.balance,130);
    assert.equal(afterB.equippedId,sale.instanceId);
    assert.deepEqual(afterB.look,initial.product.baseLook);
    assert.equal(afterB.items.some(row=>row.slot==='accessory' && row.value==='bookbag'),false);
    assert.deepEqual((await market()).listings,[]);
    assert.equal((await market()).receipts.length,1);
    await asUser(db,a);
    assert.equal((await wardrobe()).balance,160);
    assert.deepEqual((await wardrobe()).instances,[]);
    assert.equal((await wardrobe()).items.some(row=>row.slot==='accessory' && row.value==='bookbag'),true);
    assert.equal((await market()).receipts.length,3);
    await assert.rejects(equip(sale.instanceId,personalized), /unavailable/);
    await assert.rejects(db.query('update public.campus_wallets set balance=10000'));
    await asUser(db,c);
    await assert.rejects(trade('buy',listing.listingId));
    assert.deepEqual((await market()).receipts,[]);
    await db.exec('reset role');
    assert.equal((await db.query('select saved_look from public.avatar_instances where id=$1',[sale.instanceId])).rows[0].saved_look,null);
    const legs = (await db.query('select student_id,delta::integer,balance_after::integer from public.campus_coin_ledger where operation_id=$1',
      [receipt.receiptId])).rows;
    assert.deepEqual(legs.find(row=>row.student_id===a),{student_id:a,delta:120,balance_after:160});
    assert.deepEqual(legs.find(row=>row.student_id===b),{student_id:b,delta:-120,balance_after:130});
    assert.equal((await db.query('select count(*)::integer as n from public.avatar_receipts where listing_id=$1',[listing.listingId])).rows[0].n,1);

    // Publishing a new featured version must leave the buyer and any future
    // listing of that instance pointing at the purchased assets and base kit.
    await db.exec(`insert into public.avatar_product_versions
      select 'test-ken-future',product_id,version+1,'Test future edition',150,base_look || '{"hairColor":"rose"}'::jsonb,included,
        assets || '{"model":"/synthetic/future/model.json"}'::jsonb from public.avatar_product_versions where product_id='ken-picnic' order by version desc limit 1`);
    await db.exec('set role authenticated');
    await asUser(db,b);
    const upgraded = await wardrobe();
    assert.equal(upgraded.product.version,initial.product.version+1);
    assert.deepEqual(upgraded.versions[initial.product.versionId],initial.product);
    assert.deepEqual(upgraded.product,upgraded.versions['test-ken-future']);
    assert.deepEqual(upgraded.look,initial.product.baseLook);
    await trade('list',sale.instanceId,randomUUID(),140);
    await asUser(db,a);
    assert.deepEqual((await wardrobe()).versions[initial.product.versionId],initial.product);
    assert.equal((await market()).listings[0].productVersionId,initial.product.versionId);
  } finally { await db.close(); }
});
