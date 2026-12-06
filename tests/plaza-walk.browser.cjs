// Start npm run dev:campus-local before this test. It drives the actual login and game UI.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { chromium } = require('playwright');
const sharp = require('sharp');
const {
  origin, plazaPath, out, playerSelector, stageSelector, worldSelector, desktopSize, distance,
  signIn, enter, ready, position, project, capture: captureFrame, settleCamera, traceInput, walk, walkWithCamera,
} = require('./helpers/plaza-browser.cjs');

const layoutOnly = process.argv.includes('--layout');
const round = value => Math.round(value * 10) / 10;
const report = { origin, measurements: {}, captures: [], browserErrors: [] };
const capture = (page, name) => captureFrame(page, name, report);

// Ground landmarks chosen on the 1536 × 1024 art plate, independent of the path finder.
const geometry = {
  spawn: { x: 842, y: 826 }, fountain: { x: 667, y: 665, rx: 107, ry: 52 },
  fountainSolid: { x: 666, y: 666, rx: 120, ry: 61 },
  across: { x: 591, y: 525 }, keyboardStart: { x: 666, y: 771 },
  tree: { front: { x: 311, y: 655 }, back: { x: 310, y: 544 }, trunk: { x: 310, y: 611, rx: 25, ry: 14 } },
  cafeTree: { x: 996, y: 748, rx: 24, ry: 14 },
  doors: { cafe: { x: 1239, y: 651 }, classroom: { x: 709, y: 452 } },
  approach: {
    cafe: [{ x: 934, y: 759 }, { x: 994, y: 706 }, { x: 1107, y: 691 }, { x: 1176, y: 684 }],
    classroom: [{ x: 827, y: 735 }, { x: 816, y: 601 }, { x: 715, y: 530 }],
  },
};

async function nearby(page, id) {
  if (id) {
    const label = id === 'cafe' ? /학생 카페|Student Caf[eé]/i : /한국어 교실|Korean Classroom/i;
    const node = page.locator('[data-nearby]').filter({ hasText: label });
    await node.waitFor();
    return (await node.innerText()).trim();
  }
  assert.equal(await page.locator('[data-nearby]:visible').count(), 0, 'The arrival notice should close on the open lawn');
}

function fountainStats(samples, fountain) {
  let minRadius = Infinity;
  let travelled = 0;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1], b = samples[i];
    const steps = Math.max(1, Math.ceil(distance(a, b) / 2));
    travelled += distance(a, b);
    for (let step = 0; step <= steps; step++) {
      const t = step / steps;
      const x = a.x + (b.x - a.x) * t - fountain.x;
      const y = a.y + (b.y - a.y) * t - fountain.y;
      minRadius = Math.min(minRadius, Math.hypot(x / fountain.rx, y / fountain.ry));
    }
  }
  return { minNormalizedRadius: +minRadius.toFixed(3), travelled: round(travelled), direct: round(distance(samples[0], samples.at(-1))), samples: samples.length };
}

async function pixelsOfPlayer(page) {
  const point = await position(page);
  const foot = await project(page, point);
  const stage = await page.locator(stageSelector).boundingBox();
  const left = Math.ceil(Math.max(stage.x, foot.x - 106));
  const top = Math.ceil(Math.max(stage.y, foot.y - 211));
  const clip = {
    x: left, y: top, width: Math.floor(Math.min(stage.x + stage.width, foot.x + 106)) - left,
    height: Math.floor(Math.min(stage.y + stage.height, foot.y + 13)) - top,
  };
  // Compare the rendered frame with the same frame minus its student. This measures actual
  // canopy alpha/occlusion even if the nameplate and character share a stacking context.
  const frame = await page.screenshot({ clip, animations: 'disabled' });
  const empty = await page.screenshot({ clip, animations: 'disabled', style: '[data-plaza-player], [data-plaza-player] * { visibility: hidden !important; }' });
  const [color, background] = await Promise.all([frame, empty].map(buffer => sharp(buffer).removeAlpha().raw().toBuffer()));
  let visible = 0;
  for (let i = 0; i < color.length; i += 3) {
    const delta = [0, 1, 2].some(c => Math.abs(color[i + c] - background[i + c]) > 24);
    if (delta) visible++;
  }
  return visible;
}

