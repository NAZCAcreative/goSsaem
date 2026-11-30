// Run against the local fixture. The two Chrome contexts share the real plaza service.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { plazaStudents } = require('./helpers/campus-fixture.cjs');
const { origin, plazaPath, out, stageSelector, signIn, enter, ready, position, distance, settleCamera, walkWithCamera, capture } = require('./helpers/plaza-browser.cjs');
const { own, peer, input, pause, until, connection, countStudents, wardrobe, selections, option, save, openChat, closeChat, currentIds, newMessage, send, leave } = require('./helpers/plaza-social.cjs');
const { installPlazaAudioMeter, readWithoutGesture, readMeter, elapsedAudio } = require('./helpers/plaza-audio-meter.cjs');

const [hana, ken] = plazaStudents;
const sit = page => page.locator('[data-motion-action="sit"]:visible');
const sound = page => page.locator('[data-chat-sound]:visible').first();
const report = { origin, browserErrors: [], captures: [], checks: {} };
const photo = (page, name) => capture(page, name, report);
const messages = {
  history: '저는 먼저 광장에 와 있어요.', quiet: '오늘 날씨가 참 좋네요.',
  fromHana: '여기 앉아서 한국어로 이야기해 볼까요?', fromKen: '좋아요, 벚꽃을 보며 같이 연습해요!',
  muted: '조용히 듣고 있어요.', offline: '연결되면 광장에서 다시 만나요.',
};
const menuPaths = ['/student/dashboard', '/student/search', '/student/bookings', '/student/campus', '/student/report', '/student/dashboard#school-news', '/account'];

async function menuEntries(nav, activePage) {
  await nav.waitFor();
  const entries = await nav.locator(':scope > *').evaluateAll(nodes => nodes.map(el => ({
    label: el.textContent.trim().replace(/\s+/g, ' '), path: el.getAttribute('href'), current: el.getAttribute('aria-current'),
    visible: el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0,
  })));
  assert.equal(entries.length, 10, 'The ten existing desktop school destinations must remain');
  assert.deepEqual(entries.filter(row => row.path).map(row => row.path), menuPaths);
  assert.equal(entries.filter(row => /준비 중|Soon/.test(row.label)).length, 3);
  assert.ok(entries.every(row => row.visible));
  assert.equal(entries.find(row => row.current === 'page')?.path, activePage);
  return entries;
}

const dashboard = page => menuEntries(page.locator('aside').getByRole('navigation', { name: /학교 메뉴|School navigation/ }), '/student/dashboard');

async function plazaMenu(page, returnHome = false) {
  const before = await position(page);
  const trigger = page.getByRole('button', { name: '대시보드 메뉴' });
  await trigger.focus(); await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: '대시보드 메뉴' });
  const nav = dialog.getByRole('navigation', { name: /학교 메뉴|School navigation/ });
  const entries = await menuEntries(nav, '/student/campus');
  if (returnHome) {
    await nav.locator('a[href="/student/dashboard"]').focus(); await page.keyboard.press('Enter');
    await page.waitForURL('**/student/dashboard');
  } else {
    await photo(page, 'plaza-dashboard-menu');
    await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'hidden' });
    assert.ok(distance(before, await position(page)) < .1);
  }
  return entries;
}

async function assertMotion(node, motion) {
  await until(async () => (await node.getAttribute('data-motion')) === motion, motion + ' pose on ' + node);
}

async function toggleSeat(page, other, account, on, touch = false) {
  const before = await position(page);
  assert.equal(await sit(page).getAttribute('aria-pressed'), String(!on));
  if (touch) await sit(page).tap();
  else await sit(page).click();
  await assertMotion(own(page), on ? 'sit' : 'idle');
  await assertMotion(peer(other, account), on ? 'sit' : 'idle');
  assert.equal(await sit(page).getAttribute('aria-pressed'), String(on));
  assert.ok(distance(before, await position(page)) < .05, 'The posture button must preserve the world anchor');
}

