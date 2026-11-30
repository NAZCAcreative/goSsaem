const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { createTestDb, asUser } = require('./helpers/local-db.cjs');
const { readAvatarLook } = require('../src/lib/campus/plaza-avatar.ts');

for (const release of [2,3]) test('Ken art v'+release+' preserves ownership, outfits, receipt releases, and sale terms across DB restarts', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'ken-release-'));
  const pixel=release===3;
  const migration = pixel ? '0067_ken_pixel_art.sql' : '0065_ken_picnic_art_v2.sql';
  const previous = pixel ? '0066_hosted_campus_plaza.sql' : '0064_wardrobe_product_versions.sql';
  const assetRoot='/campus/avatars/ken-picnic/v'+release+'/';
  const [a,b,c] = [randomUUID(), randomUUID(), randomUUID()];
  let db;
  const wardrobe = async () => (await db.query('select public.student_wardrobe() as w')).rows[0].w;
  const market = async () => (await db.query('select public.avatar_market() as m')).rows[0].m;
  const trade = async (action,target,key=randomUUID(),price=null) => (await db.query(
    'select public.avatar_trade($1,$2,$3,$4) as t',[action,target,key,price])).rows[0].t;
  const equip = (id,look) => db.query('select public.equip_student_avatar($1,$2)',[id,look]);
  const identity = async id => { await db.exec('set role authenticated'); await asUser(db,id); };
  async function financialSnapshot() {
    await db.exec('reset role');
    return (await db.query(`select
      (select jsonb_agg(to_jsonb(w) order by student_id) from campus_wallets w) as wallets,
      (select jsonb_agg(to_jsonb(l) order by id) from campus_coin_ledger l) as ledger,
      (select jsonb_agg(to_jsonb(r)-'product_version_id' order by id) from avatar_receipts r) as receipts,
      (select jsonb_agg(to_jsonb(i) order by student_id,slot,value) from avatar_inventory i) as inventory,
      (select jsonb_agg(to_jsonb(i)-'product_version_id'-'saved_look' order by id) from avatar_instances i) as instances`)).rows[0];
  }
  try {
    db = await createTestDb(directory, undefined, previous);
    for (const id of [a,b,c]) await db.query('insert into auth.users(id,email,raw_user_meta_data) values ($1,$2,$3)',
      [id,id+'@campus.invalid',{role:'student',name:id}]);
    await identity(a);
    const previousProduct = (await wardrobe()).product;
    const request = randomUUID();
    const issued = await trade('official',previousProduct.versionId,request);
    await trade('bag','bookbag');
    const look = {...previousProduct.baseLook,hat:'none',hairColor:'chestnut',accessory:'bookbag'};
    await equip(issued.instanceId,look);
    const before = await wardrobe();

    await identity(c);
    const resold = await trade('official',previousProduct.versionId);
    const sold = await trade('list',resold.instanceId,randomUUID(),92);
    await identity(b);
    const oldResale = await trade('buy',sold.listingId);
    const oldOffer = await trade('list',resold.instanceId,randomUUID(),109);
    const history = await financialSnapshot();
    await db.close(); db = undefined;

    db = await createTestDb(directory, undefined, migration);
    assert.deepEqual(await financialSnapshot(),history);
    await identity(a);
    const after = await wardrobe();
    const assets = after.product.assets;
    assert.equal(assets.model,assetRoot+(pixel?'ken.png':'model.r2.json'));
    assert.equal(assets.renderer,assetRoot+(pixel?'renderer.mjs':'renderer.r2.mjs'));
    assert.equal(assets.integrity,assetRoot+(pixel?'integrity.json':'integrity.r2.json'));
    assert.equal(after.equippedId,issued.instanceId);
    assert.equal(after.instances[0].issuedAt,before.instances[0].issuedAt);
    assert.equal(after.balance,before.balance);
    assert.deepEqual(after.look,{...look,model:'ken-picnic-v'+release});
    assert.deepEqual(after.look,after.instances[0].look);
    assert.deepEqual(readAvatarLook(after.look),after.look);
    assert.equal(after.instances[0].productVersionId,after.product.versionId);
    assert.ok(after.updatedAt>before.updatedAt);
    for (const key of ['model','texture','animation','thumbnail','renderer','integrity'])
      assert.ok(after.product.assets[key].startsWith(assetRoot),key);
    assert.deepEqual(await trade('official',previousProduct.versionId,request),issued);
    await assert.rejects(trade('official',previousProduct.versionId),err=>err.code==='22023');
    await assert.rejects(equip(issued.instanceId,look),err=>err.code==='42501');
    const purchases = (await market()).receipts;
    assert.equal(purchases.find(r=>r.id===issued.receiptId).productVersionId,previousProduct.versionId);
    assert.equal(purchases.find(r=>r.kind==='bag').productVersionId,null);

    await identity(b);
    const replay = await market();
    assert.equal(replay.receipts.find(r=>r.id===oldResale.receiptId).version,release-1);
    const replacement = replay.listings[0];
    assert.equal(replacement.sellerId,b);
    assert.equal(replacement.instanceId,resold.instanceId);
    assert.equal(replacement.price,109);
    assert.equal(replacement.productVersionId,after.product.versionId);
    assert.notEqual(replacement.id,oldOffer.listingId);

    await db.exec('reset role');
    const oldVersion = (await db.query('select public.avatar_product_json(v) as p from avatar_product_versions v where id=$1',[previousProduct.versionId])).rows[0].p;
    assert.deepEqual(oldVersion,previousProduct);
    await db.exec(await fs.readFile(path.join('supabase/migrations',migration),'utf8'));
    await identity(b);
    assert.deepEqual(await market(),replay);
    await identity(a);
    assert.deepEqual(await wardrobe(),after);
    await identity(c);
    await assert.rejects(trade('buy',oldOffer.listingId),err=>err.code==='P0001');
    const sale = await trade('buy',replacement.id);
    assert.equal(sale.instanceId,resold.instanceId);
    assert.deepEqual((await wardrobe()).look,after.product.baseLook);
    assert.equal((await market()).receipts.find(r=>r.id===sale.receiptId).version,release);

    await db.close(); db = undefined;
    db = await createTestDb(directory, undefined, migration);
    await identity(a);
    assert.deepEqual(await wardrobe(),after);
    if (process.env.KEN_MIGRATION_EVIDENCE && release===Number(process.env.KEN_EVIDENCE_VERSION || 2)) {
      const owner = { ownerId:a, instanceId:issued.instanceId, issuedAt:after.instances[0].issuedAt, balance:after.balance };
      const report = { database:'PGlite on disk', migration, assets, before:{...owner,look:before.look}, after:{...owner,look:after.look},
        historicReceipt:{id:issued.receiptId,versionId:previousProduct.versionId}, activeOffer:{oldId:oldOffer.listingId,...replacement},
        afterResale:{receiptId:sale.receiptId,instanceId:sale.instanceId,ownerId:c,versionId:after.product.versionId},
        identicalWalletsLedgerReceiptsInventory:true, retainedIssuanceTimeAndOwner:true, staleOfferRejected:previousProduct.versionId,
        replayedPurchaseReturnedOriginalReceipt:true, repeatMigrationAndRestartVerified:true };
      await fs.mkdir(path.dirname(process.env.KEN_MIGRATION_EVIDENCE),{recursive:true});
      await fs.writeFile(process.env.KEN_MIGRATION_EVIDENCE,JSON.stringify(report,null,2)+'\n');
    }
  } finally {
    await db?.close();
    await fs.rm(directory,{recursive:true,force:true});
  }
});
