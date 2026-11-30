// The before and after shots use trusted inputs in the running game, at its default zoom.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { student } = require('./helpers/campus-fixture.cjs');
const { origin, signIn, enter, position, walkWithCamera, settleCamera } = require('./helpers/plaza-browser.cjs');
const { wardrobe, option, selections, save, connection, leave } = require('./helpers/plaza-social.cjs');
const out = path.join(__dirname, '../docs/campus-evidence/spring-avatar');
const version = process.argv[2];
const report = { browserErrors: [], devices: {} };
const target = { x: 755, y: 814 };
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function run(browser, mobile) {
  const device = mobile ? 'mobile' : 'desktop';
  const page = await signIn(browser, student.name, student.email, mobile, report);
  try {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await enter(page);
    await connection(page, 'online');
    const actor = page.locator('[data-plaza-player]');
    const stage = page.locator('[data-plaza-stage]');
    const map = stage.locator('..');
    const center = page.getByRole('button', { name: '내 위치 · Center on me' });
    const trigger = async (button) => (mobile ? button.tap() : button.click());
    let dialog = await wardrobe(page);
    const initialLook = await selections(dialog);
    if (version === 'after' && initialLook.top !== 'varsity') {
      await dialog.getByRole('button', { name: '봄 캠퍼스 학생', exact: true }).click();
      await save(dialog);
    } else await dialog.locator('[data-avatar-cancel]').click();
    await trigger(center);
    await walkWithCamera(page, { x: 755, y: 765 }, mobile);
    await trigger(center);
    const steps = await walkWithCamera(page, target, mobile);
    await trigger(center);
    await settleCamera(page);
    const stopped = await position(page);
    await pause(350);
    assert.deepEqual(await position(page), stopped, 'Feet must stay at the point where the walk ended');
    const camera = await page.locator('[data-plaza-world]').evaluate((el) => getComputedStyle(el).transform);
    const shot = (name, locator = map) =>
      locator.screenshot({ path: path.join(out, device + '-' + name + '.png') });
    await shot(version + '-idle');
    const wave = page.locator('[data-motion-action="wave"]:visible');
    await trigger(wave);
    await actor.locator('[data-avatar-sprite][data-motion="wave"]').waitFor({ state: 'visible' });
    await pause(390);
    await shot(version);
    const framing = await actor.evaluate((el) => {
      const canvas = el.querySelector('canvas'),
        box = canvas.getBoundingClientRect(),
        data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      let alpha = 3;
      while (alpha < data.length && data[alpha] < 128) alpha += 4;
      const tag = el.querySelector('[data-plaza-name-tag]') ?? [...el.querySelectorAll('span')].find(
        (node) => !node.childElementCount && node.textContent === 'Test Student'
      );
      return {
        tagGap:
          box.top +
          (Math.floor(alpha / 4 / canvas.width) * box.height) / canvas.height -
          tag.getBoundingClientRect().bottom,
      };
    });
    assert.ok(framing.tagGap > 1, 'Name touches the cap');
    const data = { initialLook, foot: stopped, camera, walkSamples: steps.length, ...framing };
    if (version === 'after') {
      const baseline = JSON.parse(fs.readFileSync(path.join(out, 'before.json'), 'utf8')).devices[device];
      assert.ok(
        Math.hypot(stopped.x - baseline.foot.x, stopped.y - baseline.foot.y) < 0.05,
        'Comparison ground coordinate changed'
      );
      assert.equal(camera, baseline.camera, 'Camera changed between captures');
      await actor.locator('[data-avatar-sprite][data-motion="idle"]').waitFor({ state: 'visible' });
      const tagToggle = page.getByRole('button', { name: '이름표 숨기기', exact: true });
      await trigger(tagToggle);
      await trigger(wave);
      await pause(390);
      await shot('no-tag');
      await trigger(page.getByRole('button', { name: '이름표 보이기', exact: true }));
      await actor.locator('[data-avatar-sprite][data-motion="idle"]').waitFor({ state: 'visible' });
      await page.waitForFunction(
        () => document.querySelector('[data-plaza-player] [data-avatar-sprite]')?.dataset.blink === 'closed',
        undefined,
        { timeout: 10000, polling: 'raf' }
      );
      await page.waitForFunction(
        () => document.querySelector('[data-plaza-player] [data-avatar-sprite]')?.dataset.blink === 'open'
      );
      dialog = await wardrobe(page);
      const signature = await selections(dialog);
      assert.deepEqual(
        [
          signature.model,
          signature.hair,
          signature.hat,
          signature.top,
          signature.bottom,
          signature.shoes,
          signature.accessory,
        ],
        ['ken', 'curtains', 'olive', 'varsity', 'cocoa', 'loafers', 'bookbag']
      );
      await option(dialog, 'hat', 'none').click();
      await save(dialog);
      await actor.locator('[data-avatar-sprite][data-avatar-hat="none"] canvas').waitFor();
      await map.locator('[data-avatar-portrait] [data-avatar-hat="none"] canvas').waitFor();
      await shot('barehead');
      dialog = await wardrobe(page);
      await option(dialog, 'hat', 'olive').click();
      await save(dialog);
      const equipped = actor.locator('[data-avatar-sprite][data-avatar-hat="olive"]');
      await equipped.waitFor();
      const portrait = map.locator('[data-avatar-portrait] [data-avatar-hat="olive"]');
      assert.equal(
        await equipped.getAttribute('data-avatar-look'),
        await portrait.getAttribute('data-avatar-look')
      );
      await actor.locator('[data-blink="open"]').waitFor();
      const match = await map.evaluate((root) => {
        function pixels(selector) {
          const canvas = document.createElement('canvas');
          canvas.width = 112;
          canvas.height = 140;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(root.querySelector(selector), 0, 0, 112, 140);
          return ctx.getImageData(0, 0, 112, 140).data;
        }
        const scene = pixels('[data-plaza-player] canvas'),
          portrait = pixels('[data-avatar-portrait] canvas');
        let union = 0,
          same = 0,
          difference = 0;
        for (let i = 0; i < scene.length; i += 4) {
          const a = scene[i + 3] > 128,
            b = portrait[i + 3] > 128;
          if (a || b) union++;
          if (a && b) {
            same++;
            for (let c = 0; c < 3; c++) difference += Math.abs(scene[i + c] - portrait[i + c]);
          }
        }
        return { silhouette: same / union, colourDifference: difference / (3 * same) };
      });
      assert.ok(match.silhouette > 0.95 && match.colourDifference < 8, JSON.stringify(match));
      data.portrait = match;
      assert.deepEqual(await position(page), stopped);
      dialog = await wardrobe(page);
      await dialog.getByRole('button', { name: '코디', exact: true }).click();
      await dialog
        .locator('[data-avatar-preview]')
        .getByRole('button', { name: '손 흔들기', exact: true })
        .click();
      await pause(390);
      assert.equal(
        await dialog.locator('[data-avatar-preview] [data-avatar-sprite]').getAttribute('data-avatar-look'),
        await equipped.getAttribute('data-avatar-look')
      );
      await shot('wardrobe', dialog);
      const preview = dialog.locator('[data-avatar-preview]');
      await preview.getByRole('button', { name: '서기', exact: true }).click();
      await preview.getByRole('button', { name: '얼굴 확대', exact: true }).click();
      await shot('face-detail', preview);
      await preview.getByRole('button', { name: '의상 확대', exact: true }).click();
      await shot('outfit-detail', preview);
      await dialog.locator('[data-avatar-cancel]').click();
      data.equipped = signature;
      // The shareable scene walks the real student to the comparison point and
      // performs a single greeting, leaving the regular map controls available.
      await page.goto(origin + '/student/campus/plaza?greeting=1', { waitUntil: 'domcontentloaded' });
      await actor.locator('[data-motion="wave"][data-composite="ready"]').waitFor({ state: 'visible' });
      await trigger(center);
      await pause(370);
      await shot('fountain');
      assert.deepEqual(await position(page), target);
    }
    report.devices[device] = data;
    await leave(page);
  } finally {
    await page.context().close();
  }
}
async function main() {
  assert.ok(['before', 'after'].includes(version));
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(origin).hostname));
  fs.mkdirSync(out, { recursive: true });
  const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser = await chromium.launch({ executablePath: fs.existsSync(chrome) ? chrome : undefined });
  try {
    for (const mobile of [false, true]) await run(browser, mobile);
    assert.deepEqual(report.browserErrors, []);
    fs.writeFileSync(path.join(out, version + '.json'), JSON.stringify(report, null, 2) + '\n');
    console.log(JSON.stringify(report.devices));
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
