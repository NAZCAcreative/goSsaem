// Capture trusted walk, turn and wardrobe controls at the same fountain location.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright');
const sharp = require('sharp');
const { plazaStudents, student: seededStudent } = require('./helpers/campus-fixture.cjs');
const {
  signIn,
  enter,
  walkWithCamera,
  position,
  settleCamera,
  origin,
} = require('./helpers/plaza-browser.cjs');
const { wardrobe, save, option, connection } = require('./helpers/plaza-social.cjs');
const revision = process.argv[2];
const out = path.resolve(__dirname, '../docs/campus-evidence/ken-picnic-v1');
const target = { x: 755, y: 814 };
const angles = [
  ['front', '앞', { x: 755, y: 767 }],
  ['left', '옆', { x: 815, y: 814 }],
  ['back', '뒤', { x: 755, y: 865 }],
];

async function recordGreeting(page, stage) {
  const frames = [],
    client = await page.context().newCDPSession(page);
  const dir = fs.mkdtempSync(path.resolve('.tmp/ken-wave-'));
  const bounds = await stage.boundingBox();
  await walkWithCamera(page, { x: 755, y: 755 });
  await client.send('Page.enable');
  client.on('Page.screencastFrame', ({ sessionId, data, metadata }) => {
    void client.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    const file = 'frame-' + String(frames.length).padStart(4, '0') + '.jpg';
    fs.writeFileSync(path.join(dir, file), Buffer.from(data, 'base64'));
    frames.push({ file, time: metadata.timestamp });
  });
  await client.send('Page.startScreencast', { format: 'jpeg', quality: 91, everyNthFrame: 1 });
  let foot;
  try {
    await walkWithCamera(page, target);
    foot = await position(page);
    await page.waitForTimeout(300);
    assert.deepEqual(await position(page), foot, 'Feet slipped on stopping');
    await page.locator('[data-motion-action="wave"]:visible').click();
    await page.locator('[data-plaza-player] [data-motion="wave"]').waitFor();
    await page.locator('[data-plaza-player] [data-motion="idle"]').waitFor();
    assert.deepEqual(await position(page), foot, 'The greeting moved the feet');
  } finally {
    await client.send('Page.stopScreencast');
    await client.detach();
  }
  assert.ok(frames.length >= 10);
  const list = frames
    .map(
      (f, i) =>
        "file '" + f.file + "'\nduration " + Math.max(0.016, (frames[i + 1]?.time ?? f.time + 0.2) - f.time),
    )
    .join('\n');
  const concat = path.join(dir, 'frames.txt');
  fs.writeFileSync(concat, list + "\nfile '" + frames.at(-1).file + "'\n");
  const even = (n) => Math.floor(n / 2) * 2;
  execFileSync('ffmpeg', [
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-f',
    'concat',
    '-safe',
    '0',
    '-i',
    concat,
    '-vf',
    'crop=' +
      even(bounds.width) +
      ':' +
      even(bounds.height) +
      ':' +
      even(bounds.x) +
      ':' +
      even(bounds.y) +
      ',fps=25',
    '-an',
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-crf',
    '19',
    '-movflags',
    '+faststart',
    path.join(out, 'walk-stop-wave.mp4'),
  ]);
  return { capturedFrames: frames.length, seconds: frames.at(-1).time - frames[0].time, foot };
}

async function comparisonSheet() {
  const panelWidth = 238,
    gap = 8,
    left = 140;
  const rows = [
    ['before', 'plaza', '광장 · 수정 전', 142],
    ['after', 'plaza', '광장 · 수정 후', 142],
    ['before', 'wardrobe', '옷장 · 수정 전', 211],
    ['after', 'wardrobe', '옷장 · 수정 후', 211],
  ];
  const width = left + 3 * (panelWidth + gap) + 8,
    height = 118 + rows.reduce((n, row) => n + row[3] + gap, 0);
  const layers = [];
  let labels = '<text x="22" y="38" font-size="25" font-weight="bold">켄 · 봄날의 소풍</text>';
  labels +=
    '<text x="22" y="65" font-size="15">광장 기본 줌과 옷장 전신 보기 · 같은 위치, 같은 카메라</text>';
  for (const [i, , label] of [
    [0, null, '정면'],
    [1, null, '옆면'],
    [2, null, '뒷면'],
  ])
    labels +=
      '<text x="' +
      (left + i * (panelWidth + gap) + panelWidth / 2) +
      '" y="94" text-anchor="middle">' +
      label +
      '</text>';
  let top = 106;
  for (const [version, screen, label, h] of rows) {
    labels += '<text x="20" y="' + (top + h / 2) + '">' + label + '</text>';
    for (const [i, [heading]] of angles.entries()) {
      const image = sharp(path.join(out, version + '-' + screen + '-' + heading + '.webp'));
      const crop =
        screen === 'plaza'
          ? { left: 250, top: 392, width: panelWidth, height: h }
          : { left: 38, top: 35, width: panelWidth, height: h };
      layers.push({
        input: await image.extract(crop).png().toBuffer(),
        left: left + i * (panelWidth + gap),
        top,
      });
    }
    top += h + gap;
  }
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    width +
    '" height="' +
    height +
    '"><g fill="#304a39" font-family="Malgun Gothic,sans-serif" font-size="16">' +
    labels +
    '</g></svg>';
  await sharp({ create: { width, height, channels: 3, background: '#f9f7ed' } })
    .composite([...layers, { input: Buffer.from(svg) }])
    .webp({ quality: 95 })
    .toFile(path.join(out, 'comparison.webp'));
}