// Measure the top of the visible art's opaque head, including empty space in the sitting
// frame. Unlike the DOM sprite box this catches a floating nameplate on a shorter pose.
async function silhouette(node, name) {
  return node.evaluate((el, name) => {
    const layer = [...el.querySelectorAll('[data-avatar-sprite] canvas,[data-avatar-sprite] img')]
      .find(child => getComputedStyle(child).visibility === 'visible' && child.getBoundingClientRect().width > 0);
    if (!layer || (layer.tagName === 'IMG' && !layer.complete)) return null;
    const c = document.createElement('canvas'); c.width = 224; c.height = 280;
    const ctx = c.getContext('2d');
    ctx.drawImage(layer, 0, 0, c.width, c.height);
    const pixels = ctx.getImageData(0, 0, c.width, c.height).data;
    let first = c.height, last = -1, mass = 0;
    for (let row = 0; row < c.height; row++) {
      let visible = 0;
      for (let col = 0; col < c.width; col++) if (pixels[(row * c.width + col) * 4 + 3] > 150) visible++;
      if (visible < 4) continue;
      first = Math.min(first, row); last = row; mass += visible;
    }
    if (mass < 400) return null;
    const box = layer.getBoundingClientRect(), foot = el.getBoundingClientRect(), scale = box.height / 280;
    const nameTag = [...el.querySelectorAll('span')].find(tag => tag.childElementCount === 0 && tag.textContent === name).getBoundingClientRect();
    const bubble = el.querySelector('[data-plaza-speech]')?.getBoundingClientRect();
    const headTop = box.top + first * scale;
    const round = value => +value.toFixed(2);
    return { motion: el.dataset.motion, x: Number(el.dataset.x), y: Number(el.dataset.y),
      heightPx: round(foot.top - headTop), opaqueArtHeight: round((last - first + 1) * scale), opaqueTop: first,
      nameToHeadPx: round(headTop - nameTag.bottom), bubbleToHeadPx: bubble ? round(headTop - bubble.bottom) : null };
  }, name);
}

async function framing(desktop, mobile) {
  const names = [[own(desktop), hana.name], [peer(mobile, hana), hana.name]];
  return Promise.all(names.map(([actor, name]) => until(() => silhouette(actor, name), 'visible ' + name + ' silhouette')));
}

function checkHeadTracking(standing, seated) {
  for (let i = 0; i < standing.length; i++) {
    assert.ok(distance(standing[i], seated[i]) < .1, 'The sitting pose displaced the ground contact');
    assert.ok(standing[i].heightPx - seated[i].heightPx > 7, 'The sitting torso must visibly lower');
    assert.ok(Math.abs(standing[i].nameToHeadPx - seated[i].nameToHeadPx) < 15, 'The nameplate floated away from the seated head');
    assert.ok(seated[i].nameToHeadPx > -4, 'The seated nameplate covered the face');
  }
}

async function meterPair(desktop, mobile) {
  return Promise.all([readMeter(desktop), readMeter(mobile)]);
}

async function checkSounds(desktop, mobile, before, expected) {
  await until(async () => {
    const after = await meterPair(desktop, mobile);
    return after.every((data, index) => !expected[index] || (data.tones.length > before[index].tones.length && data.blocks.length > before[index].blocks.length));
  }, 'synthesizer and non-zero PCM on enabled clients', 5000);
  await pause(360);
  const after = await meterPair(desktop, mobile);
  return after.map((data, index) => {
    const audio = elapsedAudio(before[index], data);
    assert.equal(audio.count, expected[index], 'One live message must produce exactly the expected number of sounds');
    if (expected[index]) {
      assert.equal(audio.tones[0].context, 'running');
      assert.ok(audio.peak > .0008 && audio.peak < .37, 'A short, unclipped and low-level chat sound must reach the destination');
      assert.ok(audio.activeMs >= 25 && audio.activeMs <= 700, 'Chat sound duration should be brief');
    } else assert.equal(audio.peak, 0, 'A muted or replayed message emitted PCM');
    return audio;
  });
}

async function sendAndConfirm(sender, receiver, account, text) {
  const prior = await currentIds(sender);
  await send(sender, text);
  const id = await newMessage(sender, text, prior);
  if (receiver) await peer(receiver, account).getByText(text, { exact: true }).waitFor({ state: 'attached' });
  return id;
}

