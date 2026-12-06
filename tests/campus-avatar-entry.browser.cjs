// node tests/campus-avatar-entry.browser.cjs — two synthetic accounts on loopback.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createServerClient } = require('@supabase/ssr');
const { chromium } = require('playwright');
const { startLocalCampus } = require('../scripts/dev-campus-local.cjs');
const { student, plazaStudents, password } = require('./helpers/campus-fixture.cjs');
const { ENTRANCES } = require('../src/lib/campus/plaza-map.ts');

const port = 34743, origin = 'http://127.0.0.1:' + port, api = 'http://127.0.0.1:' + (port + 1);
const visitor = {
  v: 1, body: 'cute', gender: 'f', hair: 'bob', face: 'round', skin: 0, eyes: 'round', brows: 'soft',
  eyeColor: 0, hairColor: 0, outfit: 'hanbokSkirt', palette: 0, hat: null, glasses: null, bag: null,
};
const personal = { ...visitor, body: 'idol', hair: 'comma', outfit: 'varsity', skin: 3 };

async function signedIn(browser, account, saved) {
  const cookies = new Map();
  const client = createServerClient(api, 'local-fixture', { cookies: {
    getAll: () => Array.from(cookies, ([name, value]) => ({ name, value })),
    setAll: items => { for (const { name, value } of items) cookies.set(name, value); },
  } });
  const { error } = await client.auth.signInWithPassword({ email: account.email, password });
  if (error) throw error;
  if (saved) {
    const result = await client.rpc('save_character_look', { p_look: personal });
    if (result.error) throw result.error;
  } else {
    const result = await client.rpc('student_wardrobe');
    if (result.error) throw result.error;
    assert.equal(result.data.look.model, 'ken-picnic-v3');
  }
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  await context.addCookies(Array.from(cookies, ([name, value]) => ({ name, value, url: origin })));
  await context.route(url => ![origin, api].includes(url.origin), route => route.abort());
  await context.addInitScript(look => {
    sessionStorage.setItem('gossaem-gate-guest', JSON.stringify({ id: '70000000-0000-4000-8000-000000000097', name: 'Visitor', look }));
    window.playerAppearances = [];
    window.spriteAppearance = el => el.dataset.characterSprite ?? el.dataset.avatarLook ?? el.dataset.clayStudent ?? 'legacy';
    function record() {
      const el = document.querySelector('[data-plaza-player] [data-avatar-sprite]');
      const painted = el && [...el.children].some(part => {
        if (part.tagName === 'IMG' ? !part.complete || !part.naturalWidth : el.dataset.composite !== 'ready') return false;
        return part.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
      });
      if (painted) {
        const appearance = window.spriteAppearance(el);
        if (window.playerAppearances.at(-1) !== appearance) window.playerAppearances.push(appearance);
      }
      requestAnimationFrame(record);
    }
    requestAnimationFrame(record);
  }, visitor);
  return context;
}

