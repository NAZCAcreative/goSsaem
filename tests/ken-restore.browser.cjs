// Run against a disposable copy of the campus development DB. Both launches
// use the same on-disk PostgreSQL directory and different browser processes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { fork } = require('node:child_process');
const { once } = require('node:events');
const { chromium } = require('playwright');
const { student, password } = require('./helpers/campus-fixture.cjs');
const { startLocalCampus } = require('../scripts/dev-campus-local.cjs');

const appPort = Number(process.env.KEN_BROWSER_PORT || 3046), fixturePort = Number(process.env.KEN_FIXTURE_PORT || 33946);
const origin = 'http://127.0.0.1:' + appPort;
const out = path.resolve('docs/campus-evidence/ken-picnic-v2');
const wardrobe = '/student/profile/avatar';

async function serve() {
  const dataDir = process.env.KEN_TEST_DIRECTORY;
  const app = await startLocalCampus({ appPort, fixturePort, dataDir, distDir: process.env.KEN_BROWSER_DIST || '.tmp/ken-restore-next-v2' });
  process.once('message', async () => { await app.stop(); process.exit(0); });
  process.send('ready');
}

async function start(dataDir, seedKen = true) {
  const child = fork(__filename, ['--server'], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
    env: { ...process.env, KEN_TEST_DIRECTORY: dataDir, CAMPUS_AVATAR_DB_DIR: path.join(dataDir,'wardrobe'),
      CAMPUS_KEN_QA_SEED: seedKen ? '1' : '0' } });
  await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', code => reject(new Error('Development server exited ' + code)));
    child.once('message', resolve);
  });
  return async () => {
    const ended = once(child, 'exit');
    child.send('stop');
    await ended;
  };
}

async function login(target, account = student) {
  const loginUrl = origin + '/login?role=student&next=' + encodeURIComponent(target);
  const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser = await chromium.launch({ executablePath: fs.existsSync(chrome) ? chrome : undefined });
  let page;
  try {
    const context = await browser.newContext({ viewport: { width: 1320, height: 900 }, locale: 'ko-KR' });
    page = await context.newPage();
    page.on('pageerror', error => console.error('Browser error on', new URL(page.url()).pathname, error.stack));
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Runtime.enable');
    cdp.on('Runtime.exceptionThrown', event => {
      const issue = event.exceptionDetails;
      console.error('Script exception', issue.url, issue.lineNumber, issue.columnNumber, issue.exception?.description || issue.text);
    });
    page.setDefaultTimeout(65000);
    await cdp.send('Network.enable');
    await cdp.send('Network.setBlockedURLs', { urls: ['*://fonts.googleapis.com/*'] });
    await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });
    await page.getByRole('combobox', { name: /Language|언어/ }).selectOption('ko');
    await page.locator('form input[type=email]:enabled').fill(account.email);
    await page.locator('form input[type=password]').fill(password);
    await page.locator('form button[type=submit]').click();
    await page.waitForURL(url => url.pathname === target);
    return { page, browser };
  } catch (error) {
    if (page) console.error('Sign-in page', await page.locator('body').innerText().catch(() => 'unavailable'));
    await browser.close(); throw error;
  }
}

async function snapshot(page) {
  const response = await page.request.get(origin + '/api/campus/avatar?view=wardrobe');
  assert.equal(response.status(), 200);
  const { equippedId, look, balance, instances } = await response.json();
  return { equippedId, look, balance, instances: instances.map(row => row.id) };
}

async function shownLook(page, surface, expected) {
  const sprite = page.locator(surface + ' [data-avatar-sprite][data-composite="ready"][data-avatar-look="' + expected + '"]').first();
  await sprite.waitFor({ state:'attached' });
  return sprite.getAttribute('data-avatar-look');
}