async function gestureFreeCampus(page) {
  // A fresh authenticated document has no activation from the preceding login form.
  await page.goto(origin + plazaPath, { waitUntil: 'domcontentloaded' });
  await until(() => readWithoutGesture(page, 'Boolean(document.querySelector(\'[data-connection="online"][data-roster-count="2"]\') && document.querySelector(\'[data-plaza-peer]\'))'), 'fresh student joining without any browser gesture', 20000);
  assert.equal(await readWithoutGesture(page, 'navigator.userActivation.hasBeenActive'), false);
}

async function tapSound(page, on, touch = false) {
  const toggle = sound(page);
  if (touch) await toggle.tap(); else await toggle.click();
  assert.equal(await toggle.getAttribute('aria-pressed'), String(on));
}

async function bubbleSpacing(page, textA, textB) {
  return until(async () => {
    const a = await own(page).getByText(textA, { exact: true }).boundingBox();
    const b = await peer(page, ken).getByText(textB, { exact: true }).boundingBox();
    if (!a || !b) return false;
    const xOverlap = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
    const yOverlap = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
    return Math.min(xOverlap, yOverlap) <= 1 && { overlapPx2: Math.max(0, xOverlap) * Math.max(0, yOverlap), verticalGapPx: +(-yOverlap).toFixed(2) };
  }, 'simultaneous seated speech with readable separation', 3000);
}

async function edgeBubble(page, expectedSide) {
  const bubble = peer(page, hana).locator('[data-plaza-speech]');
  let measured;
  try { return await until(async () => {
    const frame = await bubble.evaluate(el => {
      const view = document.querySelector('[data-plaza-stage]').getBoundingClientRect();
      const world = document.querySelector('[data-plaza-world]');
      const worldBox = world.getBoundingClientRect(), scale = worldBox.width / world.offsetWidth;
      const box = el.getBoundingClientRect(), anchor = el.closest('[data-plaza-peer]').getBoundingClientRect().left;
      const tail = getComputedStyle(el, '::after');
      const tip = box.left + (parseFloat(tail.left) + parseFloat(tail.width) / 2) * scale;
      const round = value => +value.toFixed(2);
      return { stageLeft: view.left, stageRight: view.right, headX: round(anchor), leftGap: round(box.left - view.left),
        rightGap: round(view.right - box.right), tailFromHeadPx: round(tip - anchor), text: el.textContent,
        worldLeft: round(worldBox.left), worldTop: round(worldBox.top), worldWidth: round(worldBox.width), sourceWidth: world.offsetWidth,
        worldTransform: getComputedStyle(world).transform, bubbleWidth: round(box.width),
        shift: el.style.getPropertyValue('--speech-shift'), inlineTranslate: el.style.translate,
        computedTranslate: getComputedStyle(el).translate, tailLeft: tail.left };
    });
    measured = frame;
    const atEdge = expectedSide === 'left' ? frame.headX - frame.stageLeft < 63 : frame.stageRight - frame.headX < 100;
    return atEdge && frame.leftGap >= -.4 && frame.rightGap >= -.4 && Math.abs(frame.tailFromHeadPx) <= 14 && frame;
  }, 'complete ' + expectedSide + '-edge speech and its tail inside the mobile game', 2400); }
  catch (error) { throw new Error(error.message + ': ' + JSON.stringify(measured)); }
}

async function panToOtherEdge(page, initial) {
  const stage = await page.locator(stageSelector).boundingBox();
  const x = stage.x + stage.width - 12, y = stage.y + stage.height * .68;
  const dx = stage.x + 42 - initial.headX;
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let n = 1; n <= 5; n++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * n / 5, y }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally { await cdp.detach(); }
  await settleCamera(page);
}