async function firstAppearance(context, routePath, expected, failRefresh = false) {
  const page = await context.newPage();
  const pattern = url => url.pathname === '/api/campus/avatar' && url.searchParams.get('view') === 'character';
  let release;
  const held = new Promise(resolve => { release = resolve; });
  await page.route(pattern, async route => {
    await held;
    if (failRefresh) await route.fulfill({ status: 503, contentType: 'application/json', body: '{}' });
    else await route.continue();
  });
  try {
    await page.goto(origin + routePath, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(() => window.playerAppearances.length > 0, null, { timeout: 60000 }).catch(async error => {
      const state = await page.evaluate(() => {
        const sprite = document.querySelector('[data-plaza-player] [data-avatar-sprite]');
        return { page: location.pathname, ready: document.querySelector('[data-plaza-world]')?.hasAttribute('data-map-ready'),
          player: sprite?.outerHTML.slice(0, 350), screen: document.body.innerText.slice(0, 120),
          opacity: sprite && [sprite, sprite.firstElementChild, sprite.parentElement].map(el => el && getComputedStyle(el).opacity) };
      });
      throw new Error(routePath + ' never painted its player: ' + JSON.stringify(state), { cause: error });
    });
    if (expected) assert.deepEqual(await page.evaluate(() => window.playerAppearances), [expected], routePath + ' first visible sprite');
    await page.locator('[data-plaza-player] [data-avatar-sprite][data-composite=ready]').waitFor();
    const finished = page.waitForEvent('requestfinished', req => pattern(new URL(req.url())));
    release();
    await finished;
    if (!expected) {
      // The connected plaza's portrait uses this student's equipped look and the current campus art.
      await page.locator('[data-connection=online]').first().waitFor({ state: 'attached' });
      expected = await page.locator('[data-avatar-portrait] [data-avatar-sprite]').first().evaluate(el => window.spriteAppearance(el));
    }
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.deepEqual(await page.evaluate(() => window.playerAppearances), [expected], routePath + ' after client refresh');
  } finally {
    release();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.close();
  }
}

async function returnFromHall(context) {
  const page = await context.newPage();
  let release;
  const join = new Promise(resolve => { release = resolve; });
  await page.route(url => url.pathname === '/api/campus/plaza' && url.searchParams.has('client'), async route => {
    await join;
    await route.continue();
  });
  const stage = page.locator('[data-plaza-stage]');
  const player = page.locator('[data-plaza-world][data-map="plaza"] [data-plaza-player]');
  const position = () => player.evaluate(el => ({ x: Number(el.dataset.x), y: Number(el.dataset.y) }));
  try {
    await page.goto(origin + '/student/campus/room/hall', { timeout: 90000 });
    await page.locator('[data-room-exit]').click();
    await page.waitForURL(origin + '/student/campus/plaza?from=hall');
    await player.locator('[data-avatar-sprite]').waitFor();
    const door = ENTRANCES.classroom.arrow;
    assert.deepEqual(await position(), door, 'The player starts at the hall door before connecting to the plaza');

    await stage.focus();
    await page.keyboard.down('ArrowRight');
    try {
      await page.waitForFunction(x => Number(document.querySelector('[data-plaza-player]')?.dataset.x) > x + 12, door.x);
    } finally { await page.keyboard.up('ArrowRight'); }
    await page.locator('[data-plaza-player][data-motion="idle"]').waitFor({ state: 'attached' });
    const walked = await position();
    release();
    await page.locator('[data-connection="online"]').first().waitFor({ state: 'attached', timeout: 120000 });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.deepEqual(await position(), walked, 'Joining the plaza preserves steps already taken outside the hall');
  } finally {
    release();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.close();
  }
}

async function run() {
  fs.mkdirSync('.tmp', { recursive: true });
  const dir = fs.mkdtempSync(path.resolve('.tmp/avatar-first-frame-'));
  let server, browser;
  try {
    for (const file of ['src', 'scripts', 'next.config.js', 'tsconfig.json', 'next-env.d.ts', 'tailwind.config.ts', 'postcss.config.js', 'package.json']) {
      fs.cpSync(path.resolve(file), path.join(dir, file), { recursive: true });
    }
    fs.symlinkSync(path.resolve('public'), path.join(dir, 'public'), process.platform === 'win32' ? 'junction' : 'dir');
    process.env.CAMPUS_KEN_QA_SEED = '1';
    process.env.CAMPUS_AVATAR_DB_DIR = path.join(dir, 'fixture', 'avatar-db');
    server = await startLocalCampus({ appPort: port, fixturePort: port + 1, dir, distDir: '.next', dataDir: path.join(dir, 'fixture'), equipSeedKen: true });
    browser = await chromium.launch({ ...(process.platform === 'win32' ? { channel: 'chrome' } : {}),
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    for (const [account, saved] of [[plazaStudents[0], true], [student, false]]) {
      const context = await signedIn(browser, account, saved);
      // Cold Next development compiles can reload an open page halfway through its first paint.
      if (saved) for (const route of ['/student', '/student/campus/plaza', '/api/campus/avatar?view=character', '/api/campus/plaza']) {
        await (await context.request.get(origin + route, { timeout: 120000 })).dispose();
      }
      if (!saved) await returnFromHall(context);
      await firstAppearance(context, '/student', saved ? 'idol' : 'cute');
      await firstAppearance(context, '/student/campus/plaza', saved ? 'idol' : undefined, saved);
      await context.close();
    }
    console.log('PASS: first visible gate and plaza avatars for returning and new students');
  } finally {
    await browser?.close();
    await server?.stop();
    const actual = fs.realpathSync(dir);
    assert.equal(path.dirname(actual), fs.realpathSync('.tmp'));
    assert.ok(path.basename(actual).startsWith('avatar-first-frame-'));
    const assets = path.join(actual, 'public');
    if (fs.existsSync(assets)) { assert.ok(fs.lstatSync(assets).isSymbolicLink()); fs.unlinkSync(assets); }
    fs.rmSync(actual, { recursive: true, maxRetries: 3, retryDelay: 200 });
  }
}

run().then(() => process.exit(0)).catch(error => { console.error(error.stack ?? error.message); process.exit(1); });
