// Exercise the real Next routes and auth forms against a loopback-only Supabase fixture.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { startCampusFixture, student, teacher, operator, lesson, enrollmentId, password } = require('./helpers/campus-fixture.cjs');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');

const rollback = process.argv.includes('--rollback');
const development = rollback || process.argv.includes('--dev');
const appPort = rollback ? 33852 : 33850;
const fixturePort = appPort + 1;
const origin = 'http://localhost:' + appPort;
const api = 'http://127.0.0.1:' + fixturePort;
const shots = path.resolve('.tmp/gossaem-v2/screenshots');
const state = { dashboard: 'populated', registrations: 0 };

async function openApp(port = appPort, hostEnvironment = 'development') {
  fs.mkdirSync(shots, { recursive: true });
  let cwd = process.cwd();
  if (development) {
    // Next dev generates tsconfig/next-env entries. Keep them in its own source copy.
    cwd = fs.mkdtempSync(path.join(shots, '..', 'dev-source-'));
    for (const item of ['src', 'public', 'scripts', 'package.json', 'next.config.js', 'next-env.d.ts', 'tsconfig.json', 'postcss.config.js', 'tailwind.config.ts', '.eslintrc.json']) {
      fs.cpSync(path.resolve(item), path.join(cwd, item), {recursive: true});
    }
  }
  const log = fs.openSync(path.join(shots, '..', 'next-' + port + '.log'), 'w');
  const next = spawn(process.execPath, [require.resolve('next/dist/bin/next'), development ? 'dev' : 'start', '-H', '127.0.0.1', '-p', String(port)], {
    cwd, windowsHide: true, stdio: ['ignore', log, log],
    env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: api, NEXT_PUBLIC_SUPABASE_ANON_KEY: 'local-fixture',
      PAYMENTS_ENABLED: 'false', PAYMENTS_MODE: 'disabled', NEXT_PUBLIC_TOSS_CLIENT_KEY: '', TOSS_SECRET_KEY: '',
      NEXT_PUBLIC_SCHOOL_V2: String(!rollback), NEXT_PUBLIC_CAMPUS_PREVIEW: String(!rollback),
      VERCEL_ENV: hostEnvironment, NEXT_PUBLIC_VERCEL_ENV: 'development', NEXT_TELEMETRY_DISABLED: '1',
      NEXT_DIST_DIR: '.next' },
  });
  fs.closeSync(log);
  for (let attempts = 0; attempts < 120; attempts++) {
    if (next.exitCode !== null) throw new Error('Next exited during startup. Read .tmp/gossaem-v2/next-' + port + '.log');
    try {
      if ((await fetch('http://localhost:' + port + '/favicon.ico', { signal: AbortSignal.timeout(2000) })).status < 500) return next;
    } catch { /* Next has not opened the port yet. */ }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  next.kill();
  throw new Error('Next did not open its local port');
}

async function openPage(browser, errors, options = {}) {
  const context = await browser.newContext({ reducedMotion: 'reduce', locale: 'en-US', viewport: { width: 1440, height: 900 }, ...options });
  // Exercise application code without contacting font CDNs, OAuth, payment or hosted databases.
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if ([origin, api].includes(url.origin) || ['data:', 'blob:'].includes(url.protocol)) return route.continue();
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' });
    const error = 'Unexpected browser request to ' + url.origin + url.pathname;
    errors.push(error);
    console.error(error);
    return route.abort();
  });
  await context.routeWebSocket('**/realtime/v1/**', () => {});
  return openTab(context, errors);
}

async function openTab(context, errors) {
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  function recordError(message) {
    const detail = new URL(page.url()).pathname + ' — ' + message;
    errors.push(detail);
    console.error(detail);
  }
  page.on('pageerror', err => recordError(err.message));
  page.on('console', message => { if (message.type() === 'error') recordError(message.text()); });
  page.on('request', request => {
    if (request.isNavigationRequest() && new URL(request.url()).searchParams.has('password')) recordError('Credential field appeared in a navigation URL');
  });
  return page;
}

async function visit(page, route) {
  const response = await page.goto(origin + route, { waitUntil: 'load', timeout: 90000 });
  assert.ok(response && response.ok(), route + ' returned ' + response?.status());
  // These fixture pages finish their session and route data requests before we inspect or replace the document.
  await page.waitForLoadState('networkidle');
}