async function main() {
  assert.ok(['before', 'after'].includes(revision));
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(origin).hostname));
  fs.mkdirSync(out, { recursive: true });
  const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser = await chromium.launch({ executablePath: fs.existsSync(chrome) ? chrome : undefined });
  const report = { browserErrors: [], views: {} };
  try {
    const student = revision === 'before' ? plazaStudents[2] : seededStudent;
    const page = await signIn(browser, student.name, student.email, false, report);
    await enter(page);
    await connection(page, 'online');
    const actor = page.locator('[data-plaza-player]');
    const stage = page.locator('[data-plaza-stage]');
    const sprite = actor.locator('[data-avatar-sprite]');
    if (revision === 'before') {
      const dialog = await wardrobe(page);
      await option(dialog, 'model', 'ken').click();
      await dialog.getByRole('button', { name: '봄날의 소풍', exact: true }).click();
      if (await dialog.locator('[data-avatar-save]').isEnabled()) await save(dialog);
      else await dialog.locator('[data-avatar-cancel]').click();
    } else {
      const dialog = await wardrobe(page);
      const owned = dialog.getByLabel('소유 아바타');
      await owned.selectOption({ index: 1 });
      await dialog.getByRole('button', { name: '봄날의 소풍', exact: true }).click();
      if (await dialog.locator('[data-avatar-save]').isEnabled()) await save(dialog);
      else await dialog.locator('[data-avatar-cancel]').click();
    }
    await page.getByRole('button', { name: '이름표 숨기기', exact: true }).click();
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    for (const [heading, , start] of angles) {
      await walkWithCamera(page, start);
      await walkWithCamera(page, target);
      await page.getByRole('button', { name: '내 위치 · Center on me' }).click();
      await settleCamera(page);
      await actor.locator('[data-motion="idle"][data-blink="open"]').waitFor();
      assert.equal(await actor.getAttribute('data-facing'), heading);
      const foot = await position(page);
      assert.ok(Math.hypot(foot.x - target.x, foot.y - target.y) < 1);
      const camera = await page
        .locator('[data-plaza-world]')
        .evaluate((el) => getComputedStyle(el).transform);
      const look = await sprite.getAttribute('data-avatar-look');
      if (revision === 'after') {
        assert.ok(look.includes('ken-picnic-v1'), look);
        const previous = JSON.parse(fs.readFileSync(path.join(out, 'before.json'))).views[heading].camera;
        const matrix = (value) => value.slice(7, -1).split(',').map(Number);
        matrix(camera).forEach((value, i) =>
          assert.ok(
            Math.abs(value - matrix(previous)[i]) < (i >= 4 ? 0.25 : 0.000001),
            camera + ' vs ' + previous,
          ),
        );
      }
      report.views[heading] = { foot, camera, look };
      await sharp(await stage.screenshot())
        .webp({ quality: 93 })
        .toFile(path.join(out, revision + '-plaza-' + heading + '.webp'));
    }
    if (revision === 'after') report.video = await recordGreeting(page, stage);
    const dialog = await wardrobe(page);
    const preview = dialog.locator('[data-avatar-preview]');
    for (const [heading, label] of angles) {
      await preview.getByRole('button', { name: label, exact: true }).click();
      await sharp(await preview.screenshot())
        .webp({ quality: 94 })
        .toFile(path.join(out, revision + '-wardrobe-' + heading + '.webp'));
    }
    if (revision === 'after') {
      await preview.getByRole('button', { name: '앞', exact: true }).click();
      await preview.getByRole('button', { name: '얼굴 확대' }).click();
      await sharp(await preview.screenshot())
        .webp({ quality: 95 })
        .toFile(path.join(out, 'face-detail.webp'));
      await preview.getByRole('button', { name: '옆', exact: true }).click();
      await preview.getByRole('button', { name: '의상 확대' }).click();
      await sharp(await preview.screenshot())
        .webp({ quality: 95 })
        .toFile(path.join(out, 'bag-detail.webp'));
      await preview.getByRole('button', { name: '광장에서 보는 크기' }).click();
      const measured = await preview.locator('[data-avatar-sprite]').boundingBox();
      const actual = await sprite.boundingBox();
      assert.ok(Math.abs(measured.width - actual.width) < 1, JSON.stringify({ measured, actual }));
      report.mapPreviewWidth = { preview: measured.width, plaza: actual.width };
    }
    assert.deepEqual(report.browserErrors, []);
    fs.writeFileSync(path.join(out, revision + '.json'), JSON.stringify(report, null, 2) + '\n');
    if (fs.existsSync(path.join(out, 'before.json')) && fs.existsSync(path.join(out, 'after.json')))
      await comparisonSheet();
  } finally {
    await browser.close();
  }
}
(process.argv[2] === 'sheet' ? comparisonSheet() : main()).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
