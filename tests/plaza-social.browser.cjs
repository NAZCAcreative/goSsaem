// Two private Chrome profiles talk to the same loopback campus through the application's real UI.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { chromium } = require('playwright');
const sharp = require('sharp');
const { plazaStudents } = require('./helpers/campus-fixture.cjs');
const {
  origin, plazaPath, out, distance, signIn, enter, ready, walkWithCamera, capture,
} = require('./helpers/plaza-browser.cjs');

const { own, peer, input, until, connection, countStudents, wardrobe, option, selections, choose, save,
  openChat, closeChat, currentIds, newMessage, oneRow, send, leave } = require('./helpers/plaza-social.cjs');

const [hana, ken] = plazaStudents;
const report = { origin, captures: [], browserErrors: [], checks: {} };
const baseLook = { model: 'hana', skin: 'peach', face: 'bright', hair: 'signature', hairColor: 'original', top: 'spring', bottom: 'skirt', shoes: 'loafers', hat: 'beret', accessory: 'none' };
const choices = { model: 'bomi', skin: 'umber', face: 'merry', hair: 'tied', hairColor: 'auburn', top: 'jacket', bottom: 'shorts', shoes: 'sneakers', hat: 'bunny', accessory: 'glasses' };
const faceAndBody = {
  model: [24, 25, 128, 187], skin: [53, 53, 102, 94], hair: [25, 5, 126, 61], hairColor: [32, 34, 119, 75],
  face: [48, 53, 113, 103], hat: [28, 0, 131, 62],
  top: [45, 104, 117, 155], bottom: [53, 145, 113, 177], shoes: [54, 178, 111, 198], accessory: [48, 53, 114, 100],
};
const committedLook = { ...baseLook, model: 'miso', skin: 'honey', face: 'merry', hat: 'bear', hairColor: 'chestnut', top: 'jacket', bottom: 'shorts', shoes: 'sneakers', accessory: 'glasses' };
const greeting = '같이 카페에 갈까요?';
const reply = '좋아요, 같이 가요!';
const offlineGreeting = '카페 앞에서 만나요!';

async function verifyBirdFlight(page) {
  const bird = page.locator('button[data-campus-animal="cham"]');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => document.querySelectorAll('[data-bird-flock="cham"]').length >= 2);
  const colors = await page.locator('button[data-bird-flock="cham"]').evaluateAll(buttons =>
    buttons.map(button => getComputedStyle(button.firstElementChild).backgroundImage));
  assert.equal(new Set(colors).size, colors.length, 'Each bird in the flock has visibly different plumage');
  const start = await bird.evaluate(el => [el.offsetLeft, el.offsetTop]);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.waitForFunction(() => {
    const bird = document.querySelector('button[data-campus-animal="cham"]');
    const shadow = document.querySelector('[data-animal-shadow="cham"]');
    const flock = document.querySelectorAll('button[data-bird-flock="cham"][data-bird-phase="together"][data-airborne]');
    if (bird?.dataset.state !== 'flying' || !shadow || flock.length < 2) return false;
    if (new Set(Array.from(flock, el => getComputedStyle(el.firstElementChild).backgroundImage)).size !== flock.length) return false;
    const midair = bird.getBoundingClientRect(), ground = shadow.getBoundingClientRect();
    return ground.top - midair.bottom > 18 && Math.abs((ground.left + ground.right - midair.left - midair.right) / 2) < 4;
  }, null, { timeout: 35000 });
  await page.locator('button[data-bird-flock="cham"][data-bird-phase="solo"]').first().waitFor({ state: 'attached' });
  await page.waitForFunction(([x, y]) => {
    const bird = document.querySelector('button[data-campus-animal="cham"]');
    const shadow = document.querySelector('[data-animal-shadow="cham"]');
    return bird?.dataset.state === 'idle' && Math.hypot(bird.offsetLeft - x, bird.offsetTop - y) > 20
      && Math.abs(shadow.getBoundingClientRect().bottom - bird.getBoundingClientRect().bottom) < 12;
  }, start, { timeout: 16000 });
}

