const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const { password } = require('./campus-fixture.cjs');

const origin = process.env.CAMPUS_TEST_ORIGIN || 'http://127.0.0.1:3005';
const plazaPath = '/student/campus/plaza';
const out = process.env.CAMPUS_EVIDENCE_DIR || path.resolve(__dirname, '../../docs/campus-evidence');
const playerSelector = '[data-plaza-player]';
const stageSelector = '[data-plaza-stage]';
const worldSelector = '[data-plaza-world]';
const desktopSize = { width: 1440, height: 900 };
const mobileSize = { width: 390, height: 844 };
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

async function signIn(browser, name, email, mobile, report, base = origin) {
  const context = await browser.newContext({
    viewport: mobile ? mobileSize : desktopSize, isMobile: mobile, hasTouch: mobile,
    deviceScaleFactor: 1, locale: 'ko-KR', reducedMotion: 'reduce',
  });
  // Keep font fallback and measurements reproducible on a disconnected local server.
  await context.route('https://fonts.googleapis.com/**', route => route.fulfill({ contentType: 'text/css', body: '' }));
  const page = await context.newPage();
  page.setDefaultTimeout(25000);
  page.setDefaultNavigationTimeout(90000);
  page.on('pageerror', error => report.browserErrors.push({ name, path: new URL(page.url()).pathname, error: error.message }));
  page.on('response', res => {
    if (new URL(res.url()).origin === base && res.status() >= 400) {
      const entry = { name, path: new URL(res.url()).pathname, http: res.status(), method: res.request().method(), page: new URL(page.url()).pathname };
      if (entry.path === '/api/campus/plaza' && entry.method === 'POST') {
        try { entry.action = res.request().postDataJSON()?.kind; } catch { /* Empty response without a JSON body. */ }
      }
      report.browserErrors.push(entry);
    }
  });
  if (!mobile) {
    await page.goto(base + plazaPath, { waitUntil: 'load' });
    assert.equal(new URL(page.url()).pathname, '/login', 'A guest should start with student sign-in');
    assert.equal(new URL(page.url()).searchParams.get('next'), plazaPath);
    await page.locator('form input[type=email]:enabled').waitFor();
  }
  await page.goto(base + '/login?role=student&next=%2Fstudent%2Fdashboard', { waitUntil: 'domcontentloaded' });
  const language = page.getByRole('combobox', { name: /Language|언어/ });
  await language.selectOption('ko');
  await page.locator('form input[type=email]:enabled').fill(email);
  await page.locator('form input[type=password]').fill(password);
  await page.locator('form button[type=submit]').click();
  await page.waitForURL('**/student/dashboard');
  await page.getByRole('heading', { name: new RegExp(name) }).waitFor();
  return page;
}

async function enter(page) {
  await page.locator('main a[href="' + plazaPath + '"]').first().click();
  await page.waitForURL('**' + plazaPath);
  await ready(page);
}

async function ready(page) {
  await page.locator(playerSelector).waitFor({ state: 'attached' });
  await page.waitForFunction(() => {
    const world = document.querySelector('[data-plaza-world]');
    return world?.offsetWidth > 0 && world.style.transform && world.querySelector('[data-plaza-player][data-motion]')
      && [...world.querySelectorAll('img')].every(img => img.complete && img.naturalWidth);
  });
  await page.evaluate(() => document.fonts.ready);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Viewport overflow');
}

async function position(page) {
  const point = await page.locator(playerSelector).evaluate(el => ({ x: Number(el.dataset.x), y: Number(el.dataset.y) }));
  assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y), 'A finite world position is required');
  return point;
}

// Observe screen-space input and world-space output independently. No engine state setter is used.
async function project(page, point) {
  return page.locator(worldSelector).evaluate((el, point) => {
    const box = el.getBoundingClientRect();
    const viewport = document.querySelector('[data-plaza-stage]').getBoundingClientRect();
    const x = box.left + point.x * box.width / el.offsetWidth;
    const y = box.top + point.y * box.height / el.offsetHeight;
    const hit = document.elementFromPoint(x, y);
    const inside = x > viewport.left + 2 && x < viewport.right - 2 && y > viewport.top + 2 && y < viewport.bottom - 2;
    return { x, y, inside: Boolean(inside && hit?.closest('[data-plaza-stage]')), hit: hit?.tagName };
  }, point);
}