async function holdKey(page, key, milliseconds) {
  await page.locator(stageSelector).focus();
  return traceInput(page, async () => {
    await page.keyboard.down(key);
    try { await page.waitForTimeout(milliseconds); }
    finally { await page.keyboard.up(key); }
  });
}

async function verifyFountain(page, geometry, touch) {
  await nearby(page);
  const samples = await walk(page, geometry.across, touch);
  const result = fountainStats(samples, geometry.fountain);
  const solid = fountainStats(samples, geometry.fountainSolid);
  assert.ok(result.samples >= 4, 'The route must contain intermediate foot positions');
  assert.ok(result.minNormalizedRadius >= .99, 'The feet crossed the fountain footprint');
  assert.ok(solid.minNormalizedRadius >= .997, 'The feet crossed the configured obstacle');
  assert.ok(result.travelled > result.direct + 12, 'The route must visibly detour around the basin');
  await walkWithCamera(page, geometry.spawn, touch);
  await nearby(page);
  const stride = Math.ceil(samples.length / 10);
  return {
    ...result, solidClearance: solid.minNormalizedRadius, input: touch ? 'one touchscreen tap' : 'one mouse click',
    goal: geometry.across, end: samples.at(-1),
    checkpoints: [...samples.filter((_, i) => i % stride === 0), samples.at(-1)].map(({ x, y }) => [round(x), round(y)]),
  };
}

async function doors(page, geometry, touch) {
  const result = {};
  for (const id of ['cafe', 'classroom']) {
    const approach = touch ? geometry.approach[id] : [];
    const route = [];
    for (const waypoint of approach) {
      route.push(...await walkWithCamera(page, waypoint, touch));
      if (id === 'cafe' && waypoint.y === 706) await capture(page, 'mobile-cafe-cherry');
    }
    await nearby(page);
    const samples = await walkWithCamera(page, geometry.doors[id], touch, 24);
    const end = samples.at(-1);
    result[id] = { end, label: await nearby(page, id) };
    if (id === 'cafe') {
      route.push(...samples);
      const tree = geometry.cafeTree;
      result[id].treeClearance = fountainStats(route, tree).minNormalizedRadius;
      result[id].passedUnderBranches = route.some(p => p.y < tree.y && p.y > tree.y - 110 && Math.abs(p.x - tree.x) < 85);
      assert.ok(result[id].treeClearance >= .997 && result[id].passedUnderBranches, 'The cafe path must pass under the branches and around the trunk');
      await capture(page, touch ? 'mobile-cafe' : 'desktop-cafe');
    }
    for (const waypoint of [...approach].reverse()) await walkWithCamera(page, waypoint, touch);
    await walkWithCamera(page, geometry.spawn, touch);
    await nearby(page);
  }
  await checkVisits(page, touch, 2);
  return result;
}

async function checkVisits(page, touch, expected) {
  const maps = page.locator('[data-campus-maps]:visible');
  const dock = page.locator('[data-dock="left"]');
  const chat = dock.locator('[data-chat-input]');
  assert.equal(await maps.count(), 0, 'The map list starts closed');
  if (touch) {
    await page.locator('[data-open-maps]').tap();
  } else {
    await chat.waitFor();
    assert.equal(await dock.locator('[data-open-chat]').getAttribute('aria-pressed'), 'true');
    await dock.locator('[data-open-maps]').click();
    await chat.waitFor({ state: 'hidden' });
  }
  await maps.waitFor();
  const destinations = await maps.locator('[data-walk-to]').count();
  await maps.getByText(new RegExp('^' + expected + '\\s*/\\s*' + destinations + '$')).waitFor();
  if (touch) {
    await page.getByRole('dialog').getByRole('button', { name: /닫기|close/i }).tap();
  } else {
    assert.equal(await dock.locator('[data-open-maps]').getAttribute('aria-pressed'), 'true');
    await dock.locator('[data-open-chat]').click();
    await chat.waitFor();
  }
  await maps.waitFor({ state: 'hidden' });
}