async function greetCampusAnimals(page) {
  const player = own(page);
  const position = () => player.evaluate(el => [el.dataset.x, el.dataset.y, el.dataset.motion]);
  const before = await position();
  for (const [id, key] of [['maru', null], ['cham', 'Enter']]) {
    const animal = page.locator('button[data-campus-animal="' + id + '"]');
    if (key) await animal.press(key);
    else await animal.click();
    const reply = page.locator('[data-animal-reply-for="' + id + '"]');
    await reply.locator('[data-animal-response]').waitFor();
    assert.equal(await animal.getAttribute('data-state'), 'reacting');
    assert.ok((await reply.innerText()).trim());
    assert.ok(await reply.evaluate(el => {
      const actor = el.closest('[data-plaza-world]').querySelector('[data-plaza-player]');
      return Number(getComputedStyle(el).zIndex) > Number(getComputedStyle(actor).zIndex)
        && getComputedStyle(el).pointerEvents === 'none';
    }), 'The reaction stays above student name tags and lets map clicks through');
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.deepEqual(await position(), before, 'Greeting an animal keeps the student in place');
    if (id === 'maru') {
      await page.locator('[data-animal-play="maru"]').click();
      await page.locator('[data-animal-prop="maru"]').waitFor();
      await page.locator('[data-campus-animal="maru"][data-state="returning"]').waitFor();
      await page.locator('[data-campus-animal="maru"][data-state="offering"]').waitFor();
      assert.deepEqual(await position(), before, 'The dog brings the ball back without moving the student');
    }
  }
}

async function playWithCafeCat(page) {
  const cafe = await page.context().newPage();
  try {
    await cafe.goto(new URL('/student/campus/room/cafe', page.url()).href);
    await cafe.locator('[data-plaza-world][data-map-ready]').waitFor();
    const cat = cafe.locator('[data-campus-animal="latte"]');
    const sprite = () => cat.evaluate(el => getComputedStyle(el.firstElementChild).backgroundImage);
    const resting = await sprite();
    await cat.press('Enter');
    await cafe.locator('[data-animal-play="latte"]').press('Enter');
    const feather = cafe.locator('button[data-animal-toy="latte"]');
    await feather.press('Space');
    await cafe.locator('[data-campus-animal="latte"][data-state="swatting"]').waitFor();
    await cafe.locator('[data-campus-animal="latte"][data-state="stalking"]').waitFor();
    assert.ok(await feather.evaluate(el => el === document.activeElement));
    await cafe.keyboard.press('Enter');
    await cafe.locator('[data-campus-animal="latte"][data-state="caught"]').waitFor();
    assert.equal(await sprite(), resting.replace('/atlas.webp', '/play.webp'), 'The cat keeps its coat while playing');
  } finally {
    await cafe.close();
  }
}

async function walkTogether(desktop, mobile) {
  // Ken waits beyond the fountain. Hana clicks a meeting point nearby.
  await walkWithCamera(mobile, { x: 588, y: 516 }, true);
  const watcher = await peer(mobile, hana).evaluateHandle(el => {
    let raf;
    const points = [];
    function sample() {
      const matrix = new DOMMatrixReadOnly(getComputedStyle(el).transform);
      const previous = points.at(-1);
      if (!previous || Math.hypot(matrix.m41 - previous.x, matrix.m42 - previous.y) > .25) {
        points.push({ x: matrix.m41, y: matrix.m42, facing: el.dataset.facing, motion: el.dataset.motion });
      }
      raf = requestAnimationFrame(sample);
    }
    sample();
    return { points, stop: () => cancelAnimationFrame(raf) };
  });
  const target = { x: 649, y: 520 };
  try {
    const local = await walkWithCamera(desktop, target, false);
    await until(async () => peer(mobile, hana).evaluate((el, target) => {
      const matrix = new DOMMatrixReadOnly(getComputedStyle(el).transform);
      return Math.hypot(matrix.m41 - target.x, matrix.m42 - target.y) < 3;
    }, target), 'Hana arriving on Ken’s screen');
    const samples = await watcher.evaluate(event => event.points);
    assert.ok(samples.length >= 6 && local.length >= 6, 'Both screens should render intermediate foot positions');
    assert.ok(samples.some(p => p.motion === 'walk'), 'Ken did not see the walk action');
    const headings = [...new Set(samples.map(p => p.facing))];
    assert.ok(headings.length >= 2, 'The remote student must turn around the fountain');
    report.checks.movement = { target, localSamples: local.length, remoteSamples: samples.length, headings, peerEnd: samples.at(-1) };
  } finally {
    await watcher.evaluate(event => event.stop());
    await watcher.dispose();
  }
  await walkWithCamera(mobile, { x: 748, y: 844 }, true);
  await walkWithCamera(desktop, { x: 842, y: 826 }, false);
}

