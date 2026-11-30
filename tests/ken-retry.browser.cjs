const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PGlite } = require('@electric-sql/pglite');
const { plazaStudents } = require('./helpers/campus-fixture.cjs');
const { wardrobe, option } = require('./helpers/plaza-social.cjs');

process.env.KEN_BROWSER_PORT = process.env.KEN_RETRY_PORT || '3091';
process.env.KEN_FIXTURE_PORT = process.env.KEN_RETRY_FIXTURE_PORT || '33991';
process.env.KEN_BROWSER_DIST = process.env.KEN_RETRY_DIST || '.tmp/ken-retry-next';
const { start, login, snapshot, origin, out } = require('./ken-restore.browser.cjs');
const shop = '/student/profile/avatar/shop',
  plaza = '/student/campus/plaza';

async function officialResponseLoss(page) {
  assert.equal((await snapshot(page)).instances.length, 0);
  const ids = [],
    successful = [];
  let releaseFirst;
  const hold = new Promise((resolve) => {
    releaseFirst = resolve;
  });
  let committed, rejected;
  const observed = new Promise((resolve, reject) => {
    committed = resolve;
    rejected = reject;
  });
  const market = '**/api/campus/market';
  await page.route(market, async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    ids.push(route.request().postDataJSON().requestId);
    try {
      const result = await route.fetch();
      assert.equal(result.status(), 200);
      successful.push(await result.json());
      if (ids.length === 1) {
        committed();
        await hold;
        await route.abort('connectionreset');
      } else await route.fulfill({ response: result });
    } catch (e) {
      rejected(e);
      await route.abort().catch(() => {});
    }
  });
  try {
    const buy = page.locator('[data-trade-action="official"]');
    await Promise.all([buy.dblclick({ delay: 10 }), observed]);
    assert.equal(ids.length, 1);
    assert.equal(await buy.isDisabled(), true);
    const confirmed = await snapshot(page);
    assert.equal(confirmed.balance, 130);
    assert.deepEqual(confirmed.instances, [successful[0].instanceId]);
    releaseFirst();
    await page.getByRole('alert').filter({ hasText: /같은 버튼으로 다시 시도|Try the same button again/i }).waitFor();
    await buy.click();
    await page.getByText(/켄을 구입하고 착용했어요|You bought Ken and equipped him/i).waitFor();
    assert.equal(ids.length, 2);
    assert.equal(ids[0], ids[1]);
    assert.deepEqual(successful[0], successful[1]);
    assert.deepEqual(await snapshot(page), confirmed);
    return {
      requestIds: ids,
      physicalClicksBeforeRetry: 2,
      requestsBeforeRetry: 1,
      successfulResponses: successful,
      instanceId: confirmed.equippedId,
      balance: confirmed.balance,
    };
  } finally {
    releaseFirst();
    await page.unroute(market);
  }
}