async function inspectTree(page, tree) {
  const result = {};
  for (const side of ['front', 'back']) {
    await walk(page, tree[side]);
    result[side] = { point: await position(page), visiblePixels: await pixelsOfPlayer(page) };
    await capture(page, 'cherry-' + side);
    if (side === 'front') {
      const movement = await holdKey(page, 'ArrowUp', 1000);
      result.trunk = fountainStats(movement, tree.trunk);
      assert.ok(result.trunk.minNormalizedRadius >= .99 && movement.at(-1).y > tree.trunk.y, 'The trunk must block a forward walk');
    }
  }
  assert.ok(result.front.visiblePixels > 400, 'A visible student should occupy hundreds of pixels');
  assert.ok(result.back.visiblePixels < result.front.visiblePixels * .7, 'The canopy should mask the student behind the tree');
  return result;
}

async function resizedDoor(page, geometry, touch, size) {
  // Resize while the student is already near the cafe, so the second click targets the same sill.
  for (const waypoint of geometry.approach.cafe) await walkWithCamera(page, waypoint, touch);
  await page.setViewportSize(size);
  await ready(page);
  await walkWithCamera(page, geometry.doors.cafe, touch, 24);
  return { size, end: await position(page), label: await nearby(page, 'cafe') };
}

async function fitting(page) {
  await page.goto(origin + plazaPath + '?fitting=1', { waitUntil: 'domcontentloaded' });
  await ready(page);
  const sample = page.locator('[data-plaza-sample]');
  await sample.locator('[data-avatar-sprite]').waitFor();
  assert.equal(await page.locator(playerSelector).count(), 1, 'The fixture must have only one controllable student');
  const text = (await sample.innerText()).trim();
  assert.ok(text.includes('검수용'), 'The fitting student must be identified as a test figure');
  await page.locator('[data-connection="online"][data-roster-count="1"]').waitFor({ state: 'attached' });
  assert.equal(await page.locator('[data-plaza-peer]').count(), 0, 'A fitting sample must not create a second roster member');
  const sampleBubble = await sample.getByText('같이 카페에 갈까요?', { exact: true }).boundingBox();
  const ownBubble = await page.locator(playerSelector).getByText('안녕하세요!', { exact: true }).boundingBox();
  const viewport = await page.locator(stageSelector).boundingBox();
  assert.ok(sampleBubble && ownBubble && viewport, 'Both students must have visible sample bubbles');
  assert.ok(sampleBubble.x + sampleBubble.width <= ownBubble.x + 1, 'The two speech bubbles overlap');
  for (const node of [sampleBubble, ownBubble]) {
    assert.ok(node.x >= viewport.x && node.y >= viewport.y && node.x + node.width <= viewport.x + viewport.width,
      'The two-student greeting must fit in the play area');
  }
  await capture(page, 'two-student-fitting');
  return { sample: text, players: await page.locator(playerSelector).count(), bubbleGapPx: round(ownBubble.x - sampleBubble.x - sampleBubble.width) };
}

async function wardrobeAndWave(desktop) {
  const before = await position(desktop);
  await desktop.getByRole('button', { name: '아바타 꾸미기', exact: true }).click();
  const dialog = desktop.getByRole('dialog', { name: '내 아바타' });
  await dialog.locator('[data-avatar-part="top"] [data-avatar-value="jacket"]').click();
  await desktop.keyboard.down('ArrowLeft');
  try { await desktop.waitForTimeout(220); } finally { await desktop.keyboard.up('ArrowLeft'); }
  assert.ok(distance(before, await position(desktop)) < 1, 'Dialog keyboard input moved the student');
  const preview = dialog.locator('[data-avatar-preview] [data-composite="ready"][data-avatar-top="jacket"]');
  await preview.locator('canvas').waitFor({ state: 'visible' });
  const outfit = await preview.getAttribute('data-avatar-top');
  await capture(desktop, 'jacket-preview');
  await desktop.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  await desktop.getByRole('button', { name: '손 흔들기' }).click();
  const wave = desktop.locator('[data-plaza-player][data-motion="wave"]');
  await wave.getByText('안녕하세요!', { exact: true }).waitFor();
  await desktop.locator('[data-plaza-player][data-motion="idle"]').waitFor({ state: 'attached', timeout: 4000 });
  await desktop.locator(playerSelector).getByText('안녕하세요!', { exact: true }).waitFor({ state: 'hidden', timeout: 5000 });
  return { localPreviewSprite: outfit, temporaryGreeting: '안녕하세요!' };
}