async function restoreLook(page) {
  const existing = page.getByRole('dialog').filter({ has: page.locator('[data-avatar-preview]') });
  const dialog = await existing.isVisible() ? existing : await wardrobe(page);
  const current = await selections(dialog);
  if (Object.entries(report.originalLook).every(([part, value]) => value === current[part])) {
    await dialog.locator('[data-avatar-cancel]').click();
    return;
  }
  await choose(dialog, report.originalLook);
  await save(dialog);
}

// Read the visible sprite's RGBA, independent of the DOM value describing the selection.
async function pixels(actor) {
  const result = await actor.evaluate(root => {
    const candidates = [...root.querySelectorAll('canvas, img')];
    // The wardrobe container can itself be the renderer.
    if (root.matches('canvas, img')) candidates.unshift(root);
    const visible = candidates.filter(el => {
      const style = getComputedStyle(el);
      return el.getBoundingClientRect().width > 0 && style.visibility !== 'hidden' && style.display !== 'none' && Number(style.opacity) > .01;
    });
    if (!visible.length) return null;
    const canvas = document.createElement('canvas');
    canvas.width = 160; canvas.height = 200;
    const ctx = canvas.getContext('2d');
    for (const layer of visible) {
      if (layer instanceof HTMLImageElement && (!layer.complete || !layer.naturalWidth)) return null;
      ctx.drawImage(layer, 0, 0, canvas.width, canvas.height);
    }
    return canvas.toDataURL('image/png').split(',')[1];
  });
  if (!result) return null;
  const raw = await sharp(Buffer.from(result, 'base64')).ensureAlpha().raw().toBuffer();
  return { raw, hash: createHash('sha256').update(raw).digest('hex').slice(0, 18) };
}

async function settledPixels(actor, differentFrom) {
  let prior;
  return until(async () => {
    const frame = await pixels(actor);
    const valid = frame && (!differentFrom || frame.hash !== differentFrom) && frame.hash === prior;
    prior = frame?.hash;
    return valid && frame;
  }, differentFrom ? 'a visibly changed sprite' : 'a stable sprite');
}

function difference(a, b, region) {
  let changed = 0, inRegion = 0, x1 = 160, y1 = 200, x2 = -1, y2 = -1;
  for (let i = 0; i < a.raw.length; i += 4) {
    if (a.raw[i + 3] < 15 && b.raw[i + 3] < 15) continue;
    let max = 0;
    for (let c = 0; c < 4; c++) max = Math.max(max, Math.abs(a.raw[i + c] - b.raw[i + c]));
    if (max < 15) continue;
    const x = (i / 4) % 160, y = Math.floor(i / (4 * 160));
    if (x >= region[0] && y >= region[1] && x <= region[2] && y <= region[3]) inRegion++;
    x1 = Math.min(x1, x); x2 = Math.max(x2, x); y1 = Math.min(y1, y); y2 = Math.max(y2, y);
    changed++;
  }
  return { changedPixels: changed, inRegion, region, bounds: [x1, y1, x2, y2], hash: b.hash };
}

async function partSheet(frames) {
  const cols = 5, cellWidth = 160, cellHeight = 226;
  const layers = [];
  for (const [index, [label, frame]] of frames.entries()) {
    const left = index % cols * cellWidth, top = Math.floor(index / cols) * cellHeight;
    const sprite = await sharp(frame.raw, { raw: { width: 160, height: 200, channels: 4 } }).png().toBuffer();
    layers.push({ input: sprite, left, top });
    const caption = '<svg width="160" height="24" xmlns="http://www.w3.org/2000/svg"><text x="80" y="16" text-anchor="middle" fill="#294a37" font-family="Arial" font-size="14">' + label + '</text></svg>';
    layers.push({ input: Buffer.from(caption), left, top: top + 200 });
  }
  const name = 'social-avatar-parts.webp';
  await sharp({ create: { width: cols * cellWidth, height: Math.ceil(frames.length / cols) * cellHeight, channels: 3, background: '#f6f3e8' } })
    .composite(layers).webp({ quality: 94 }).toFile(path.join(out, name));
  report.captures.push(name);
}