async function main() {
  fs.mkdirSync(out, {recursive:true});
  fs.mkdirSync('.tmp', {recursive:true});
  const dataDir = fs.mkdtempSync(path.resolve('.tmp/ken-restore-'));
  let stop = await start(dataDir);
  let browser;
  try {
    let session = await login(wardrobe);
    browser = session.browser;
    const first = session.page;
    const state = await (await first.request.get(origin+'/api/campus/avatar?view=wardrobe')).json();
    assert.equal(state.instances.length,1,'Expected one seeded Ken in the signed-in QA account');
    const instance = state.instances[0].id;
    assert.match(instance, /^[0-9a-f-]{36}$/);
    await first.locator('[data-wardrobe-instance] select').selectOption(instance);
    const productVersion = state.instances.find(row=>row.id===instance).productVersionId;
    assert.equal(productVersion, state.product.versionId);
    const assets = state.product.assets;
    assert.equal(assets.model,'/campus/avatars/ken-picnic/v2/model.r2.json');
    assert.equal(assets.renderer,'/campus/avatars/ken-picnic/v2/renderer.r2.mjs');
    const manifest = await (await first.request.get(origin+assets.integrity)).json();
    const payload = await first.request.get(origin+assets.renderer);
    assert.ok(payload.ok());
    const renderHash = require('node:crypto').createHash('sha256').update(await payload.body()).digest('hex');
    assert.equal(renderHash,manifest[path.basename(assets.renderer)]);
    const { source } = require('./helpers/ken-rig-source.cjs');
    const { avatarChoices } = source(path.resolve('src/lib/campus/plaza-avatar.ts'));
    const key = look => Object.keys(avatarChoices).map(slot=>look[slot]).join('/');
    const baseKey = key(state.product.baseLook);
    const surfaces = {};
    surfaces.productCard = await shownLook(first,'a[data-product-version="'+productVersion+'"]',baseKey);
    surfaces.wardrobeDefault = await shownLook(first,'[data-avatar-preview]',baseKey);
    const shop = await first.context().newPage();
    try {
      await shop.goto(origin+wardrobe+'/shop',{waitUntil:'domcontentloaded'});
      surfaces.officialProduct = await shownLook(shop,'section[data-product-version="'+productVersion+'"]',baseKey);
    } finally { await shop.close(); }
    await first.locator('[data-avatar-part="accessory"] [data-avatar-value="bookbag"]').click();
    await first.locator('[data-avatar-save]').click();
    await first.waitForURL('**/account');
    const saved = await snapshot(first);
    assert.equal(saved.look.accessory,'bookbag');
    assert.equal(saved.equippedId, instance);
    assert.equal(saved.look.model,'ken-picnic-v2');
    const cdp = await first.context().newCDPSession(first);
    for (const address of [origin, 'http://127.0.0.1:' + fixturePort])
      await cdp.send('Storage.clearDataForOrigin',{ origin:address,storageTypes:'all' });
    await browser.close();
    browser = null;
    await stop();
    stop = null;
    stop = await start(dataDir);
    session = await login(wardrobe);
    browser = session.browser;
    const second = session.page;
    await second.locator('[data-equipped-id="'+instance+'"]').waitFor();
    assert.equal(await second.locator('[data-wardrobe-instance] select').inputValue(), instance);
    const restored = await snapshot(second);
    assert.deepEqual(restored,saved);
    const savedKey=key(restored.look);
    surfaces.restoredWardrobe = await shownLook(second,'[data-avatar-preview]',savedKey);
    await second.goto(origin+'/student/profile',{waitUntil:'domcontentloaded'});
    surfaces.restoredProfile = await shownLook(second,'[data-avatar-portrait]',savedKey);
    await second.goto(origin+'/student/campus/plaza',{waitUntil:'domcontentloaded'});
    await second.locator('[data-connection="online"]').waitFor({state:'attached'});
    surfaces.restoredPlaza = await shownLook(second,'[data-plaza-player]',savedKey);
    const report = { database:'on-disk PostgreSQL (PGlite)', authentication:'loopback campus development student login',
      storageCleared:true, browserRelaunched:true, serverRestarted:true, productVersion, assets, renderHash, surfaces, saved, restored };
    fs.writeFileSync(path.join(out,'restore.json'), JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify(report));
  } finally { if (browser) await browser.close(); if (stop) await stop(); }
}
if (require.main === module) (process.argv[2] === '--server' ? serve() : main()).catch(error => {
  console.error(error); process.exitCode = 1;
});
module.exports = { start, login, snapshot, origin, out };