async function capture(page, name, report) {
  const png = await page.screenshot({ animations: 'disabled', type: 'png' });
  const file = name + '.webp';
  await sharp(png).webp({ quality: 91 }).toFile(path.join(out, file));
  report.captures.push(file);
}

async function settleCamera(page) {
  await page.bringToFront();
  await page.locator(worldSelector).evaluate(el => new Promise((resolve, reject) => {
    let prev = el.getBoundingClientRect(), still = 0;
    const timeout = setTimeout(() => reject(new Error('Camera did not settle')), 3000);
    function sample() {
      const rect = el.getBoundingClientRect();
      still = Math.abs(rect.x - prev.x) + Math.abs(rect.y - prev.y) < .08 ? still + 1 : 0;
      prev = rect;
      if (still >= 3) { clearTimeout(timeout); resolve(); }
      else requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  }));
}

async function traceInput(page, sendInput) {
  const observer = await page.locator(playerSelector).evaluateHandle(el => {
    const samples = [];
    function read() {
      const p = { x: Number(el.dataset.x), y: Number(el.dataset.y) };
      const prev = samples[samples.length - 1];
      if (!prev || p.x !== prev.x || p.y !== prev.y) samples.push(p);
    }
    read();
    const watcher = new MutationObserver(read);
    watcher.observe(el, { attributes: true, attributeFilter: ['data-x', 'data-y'] });
    return { samples, watcher };
  });
  try {
    await sendInput();
    await page.waitForFunction(trace => trace.samples.length > 1, observer, { timeout: 3000 });
    await page.waitForFunction(() => document.querySelector('[data-plaza-player]').dataset.motion === 'idle', undefined, { timeout: 18000 });
    return await observer.evaluate(trace => trace.samples);
  } finally {
    await observer.evaluate(trace => trace.watcher.disconnect());
    await observer.dispose();
  }
}

async function walk(page, point, touch = false, tolerance = 3) {
  await settleCamera(page);
  const screen = await project(page, point);
  assert.ok(screen.inside, 'Ground point is outside the visible map at ' + JSON.stringify({ point, screen }));
  const samples = await traceInput(page, () => touch
    ? page.touchscreen.tap(screen.x, screen.y)
    : page.mouse.click(screen.x, screen.y));
  const end = samples.at(-1);
  assert.ok(distance(end, point) <= tolerance, 'Expected ' + JSON.stringify(point) + ', reached ' + JSON.stringify(end));
  return samples;
}

async function walkWithCamera(page, target, touch, tolerance = 3) {
  // A phone crops the far side. Pan using trusted pointer events before tapping the visible sill.
  await settleCamera(page);
  const stage = await page.locator(stageSelector).boundingBox();
  const x = stage.x + stage.width / 2, y = stage.y + stage.height / 2;
  for (let steps = 0; steps < 10; steps++) {
    const targetScreen = await project(page, target);
    if (targetScreen.inside) return walk(page, target, touch, tolerance);
    const dx = Math.max(-stage.width * .37, Math.min(stage.width * .37, x - targetScreen.x));
    const dy = Math.max(-stage.height * .36, Math.min(stage.height * .36, y - targetScreen.y));
    if (touch) {
      const input = await page.context().newCDPSession(page);
      try {
        await input.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        for (let i = 1; i <= 4; i++) {
          await input.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * i / 4, y: y + dy * i / 4 }] });
        }
        await input.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } finally { await input.detach(); }
    } else {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y + dy, { steps: 4 });
      await page.mouse.up();
    }
  }
  throw new Error('The map could not be panned to ' + JSON.stringify(target));
}

module.exports = {
  origin, plazaPath, out, playerSelector, stageSelector, worldSelector, desktopSize, mobileSize, distance,
  signIn, enter, ready, position, project, capture, settleCamera, traceInput, walk, walkWithCamera,
};