async function appearance(desktop, mobile) {
  let dialog = await wardrobe(desktop);
  const previous = await selections(dialog);
  assert.deepEqual(Object.keys(previous).sort(), Object.keys(baseLook).sort(), 'Every avatar part must have a control');
  report.originalLook = previous;
  await choose(dialog, baseLook);
  if (await dialog.locator('[data-avatar-save]').isEnabled()) await save(dialog);
  else await dialog.locator('[data-avatar-cancel]').click();
  await dialog.waitFor({ state: 'hidden' });
  const localBase = await settledPixels(own(desktop));
  await until(async () => (await pixels(peer(mobile, hana)))?.hash === localBase.hash, 'the shared starting outfit');
  dialog = await wardrobe(desktop);
  const sprite = dialog.locator('[data-avatar-preview]');
  const base = await settledPixels(sprite);
  const changes = {};
  const frames = [['Default', base]];
  for (const [part, value] of Object.entries(choices)) {
    await option(dialog, part, value).click();
    const edited = await settledPixels(sprite, base.hash);
    changes[part] = difference(base, edited, faceAndBody[part]);
    frames.push([part === 'hairColor' ? 'Hair colour' : part[0].toUpperCase() + part.slice(1), edited]);
    assert.ok(changes[part].inRegion >= 32, part + ' should change visible pixels within its part of the body');
    assert.equal((await pixels(peer(mobile, hana))).hash, localBase.hash, 'Private ' + part + ' preview became public');
    await choose(dialog, part === 'model' ? baseLook : { [part]: baseLook[part] });
    await until(async () => (await pixels(sprite))?.hash === base.hash, 'restored preview after ' + part);
  }
  await choose(dialog, committedLook);
  const equippedPreview = await settledPixels(sprite, base.hash);
  frames.push(['Equipped', equippedPreview]);
  await partSheet(frames);
  const angles = { front: equippedPreview.hash };
  for (const [angle, label] of [['left', '옆'], ['back', '뒤']]) {
    await sprite.getByRole('button', { name: label, exact: true }).click();
    const before = angle === 'left' ? angles.front : angles.left;
    angles[angle] = (await settledPixels(sprite, before)).hash;
  }
  assert.equal(new Set(Object.values(angles)).size, 3, 'The wardrobe should show distinct front, side and rear views');
  await sprite.getByRole('button', { name: '앞', exact: true }).click();
  await until(async () => (await pixels(sprite))?.hash === angles.front, 'front of preview');
  await capture(desktop, 'social-wardrobe', report);
  await dialog.locator('[data-avatar-cancel]').click();
  await dialog.waitFor({ state: 'hidden' });
  assert.equal((await settledPixels(own(desktop))).hash, localBase.hash, 'Cancelling must restore the previous look');
  assert.equal((await settledPixels(peer(mobile, hana))).hash, localBase.hash, 'Ken saw a cancelled look');
  dialog = await wardrobe(desktop);
  assert.deepEqual(await selections(dialog), baseLook);
  await choose(dialog, committedLook);
  await save(dialog);
  const saved = await settledPixels(own(desktop), localBase.hash);
  await until(async () => (await pixels(peer(mobile, hana)))?.hash === saved.hash, 'equipped outfit on the other client');
  await desktop.locator('[data-roster-member="'+hana.id+'"] [data-avatar-top="jacket"][data-composite="ready"] canvas').waitFor({state:'visible'});
  report.checks.appearance = { parts: changes, angles, privatePreview: true, cancelled: true, publicOutfit: committedLook, publicSpriteHash: saved.hash };
  await capture(desktop, 'social-desktop-plaza', report);
  await capture(mobile, 'social-mobile-plaza', report);
}

