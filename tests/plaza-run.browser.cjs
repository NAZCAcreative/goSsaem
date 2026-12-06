// Run against npm run dev:campus-local. Exercise the shared campus controller through the guest gate.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { origin, position, project, playerSelector, stageSelector } = require('./helpers/plaza-browser.cjs');

async function checkMotion(page, expected) {
  assert.equal(await page.locator(playerSelector).getAttribute('data-motion'), expected);
}

async function waitPastQuickTap(page) {
  // Trusted input timestamps use the browser clock even when animation frames are stepped.
  await new Promise(resolve => setTimeout(resolve, 450));
  await page.clock.runFor(450);
}

async function keyboardRun(page) {
  const keyboard = page.keyboard;
  await page.locator(stageSelector).focus();
  const start = await position(page);
  await keyboard.down('ArrowRight');
  await keyboard.down('ArrowRight'); // Native key repeat while held.
  await page.clock.runFor(160);
  await checkMotion(page, 'walk');
  const walking = await position(page);
  await keyboard.up('ArrowRight');
  await keyboard.press('ArrowLeft');
  await keyboard.down('ArrowLeft');
  await page.clock.runFor(160);
  await checkMotion(page, 'run');
  const running = await position(page);
  assert.ok(walking.x - start.x > 0);
  const speedRatio = (walking.x - running.x) / (walking.x - start.x);
  assert.ok(speedRatio > 1.4, 'The runner must cover more ground in the same 160 ms: ' + speedRatio);
  await keyboard.up('ArrowLeft');
  await page.clock.runFor(96);
  await checkMotion(page, 'idle');
  assert.deepEqual(await position(page), running, 'Releasing the direction stops the run');

  await keyboard.press('ArrowDown');
  await keyboard.down('ArrowRight');
  await page.clock.runFor(64);
  await checkMotion(page, 'walk');
  await keyboard.up('ArrowRight');
  await keyboard.press('ArrowUp');
  await waitPastQuickTap(page);
  await keyboard.down('ArrowUp');
  await page.clock.runFor(48);
  await checkMotion(page, 'walk');
  await keyboard.up('ArrowUp');
}

async function pointerRun(page, touch) {
  const first = await project(page, { x: 810, y: 755 });
  assert.ok(first.inside, 'The first destination must be on the visible floor');
  const tap = (x, y) => touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
  await tap(first.x, first.y);
  await page.clock.runFor(48);
  await checkMotion(page, 'walk');
  await page.clock.runFor(1200);
  await checkMotion(page, 'idle');

  const target = { x: 945, y: 775 };
  const screen = await project(page, target);
  assert.ok(screen.inside);
  if (touch) {
    await page.touchscreen.tap(screen.x, screen.y);
    // The phone camera starts following the first tap during the gap between the two.
    await page.clock.runFor(80);
    await page.touchscreen.tap(screen.x, screen.y);
  } else {
    await page.mouse.dblclick(screen.x, screen.y);
  }
  await page.clock.runFor(64);
  await checkMotion(page, 'run');
  await page.clock.runFor(1250);
  const arrived = await position(page);
  assert.ok(Math.hypot(arrived.x - target.x, arrived.y - target.y) < 3);
  await checkMotion(page, 'idle');
  await tap(first.x, first.y);
  await page.clock.runFor(48);
  await checkMotion(page, 'walk');
  await page.clock.runFor(1600);
}

async function dragAndDoor(page) {
  const before = await position(page);
  const screen = await project(page, before);
  await page.mouse.move(screen.x, screen.y);
  await page.mouse.down();
  await page.mouse.move(screen.x + 38, screen.y + 12, { steps: 3 });
  await page.mouse.up();
  await page.clock.runFor(80);
  assert.deepEqual(await position(page), before, 'Panning the map must leave the student in place');
  const box = await page.locator('[data-entrance=gate]').boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await waitPastQuickTap(page);
  // A desktop's configured double-click period can be longer than the touch gesture window.
  await page.mouse.down({ clickCount: 2 });
  await page.mouse.up({ clickCount: 2 });
  await page.clock.runFor(64);
  await checkMotion(page, 'run');
  await page.clock.runFor(2400);
  await checkMotion(page, 'idle');
  assert.ok(await page.locator('[data-gate-card]').isVisible(), 'Running to the door still opens the gate card');
}

async function run() {
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(origin).hostname));
  const browser = await chromium.launch(process.platform === 'win32' ? { channel: 'chrome' } : {});
  try {
    for (const touch of [false, true]) {
      const page = await browser.newPage({
        viewport: touch ? { width: 390, height: 844 } : { width: 1440, height: 900 },
        hasTouch: touch, isMobile: touch, reducedMotion: 'reduce',
      });
      await page.route(url => /^https?:$/.test(url.protocol) && !['localhost', '127.0.0.1'].includes(url.hostname), route => route.abort());
      await page.clock.install();
      await page.goto(origin + '/student');
      await page.locator(playerSelector + '[data-motion=idle]').waitFor({ state: 'attached' });
      // Reproducible frame lengths without manufacturing inputs or changing the avatar's position.
      await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 500));
      if (!touch) await keyboardRun(page);
      await pointerRun(page, touch);
      if (!touch) await dragAndDoor(page);
      await page.close();
    }
  } finally {
    await browser.close();
  }
  console.log('PASS: keyboard, mouse and touch running, stopping, panning and door entry');
}

run().catch(error => { console.error(error); process.exitCode = 1; });