async function signIn(page, account) {
  await visit(page, '/login' + (account.role === 'teacher' ? '?role=teacher' : ''));
  await page.locator('form input[type=email]').waitFor();
  await page.getByRole('status').filter({ hasText: /Checking your session|로그인 상태를 확인/ }).waitFor({ state: 'hidden' });
  await page.locator('form input[type=email]').fill(account.email);
  await page.locator('form input[type=password]').fill(password);
  if (account.role === 'student') assert.equal(await page.locator('form').getAttribute('method'), 'post');
  await page.locator('form input[type=password]').press('Enter');
  try {
    await page.waitForURL('**/' + (account.role === 'teacher' ? 'teacher/home' : 'student/dashboard'), { timeout: 45000 });
  } catch (error) {
    throw new Error('Login did not reach the ' + account.role + ' home. Current route ' + new URL(page.url()).pathname + '. ' + (await page.getByRole('alert').allTextContents()).join(' '), { cause: error });
  }
}

async function verifyServerForms(browser, errors) {
  const page = await openPage(browser, errors, { javaScriptEnabled: false });
  try {
    for (const pathname of ['/login', '/signup/student']) {
      await visit(page, pathname);
      const form = page.locator('form');
      if (!(await form.count())) {
        assert.equal(pathname, '/login', 'Admission has a server-rendered form');
        assert.equal(await page.locator('input[type=password]').count(), 0);
        continue;
      }
      assert.equal(await form.getAttribute('method'), 'post');
      assert.equal(await form.locator('input[name]:enabled').count(), 0);
      assert.ok(await form.locator('input[type=password]').isDisabled());
      assert.ok(await form.locator('button[type=submit]').isDisabled());
    }
  } finally {
    await page.context().close();
  }
}

const screens = [
  ['01-student-landing', '/student', /Welcome to GO SSAEM/i, 'main a[href="/signup/student"]'],
  ['02-student-login', '/login', /Welcome to GO SSAEM/i, 'form button[type=submit]'],
  ['03-student-admission', '/signup/student', /Welcome to your new school/i, 'form button[type=submit]'],
  ['04-student-dashboard', '/student/dashboard', /Welcome back/i, 'main a[href="/student/campus/plaza"]'],
  ['05-campus-room-list', '/student/campus', /Campus/i, 'main a[href*="/student/campus/preview"]'],
  ['06-campus-preview', '/student/campus/preview', /Campus|Plaza|preview/i, 'main a[href="/student/campus"]'],
];

async function captureScreens(guest, signedIn) {
  for (const [name, pathname, title, action] of screens) {
    const page = pathname === '/student/dashboard' ? signedIn : guest;
    await visit(page, pathname);
    await page.getByRole('heading', { level: 1, name: title }).first().waitFor();
    for (const width of [320, 390, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: width < 768 ? 844 : 960 });
      // A real scroll wakes native lazy-loading without changing the SSR DOM during hydration.
      for (const image of await page.locator('img[loading=lazy]').all()) {
        if (await image.isVisible() && !(await image.evaluate(element => element.complete && element.naturalWidth > 0))) await image.scrollIntoViewIfNeeded();
      }
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(Array.from(document.images).filter(image => image.getBoundingClientRect().width > 0).map(image => image.decode().catch(() => {})));
      });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), name + ' overflows at ' + width);
      assert.deepEqual(await page.locator('main img').evaluateAll(images => images.filter(img => img.getBoundingClientRect().width > 0 && !img.naturalWidth).map(img => img.currentSrc)), [], name + ' has broken images');
      if (pathname === '/student') {
        assert.equal(await page.locator('[data-school-workspace="school"]').count(), 1);
        assert.equal(await page.locator('[data-school-sidebar]').isVisible(), width > 900);
        assert.equal(await page.locator('header[data-student-navigation]').count(), 1);
      }
      if (width <= 768 && ['/login', '/signup/student'].includes(pathname)) {
        assert.equal(await page.locator('.school-art-names').isVisible(), false, 'Compact auth illustration has no small captions');
        const scene = await page.locator('.school-art').boundingBox();
        const cast = await page.locator('.school-art-friends').boundingBox();
        assert.ok(cast && scene && cast.width >= 0.39 * scene.width, 'Characters must stay legible on narrow auth screens');
      }
      await page.locator(action).first().click({ trial: true });
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      if (width === 390 && ['/student', '/student/dashboard', '/student/campus'].includes(pathname)) {
        const nav = page.getByRole('navigation', { name: 'Mobile navigation', exact: true });
        assert.ok(await nav.isVisible());
        assert.equal(await nav.getByRole('link').count(), 5);
      }
      const size = width === 1440 ? 'desktop' : width === 390 ? 'mobile' : String(width);
      await page.screenshot({ path: path.join(shots, name + '-' + size + '.png'), fullPage: true, animations: 'disabled' });
    }
    console.log('Rendered ' + name + ' at six widths');
  }
}