async function sittingWalks(desktop, mobile) {
  const before = await position(desktop);
  await toggleSeat(desktop, mobile, hana, false);
  await toggleSeat(desktop, mobile, hana, true);
  const clicked = await walkWithCamera(desktop, { x: 825, y: 860 }, false);
  await assertMotion(peer(mobile, hana), 'idle');
  assert.equal(await sit(desktop).getAttribute('aria-pressed'), 'false');
  await toggleSeat(desktop, mobile, hana, true);
  await desktop.locator(stageSelector).focus();
  await desktop.keyboard.down('ArrowRight');
  try { await pause(230); } finally { await desktop.keyboard.up('ArrowRight'); }
  await assertMotion(own(desktop), 'idle');
  await assertMotion(peer(mobile, hana), 'idle');
  const afterKey = await position(desktop);
  assert.ok(afterKey.x > clicked.at(-1).x + 12);
  assert.equal(await sit(desktop).getAttribute('aria-pressed'), 'false');
  const tapped = await walkWithCamera(mobile, { x: 740, y: 848 }, true);
  await assertMotion(peer(desktop, ken), 'idle');
  assert.equal(await sit(mobile).getAttribute('aria-pressed'), 'false');
  return { standButtonWorld: before, desktopClick: clicked.at(-1), desktopArrow: afterKey, mobileTap: tapped.at(-1) };
}

async function newestVisible(page, expectedId) {
  const log = page.getByRole('dialog').locator('[data-plaza-chat] ol');
  let frame;
  try {
    return await until(async () => {
      frame = await log.evaluate(el => {
        const row = el.querySelector('[data-chat-message]:last-child');
        if (!row) return null;
        const port = el.getBoundingClientRect(), item = row.getBoundingClientRect();
        const top = Math.max(0, port.top + el.clientTop);
        const bottom = Math.min(visualViewport.height, port.top + el.clientTop + el.clientHeight);
        const round = n => +n.toFixed(2);
        return { lastId: row.dataset.chatMessage, latestText: row.querySelector('p')?.textContent,
          messages: el.querySelectorAll('[data-chat-message]').length, itemTop: round(item.top), itemBottom: round(item.bottom),
          portTop: round(top), portBottom: round(bottom), offsetFromEnd: round(el.scrollHeight - el.clientHeight - el.scrollTop) };
      });
      return frame && frame.lastId === expectedId && frame.itemTop >= frame.portTop - 1 && frame.itemBottom <= frame.portBottom + 1
        && frame.itemBottom > frame.itemTop && Math.abs(frame.offsetFromEnd) <= 2 && frame;
    }, 'the latest entire message at the end of the mobile history scrollport', 4000);
  } catch (error) { throw new Error(error.message + ': ' + JSON.stringify(frame)); }
}

async function mutedAndRecovered(desktop, mobile) {
  await openChat(mobile);
  await tapSound(mobile, false, true);
  const muted = await meterPair(desktop, mobile);
  await sendAndConfirm(desktop, mobile, hana, messages.muted);
  const mutedReceive = await checkSounds(desktop, mobile, muted, [1, 0]);
  const mutedReply = await meterPair(desktop, mobile);
  await sendAndConfirm(mobile, desktop, ken, '음소거해도 대화는 보여요.');
  const mutedSend = await checkSounds(desktop, mobile, mutedReply, [1, 0]);
  await mobile.reload({ waitUntil: 'domcontentloaded' });
  await ready(mobile); await connection(mobile, 'online'); await countStudents(mobile, 2);
  await openChat(mobile);
  assert.equal(await sound(mobile).getAttribute('aria-pressed'), 'false', 'Muted preference should survive a new page');
  assert.equal((await readMeter(mobile)).tones.length, 0, 'Rejoined history must not replay');
  await tapSound(mobile, true, true);
  await closeChat(mobile);
  const before = await meterPair(desktop, mobile);
  let missed;
  await mobile.context().setOffline(true);
  try {
    await connection(mobile, 'reconnecting', 20000);
    missed = await sendAndConfirm(desktop, null, hana, messages.offline);
  } finally { await mobile.context().setOffline(false); }
  await connection(mobile, 'online');
  await countStudents(mobile, 2);
  await openChat(mobile);
  await mobile.locator('[data-chat-message="' + missed + '"]:visible').waitFor();
  const snapshot = await checkSounds(desktop, mobile, before, [1, 0]);
  const afterRecovery = await newestVisible(mobile, missed);
  // Leave an older message in view, then close and reopen. Reading the geometry below
  // never scrolls the latest row into view on behalf of the chat.
  const log = mobile.getByRole('dialog').locator('[data-plaza-chat] ol');
  const displaced = await log.evaluate(el => {
    el.scrollTop = 0;
    return el.scrollHeight - el.clientHeight - el.scrollTop;
  });
  assert.ok(displaced > 20, 'The history must overflow far enough to verify reopening at the newest row');
  await closeChat(mobile); await openChat(mobile);
  const afterReopen = await newestVisible(mobile, missed);
  await input(mobile).focus();
  await mobile.setViewportSize({ width: 390, height: 558 });
  const inShortViewport = await newestVisible(mobile, missed);
  await mobile.setViewportSize({ width: 390, height: 844 });
  const inFullViewport = await newestVisible(mobile, missed);
  await photo(mobile, 'seat-sound-sheet');
  await closeChat(mobile);
  return { mutedReceive, mutedSend, mutedPreferenceAfterReload: true, reconnectedMessage: missed, reconnected: snapshot,
    newestOnRecovery: afterRecovery, scrolledAwayPx: displaced, newestOnReopen: afterReopen, inShortViewport, inFullViewport };
}