async function leave(page) {
  await page.locator('a[href="/student/dashboard"]:visible').first().click();
  await page.waitForURL('**/student/dashboard');
  await page.locator('main h1').waitFor();
  assert.equal(await page.locator(stageSelector).count(), 0);
}

async function viewMetrics(page) {
  await settleCamera(page);
  return page.locator(worldSelector).evaluate(el => {
    const stage = document.querySelector('[data-plaza-stage]').getBoundingClientRect();
    const player = document.querySelector('[data-plaza-player]');
    const world = el.getBoundingClientRect();
    return {
      viewport: [innerWidth, innerHeight], stage: [Math.round(stage.width), Math.round(stage.height)],
      world: [el.offsetWidth, el.offsetHeight], displayWidth: Math.round(world.width),
      scale: +(world.width / el.offsetWidth).toFixed(3), student: player.innerText.trim(),
      visibleWorldWidth: Math.round(stage.width * el.offsetWidth / world.width),
    };
  });
}

async function siteSurfaces(page) {
  const surfaces = [
    ['/student', 'student'], ['/student/home', 'home'], ['/student/search'], ['/faq'], ['/teacher'], ['/student/dashboard'],
  ];
  const thumbnails = [];
  const routes = [];
  for (const [route, returnKey] of surfaces) {
    await page.goto(origin + route, { waitUntil: 'domcontentloaded' });
    await page.locator('main h1:visible').first().waitFor();
    if (route === '/student') await page.locator('main a[href="/student/dashboard"]').first().waitFor();
    if (route === '/student/home' || route === '/student/search') await page.getByText('캠퍼스 테스트 수업', { exact: true }).first().waitFor();
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].filter(img => {
        const box = img.getBoundingClientRect();
        return box.width > 0 && box.top < innerHeight && box.bottom > 0;
      }).map(img => img.decode().catch(() => {})));
    });
    const heading = (await page.locator('main h1:visible').first().innerText()).trim();
    const { primary, pageBackground, width } = await page.evaluate(() => {
      const root = getComputedStyle(document.documentElement);
      return { primary: root.getPropertyValue('--color-primary').trim(), pageBackground: getComputedStyle(document.body).backgroundColor, width: document.documentElement.scrollWidth };
    });
    assert.ok(width <= desktopSize.width + 1, route + ' overflows horizontally');
    routes.push({ route, heading, primary, pageBackground });
    const buffer = await page.screenshot({ animations: 'disabled' });
    thumbnails.push(await sharp(buffer).resize(600, 375).toBuffer());
    if (returnKey) {
      await page.locator('a[href="' + plazaPath + '?from=' + returnKey + '"]').first().click();
      await ready(page);
      await page.getByRole('link', { name: '학생 홈 · Return to student home' }).click();
      await page.waitForURL(url => url.pathname === route);
    }
  }
  const file = 'school-surfaces.webp';
  await sharp({ create: { width: 1200, height: Math.ceil(thumbnails.length / 2) * 375, channels: 3, background: '#f2f0e3' } })
    .composite(thumbnails.map((input, i) => ({ input, left: i % 2 * 600, top: Math.floor(i / 2) * 375 })))
    .webp({ quality: 88 }).toFile(path.join(out, file));
  report.captures.push(file);
  return routes;
}

async function firstFrame(page, name) {
  const earlyGameArt = await page.evaluate(() => performance.getEntriesByType('resource')
    .map(entry => decodeURIComponent(entry.name)).filter(url => url.includes('/campus/plaza/')));
  assert.deepEqual(earlyGameArt, [], 'Playable assets should load on campus entry');
  if (name === 'desktop') await capture(page, 'student-dashboard');
  await enter(page);
  await page.locator('[data-connection="online"][data-roster-count="1"]').waitFor({ state: 'attached' });
  await checkVisits(page, name === 'mobile', 0);
  await nearby(page);
  assert.equal(await page.locator('[data-plaza-sample]').count(), 0, 'Sample only appears in the fitting preview');
  report.measurements[name] = await viewMetrics(page);
  assert.ok(report.measurements[name].student.includes(name === 'desktop' ? 'Hana' : 'Ken'), 'Student display name must match the signed-in session');
  await capture(page, name + '-plaza');
}

