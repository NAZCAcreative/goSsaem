const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');
const { PGlite } = require('@electric-sql/pglite');
const { plazaStudents } = require('./helpers/campus-fixture.cjs');

// Isolate these two launches from the seeded first-checkpoint QA server.
process.env.KEN_BROWSER_PORT = process.env.KEN_MARKET_PORT || '3088';
process.env.KEN_FIXTURE_PORT = process.env.KEN_MARKET_FIXTURE_PORT || '33988';
process.env.KEN_BROWSER_DIST = process.env.KEN_MARKET_DIST || '.tmp/ken-market-v2';
const { start, login, origin, out } = require('./ken-restore.browser.cjs');
const [seller, buyer] = plazaStudents;
const wardrobePath = '/student/profile/avatar', shopPath = wardrobePath + '/shop';
const plazaPath = '/student/campus/plaza';

async function read(page, url) {
  const response = await page.request.get(origin + url);
  assert.equal(response.status(), 200, 'GET ' + url);
  return response.json();
}
const wardrobe = page => read(page, '/api/campus/avatar?view=wardrobe');
const market = page => read(page, '/api/campus/market');
const bagOwned = state => state.items.some(item => item.slot === 'accessory' && item.value === 'bookbag');
const action = (page, name) => page.locator('[data-trade-action="' + name + '"]');
const spriteSelector = '[data-avatar-sprite][data-composite="ready"]';

async function trade(page, name) {
  const [response] = await Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname === '/api/campus/market' && response.request().method() === 'POST'),
    action(page, name).click(),
  ]);
  assert.equal(response.status(), 200, name + ': ' + await response.text());
}

function summary(state) {
  return { coins: state.balance, wearing: state.equippedId, equippedLook: state.look,
    instanceIds: state.instances.map(row => row.id), personalBag: bagOwned(state) };
}

async function newTab(page, pathname) {
  const next = await page.context().newPage();
  next.setDefaultTimeout(65000);
  await next.goto(origin + pathname, { waitUntil: 'domcontentloaded' });
  return next;
}

async function captureSprite(page, selector, expected, filename) {
  const sprite = page.locator(selector + ' ' + spriteSelector).first();
  await sprite.waitFor();
  if (expected instanceof RegExp) assert.match(await sprite.getAttribute('data-avatar-look'), expected);
  else assert.equal(await sprite.getAttribute('data-avatar-look'), expected);
  await page.screenshot({ path: path.join(out, filename) });
  return sprite.getAttribute('data-avatar-look');
}

async function verifyDatabase(dataDirectory, instanceId, listingId, receiptId) {
  const db = await PGlite.create(path.join(dataDirectory, 'wardrobe'));
  try {
    const instance = (await db.query('select owner_id,product_version_id,saved_look,listed from public.avatar_instances where id=$1', [instanceId])).rows[0];
    const listing = (await db.query('select seller_id,buyer_id,status,price from public.avatar_listings where id=$1', [listingId])).rows[0];
    const receipts = (await db.query('select id,buyer_id,seller_id,instance_id,price from public.avatar_receipts where listing_id=$1', [listingId])).rows;
    const ledger = (await db.query('select student_id,delta::int,balance_after::int from public.campus_coin_ledger where operation_id=$1 order by student_id', [receiptId])).rows;
    assert.deepEqual(instance, { owner_id: buyer.id, product_version_id: 'ken-picnic-v2', saved_look: null, listed: false });
    assert.deepEqual(listing, { seller_id: seller.id, buyer_id: buyer.id, status: 'sold', price: 120 });
    assert.deepEqual(receipts, [{ id: receiptId, buyer_id: buyer.id, seller_id: seller.id, instance_id: instanceId, price: 120 }]);
    assert.deepEqual(ledger, [{student_id:seller.id,delta:120,balance_after:160}, {student_id:buyer.id,delta:-120,balance_after:130}]);
    return { instance, listing, receipts, ledger };
  } finally { await db.close(); }
}