async function wardrobeRetry(page, observer, actor) {
  const self = page.locator('[data-plaza-player] [data-avatar-sprite]');
  const peer = observer.locator('[data-plaza-peer="' + actor.id + '"] [data-avatar-sprite]');
  await peer.waitFor({ state: 'attached' });
  const confirmed = await snapshot(page),
    original = await peer.getAttribute('data-avatar-look');
  const peerEvents = [];
  const cdp = await observer.context().newCDPSession(observer);
  await cdp.send('Network.enable');
  cdp.on('Network.eventSourceMessageReceived', ({ data }) => {
    const event = JSON.parse(data);
    if (event.kind === 'member' && event.member.id === actor.id) peerEvents.push(event.member.look.hat);
  });
  async function tryWithoutHat() {
    const dialog = await wardrobe(page);
    await option(dialog, 'hat', 'none').click();
    await page.locator('[data-plaza-player] [data-avatar-hat="none"]').waitFor();
    assert.equal(await peer.getAttribute('data-avatar-look'), original);
    return dialog;
  }
  try {
    const cancelled = await tryWithoutHat();
    await cancelled.locator('[data-avatar-cancel]').click();
    await self.locator('canvas').waitFor();
    await page.locator('[data-motion-action="wave"]:visible').click();
    await observer.locator('[data-plaza-peer="' + actor.id + '"] [data-motion="wave"]').waitFor();
    assert.equal(await self.getAttribute('data-avatar-look'), original);
    assert.deepEqual(await snapshot(page), confirmed);
    const edit = await tryWithoutHat();
    let failed = 0;
    await page.route(origin + plaza, async (route) => {
      const req = route.request();
      if (req.method() === 'POST' && req.headers()['next-action'] && !failed) {
        failed++;
        return route.abort('connectionreset');
      }
      return route.continue();
    });
    await edit.locator('[data-avatar-save]').click();
    await edit.getByRole('alert').filter({ hasText: /마지막으로 저장한 차림|last saved outfit/i }).waitFor();
    assert.equal(failed, 1);
    assert.equal(await option(edit, 'hat', 'beret').getAttribute('aria-pressed'), 'true');
    assert.equal(await self.getAttribute('data-avatar-look'), original);
    assert.deepEqual(await snapshot(page), confirmed);
    assert.equal(await peer.getAttribute('data-avatar-look'), original);
    assert.ok(peerEvents.length > 0 && !peerEvents.includes('none'), JSON.stringify(peerEvents));
    const beforeRetry = [...peerEvents];
    await edit.getByRole('button', { name: /^(다시 시도|Try again)$/i }).click();
    await edit.waitFor({ state: 'hidden' });
    await observer.locator('[data-plaza-peer="' + actor.id + '"] [data-avatar-hat="none"]').waitFor();
    const restored = await snapshot(page);
    assert.equal(restored.look.hat, 'none');
    assert.equal(restored.equippedId, confirmed.equippedId);
    return {
      cancelledDraft: 'none',
      confirmedBeforeFailure: confirmed.look.hat,
      shownOnFailure: 'beret',
      peerHatsBeforeRetry: beforeRetry,
      peerHatsAfterSave: [...peerEvents],
      storedAfterRetry: restored.look.hat,
    };
  } finally {
    await cdp.detach();
  }
}

async function main() {
  fs.mkdirSync('.tmp', { recursive: true });
  const data = fs.mkdtempSync(path.resolve('.tmp/ken-retry-db-'));
  let stop = await start(data, false),
    a,
    b;
  const [actor, peer] = plazaStudents;
  try {
    a = await login(shop, actor);
    const purchase = await officialResponseLoss(a.page);
    await a.page.goto(origin + plaza, { waitUntil: 'domcontentloaded' });
    await a.page.locator('[data-connection="online"]').waitFor();
    b = await login(plaza, peer);
    await b.page.locator('[data-connection="online"]').waitFor();
    const wardrobe = await wardrobeRetry(a.page, b.page, actor);
    await a.browser.close();
    a = null;
    await b.browser.close();
    b = null;
    await stop();
    stop = null;
    const db = await PGlite.create(path.join(data, 'wardrobe'));
    let counts;
    try {
      counts = (
        await db.query(
          `select
        (select count(*)::int from avatar_instances where owner_id=$1) instances,
        (select count(*)::int from avatar_receipts where buyer_id=$1 and kind='official') receipts,
        (select count(*)::int from campus_coin_ledger where student_id=$1 and reason='official' and delta=-120) debits,
        (select balance::int from campus_wallets where student_id=$1) balance`,
          [actor.id],
        )
      ).rows[0];
      assert.deepEqual(counts, { instances: 1, receipts: 1, debits: 1, balance: 130 });
    } finally {
      await db.close();
    }
    const report = { database: 'isolated on-disk PGlite PostgreSQL', purchase, wardrobe, counts };
    fs.writeFileSync(path.join(out, 'browser-retry.json'), JSON.stringify(report, null, 2) + '\n');
    console.log(JSON.stringify(report));
  } finally {
    if (a) await a.browser.close();
    if (b) await b.browser.close();
    if (stop) await stop();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