async function motionFrame(page, actor) {
  const foot = await actor.evaluate(el => {
    const r = el.getBoundingClientRect();
    const stage = document.querySelector('[data-plaza-stage]').getBoundingClientRect();
    const left = Math.max(stage.left, r.left - 76), top = Math.max(stage.top, r.top - 167);
    return { x: Math.ceil(left), y: Math.ceil(top), width: Math.floor(Math.min(stage.right, r.left + 76) - left), height: Math.floor(Math.min(stage.bottom, r.top + 6) - top) };
  });
  assert.ok(foot.width > 50 && foot.height > 90, 'Peer must be visible on the other screen for motion inspection');
  return sharp(await page.screenshot({ clip: foot })).resize(144, 172, { fit: 'contain', background: '#eef0df' }).png().toBuffer();
}

async function motions(desktop, mobile) {
  const frames = [], ids = [];
  const self = own(desktop), other = peer(mobile, hana);
  await desktop.locator('[data-plaza-stage]').focus();
  await desktop.keyboard.down('ArrowUp');
  try {
    await self.and(desktop.locator('[data-facing="back"][data-motion="walk"]')).waitFor({ state: 'attached' });
  } finally { await desktop.keyboard.up('ArrowUp'); }
  await other.and(mobile.locator('[data-facing="back"][data-motion="idle"]')).waitFor({ state: 'attached' });
  for (const id of ['wave', 'bow', 'dance']) {
    const action = desktop.locator('[data-motion-action="' + id + '"]:visible').first();
    await action.click();
    await own(desktop).and(desktop.locator('[data-motion="' + id + '"]')).waitFor({ state: 'attached' });
    const active = peer(mobile, hana).and(mobile.locator('[data-motion="' + id + '"]'));
    await active.waitFor({ state: 'attached', timeout: 6000 });
    for (const actor of [self, active]) {
      assert.equal(await actor.getAttribute('data-facing'), 'back');
      await actor.locator('[data-avatar-sprite][data-motion="' + id + '"]:is([data-direction="back"],[data-angle="180"])').waitFor({ state: 'visible', timeout: 2500 });
    }
    await mobile.waitForTimeout(190);
    const frame = await motionFrame(mobile, active);
    frames.push(frame);
    ids.push({ action: id, peerFrameHash: createHash('sha256').update(frame).digest('hex').slice(0, 16) });
    await active.waitFor({ state: 'detached', timeout: 8000 });
    assert.equal(await self.getAttribute('data-facing'), 'back', 'Finishing a gesture preserves the heading');
  }
  assert.equal(new Set(ids.map(row => row.peerFrameHash)).size, 3, 'The three remote actions rendered the same pose');
  const file = 'social-motions.webp';
  await sharp({ create: { width: 432, height: 172, channels: 3, background: '#eef0df' } })
    .composite(frames.map((data, index) => ({ input: data, left: index * 144, top: 0 })))
    .webp({ quality: 92 }).toFile(path.join(out, file));
  report.captures.push(file);
  report.checks.motions = ids;
}

async function koreanComposition(page) {
  const field = input(page);
  await field.fill('좋아요, 같이 가');
  await field.focus();
  await field.evaluate(el => {
    function recordEnter(e) {
      if (e.key !== 'Enter') return;
      el.dataset.observedIme = [e.isTrusted, e.isComposing, e.keyCode].join('/');
      el.removeEventListener('keydown', recordEnter, true);
    }
    el.addEventListener('keydown', recordEnter, true);
  });
  const before = await currentIds(page);
  const client = await page.context().newCDPSession(page);
  try {
    await client.send('Input.imeSetComposition', { text: '요', selectionStart: 1, selectionEnd: 1 });
    const key = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 229, nativeVirtualKeyCode: 229 };
    await client.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...key });
    await client.send('Input.dispatchKeyEvent', { type: 'keyUp', ...key });
    assert.deepEqual(await currentIds(page), before, 'Composition Enter submitted an incomplete message');
    assert.ok((await field.inputValue()).includes('같이 가'), 'Composition Enter erased the draft');
    // Commit the composition, then send using the ordinary message action.
    await client.send('Input.insertText', { text: '요' });
    await field.press('End');
    await page.keyboard.insertText('!');
    assert.equal(await field.inputValue(), reply, 'Committed Hangul must survive intact');
    const observed = await field.getAttribute('data-observed-ime');
    assert.match(observed || '', /^true\/(true|false)\/229$/, 'The IME check must observe a trusted composition key');
    report.checks.ime = { observed, committed: await field.inputValue(), partialRows: 0 };
    await field.press('Enter');
  } finally {
    await client.detach();
  }
}