// Exercise fresh HTML repeatedly. A single client-side visit cannot expose a first-render race.
async function verifyRepeatedEntry(browser) {
  const errors = [];
  const guest = await openPage(browser, errors);
  const studentPage = await openPage(browser, errors);
  const adminPage = await openPage(browser, errors);
  await signIn(studentPage, student);
  await signIn(adminPage, operator);
  for (let round = 1; round <= 18; round++) {
    await visit(studentPage, '/student/payment?enrollment=' + enrollmentId);
    await studentPage.getByRole('heading', { name: new RegExp(teacher.name) }).waitFor();
    await visit(guest, '/student/campus/preview');
    await guest.getByRole('heading', { level: 1, name: 'Campus Plaza' }).waitFor();
    await visit(adminPage, '/admin?section=members');
    await adminPage.getByRole('heading', { name: 'Operations management' }).waitFor();
    assert.deepEqual(errors, [], 'Console or page errors during fresh entry round ' + round);
  }
  console.log('Verified 54 fresh documents across student payment, campus preview and admin');
}

async function verifyBrowser(browser) {
  const errors = [];
  const guest = await openPage(browser, errors);
  await visit(guest, '/student');
  if (rollback) {
    assert.equal(await guest.locator('.school-v2').count(), 0);
    await guest.getByRole('heading', { name: /Speak Korean/i }).waitFor();
    await visit(guest, '/login');
    assert.equal(await guest.locator('.school-v2').count(), 0);
    await visit(guest, '/student/search');
    await guest.getByText(lesson.title, { exact: true }).first().waitFor();
    for (const route of ['/student/dashboard', '/student/campus', '/student/campus/preview', '/student/campus/plaza']) {
      assert.equal((await guest.request.get(origin + route)).status(), 404, route + ' must be disabled');
    }
    assert.deepEqual(errors, [], 'Legacy console or network errors');
    console.log('Verified legacy landing, login and public search with both flags off');
    return;
  }
  await verifyServerForms(browser, errors);
  await visit(guest, '/student/dashboard');
  assert.equal(new URL(guest.url()).pathname, '/login', 'Guest must be redirected before private data renders');
  await guest.getByRole('link', { name: /forgot.*password/i }).click();
  await guest.waitForURL('**/forgot-password');
  await visit(guest, '/login');
  await guest.locator('form input[type=email]:enabled').waitFor();
  await guest.getByRole('status').filter({ hasText: /Checking your session/i }).waitFor({ state: 'hidden' });
  await guest.getByRole('combobox', { name: 'Language' }).selectOption('ko');
  await guest.getByRole('heading', { name: '고쌤에 오신 것을 환영해요.' }).waitFor();
  await guest.getByRole('combobox', { name: '언어' }).selectOption('en');
  await guest.getByRole('button', { name: /show password/i }).focus();
  await guest.keyboard.press('Enter');
  assert.equal(await guest.locator('input[autocomplete=current-password]').getAttribute('type'), 'text');
  await guest.keyboard.press('Enter');
  assert.equal(await guest.locator('input[autocomplete=current-password]').getAttribute('type'), 'password');
  await visit(guest, '/student');
  await guest.getByRole('button', { name: 'Teachers', exact: true }).click();
  await guest.getByRole('link', { name: /Test Teacher/ }).waitFor();
  const signedIn = await openPage(browser, errors);
  await signIn(signedIn, student);
  await signedIn.getByRole('heading', { name: /test student/i }).waitFor();
  await signedIn.getByText('완료한 테스트 수업', { exact: true }).first().waitFor();
  await captureScreens(guest, signedIn);
  await visit(guest, '/signup/student');
  await guest.getByLabel('Name at school').fill('Admission fixture');
  await guest.getByLabel('Email address').fill('admission@campus.invalid');
  await guest.getByLabel('Password', { exact: true }).fill(password);
  assert.equal(await guest.locator('form').getAttribute('method'), 'post');
  await guest.getByLabel('Password', { exact: true }).press('Enter');
  await guest.getByRole('alert').filter({ hasText: 'Select your nationality.' }).waitFor();
  assert.equal(state.registrations, 0);
  await guest.getByRole('combobox', { name: 'Nationality' }).selectOption('BR');
  const registration = guest.waitForRequest(request => request.method() === 'POST' && new URL(request.url()).pathname === '/auth/v1/signup');
  await guest.getByLabel('Password', { exact: true }).press('Enter');
  assert.equal((await registration).postDataJSON().data.country_code, 'BR');
  await guest.getByRole('heading', { name: /check your inbox/i }).waitFor();
  assert.equal(state.registrations, 1);
  await guest.getByRole('link', { name: /resend verification email/i }).click();
  await guest.waitForURL('**/verify-email');
  await visit(guest, '/student/search');
  await guest.getByText(lesson.title, { exact: true }).first().waitFor();
  await visit(signedIn, '/student/bookings');
  await signedIn.getByRole('heading', { name: 'My bookings' }).waitFor();
  await visit(signedIn, '/student/payment?enrollment=' + enrollmentId);
  await signedIn.getByRole('heading', { name: new RegExp(teacher.name) }).waitFor();
  assert.ok(await signedIn.getByRole('button', { name: 'Paid checkout coming soon' }).isDisabled());
  await visit(guest, '/student/campus');
  for (const room of ['Campus Plaza', 'Student Cafe', 'K-POP Club', 'Library', 'Rooftop Garden', 'Beginner Lounge']) {
    await guest.getByRole('heading', { name: room, exact: true }).waitFor();
  }
  await guest.locator('a[href*="/student/campus/preview"]').filter({ visible: true }).first().click();
  await guest.waitForURL('**/student/campus/preview**');
  const helper = guest.locator('details').filter({ hasText: 'Show meaning' });
  await helper.locator('summary').focus();
  await guest.keyboard.press('Enter');
  assert.ok(await helper.evaluate(details => details.open));
  for (const query of ['room=missing', 'room=plaza&room=library']) {
    assert.equal((await guest.request.get(origin + '/student/campus/preview?' + query)).status(), 404, query);
  }
  await guest.getByRole('link', { name: /leave|exit/i }).click();
  await guest.waitForURL('**/student/campus');
  state.dashboard = 'empty';
  await visit(signedIn, '/student/dashboard');
  await signedIn.getByText(/next booked class will appear/i).waitFor();
  state.dashboard = 'error';
  await visit(signedIn, '/student/dashboard');
  await signedIn.getByRole('button', { name: /try again/i }).first().waitFor();
  state.dashboard = 'populated';
  await signedIn.getByRole('button', { name: /try again/i }).first().click();
  await signedIn.getByText('완료한 테스트 수업', { exact: true }).first().waitFor();
  const teacherPage = await openPage(browser, errors);
  await signIn(teacherPage, teacher);
  assert.equal(await teacherPage.locator('.school-v2').count(), 0);
  await visit(teacherPage, '/student/dashboard');
  assert.notEqual(new URL(teacherPage.url()).pathname, '/student/dashboard');
  await visit(guest, '/admin');
  assert.equal(new URL(guest.url()).pathname, '/login');
  const adminPage = await openPage(browser, errors);
  await signIn(adminPage, operator);
  await visit(adminPage, '/admin?section=members');
  await adminPage.getByRole('heading', { name: 'Operations management' }).waitFor();
  await adminPage.getByText('No records yet.').waitFor();
  assert.equal(await adminPage.locator('.school-v2').count(), 0);
  const preview = await openTab(signedIn.context(), errors);
  await visit(preview, '/student/campus/preview');
  await preview.getByText(student.name, { exact: true }).first().waitFor();
  const logout = await openTab(signedIn.context(), errors);
  await visit(logout, '/student/bookings');
  await logout.getByRole('button', { name: 'My account menu' }).click();
  await logout.getByRole('button', { name: 'Sign out', exact: true }).click();
  await logout.waitForURL('**/student');
  await signedIn.waitForURL('**/login?**');
  await signedIn.getByText('완료한 테스트 수업', { exact: true }).first().waitFor({ state: 'hidden' });
  await preview.getByText(student.name, { exact: true }).first().waitFor({ state: 'hidden' });
  assert.deepEqual(errors, [], 'Console, hydration or unexpected network errors');
}

