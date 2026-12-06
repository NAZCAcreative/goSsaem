// Run against npm run dev:campus-local. Two students with their own 3D characters share the plaza;
// a gesture keeps the direction the student last walked in, on their own screen and on the other one.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');
const { student, plazaStudents, password } = require('./helpers/campus-fixture.cjs');
const { origin, stageSelector, signIn, enter, capture } = require('./helpers/plaza-browser.cjs');
const { own, peer, until } = require('./helpers/plaza-social.cjs');

const fixture = process.env.CAMPUS_FIXTURE_ORIGIN || 'http://127.0.0.1:33855';
const [hana] = plazaStudents;
const report = { origin, browserErrors: [], captures: [] };
const looks = {
  [student.email]: { v: 1, body: 'cute', gender: 'f', face: 'round', skin: 0, hair: 'bob', hairColor: 0, eyes: 'round', eyeColor: 0, brows: 'soft',
    outfit: 'hanbokSkirt', palette: 0, hat: null, glasses: null, bag: null },
  [hana.email]: { v: 1, body: 'idol', gender: 'm', face: 'round', skin: 0, hair: 'comma', hairColor: 0, eyes: 'wide', eyeColor: 0, brows: 'straight',
    outfit: 'hanbokBaji', palette: 0, hat: null, glasses: null, bag: null },
};
const walks = [
  { keys: ['ArrowRight'], facing: 'right' },
  { keys: ['ArrowUp'], facing: 'back' },
  { keys: ['ArrowLeft', 'ArrowDown'], facing: 'front-left' },
  { keys: ['ArrowRight', 'ArrowUp'], facing: 'back-right' },
];

/** Saves the character through the same restricted database function the maker uses. */
async function giveCharacter(email) {
  const post = async (path, body, token) => {
    const response = await fetch(fixture + path, { method: 'POST', body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) } });
    assert.ok(response.ok, path + ' answered ' + response.status);
    return response.json();
  };
  const session = await post('/auth/v1/token?grant_type=password', { email, password });
  await post('/rest/v1/rpc/save_character_look', { p_look: looks[email] }, session.access_token);
}

const figure = node => node.locator('[data-character-sprite]');
async function drawn(node) {
  // The figure is redrawn a few times a second; wait until two readings agree.
  let last = '';
  return until(async () => {
    const now = await figure(node).locator('canvas').evaluate(canvas => {
      const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
      let sum = 0, solid = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 40) { solid++; sum = (sum * 31 + data[i] + data[i + 1] * 3 + data[i + 2] * 7 + i) >>> 0; }
      return solid + ':' + sum;
    });
    const same = now === last && !now.startsWith('0:');
    last = now;
    return same && now;
  }, 'a settled picture of the figure');
}

async function heading(page, step) {
  await page.locator(stageSelector).focus();
  for (const key of step.keys) await page.keyboard.down(key);
  await until(async () => await own(page).getAttribute('data-facing') === step.facing, 'walking ' + step.facing);
  for (const key of step.keys) await page.keyboard.up(key);
  await until(async () => await own(page).getAttribute('data-motion') === 'idle', 'standing still');
  assert.equal(await own(page).getAttribute('data-facing'), step.facing, 'Stopping keeps the heading');
}

async function shows(node, motion, facing, label) {
  await until(async () => await node.getAttribute('data-motion') === motion && await node.getAttribute('data-facing') === facing
    && await figure(node).getAttribute('data-motion') === motion && await figure(node).getAttribute('data-direction') === facing, label);
}

async function main() {
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(origin).hostname));
  await Promise.all(Object.keys(looks).map(giveCharacter));
  const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser = await chromium.launch({ executablePath: fs.existsSync(chrome) ? chrome : undefined });
  try {
    const a = await signIn(browser, student.name, student.email, false, report);
    const b = await signIn(browser, hana.name, hana.email, false, report);
    await Promise.all([enter(a), enter(b)]);
    // Passers-by are drawn like students, so wait for the two real ones by name.
    const seen = peer(b, student);
    await Promise.all([seen.waitFor({ state: 'attached' }), peer(a, hana).waitFor({ state: 'attached' })]);
    await figure(own(a)).waitFor({ state: 'attached' });
    await figure(seen).waitFor({ state: 'attached' });

    const pictures = {};
    for (const step of walks) {
      await heading(a, step);
      await shows(seen, 'idle', step.facing, 'the other screen sees the student stand facing ' + step.facing);
      const standing = await drawn(own(a));
      for (const motion of ['wave', 'bow', 'dance']) {
        await a.locator('[data-motion-action="' + motion + '"]:visible').click();
        await shows(own(a), motion, step.facing, motion + ' facing ' + step.facing);
        await shows(seen, motion, step.facing, motion + ' facing ' + step.facing + ' on the other screen');
        if (motion === 'bow') pictures[step.facing] = await drawn(own(a));
      }
      assert.notEqual(pictures[step.facing], standing, 'The bow is drawn, not the standing figure');
      const seat = a.locator('[data-motion-action="sit"]:visible');
      await seat.click();
      await shows(own(a), 'sit', step.facing, 'sitting down facing ' + step.facing);
      await shows(seen, 'sit', step.facing, 'sitting down facing ' + step.facing + ' on the other screen');
      if (step.facing === 'back-right') { await capture(a, 'plaza-character-sit-back-right', report); await capture(b, 'plaza-character-sit-back-right-peer', report); }
      await seat.click();
      await shows(own(a), 'idle', step.facing, 'standing up still facing ' + step.facing);
    }
    assert.equal(new Set(Object.values(pictures)).size, walks.length, 'Each heading bows in its own direction');
    assert.deepEqual(report.browserErrors, []);
  } finally {
    await browser.close();
  }
  console.log('PASS: 3D characters wave, bow, dance and sit in the direction they last walked, on both screens');
}

main().catch(error => { console.error(error); console.error(JSON.stringify(report.browserErrors)); process.exitCode = 1; });
