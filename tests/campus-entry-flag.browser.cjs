const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { startLocalCampus } = require('../scripts/dev-campus-local.cjs');
const { plazaStudents } = require('./helpers/campus-fixture.cjs');

const port = Number(process.env.CAMPUS_FLAG_TEST_PORT || 3087);
process.env.CAMPUS_TEST_ORIGIN = 'http://127.0.0.1:' + port;
const { origin, signIn, enter } = require('./helpers/plaza-browser.cjs');
const { connection } = require('./helpers/plaza-social.cjs');

async function main() {
  const output = path.resolve('docs/campus-evidence/student-entry');
  fs.mkdirSync(output, { recursive: true });
  const dataDir = fs.mkdtempSync(path.resolve('.tmp/entry-flag-'));
  const server = await startLocalCampus({ appPort: port, fixturePort: port + 30800, dataDir, distDir: '.tmp/entry-flag-next' });
  let browser;
  try {
    const exe = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
    browser = await chromium.launch({ executablePath: fs.existsSync(exe) ? exe : undefined });
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' });
    await page.route('https://fonts.googleapis.com/**', route => route.fulfill({ contentType: 'text/css', body: '' }));
    await page.goto(origin);
    const side = page.locator('[data-school-sidebar]');
    await side.waitFor();
    await page.locator('header a[href*="/login"]').waitFor();
    await page.getByRole('combobox', { name: /Language|언어/ }).selectOption('ko');
    await page.getByRole('heading', { level: 1, name: /고쌤 학교/ }).waitFor();
    assert.equal(await page.locator('header[data-student-navigation]').count(), 1);
    await page.screenshot({ path: path.join(output, 'guest-dashboard.png') });
    const node = await side.elementHandle();
    await side.locator('a[href="/student/search"]').click();
    await page.waitForURL('**/student/search');
    await page.getByRole('heading', { level: 1, name: /수업/ }).waitFor();
    assert.ok(await node.evaluate(el => el.isConnected));
    assert.equal(await side.locator('a[aria-current="page"]').getAttribute('href'), '/student/search');
    await page.screenshot({ path: path.join(output, 'guest-search.png') });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('navigation', { name: '모바일 하단 메뉴' }).waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.goto(origin + '/signup/student');
    await page.locator('#signup-country:enabled').waitFor();
    assert.equal(await page.locator('#signup-country').inputValue(), 'KR');
    await page.close();

    const errors = { browserErrors: [] };
    const [a, b] = plazaStudents;
    const student = await signIn(browser, a.name, a.email, false, errors);
    await student.goto(origin);
    await student.waitForURL('**/student/dashboard');
    await enter(student);
    const friend = await signIn(browser, b.name, b.email, true, errors);
    await enter(friend);
    await connection(student, 'online');
    await connection(friend, 'online');
    const friendTag = friend.locator('[data-plaza-peer="' + a.id + '"] [data-profile-flag]');
    await friendTag.locator('..').waitFor({ state: 'attached' });
    assert.equal(await friendTag.getAttribute('data-profile-flag'), 'KR');
    await student.getByRole('button', { name: '내 국기', exact: true }).click();
    const dialog = student.getByRole('dialog', { name: '내 국기 설정' });
    await dialog.getByRole('combobox').selectOption('JP');
    await dialog.screenshot({ path: path.join(output, 'chat-flag.png') });
    await dialog.getByRole('button', { name: '국기 저장' }).click();
    await dialog.waitFor({ state: 'hidden' });
    await friend.locator('[data-plaza-peer="' + a.id + '"] [data-profile-flag="JP"]').waitFor({ state: 'attached' });
    await student.reload();
    await connection(student, 'online');
    await student.locator('[data-plaza-player] [data-profile-flag="JP"]').waitFor({ state: 'attached' });
    await friend.locator('[data-open-chat]').click();
    await friend.getByRole('button', { name: '내 국기', exact: true }).click();
    const mobileDialog = friend.getByRole('dialog', { name: '내 국기 설정' });
    await mobileDialog.getByRole('combobox').selectOption('BR');
    await mobileDialog.getByRole('button', { name: '국기 저장' }).click();
    await mobileDialog.waitFor({ state: 'hidden' });
    await student.locator('[data-plaza-peer="' + b.id + '"] [data-profile-flag="BR"]').waitFor({ state: 'attached' });
    assert.deepEqual(errors.browserErrors, []);
    console.log('PASS guest dashboard, persistent desktop/mobile navigation, signup country, in-chat flag changes, peer update, reload');
  } finally {
    await browser?.close();
    await server.stop();
  }
}
main().then(() => process.exit(0)).catch(error => { console.error(error); process.exit(1); });
