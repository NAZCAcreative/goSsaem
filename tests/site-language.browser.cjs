// Run against the local campus development server (npm run dev:campus-local).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3005';

const routes = [
  '/', '/student/search', '/student/teachers', '/teacher', '/faq', '/guide', '/teach',
  ...['terms', 'privacy', 'community', 'refunds', 'teachers'].map(slug => '/policies/' + slug),
  '/signup', '/signup/student', '/signup/teacher', '/login?role=student', '/login?role=teacher',
  '/forgot-password', '/verify-email', '/reset-password', '/support', '/missing-language-test',
];

async function remainingKorean(page) {
  return page.evaluate(() => {
    const found = new Set();
    const elements = document.querySelectorAll('body *');
    for (const element of elements) {
      if (element.tagName === 'SCRIPT' || element.tagName === 'STYLE' ||
          element.closest('nextjs-portal,[translate=no],[lang=ko]') ||
          !element.getClientRects().length || getComputedStyle(element).visibility === 'hidden') continue;
      const strings = [...element.childNodes].filter(node => node.nodeType === Node.TEXT_NODE).map(node => node.textContent);
      for (const attr of ['title', 'alt', 'aria-label', 'placeholder', 'aria-valuetext']) strings.push(element.getAttribute(attr));
      for (const value of strings) if (value && /[가-힣]/.test(value)) found.add(value.trim());
    }
    return [...found];
  });
}

(async () => {
  const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser = await chromium.launch({ executablePath: fs.existsSync(chrome) ? chrome : undefined });
  try {
    const context = await browser.newContext({ locale: 'ko-KR' });
    await context.route('**/fonts.googleapis.com/**', route => route.fulfill({ contentType: 'text/css', body: '' }));
    const errors = [];
    context.on('page', tab => tab.on('pageerror', error => errors.push(new URL(tab.url()).pathname + ' ' + error.message)));
    const page = await context.newPage();
    await page.goto(base + '/faq');
    await page.getByRole('heading', { name: 'Frequently asked questions' }).waitFor();
    const picker = page.locator('select:visible').filter({ has: page.locator('option[value="ko"]') }).first();
    await picker.selectOption('ko');
    await page.getByRole('heading', { name: '자주 묻는 질문' }).waitFor();
    await page.reload();
    assert.equal(await page.locator('html').getAttribute('lang'), 'ko');
    await page.getByRole('heading', { name: '자주 묻는 질문' }).waitFor();
    await page.goto(base + '/guide');
    await page.getByRole('heading', { name: '쌤과 함께 시작하는 한국어' }).waitFor();
    await picker.selectOption('en');
    await page.getByRole('heading', { name: 'Start learning Korean with a teacher' }).waitFor();
    for (const route of routes) {
      const tab = await context.newPage();
      const response = await tab.goto(base + route, { waitUntil: 'domcontentloaded', timeout: 60000 });
      assert.ok(response && response.status() < 500, route + ' returned ' + response?.status());
      await tab.locator('main, h1').first().waitFor({ state: 'attached' });
      if (route === '/signup/student') await tab.locator('form input[type=email]:enabled').waitFor();
      assert.equal(await tab.locator('html').getAttribute('lang'), 'en', route);
      assert.doesNotMatch(await tab.title(), /[가-힣]/, route);
      assert.deepEqual(await remainingKorean(tab), [], route);
      await tab.close();
    }
    assert.deepEqual(errors, []);
    console.log('PASS default English in a Korean browser, saved preference across requests, and visible and accessible copy on ' + routes.length + ' public routes');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
