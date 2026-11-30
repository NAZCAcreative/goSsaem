// The local student preview and its Supabase fixture must already be running.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');

const origin = 'http://localhost:3005';
const studentName = 'Test Student';
const completedLesson = '완료한 테스트 수업';
const englishEntry = 'Try as a test student';
const koreanEntry = '로컬 테스트 학생으로 입장';

async function openGuestPage(browser, failures) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, locale: 'en-US', reducedMotion: 'reduce',
  });
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) return route.continue();
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' });
    if (['data:', 'blob:'].includes(url.protocol)) return route.continue();
    failures.push('Unexpected request outside this local preview: ' + url.origin);
    return route.abort();
  });
  const page = await context.newPage();
  page.on('pageerror', error => failures.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') failures.push(new URL(page.url()).pathname + ' — ' + message.text());
  });
  page.on('response', response => {
    if (response.status() >= 400) {
      failures.push(response.request().method() + ' ' + new URL(response.url()).pathname + ' returned ' + response.status());
    }
  });
  return page;
}

async function go(page, pathname) {
  const response = await page.goto(origin + pathname, { waitUntil: 'domcontentloaded' });
  assert.ok(response?.ok(), 'Could not open ' + pathname + ' on localhost:3005; HTTP ' + response?.status());
}

async function checkNarrowButton(page, label) {
  const button = page.getByRole('button', { name: label, exact: true });
  try {
  // The first visit after starting Next dev compiles the route and its browser chunks.
  await button.click({ trial: true, timeout: 45000 });
  } catch (error) {
    const titles = await page.getByRole('heading').allTextContents();
    throw new Error('Cannot use "' + label + '" at ' + page.url() + '. Headings: ' + titles.slice(0, 4).join(' / '), { cause: error });
  }
  const box = await button.boundingBox();
  assert.ok(box && box.x >= -1 && box.x + box.width <= 391, 'Entry button must fit the 390px viewport');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Page must not overflow horizontally');
  return button;
}

async function checkDashboard(page) {
  await page.waitForURL(url => url.origin === origin && url.pathname === '/student/dashboard');
  await page.getByRole('heading', { level: 1, name: new RegExp(studentName) }).waitFor();
  await page.getByRole('link', { name: completedLesson, exact: true }).waitFor();
}

async function checkLandingEntry(browser, failures) {
  const page = await openGuestPage(browser, failures);
  try {
    await go(page, '/student');
    await checkNarrowButton(page, englishEntry);
    await page.getByRole('combobox', { name: 'Language', exact: true }).selectOption('ko');
    const entry = await checkNarrowButton(page, koreanEntry);
    fs.mkdirSync('.tmp/gossaem-v2', { recursive: true });
    await page.screenshot({ path: '.tmp/gossaem-v2/local-student-entry-390.png', animations: 'disabled' });
    await entry.click();
    await checkDashboard(page);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await checkDashboard(page);
    await go(page, '/student/campus/preview?room=plaza');
    await page.getByRole('heading', { name: '학생 프로필', exact: true }).waitFor();
    await page.getByText(studentName, { exact: true }).first().waitFor();
    await go(page, '/student');
    await page.locator('main a[href="/student/dashboard"]').first().waitFor();
    assert.equal(await page.getByRole('button', { name: koreanEntry, exact: true }).count(), 0);
    console.log('Landing entry, Korean button at 390px, student dashboard, refresh, campus profile and signed-in entry visibility passed');
  } finally {
    await page.context().close();
  }
}

async function checkLoginReturn(browser, failures) {
  const page = await openGuestPage(browser, failures);
  try {
    await go(page, '/login?role=teacher');
    await page.locator('form input[type=email]').waitFor();
    assert.equal(await page.getByRole('button', { name: /Try as a test student|로컬 테스트 학생으로 입장/ }).count(), 0);
    await go(page, '/login?next=%2Fstudent%2Fbookings');
    const entry = await checkNarrowButton(page, englishEntry);
    await entry.click();
    await page.waitForURL(url => url.origin === origin && url.pathname === '/student/bookings');
    await page.getByRole('heading', { name: 'My bookings', exact: true }).waitFor();
    await page.getByRole('combobox', { name: 'Language', exact: true }).selectOption('ko');
    await page.getByRole('heading', { name: '내 예약', exact: true }).waitFor();
    const bookings = page.locator('main article');
    await bookings.filter({ hasText: '캠퍼스 테스트 수업' }).waitFor();
    const completed = bookings.filter({ hasText: completedLesson });
    await completed.waitFor();
    assert.equal(await bookings.count(), 2);
    await completed.getByRole('link', { name: '예약 상세', exact: true }).click();
    await page.getByRole('heading', { name: completedLesson, exact: true }).waitFor();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: completedLesson, exact: true }).waitFor();
    await page.getByText(/Test Teacher 쌤\s*·\s*수업 완료/).waitFor();
    console.log('Teacher login separation, return to both sample bookings, completed lesson detail and refresh passed');
  } finally {
    await page.context().close();
  }
}

(async () => {
  const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser = await chromium.launch({ executablePath: fs.existsSync(chrome) ? chrome : undefined });
  const failures = [];
  try {
    await checkLandingEntry(browser, failures);
    await checkLoginReturn(browser, failures);
    assert.deepEqual([...new Set(failures)], [], 'Unexpected browser errors or external requests');
  } catch (error) {
    if (failures.length) console.error('Browser diagnostics:', [...new Set(failures)]);
    throw error;
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