async function identicalMessages(desktop, mobile) {
  const phrase = '벚꽃이 참 예쁘네요.';
  const before = await meterPair(desktop, mobile);
  const first = await sendAndConfirm(desktop, mobile, hana, phrase);
  const firstBubble = peer(mobile, hana).locator('[data-plaza-speech][data-message-id="' + first + '"]');
  await firstBubble.waitFor();
  const node = await firstBubble.elementHandle();
  await checkSounds(desktop, mobile, before, [1, 1]);
  const between = await meterPair(desktop, mobile);
  const second = await sendAndConfirm(desktop, mobile, hana, phrase);
  assert.notEqual(first, second);
  await peer(mobile, hana).locator('[data-plaza-speech][data-message-id="' + second + '"]').waitFor();
  assert.equal(await node.evaluate(el => el.isConnected), false, 'The old equal-text bubble was not replaced');
  await node.dispose();
  await checkSounds(desktop, mobile, between, [1, 1]);
  return { text: phrase, ids: [first, second], remoteBubbleReplaced: true, tonesPerClientPerMessage: 1 };
}

async function main() {
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(origin).hostname));
  fs.mkdirSync(out, { recursive: true });
  const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser = await chromium.launch({ executablePath: fs.existsSync(chrome) ? chrome : undefined });
  let desktop, originalTop, changed = false;
  try {
    report.browser = browser.version();
    report.playwright = require('playwright/package.json').version;
    report.environment = 'Desktop 1440×900; mobile Chrome touch emulation 390×844. Digital PCM upstream of the output device.';
    desktop = await signIn(browser, hana.name, hana.email, false, report);
    const mobile = await signIn(browser, ken.name, ken.email, true, report);
    for (const page of [desktop, mobile]) {
      await page.context().addInitScript(installPlazaAudioMeter);
      await page.evaluate(installPlazaAudioMeter);
    }
    const initialMenu = await dashboard(desktop);
    await photo(desktop, 'dashboard-menu');
    await enter(desktop); await connection(desktop, 'online'); await countStudents(desktop, 1);
    const defaultSetting = await sound(desktop).getAttribute('aria-pressed');
    assert.equal(defaultSetting, 'true');
    const initial = await readMeter(desktop);
    assert.equal(initial.tones.length, 0);
    const withinPlaza = await plazaMenu(desktop);
    assert.deepEqual(withinPlaza.map(row => row.label), initialMenu.map(row => row.label));
    const history = await sendAndConfirm(desktop, null, hana, messages.history);
    await until(async () => (await readMeter(desktop)).blocks.length > 0, 'audio output after the first trusted gesture');
    const serverSeated = desktop.waitForResponse(response => {
      const req = response.request();
      if (req.method() !== 'POST' || new URL(req.url()).pathname !== '/api/campus/plaza') return false;
      const body = req.postDataJSON();
      return body?.kind === 'pose' && body.pose?.motion === 'sit' && response.status() === 200;
    });
    await sit(desktop).click();
    await serverSeated;
    await gestureFreeCampus(mobile);
    await until(() => readWithoutGesture(mobile, 'document.querySelector(\'[data-plaza-peer]\')?.dataset.motion === "sit"'), 'newly joined Ken seeing the existing seated Hana');
    await sit(desktop).click();
    await until(() => readWithoutGesture(mobile, 'document.querySelector(\'[data-plaza-peer]\')?.dataset.motion === "idle"'), 'existing student standing again');
    await countStudents(desktop, 2);
    const asJoined = await readMeter(mobile);
    assert.equal(asJoined.tones.length, 0);
    const waiting = await meterPair(desktop, mobile);
    const newest = await sendAndConfirm(desktop, null, hana, messages.quiet);
    await until(() => readWithoutGesture(mobile, 'document.querySelector(\'[data-plaza-peer] [data-plaza-speech]\')?.textContent === ' + JSON.stringify(messages.quiet)), 'live chat received before first gesture');
    const noGesture = await checkSounds(desktop, mobile, waiting, [1, 0]);
    assert.equal(await readWithoutGesture(mobile, 'navigator.userActivation.hasBeenActive'), false);
    const standing = await framing(desktop, mobile);
    assert.ok(standing.every(actor => actor.bubbleToHeadPx !== null));
    report.checks.activation = { defaultOn: true, beforeGesture: noGesture, history, newTabUserActivation: false, seatedPeerOnJoin: true };
    await walkWithCamera(mobile, { x: 755, y: 842 }, true);
    await openChat(mobile);
    report.checks.newestOnFirstOpen = await newestVisible(mobile, newest);
    assert.equal(await sound(mobile).getAttribute('aria-pressed'), 'true');
    assert.equal(await mobile.locator('[data-chat-message="' + history + '"]:visible').count(), 1);
    assert.equal((await readMeter(mobile)).tones.length, 0, 'Unlocking audio must not replay past or gesture-gated chat');
    await closeChat(mobile);
    await toggleSeat(desktop, mobile, hana, true);
    await toggleSeat(mobile, desktop, ken, true, true);
    const seated = await until(async () => {
      const frames = await framing(desktop, mobile);
      return frames.every((f, i) => standing[i].heightPx - f.heightPx > 7) && frames;
    }, 'real seated art on both clients');
    checkHeadTracking(standing, seated);
    const dialog = await wardrobe(desktop);
    originalTop = (await selections(dialog)).top;
    const changedTop = originalTop === 'jacket' ? 'spring' : 'jacket';
    await option(dialog, 'top', changedTop).click();
    await assertMotion(own(desktop), 'sit'); await assertMotion(peer(mobile, hana), 'sit');
    await save(dialog); changed = true;
    await until(async () => {
      const src = await peer(mobile, hana).locator('[data-avatar-sprite] img').getAttribute('src');
      return src.includes('jacket') === (changedTop === 'jacket');
    }, 'equipped top visible on remote seated student');
    await assertMotion(own(desktop), 'sit'); await assertMotion(peer(mobile, hana), 'sit');
    // Both students stay seated longer than any transient wave/dance action.
    await pause(3000);
    await assertMotion(own(mobile), 'sit'); await assertMotion(peer(desktop, ken), 'sit');
    const beforeSend = await meterPair(desktop, mobile);
    const first = await sendAndConfirm(desktop, mobile, hana, messages.fromHana);
    const firstAudio = await checkSounds(desktop, mobile, beforeSend, [1, 1]);
    const speaking = await framing(desktop, mobile);
    for (let i = 0; i < speaking.length; i++) {
      assert.ok(speaking[i].bubbleToHeadPx > 0 && Math.abs(speaking[i].bubbleToHeadPx - standing[i].bubbleToHeadPx) < 16,
        'A seated speech bubble should stay with the lowered head');
    }
    const rightEdge = await edgeBubble(mobile, 'right');
    report.checks.mobileBubbleEdges = { rightEdge };
    await photo(mobile, 'seat-mobile');
    await panToOtherEdge(mobile, rightEdge);
    const leftEdge = await edgeBubble(mobile, 'left');
    report.checks.mobileBubbleEdges.leftEdge = leftEdge;
    await photo(mobile, 'seat-mobile-left-edge');
    const recenterButton = mobile.getByRole('button', { name: /내 위치 · Center/ });
    await recenterButton.evaluate(button => {
      window.plazaCameraTap = [];
      for (const type of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'click']) {
        button.addEventListener(type, event => window.plazaCameraTap.push({ type, trusted: event.isTrusted }), { once: true });
      }
    });
    await recenterButton.tap();
    await settleCamera(mobile);
    report.checks.mobileBubbleEdges.centerButton = await recenterButton.evaluate(button => ({
      events: window.plazaCameraTap, disabled: button.disabled, focus: document.activeElement?.getAttribute('aria-label'),
      world: document.querySelector('[data-plaza-world]').style.transform,
      own: [document.querySelector('[data-plaza-player]').dataset.x, document.querySelector('[data-plaza-player]').dataset.y],
    }));
    const recentered = await edgeBubble(mobile, 'right');
    await mobile.getByRole('button', { name: /확대 · Zoom in/ }).tap();
    await settleCamera(mobile);
    const zoomed = await edgeBubble(mobile, 'right');
    const zoomRatio = zoomed.worldWidth / recentered.worldWidth;
    assert.ok(Math.abs(zoomRatio - 1.23) < .003, 'One touchscreen tap must advance exactly one zoom level');
    await mobile.setViewportSize({ width: 430, height: 812 });
    await settleCamera(mobile);
    const resized = await edgeBubble(mobile, 'right');
    await mobile.setViewportSize({ width: 390, height: 844 });
    await mobile.getByRole('button', { name: /축소 · Zoom out/ }).tap();
    Object.assign(report.checks.mobileBubbleEdges, { recentered, zoomed, resized, zoomRatio: +zoomRatio.toFixed(3) });
    await openChat(mobile);
    await input(mobile).focus();
    await assertMotion(own(mobile), 'sit');
    const beforeReply = await meterPair(desktop, mobile);
    const second = await sendAndConfirm(mobile, desktop, ken, messages.fromKen);
    const secondAudio = await checkSounds(desktop, mobile, beforeReply, [1, 1]);
    const gap = await bubbleSpacing(desktop, messages.fromHana, messages.fromKen);
    await photo(desktop, 'seat-desktop');
    await closeChat(mobile);
    await assertMotion(own(desktop), 'sit'); await assertMotion(peer(desktop, ken), 'sit');
    const [sendTone, receiveTone] = firstAudio;
    assert.ok(sendTone.tones[0].type !== receiveTone.tones[0].type || Math.abs(sendTone.positiveCrossingsPerSecond - receiveTone.positiveCrossingsPerSecond) > 35,
      'Sent and received audio cues must be distinguishable');
    assert.ok(sendTone.endHz - sendTone.startHz > 35 && receiveTone.startHz - receiveTone.endHz > 35,
      'The digital audio samples must distinguish the rising send and falling receive cues');
    report.checks.liveSounds = { hanaMessage: first, hanaSendKenReceive: firstAudio, kenMessage: second, hanaReceiveKenSend: secondAudio };
    report.checks.posture = { standing, seated, speaking, sameWorldAnchor: true, persistedDuringChatAndEquip: true, simultaneousBubbles: gap };
    report.checks.movementCancelsSit = await sittingWalks(desktop, mobile);
    report.checks.repeatedSpeech = await identicalMessages(desktop, mobile);
    report.checks.settings = await mutedAndRecovered(desktop, mobile);
    const restore = await wardrobe(desktop);
    await option(restore, 'top', originalTop).click();
    await save(restore); changed = false;
    await leave(mobile); await countStudents(desktop, 1); await plazaMenu(desktop, true);
    const finalMenu = await dashboard(desktop);
    assert.deepEqual(finalMenu, initialMenu);
    report.checks.dashboard = { menu: finalMenu, plazaMenuPaths: withinPlaza.map(row => row.path), keyboardReturn: true, returnedTo: new URL(desktop.url()).pathname };
    assert.deepEqual(report.browserErrors, []);
    report.result = 'passed';
  } catch (error) {
    report.result = 'failed'; report.failure = error.message;
    if (changed && desktop && !desktop.isClosed()) {
      try {
        const closed = desktop.getByRole('dialog');
        if (await closed.isVisible()) await desktop.keyboard.press('Escape');
        const restore = await wardrobe(desktop);
        await option(restore, 'top', originalTop).click(); await save(restore);
      } catch (restoreError) { report.fixtureRestoreError = restoreError.message; }
    }
    throw error;
  } finally {
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(out, 'seat-sound-playwright.json'), JSON.stringify(report, null, 2) + '\n');
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