async function exchange(desktop, mobile) {
  const leftPanel = desktop.locator('[data-side-tab="left"]');
  if (await leftPanel.getAttribute('aria-pressed') === 'false') await leftPanel.click();
  const hud = desktop.locator('[data-fold-hud]');
  if (await hud.getAttribute('aria-pressed') === 'false') await hud.click();
  for (const page of [desktop, mobile]) {
    await page.locator('[data-plaza-stage]').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.insertText('첫');
    const focused = page.locator('[data-chat-input]:focus');
    assert.equal(await focused.inputValue(), '첫', 'The first character goes straight to chat on Enter');
    await focused.fill('');
  }
  const desktopSheet = desktop.locator('dialog[open]').filter({ has: desktop.locator('[data-chat-input]') });
  if (await desktopSheet.isVisible()) await desktopSheet.getByRole('button', { name: /닫기|close/i }).first().click();
  if (await hud.getAttribute('aria-pressed') === 'true') await hud.click();
  if (await leftPanel.getAttribute('aria-pressed') === 'true') await leftPanel.click();
  await desktop.locator('[data-plaza-stage]').press('Enter');
  const before = await currentIds(desktop);
  const kenBefore = await currentIds(mobile);
  await closeChat(mobile);
  await send(desktop, greeting);
  const first = await newMessage(desktop, greeting, before);
  const balloon = peer(mobile, hana).getByText(greeting, { exact: true });
  await balloon.waitFor();
  await capture(mobile, 'social-mobile-greeting', report);
  await openChat(mobile);
  assert.equal(await newMessage(mobile, greeting, kenBefore), first, 'Peers must see the same message ID');
  const atKen = await own(mobile).evaluate(el => ({ x: el.dataset.x, y: el.dataset.y }));
  await input(mobile).focus();
  await mobile.keyboard.down('ArrowLeft');
  try { await mobile.waitForTimeout(180); } finally { await mobile.keyboard.up('ArrowLeft'); }
  assert.deepEqual(await own(mobile).evaluate(el => ({ x: el.dataset.x, y: el.dataset.y })), atKen, 'Typing in chat moved the student');
  // Headless Chrome can deliver a real composition event and shrink the available content
  // viewport. It cannot paint Android's or iOS's native software keyboard.
  await mobile.setViewportSize({ width: 390, height: 558 });
  const keyboardLayout = await mobile.locator('[data-chat-submit]:visible').evaluate(el => {
    const button = el.getBoundingClientRect();
    return { viewport: visualViewport.height, sendBottom: Math.round(button.bottom), sendTop: Math.round(button.top) };
  });
  assert.ok(keyboardLayout.viewport <= 560 && keyboardLayout.sendTop >= 0 && keyboardLayout.sendBottom <= keyboardLayout.viewport + 1,
    'The composer should stay in view above a shortened mobile viewport');
  await koreanComposition(mobile);
  await mobile.setViewportSize({ width: 390, height: 844 });
  const second = await newMessage(mobile, reply, kenBefore);
  assert.equal(await newMessage(desktop, reply, before), second);
  const kenBalloon = peer(desktop, ken).getByText(reply, { exact: true });
  await kenBalloon.waitFor();
  const hanaBalloon = own(desktop).getByText(greeting, { exact: true });
  const bubbleLayout = await until(async () => {
    const [a, b] = await Promise.all([hanaBalloon.boundingBox(), kenBalloon.boundingBox()]);
    if (!a || !b) return false;
    const overlapWidth = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
    const overlapHeight = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
    return Math.min(overlapWidth, overlapHeight) <= 1 && { a, b, overlapPx2: Math.max(0, overlapWidth) * Math.max(0, overlapHeight) };
  }, 'both greeting bubbles readable next to one another', 2800);
  report.checks.simultaneousBubbles = bubbleLayout;
  await capture(desktop, 'social-desktop-chat', report);
  await capture(mobile, 'social-mobile-chat', report);
  await balloon.waitFor({ state: 'hidden', timeout: 12000 });
  await kenBalloon.waitFor({ state: 'hidden', timeout: 12000 });
  assert.notEqual(first, second);
  for (const page of [desktop, mobile]) for (const id of [first, second]) await oneRow(page, id);
  report.checks.twoWay = [{ from: 'Hana', id: first, text: greeting }, { from: 'Ken', id: second, text: reply }];
  await closeChat(mobile);
  const walked = await walkWithCamera(mobile, { x: 728, y: 838 }, true);
  assert.ok(distance(walked[0], walked.at(-1)) > 10);
  report.checks.mobile = { keyboardLayout, nativeOsKeyboard: 'unverified', sheetClosed: true, walkedAfterSending: walked.at(-1), previousMessagesStillInHistory: true };
  return [first, second];
}

