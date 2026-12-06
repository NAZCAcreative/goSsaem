const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright');
const sharp = require('sharp');
const { student, plazaStudents } = require('./helpers/campus-fixture.cjs');
const {
  origin,
  signIn,
  enter,
  position,
  walkWithCamera,
  settleCamera,
} = require('./helpers/plaza-browser.cjs');
const { connection, wardrobe, save } = require('./helpers/plaza-social.cjs');

const out = path.resolve('docs/campus-evidence/ken-pixel');
const spot = { x: 755, y: 814 };
const self = '[data-plaza-player] [data-avatar-sprite]';
async function measure(page) {
  return page.locator(self).evaluate((el) => {
    const c = el.querySelector('canvas'),
      r = c.getBoundingClientRect();
    const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let top = c.height,
      bottom = -1;
    for (let y = 0; y < c.height; y++)
      for (let x = 0; x < c.width; x++) {
        if (data[(y * c.width + x) * 4 + 3] > 128) {
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
      }
    const actor = el.closest('[data-plaza-player]');
    return {
      look: el.dataset.avatarLook,
      foot: [Number(actor.dataset.x), Number(actor.dataset.y)],
      buffer: [c.width, c.height],
      box: [r.width, r.height],
      visibleHeight: ((bottom - top + 1) * r.height) / c.height,
      soleInset: ((c.height - 1 - bottom) * r.height) / c.height,
      groundInset:
        actor.getBoundingClientRect().bottom -
        r.bottom +
        ((c.height - 1 - bottom) * r.height) / c.height,
      camera: getComputedStyle(el.closest('[data-plaza-world]')).transform,
    };
  });
}
async function checkpoint(browser, phase, report) {
  const page = await signIn(
    browser,
    student.name,
    student.email,
    false,
    report
  );
  await enter(page);
  await connection(page, 'online');
  const dialog = await wardrobe(page);
  await dialog
    .locator('[data-wardrobe-instance] select')
    .selectOption({ index: 1 });
  await dialog
    .getByRole('button', { name: /^(봄날의 소풍|Spring Picnic)$/i })
    .click();
  if (await dialog.locator('[data-avatar-save]').isEnabled())
    await save(dialog);
  else await dialog.locator('[data-avatar-cancel]').click();
  await walkWithCamera(page, { x: 755, y: 770 });
  await walkWithCamera(page, spot);
  await settleCamera(page);
  const state = await (
    await page.request.get(origin + '/api/campus/avatar?view=wardrobe')
  ).json();
  report.instance = state.equippedId;
  report.original = await measure(page);
  if (phase === 'checkpoint') {
    // Art direction proof on the actual camera before producing the remaining frames.
    await page.locator(self).evaluate(async (el) => {
      const img = new Image();
      img.src = '/campus/avatars/ken-picnic/v3/reference.png';
      await img.decode();
      const c = el.querySelector('canvas');
      c.width = 128;
      c.height = 128;
      Object.assign(c.style, {
        width: 'auto',
        height: '97%',
        top: 'auto',
        bottom: '-.85%',
        aspectRatio: '1',
        left: '50%',
        transform: 'translateX(-50%)',
        imageRendering: 'pixelated',
      });
      c.getContext('2d').drawImage(img, 0, 0);
    });
    report.reference = await measure(page);
  }
  await page
    .locator('[data-plaza-stage]')
    .screenshot({ path: path.join(out, phase + '-plaza.png') });
  fs.writeFileSync(
    path.join(out, phase + '.json'),
    JSON.stringify(report, null, 2) + '\n'
  );
}
const stage = '[data-plaza-stage]';
const own = '[data-plaza-player]';
const peer = '[data-plaza-peer="' + student.id + '"]';
const live = ' [data-pixel-ken][data-composite="ready"]';
const appearance = (look) =>
  [
    'model',
    'skin',
    'face',
    'hair',
    'hairColor',
    'top',
    'bottom',
    'shoes',
    'hat',
    'accessory',
  ]
    .map((k) => look[k])
    .join('/');
const state = async (page) =>
  await (
    await page.request.get(origin + '/api/campus/avatar?view=wardrobe')
  ).json();
async function login(browser, account, mobile, report) {
  const page = await signIn(
    browser,
    account.name,
    account.email,
    mobile,
    report
  );
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await enter(page);
  await connection(page, 'online');
  return page;
}
async function shown(page, scope, look) {
  const sprite = page
    .locator(scope + live + '[data-avatar-look="' + appearance(look) + '"]')
    .first();
  await sprite.waitFor({ state: 'attached' });
  return sprite;
}
async function wear(page, select) {
  const dialog = await wardrobe(page);
  await select(dialog);
  if (await dialog.locator('[data-avatar-save]').isEnabled())
    await save(dialog);
  else await dialog.locator('[data-avatar-cancel]').click();
  const current = await state(page);
  await shown(page, own, current.look);
  return current;
}
async function preset(page, name) {
  return wear(page, async (dialog) => {
    await dialog
      .locator('[data-wardrobe-instance] select')
      .selectOption({ index: 1 });
    await dialog.getByRole('button', { name, exact: true }).click();
  });
}
async function watch(page, scope = own) {
  return page.locator(scope).evaluateHandle((el) => {
    const frames = [];
    function snap() {
      const s = el.querySelector('[data-pixel-ken]');
      if (!s?.dataset.composite) return;
      const reading = {
        t: Math.round(performance.now()),
        x: Number(el.dataset.x),
        y: Number(el.dataset.y),
        direction: s.dataset.direction,
        action: s.dataset.motion,
        n: Number(s.dataset.frame),
      };
      const prev = frames.at(-1);
      if (
        !prev ||
        ['x', 'y', 'direction', 'action', 'n'].some(
          (k) => reading[k] !== prev[k]
        )
      )
        frames.push(reading);
    }
    const observer = new MutationObserver(snap);
    observer.observe(el, {
      subtree: true,
      attributes: true,
      attributeFilter: [
        'data-motion',
        'data-direction',
        'data-frame',
        'data-x',
        'data-y',
        'data-composite',
      ],
    });
    snap();
    return { observer, frames };
  });
}
async function stopWatch(handle) {
  try {
    return await handle.evaluate((s) => {
      s.observer.disconnect();
      return s.frames;
    });
  } finally {
    await handle.dispose();
  }
}
async function movie(page, run) {
  const cdp = await page.context().newCDPSession(page),
    frames = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ken-pixel-film-'));
  const box = await page.locator(stage).boundingBox();
  cdp.on('Page.screencastFrame', ({ sessionId, data, metadata }) => {
    void cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    const file = 'capture-' + String(frames.length).padStart(5, '0') + '.jpg';
    fs.writeFileSync(path.join(dir, file), Buffer.from(data, 'base64'));
    frames.push({ file, t: metadata.timestamp });
  });
  try {
    const viewport = page.viewportSize();
    const [width, height, left, top] = [
      box.width,
      box.height,
      box.x,
      box.y,
    ].map((v) => Math.floor(v / 2) * 2);
    await cdp.send('Page.startScreencast', {
      format: 'jpeg',
      quality: 94,
      everyNthFrame: 1,
      maxWidth: viewport.width,
      maxHeight: viewport.height,
    });
    let peakTime;
    try {
      await run(() => {
        peakTime = frames.at(-1)?.t;
      });
    } finally {
      await cdp.send('Page.stopScreencast');
      await cdp.detach();
    }
    const valid = [];
    for (const frame of frames) {
      const size = await sharp(path.join(dir, frame.file)).metadata();
      if (size.width === viewport.width && size.height === viewport.height)
        valid.push(frame);
    }
    assert.ok(
      valid.length > 20,
      'Expected full viewport frames: ' +
        JSON.stringify({ frames: frames.length, valid: valid.length, viewport })
    );
    const peak = valid.reduce((a, b) =>
      Math.abs(a.t - peakTime) < Math.abs(b.t - peakTime) ? a : b
    );
    await sharp(path.join(dir, peak.file))
      .extract({ left, top, width, height })
      .png()
      .toFile(path.join(out, 'greeting.png'));
    const lines = valid.map(
      (f, i) =>
        "file '" +
        f.file +
        "'\noption framerate 1000\nduration " +
        Math.max(0.001, (valid[i + 1]?.t ?? f.t + 0.1) - f.t)
    );
    fs.writeFileSync(
      path.join(dir, 'frames.txt'),
      lines.join('\n') + "\nfile '" + valid.at(-1).file + "'\n"
    );
    const crop = [width, height, left, top].join(':');
    execFileSync('ffmpeg', [
      '-loglevel',
      'error',
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      path.join(dir, 'frames.txt'),
      '-vf',
      'crop=' + crop + ',fps=30',
      '-an',
      '-c:v',
      'libx264',
      '-crf',
      '16',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      path.join(out, 'plaza-walk-wave.mp4'),
    ]);
    return {
      captures: valid.length,
      seconds: Number((valid.at(-1).t - valid[0].t).toFixed(2)),
      fps: 30,
    };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
async function treeCheck(page, mobile) {
  const values = [];
  for (const [label, y] of [
    ['behind', 718],
    ['in-front', 779],
  ]) {
    await walkWithCamera(page, { x: 986, y }, mobile);
    const order = await page
      .locator(own)
      .evaluate((el) => [
        Number(el.style.zIndex),
        Number(
          el.parentElement.querySelector('[data-depth="cafe-blossom"]').style
            .zIndex
        ),
      ]);
    assert.equal(order[0] > order[1], label === 'in-front');
    await page
      .locator(stage)
      .screenshot({
        path: path.join(
          out,
          (mobile ? 'mobile' : 'desktop') + '-tree-' + label + '.png'
        ),
      });
    values.push({ side: label, y, playerDepth: order[0], treeDepth: order[1] });
  }
  return values;
}
async function liveReview(browser, report) {
  const page = await login(browser, student, false, report);
  const before = JSON.parse(fs.readFileSync(path.join(out, 'before.json')));
  const base = await preset(page, '봄날의 소풍');
  assert.equal(base.look.model, 'ken-picnic-v3');
  assert.equal(base.equippedId, before.instance);
  await walkWithCamera(page, { x: 755, y: 770 });
  await walkWithCamera(page, spot);
  report.desktop = await measure(page);
  assert.ok(
    Math.abs(report.desktop.visibleHeight - before.original.visibleHeight) < 3
  );
  await page
    .locator(stage)
    .screenshot({ path: path.join(out, 'desktop-plaza.png') });
  const friend = await login(browser, plazaStudents[0], false, report);
  await shown(friend, peer, base.look);
  await walkWithCamera(friend, { x: 702, y: 600 });
  await page.waitForFunction(
    (id) =>
      Math.abs(
        Number(
          document.querySelector('[data-plaza-peer="' + id + '"]')?.dataset.y
        ) - 600
      ) < 2,
    plazaStudents[0].id
  );
  await page.bringToFront();
  const observer = await watch(page),
    other = await watch(friend, peer);
  report.video = await movie(page, async (markGreeting) => {
    await page.waitForTimeout(350);
    await walkWithCamera(page, { x: 812, y: 711 });
    await walkWithCamera(page, { x: 794, y: 610 });
    await walkWithCamera(page, { x: 706, y: 537 });
    await walkWithCamera(page, { x: 566, y: 537 });
    await page.waitForTimeout(540);
    await page.locator('[data-motion-action=wave]:visible').click();
    await page
      .locator(own + live + '[data-motion=wave][data-frame="3"]')
      .waitFor({ state: 'attached' });
    await page.waitForTimeout(140);
    markGreeting();
    await page
      .locator(own + live + '[data-motion=idle]')
      .waitFor({ state: 'attached' });
    await page.waitForTimeout(300);
  });
  const samples = await stopWatch(observer),
    remote = await stopWatch(other);
  const gestures = samples.filter((s) => s.action === 'wave');
  const unique = (items) => [...new Set(items)];
  report.greeting = {
    ownFrames: unique(gestures.map((s) => s.n)),
    peerFrames: unique(
      remote.filter((s) => s.action === 'wave').map((s) => s.n)
    ),
    heading: gestures.at(-1)?.direction,
    walkHeadings: unique(
      samples.filter((s) => s.action === 'walk').map((s) => s.direction)
    ),
    peerHeadings: unique(
      remote.filter((s) => s.action === 'walk').map((s) => s.direction)
    ),
    stationaryPositions: unique(gestures.map((s) => [s.x, s.y].join(','))),
  };
  assert.deepEqual(report.greeting.ownFrames, [0, 1, 2, 3, 4, 5]);
  assert.ok(report.greeting.peerFrames.includes(3));
  const lastStep = samples.filter(s => s.action === 'walk').at(-1);
  assert.equal(report.greeting.heading, lastStep.direction);
  assert.ok(gestures.every(s => s.direction === lastStep.direction));
  assert.ok(remote.filter(s => s.action === 'wave').every(s => s.direction === lastStep.direction));
  assert.equal(report.greeting.stationaryPositions.length, 1);
  assert.ok(report.greeting.peerHeadings.includes('back-left'));
  fs.writeFileSync(
    path.join(out, 'motion-trace.json'),
    JSON.stringify({ self: samples, friend: remote }) + '\n'
  );
  const keys = await watch(page);
  await page.locator(stage).focus();
  await page.keyboard.down('ArrowDown');
  const waitStep=(direction,frame)=>page.waitForFunction(([d,n])=>{
    const s=document.querySelector('[data-plaza-player] [data-pixel-ken]')?.dataset;
    return s?.motion==='walk' && s.direction===d && Number(s.frame)===n;
  },[direction,frame],{polling:'raf'});
  await waitStep('front',2);
  await page.keyboard.down('ArrowRight');
  await waitStep('front-right',5);
  await page.keyboard.up('ArrowDown');
  await page.waitForTimeout(190);
  await page.keyboard.up('ArrowRight');
  await page.waitForTimeout(120);
  const keyboard = await stopWatch(keys);
  report.keyboard = unique(
    keyboard.filter((s) => s.action === 'walk').map((s) => s.direction)
  );
  assert.ok(
    ['front', 'front-right', 'right'].every((d) => report.keyboard.includes(d))
  );
  report.directionChanges = [];
  for (let i = 1; i < keyboard.length; i++) {
    const prev = keyboard[i - 1],
      cur = keyboard[i];
    if (
      prev.action !== 'walk' ||
      cur.action !== 'walk' ||
      prev.direction === cur.direction
    )
      continue;
    const distance = Math.hypot(cur.x - prev.x, (cur.y - prev.y) / 0.82);
    const advance = (cur.n - prev.n + 8) % 8;
    assert.ok(
      advance <= Math.ceil((distance / 32) * 8),
      'Walk phase jumped on a direction change'
    );
    report.directionChanges.push({
      from: prev.direction,
      to: cur.direction,
      previousFrame: prev.n,
      nextFrame: cur.n,
    });
  }
  assert.ok(report.directionChanges.length >= 2);
  assert.ok(report.directionChanges.some(change=>change.nextFrame!==0));
  await walkWithCamera(page, { x: 850, y: 884 });
  const compass = await watch(page);
  const directions = {
    front: ['Down'],
    back: ['Up'],
    left: ['Left'],
    right: ['Right'],
    'front-right': ['Down', 'Right'],
    'back-left': ['Up', 'Left'],
    'front-left': ['Down', 'Left'],
    'back-right': ['Up', 'Right'],
  };
  await page.locator(stage).focus();
  for (const [facing, arrows] of Object.entries(directions)) {
    for (const arrow of arrows) await page.keyboard.down('Arrow' + arrow);
    await page.waitForTimeout(650);
    assert.equal(
      await page.locator(own + live).getAttribute('data-direction'),
      facing
    );
    await Promise.all(arrows.map((arrow) => page.keyboard.up('Arrow' + arrow)));
    await page
      .locator(own + live + '[data-motion=idle]')
      .waitFor({ state: 'attached' });
  }
  const walked = await stopWatch(compass);
  report.walkFrames = Object.fromEntries(
    Object.keys(directions).map((d) => [
      d,
      unique(
        walked
          .filter((f) => f.direction === d && f.action === 'walk')
          .map((f) => f.n)
      ).sort(),
    ])
  );
  for (const frames of Object.values(report.walkFrames))
    assert.equal(frames.length, 8);
  const trace = await watch(page);
  for (const action of ['dance', 'bow', 'sit']) {
    await page.locator('[data-motion-action=' + action + ']:visible').click();
    await page
      .locator(own + live + '[data-motion=' + action + ']')
      .waitFor({ state: 'attached' });
    if (action === 'sit') {
      await page
        .locator(own + live + '[data-motion=sit][data-frame="1"]')
        .waitFor({ state: 'attached' });
      await page.locator('[data-motion-action=sit]:visible').click();
    }
    await page
      .locator(own + live + '[data-motion=idle]')
      .waitFor({ state: 'attached' });
  }
  await page.bringToFront();
  await page
    .waitForFunction(
      (handle) => handle.frames.some((f) => f.action === 'idle' && f.n === 3),
      trace,
      { polling: 'raf', timeout: 10000 }
    )
    .catch(async (error) => {
      report.actionSamples = await trace.evaluate((s) => s.frames);
      throw error;
    });
  const actions = await stopWatch(trace);
  report.played = Object.fromEntries(
    ['dance', 'bow', 'sit', 'idle'].map((a) => [
      a,
      unique(actions.filter((s) => s.action === a).map((s) => s.n)).sort(),
    ])
  );
  for (const [a, n] of [
    ['dance', 6],
    ['bow', 4],
    ['sit', 2],
    ['idle', 4],
  ])
    assert.equal(report.played[a].length, n);
  report.desktopTree = await treeCheck(page, false);
  const otherOutfit = await preset(page, '바닷가 산책');
  assert.equal(otherOutfit.look.top, 'sailor');
  assert.equal(otherOutfit.equippedId, base.equippedId);
  await shown(friend, peer, otherOutfit.look);
  await page
    .locator(stage)
    .screenshot({ path: path.join(out, 'seaside-outfit.png') });
  await preset(page, '봄날의 소풍');
  const bare = await wear(page, (dialog) =>
    dialog.locator('[data-avatar-part=hat] [data-avatar-value=none]').click()
  );
  assert.deepEqual(bare.look, { ...base.look, hat: 'none' });
  await shown(friend, peer, bare.look);
  await page.context().close();
  const phone = await login(browser, student, true, report);
  assert.deepEqual((await state(phone)).look, bare.look);
  const bareSprite = await shown(phone, own, bare.look);
  assert.equal(await bareSprite.getAttribute('data-atlas'), 'parts.png');
  await phone
    .locator(stage)
    .screenshot({ path: path.join(out, 'mobile-bare.png') });
  report.mobile = await measure(phone);
  const profile = await phone.context().newPage();
  await profile.goto(origin + '/student/profile', {
    waitUntil: 'domcontentloaded',
  });
  await shown(profile, '[data-avatar-portrait]', bare.look);
  await profile.close();
  const dialog = await wardrobe(phone);
  await shown(phone, '[data-avatar-preview]', bare.look);
  await dialog
    .locator('[data-avatar-preview]')
    .screenshot({ path: path.join(out, 'wardrobe-bare.png') });
  await dialog
    .locator('[data-avatar-part=hat] [data-avatar-value=beret]')
    .click();
  await save(dialog);
  await shown(phone, own, base.look);
  await shown(friend, peer, base.look);
  report.mobileTree = await treeCheck(phone, true);
  const touchTrace=await watch(phone);
  await walkWithCamera(phone,{x:812,y:711},true);
  await walkWithCamera(phone,{x:794,y:610},true);
  await walkWithCamera(phone,{x:566,y:537},true);
  await phone.locator('[data-motion-action=wave]:visible').tap();
  await phone.locator(own+live+'[data-motion=wave][data-frame="3"]').waitFor({state:'attached'});
  await phone.locator(stage).screenshot({path:path.join(out,'mobile-wave.png')});
  await phone.locator(own+live+'[data-motion=idle]').waitFor({state:'attached'});
  const touched=await stopWatch(touchTrace);
  const mobileWave=touched.filter(s=>s.action==='wave');
  report.mobilePicnic=await measure(phone);
  report.touch={walkFrames:unique(touched.filter(s=>s.action==='walk').map(s=>s.n)).sort(),
    waveFrames:unique(mobileWave.map(s=>s.n)),direction:mobileWave.at(-1).direction,
    stationaryPositions:unique(mobileWave.map(s=>[s.x,s.y].join(',')))};
  assert.equal(report.touch.walkFrames.length,8);
  assert.deepEqual(report.touch.waveFrames,[0,1,2,3,4,5]);
  assert.equal(report.touch.direction,touched.filter(s=>s.action==='walk').at(-1).direction);
  assert.equal(report.touch.stationaryPositions.length,1);
  await phone.context().close();
  const relog = await login(browser, student, false, report);
  const restored = await state(relog);
  assert.equal(restored.equippedId, base.equippedId);
  assert.deepEqual(restored.look, base.look);
  assert.equal(restored.balance, base.balance);
  await shown(relog, own, restored.look);
  report.restore = {
    instance: restored.equippedId,
    balance: restored.balance,
    otherOutfit: otherOutfit.look,
    hatOffAfterLogin: bare.look,
    hatOnAfterLogin: restored.look,
    surfaces: ['plaza', 'wardrobe', 'profile', 'second student plaza'],
  };
  await friend.context().close();
  await relog.context().close();
}
async function main() {
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(origin).hostname));
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH ||
      'C:/Program Files/Google/Chrome/Application/chrome.exe',
    args: [
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
    ],
  });
  try {
    const report = { browserErrors: [] };
    if (process.argv[2] === 'before' || process.argv[2] === 'checkpoint')
      await checkpoint(browser, process.argv[2], report);
    else {
      try {
        await liveReview(browser, report);
      } finally {
        fs.writeFileSync(
          path.join(out, 'validation.json'),
          JSON.stringify(report, null, 2) + '\n'
        );
      }
    }
    assert.deepEqual(report.browserErrors, []);
    console.log(JSON.stringify(report));
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