(async () => {
  const fixture = await startCampusFixture({ port: fixturePort, appPort, testMode: true, state });
  let next, browser;
  try {
    next = await openApp();
    const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
    browser = await chromium.launch({ executablePath: fs.existsSync(chrome) ? chrome : undefined });
    if (process.argv.includes('--repeat-entry')) await verifyRepeatedEntry(browser);
    else await verifyBrowser(browser);
    if (!development) {
      // The static playground remains a preview. The live plaza requires a student.
      const guardPort = 33854;
      const productionHost = await openApp(guardPort, 'production');
      try {
        const base = 'http://localhost:' + guardPort;
        assert.equal((await fetch(base + '/student/campus/preview')).status, 404);
        const guest = await fetch(base + '/student/campus/plaza', { redirect: 'manual' });
        assert.equal(guest.status, 307);
        const login = new URL(guest.headers.get('location'), base);
        assert.equal(login.pathname, '/login');
        assert.equal(login.searchParams.get('next'), '/student/campus/plaza');
      } finally {
        productionHost.kill();
      }
    }
    console.log('Campus browser verification passed');
  } catch (error) {
    for (const context of browser?.contexts() || []) {
      for (const page of context.pages()) {
        console.error('At ' + new URL(page.url()).pathname + ': ' + (await page.locator('body').innerText().catch(() => '')).slice(0, 300));
      }
    }
    throw error;
  } finally {
    await browser?.close();
    if (next) next.kill();
    fixture.closeAllConnections();
    await new Promise(resolve => fixture.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