async function reconnect(desktop, mobile, messageIds) {
  const before = await currentIds(desktop);
  await mobile.context().setOffline(true);
  try {
    await connection(mobile, 'reconnecting', 22000);
    await send(desktop, offlineGreeting);
    const id = await newMessage(desktop, offlineGreeting, before);
    messageIds.push(id);
  } finally {
    await mobile.context().setOffline(false);
  }
  await connection(mobile, 'online', 30000);
  await countStudents(desktop, 2);
  await countStudents(mobile, 2);
  await openChat(mobile);
  await until(() => mobile.locator('[data-chat-message="' + messageIds.at(-1) + '"]:visible').count(), 'messages missed while offline');
  for (const id of messageIds) await oneRow(mobile, id);
  report.checks.recovery = { statuses: ['online', 'reconnecting', 'online'], roster: 2, uniqueRecoveredMessages: messageIds.length };
  await closeChat(mobile);
}

async function quickGreeting(desktop, mobile) {
  const phrase = '같이 공부해요';
  const before = await currentIds(desktop);
  await openChat(mobile);
  const mobileBefore = await currentIds(mobile);
  await desktop.locator('[data-plaza-chat]').getByRole('button', { name: phrase, exact: true }).click();
  const id = await newMessage(desktop, phrase, before);
  assert.equal(await newMessage(mobile, phrase, mobileBefore), id);
  await peer(mobile, hana).getByText(phrase, { exact: true }).waitFor({ state: 'attached' });
  await closeChat(mobile);
  report.checks.quickGreeting = { phrase, sharedId: id };
  return id;
}

async function phoneFitting(page) {
  await page.locator('main a[href="'+plazaPath+'?wardrobe=1"]').tap();
  await ready(page);
  await connection(page, 'online');
  const dialog = page.getByRole('dialog', {name:'내 아바타'});
  await option(dialog,'model','bomi').tap();
  await dialog.getByRole('button',{name:'봄날의 소풍'}).tap();
  const outfit = await selections(dialog);
  assert.equal(outfit.top, 'daisy');
  assert.equal(outfit.accessory, 'satchel');
  await dialog.getByRole('button',{name:'랜덤 코디'}).tap();
  const random = await selections(dialog);
  assert.notDeepEqual(random,outfit);
  for (const part of ['model','face','skin','hair','hairColor']) assert.equal(random[part],outfit[part]);
  await dialog.getByRole('button',{name:'마지막 변경 되돌리기'}).tap();
  assert.deepEqual(await selections(dialog),outfit);
  const dial = dialog.getByRole('slider',{name:'아바타 회전'});
  const box = await dial.boundingBox(), x=box.x+box.width*.3, y=box.y+box.height*.5;
  const touch = await page.context().newCDPSession(page);
  try {
    await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    for(let i=1;i<=6;i++) await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+i*11,y}]});
    await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  } finally { await touch.detach(); }
  const angle = Number(await dial.getAttribute('aria-valuenow'));
  assert.ok(angle>=60 && angle<=105, 'Horizontal touch drag turns the character');
  try {
    await dialog.getByRole('button',{name:'앞',exact:true}).tap();
    await dial.locator('[data-composite="ready"][data-angle="0"][data-motion="idle"] canvas').waitFor({state:'visible',timeout:5500});
    await dialog.getByRole('button',{name:'앉기',exact:true}).tap();
    await dial.locator('[data-composite="ready"][data-angle="0"][data-motion="sit"] canvas').waitFor({state:'visible',timeout:5500});
  } catch (error) {
    report.checks.touchPreview = await dial.evaluate(el => ({
      angle: el.getAttribute('aria-valuenow'), sprite: {...el.querySelector('[data-avatar-sprite]').dataset},
      pressed: [...el.closest('[data-avatar-preview]').querySelectorAll('button[aria-pressed=true]')].map(button => button.textContent),
      client: el.getBoundingClientRect().toJSON(),
    }));
    await capture(page, 'mobile-turntable-failure', report);
    throw error;
  }
  await capture(page, 'social-mobile-wardrobe', report);
  await dialog.locator('[data-avatar-cancel]').tap();
}