async function main() {
  fs.mkdirSync(out, { recursive: true });
  fs.mkdirSync('.tmp', { recursive: true });
  const data = fs.mkdtempSync(path.resolve('.tmp/ken-market-'));
  let stop = await start(data, false);
  let a, b;
  try {
    a = await login(wardrobePath, seller);
    const startA = await wardrobe(a.page);
    assert.equal(startA.instances.length, 0);
    assert.equal(startA.balance, 250);
    assert.equal(bagOwned(startA), false);
    await a.page.locator('a[href="' + shopPath + '"]').first().click();
    await a.page.waitForURL('**' + shopPath);
    await trade(a.page, 'official');
    const purchased = await wardrobe(a.page);
    assert.equal(purchased.balance, 130);
    assert.equal(purchased.instances.length, 1);
    const id = purchased.instances[0].id;
    assert.match(id, /^[0-9a-f-]{36}$/);
    assert.equal(purchased.instances[0].productVersionId, 'ken-picnic-v2');
    await trade(a.page, 'bag');
    await a.page.goto(origin + wardrobePath);
    await a.page.locator('[data-wardrobe-instance] select').selectOption(id);
    await a.page.locator('[data-avatar-part="accessory"] [data-avatar-value="bookbag"]').click();
    await a.page.locator('[data-avatar-save]').click();
    await a.page.waitForURL('**/account');
    const saved = await wardrobe(a.page);
    assert.equal(saved.equippedId, id);
    assert.equal(saved.look.accessory, 'bookbag');
    assert.equal(saved.balance, 40);
    const cdp = await a.page.context().newCDPSession(a.page);
    for (const address of [origin, 'http://127.0.0.1:' + process.env.KEN_FIXTURE_PORT]) {
      await cdp.send('Storage.clearDataForOrigin', { origin: address, storageTypes: 'all' });
    }
    await a.browser.close(); a = null;
    await stop(); stop = null;
    stop = await start(data, false);
    a = await login(wardrobePath, seller);
    const stale = a.page;
    await stale.locator('[data-equipped-id="' + id + '"]').waitFor();
    const restored = await wardrobe(stale);
    assert.deepEqual(restored, saved);
    await captureSprite(stale, '[data-avatar-preview]', /ken-picnic-v2.*bookbag/, 'market-personal-outfit.png');
    const sellPage = await newTab(stale, shopPath);
    const sellerPlaza = await newTab(stale, plazaPath);
    await sellerPlaza.locator('[data-connection="online"]').waitFor();
    await captureSprite(sellerPlaza, '[data-plaza-player]', /ken-picnic-v2.*bookbag/, 'market-before-sale-plaza.png');
    b = await login(shopPath, buyer);
    const startB = await wardrobe(b.page);
    assert.equal(startB.balance, 250);
    assert.equal(bagOwned(startB), false);
    await sellPage.getByRole('button', { name: /^(판매 등록|List for sale)$/i }).click();
    await sellPage.getByLabel(/판매할 아바타|Avatar to sell/i).selectOption(id);
    await sellPage.getByLabel(/판매 가격|Sale price/i).fill('120');
    await sellPage.locator('[data-sale-equipped]').waitFor();
    const previewKey = await captureSprite(sellPage, '[data-sale-preview]', /ken-picnic-v2.*satchel/, 'market-list-preview.png');
    await trade(sellPage, 'list');
    const listed = await wardrobe(sellPage);
    assert.equal(listed.equippedId, null);
    assert.deepEqual(listed.look, listed.starterLook);
    assert.equal(listed.instances[0].listed, true);
    assert.equal(listed.balance, 40);
    const listing = (await market(sellPage)).listings.find(row => row.instanceId === id);
    assert.equal(listing.price, 120);
    assert.equal(listing.sellerId, seller.id);

    // A buyer may already have the shop open when the seller lists the avatar.
    await b.page.reload();
    await b.page.getByRole('button', { name: /학생 장터|Student marketplace/i }).click();
    const offer = b.page.locator('[data-listing-id="' + listing.id + '"]');
    await offer.waitFor();
    await offer.click();
    await captureSprite(b.page, '[data-listing-preview]', previewKey, 'market-buyer-preview.png');
    await trade(b.page, 'buy');
    const afterA = await wardrobe(sellPage), afterB = await wardrobe(b.page);
    assert.equal(afterA.balance, 160);
    assert.equal(afterB.balance, 130);
    assert.equal(afterA.instances.length, 0);
    assert.equal(afterB.instances.length, 1);
    assert.equal(afterB.instances[0].id, id);
    assert.equal(afterB.instances[0].issuedAt, purchased.instances[0].issuedAt);
    assert.equal(afterB.instances[0].listed, false);
    assert.deepEqual(afterB.instances[0].look, purchased.product.baseLook);
    assert.ok(bagOwned(afterA));
    assert.equal(bagOwned(afterB), false);
    assert.equal(afterB.equippedId, id);
    const receiptsA = (await market(sellPage)).receipts.filter(receipt => receipt.kind === 'resale');
    const receiptsB = (await market(b.page)).receipts.filter(receipt => receipt.kind === 'resale');
    assert.equal(receiptsA.length, 1);
    assert.equal(receiptsB.length, 1);
    assert.equal(receiptsA[0].id, receiptsB[0].id);
    assert.equal(receiptsB[0].price, 120);
    assert.equal(receiptsB[0].instanceId, id);
    const buyerPlaza = await newTab(b.page, plazaPath);
    await buyerPlaza.locator('[data-connection="online"]').waitFor();
    await captureSprite(buyerPlaza, '[data-plaza-player]', previewKey, 'market-buyer-plaza.png');
    const peer = sellerPlaza.locator('[data-plaza-peer="' + buyer.id + '"] [data-avatar-look="' + previewKey + '"]');
    await peer.waitFor({state:'attached'});

    assert.equal(await stale.locator('[data-wardrobe-instance] select').inputValue(), id);
    const [staleSaveResponse] = await Promise.all([
      stale.waitForResponse(response => new URL(response.url()).pathname === wardrobePath && response.request().method() === 'POST'),
      stale.locator('[data-avatar-save]').click(),
    ]);
    assert.equal(staleSaveResponse.status(), 200);
    await stale.getByRole('alert').filter({ hasText: /판매되었거나 판매 중|sold or listed for sale/i }).waitFor();
    assert.equal(await stale.locator('[data-wardrobe-instance] select').inputValue(), '');
    assert.deepEqual(await wardrobe(stale), afterA);
    assert.deepEqual(await wardrobe(b.page), afterB);
    await stale.screenshot({ path: path.join(out, 'market-stale-wardrobe.png') });
    const report = { database: 'on-disk PGlite PostgreSQL', accounts: { seller: seller.name, buyer: buyer.name },
      issuedInstance: id, issuedAt: purchased.instances[0].issuedAt, serverRestarted: true,
      clearedSiteData: true, relaunchedBrowser: true, officialPrice: purchased.product.price,
      bagPrice: (await market(sellPage)).bagPrice, listing, resaleReceipt: receiptsB[0],
      beforeResale: { seller: summary(listed), buyer: summary(startB) },
      afterResale: { seller: summary(afterA), buyer: summary(afterB) },
      saved: summary(saved), restored: summary(restored), publishedLook: previewKey,
      staleEquipRejected: true, staleSaveHttpStatus: staleSaveResponse.status() };
    await a.browser.close(); a = null;
    await b.browser.close(); b = null;
    await stop(); stop = null;
    report.databaseRows = await verifyDatabase(data, id, listing.id, receiptsB[0].id);
    fs.writeFileSync(path.join(out, 'market-browser.json'), JSON.stringify(report, null, 2) + '\n');
    console.log('PASS marketplace UI, database restoration, resale balances, appearance, receipt and stale wardrobe', id);
  } finally {
    if (a) await a.browser.close();
    if (b) await b.browser.close();
    if (stop) await stop();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