async function verifyDesktop(desktop, geometry) {
  const { measurements } = report;
  const start = await position(desktop);
  assert.ok(distance(start, geometry.spawn) <= 2, 'A solo student must start at the default spawn');
  measurements.spawn = start;
  measurements.desktopFountain = await verifyFountain(desktop, geometry, false);
  await walk(desktop, geometry.keyboardStart);
  const up = await holdKey(desktop, 'ArrowUp', 1600);
  const collision = fountainStats(up, geometry.fountain);
  assert.ok(collision.minNormalizedRadius >= .99, 'Arrow key crossed the fountain rim');
  assert.ok(up.at(-1).y > geometry.fountain.y, 'Forward keyboard movement should stop in front of the basin');
  const right = await holdKey(desktop, 'd', 260);
  assert.ok(right.at(-1).x > right[0].x + 12, 'WASD must also move the student');
  measurements.keyboard = { fountainClearance: collision.minNormalizedRadius, arrowEnd: up.at(-1), wasdTravel: round(distance(right[0], right.at(-1))) };
  await walk(desktop, geometry.spawn);
  measurements.desktopDoors = await doors(desktop, geometry, false);
  measurements.cherry = await inspectTree(desktop, geometry.tree);
  await walk(desktop, geometry.spawn);
  measurements.appearanceAndWave = await wardrobeAndWave(desktop);
}

async function verifyMobile(mobile, geometry) {
  const { measurements } = report;
  assert.ok(distance(await position(mobile), measurements.spawn) <= 2, 'A solo mobile student must start at the same world point');
  measurements.mobileFountain = await verifyFountain(mobile, geometry, true);
  measurements.mobileDoors = await doors(mobile, geometry, true);
  for (const id of ['cafe', 'classroom']) {
    assert.ok(distance(measurements.desktopDoors[id].end, measurements.mobileDoors[id].end) < 3, 'Mobile and desktop disagree at the ' + id + ' sill');
  }
}

async function main() {
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(origin).hostname), 'The test accounts are for the loopback development server');
  fs.mkdirSync(out, { recursive: true });
  const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser = await chromium.launch({ executablePath: fs.existsSync(chrome) ? chrome : undefined });
  try {
    report.browser = 'Chrome ' + browser.version();
    report.playwright = require('playwright/package.json').version;
    report.artSha256 = createHash('sha256').update(fs.readFileSync(path.join(__dirname, '../public/campus/plaza/courtyard.webp'))).digest('hex');
    const desktop = await signIn(browser, 'Hana', 'hana@campus.invalid', false, report);
    const mobile = await signIn(browser, 'Ken', 'ken@campus.invalid', true, report);
    // Measure the same solo encounter twice. A second live student has a separate join point.
    const { measurements } = report;
    await firstFrame(desktop, 'desktop');
    if (!layoutOnly) await verifyDesktop(desktop, geometry);
    measurements.resize = [await resizedDoor(desktop, geometry, false, { width: 974, height: 738 })];
    await desktop.setViewportSize(desktopSize);
    measurements.fitting = await fitting(desktop);
    await leave(desktop);
    measurements.schoolSurfaces = await siteSurfaces(desktop);
    await firstFrame(mobile, 'mobile');
    if (!layoutOnly) await verifyMobile(mobile, geometry);
    measurements.resize.push(await resizedDoor(mobile, geometry, true, { width: 430, height: 812 }));
    const baseline = measurements.desktopDoors?.cafe.end || measurements.resize[0].end;
    for (const resized of measurements.resize) assert.ok(distance(baseline, resized.end) < 3, 'The cafe target moved after resize');
    assert.ok(measurements.mobile.visibleWorldWidth < measurements.desktop.visibleWorldWidth * .72, 'The phone camera should show a closer view around the student');
    await leave(mobile);
    measurements.returnedTo = [new URL(desktop.url()).pathname, new URL(mobile.url()).pathname];
    assert.deepEqual(report.browserErrors, [], 'JavaScript or local HTTP errors');
    report.result = 'passed';
  } catch (error) {
    report.result = 'failed';
    report.failure = error.message;
    throw error;
  } finally {
    report.finishedAt = new Date().toISOString();
    const name = layoutOnly ? 'layout.json' : 'playwright.json';
    fs.writeFileSync(path.join(out, name), JSON.stringify(report, null, 2) + '\n');
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