async function login(browser, account, mobile) {
  const page = await signIn(browser, account.name, account.email, mobile, report);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  if (mobile) await phoneFitting(page);
  else await enter(page);
  await connection(page, 'online');
  return page;
}

async function main() {
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(origin).hostname));
  fs.mkdirSync(out, { recursive: true });
  const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser = await chromium.launch({ executablePath: fs.existsSync(chrome) ? chrome : undefined });
  let desktop, restored = false;
  try {
    report.browser = 'Chrome ' + browser.version();
    report.playwright = require('playwright/package.json').version;
    report.viewports = { desktop: [1440, 900], mobile: [390, 844], mobileMode: 'Chrome touch emulation; native CDP composition events' };
    desktop = await login(browser, hana, false);
    await countStudents(desktop, 1);
    await verifyBirdFlight(desktop);
    await greetCampusAnimals(desktop);
    await playWithCafeCat(desktop);
    const mobile = await login(browser, ken, true);
    await countStudents(desktop, 2);
    await countStudents(mobile, 2);
    await peer(desktop, ken).getByText(ken.name, { exact: true }).waitFor();
    await peer(mobile, hana).getByText(hana.name, { exact: true }).waitFor();
    assert.equal(await desktop.locator('[data-plaza-sample]').count(), 0);
    await walkWithCamera(mobile, { x: 748, y: 844 }, true);
    // Compare the same open-eyed idle pose while checking private and public outfit pixels.
    for (const page of [desktop, mobile]) await page.emulateMedia({ reducedMotion: 'reduce' });
    await appearance(desktop, mobile);
    for (const page of [desktop, mobile]) await page.emulateMedia({ reducedMotion: 'no-preference' });
    await walkTogether(desktop, mobile);
    await motions(desktop, mobile);
    const ids = await exchange(desktop, mobile);
    ids.push(await quickGreeting(desktop, mobile));
    await reconnect(desktop, mobile, ids);
    await leave(mobile);
    await countStudents(desktop, 1);
    await mobile.context().close();
    report.checks.presence = { visibleInSequence: [1, 2, 1], peers: [hana.name, ken.name] };
    await leave(desktop);
    await desktop.context().close();
    // A blank browser profile obtains a new access token by submitting the sign-in form again.
    desktop = await login(browser, hana, false);
    await countStudents(desktop, 1);
    let dialog = await wardrobe(desktop);
    assert.deepEqual(await selections(dialog), committedLook, 'Fresh login did not recover the equipped parts');
    report.checks.freshLogin = { recovered: await selections(dialog), emptyBrowserProfile: true };
    await restoreLook(desktop);
    restored = true;
    await desktop.goto(origin + plazaPath + '?fitting=1', { waitUntil: 'domcontentloaded' });
    await ready(desktop);
    await connection(desktop, 'online');
    await countStudents(desktop, 1);
    assert.equal(await desktop.locator('[data-plaza-sample]').count(), 1);
    report.checks.fitting = { testFigure: 1, realStudents: 1 };
    await leave(desktop);
    assert.deepEqual(report.browserErrors, []);
    report.result = 'passed';
  } catch (error) {
    report.result = 'failed';
    report.failure = error.message;
    if (report.originalLook && !restored && desktop && !desktop.isClosed() && await desktop.locator('[data-connection="online"]').count()) {
      try { await restoreLook(desktop); }
      catch (cleanupError) { report.fixtureRestoreError = cleanupError.message; }
    }
    throw error;
  } finally {
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(out, 'social-playwright.json'), JSON.stringify(report, null, 2) + '\n');
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
