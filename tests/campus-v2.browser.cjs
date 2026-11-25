// Exercise the real Next routes and auth forms against a loopback-only Supabase fixture.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');

const rollback = process.argv.includes('--rollback');
const development = rollback || process.argv.includes('--dev');
const appPort = rollback ? 33852 : 33850;
const fixturePort = appPort + 1;
const origin = 'http://localhost:' + appPort;
const api = 'http://127.0.0.1:' + fixturePort;
const shots = path.resolve('.tmp/gossaem-v2/screenshots');
const emptyReport = { upcoming: 0, completed: 0, minutes: 0, lessons: [] };
const password = 'only-for-this-local-fixture';
const student = { id: '10000000-0000-4000-8000-000000000001', name: 'Test Student', role: 'student', email: 'student@campus.invalid' };
const teacher = { id: '20000000-0000-4000-8000-000000000002', name: 'Test Teacher', role: 'teacher', email: 'teacher@campus.invalid' };
const operator = { id: '60000000-0000-4000-8000-000000000006', name: 'Test Operator', role: 'student', email: 'operator@campus.invalid' };
const enrollmentId = '30000000-0000-4000-8000-000000000003';
const sessionId = '40000000-0000-4000-8000-000000000004';
const lesson = {
  id: '50000000-0000-4000-8000-000000000005', teacher_id: teacher.id, teacher_name: teacher.name,
  title: '캠퍼스 테스트 수업', type: 'group', level: '초급', category: '회화', description: 'Local fixture',
  price: 7000, currency: 'KRW', duration_minutes: 50, capacity: 3, supported_languages: ['한국어'],
  scheduling_mode: 'request', sessions: [], next_start: null, image_url: null,
};
const sessionStart = '2030-05-22T09:00:00Z';
const state = { dashboard: 'populated', registrations: 0 };

function profile(account) {
  return { ...account, native_language: 'en', korean_level: 'beginner', avatar_url: null, created_at: '2025-01-01T00:00:00Z' };
}

function authUser(account) {
  return { id: account.id, email: account.email, aud: 'authenticated', role: 'authenticated', identities: [], app_metadata: {}, user_metadata: {}, created_at: '2025-01-01T00:00:00Z' };
}

function startFixture() {
  const sessions = new Map();
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, api);
    const headers = {
      'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, POST, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': req.headers['access-control-request-headers'] || 'authorization, apikey, content-type, x-client-info',
      'Access-Control-Expose-Headers': 'content-range', 'Content-Type': 'application/json',
    };
    function reply(value, status = 200) {
      res.writeHead(status, headers);
      res.end(value === undefined || req.method === 'HEAD' ? undefined : JSON.stringify(value));
    }
    if (req.method === 'OPTIONS') return reply(undefined, 204);
    if (req.headers.origin && req.headers.origin !== origin) return reply({}, 403);
    let raw = '';
    for await (const part of req) raw += part;
    const body = raw ? JSON.parse(raw) : {};
    const account = sessions.get(req.headers.authorization?.replace(/^Bearer /, ''));
    if (url.pathname === '/auth/v1/token' && req.method === 'POST') {
      const login = [student, teacher, operator].find(person => person.email === body.email && body.password === password);
      if (!login) return reply({ code: 'invalid_credentials', message: 'Invalid login credentials' }, 400);
      const token = randomUUID();
      sessions.set(token, login);
      return reply({ access_token: token, refresh_token: randomUUID(), token_type: 'bearer', expires_in: 3600, user: authUser(login) });
    }
    if (url.pathname === '/auth/v1/user') return account ? reply(authUser(account)) : reply({ message: 'No fixture session' }, 401);
    if (url.pathname === '/auth/v1/logout' && req.method === 'POST') {
      sessions.delete(req.headers.authorization?.replace(/^Bearer /, ''));
      return reply(undefined, 204);
    }
    if (url.pathname === '/auth/v1/signup' && body.email === 'admission@campus.invalid') {
      state.registrations++;
      if (body.data?.role !== 'student') return reply({ message: 'Expected student registration metadata' }, 400);
      return reply({ ...authUser({ ...student, email: body.email }), identities: [{ id: student.id }] });
    }
    if (!url.pathname.startsWith('/rest/v1/')) return reply({}, 404);
    const name = url.pathname.split('/').pop();
    if (url.pathname.includes('/rpc/')) {
      if (name === 'public_lesson_catalog') return reply({ items: [lesson], total: 1, categories: ['회화'], levels: ['초급'] });
      if (name === 'search_teachers') return reply({ items: [{
        id: teacher.id, name: teacher.name, avatarUrl: null, avatarIsGenerated: false, headline: '대화 연습',
        specialties: ['회화'], ratingAvg: 0, ratingCount: 0, minPrice: lesson.price, recentBookings: 0, isVerified: true,
      }], total: 1 });
      if (name === 'my_account_restriction') return reply(null);
      if (name === 'admin_is_authorized') return reply(account?.id === operator.id);
      if (name === 'admin_list' && account?.id === operator.id) return reply({ rows: [], total: 0, page: 1, pageSize: 20 });
      if (name === 'my_teacher_application') return reply({ status: 'approved', feedback: '', reviewed_at: sessionStart, updated_at: sessionStart });
      if (name === 'my_next_lesson') return reply(state.dashboard === 'populated' ? { enrollmentId, sessionId, title: lesson.title, teacherName: teacher.name, scheduledAt: sessionStart, durationMinutes: 50 } : null);
      if (name === 'my_learning_report') {
        if (state.dashboard === 'error') return reply({ message: 'Local fixture read failed' }, 503);
        return reply(state.dashboard === 'empty' ? emptyReport : { upcoming: 1, completed: 1, minutes: 50, lessons: [{ id: lesson.id, title: '완료한 테스트 수업', attendance: 'present', scheduledAt: sessionStart }] });
      }
      return reply(null);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return reply({ message: 'Read-only fixture' }, 405);
    let rows = [];
    if (name === 'profiles' && account) rows = [profile(account)];
    if (name === 'account_preferences' && account) rows = [{ time_zone: 'Asia/Seoul' }];
    if (name === 'lesson_sessions' && state.dashboard === 'populated' && url.searchParams.has('enrollments.student_id')) {
      rows = [{ id: sessionId, title: lesson.title, scheduled_at: sessionStart, enrollments: [{ id: enrollmentId }] }];
    }
    if (name === 'enrollments' && url.searchParams.get('id') === 'eq.' + enrollmentId && account?.role === 'student') {
      rows = [{ id: enrollmentId, session_id: sessionId, status: 'pending_payment', reserved_price: lesson.price, reserved_currency: 'KRW',
        lesson_sessions: { title: lesson.title, duration_minutes: 50, scheduled_at: sessionStart, teacher_id: teacher.id, teacher_lesson_id: lesson.id, teacher_lessons: { price: lesson.price, currency: 'KRW' }, profiles: { name: teacher.name } } }];
    }
    headers['Content-Range'] = rows.length ? '0-0/' + rows.length : '*/0';
    return reply(req.headers.accept?.includes('vnd.pgrst.object') ? rows[0] || null : rows);
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(fixturePort, '127.0.0.1', () => resolve(server));
  });
}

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
  const response = await page.goto(origin + route, { waitUntil: 'domcontentloaded', timeout: 90000 });
  assert.ok(response && response.ok(), route + ' returned ' + response?.status());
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
  ['01-student-landing', '/student', /Learn Korean/i, 'main a[href="/signup/student"]'],
  ['02-student-login', '/login', /Welcome to GO SSAEM/i, 'form button[type=submit]'],
  ['03-student-admission', '/signup/student', /Welcome to your new school/i, 'form button[type=submit]'],
  ['04-student-dashboard', '/student/dashboard', /Welcome back/i, 'main a[href="/student/campus"]'],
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
        assert.equal(await page.locator('.school-art-names svg use').count(), 5);
        const lineCounts = await page.locator('.school-art-names > span').evaluateAll(labels => labels.map(label => {
          const range = document.createRange();
          range.selectNodeContents(label.firstChild);
          return range.getClientRects().length;
        }));
        assert.deepEqual(lineCounts, [1, 1, 1, 1, 1], 'Each character name must fit on one line at ' + width);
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

async function verifyBrowser(browser) {
  const errors = [];
  const guest = await openPage(browser, errors);
  await visit(guest, '/student');
  if (rollback) {
    assert.equal(await guest.locator('.school-v2').count(), 0);
    await guest.getByRole('heading', { name: /한국어로 말하고/ }).waitFor();
    await visit(guest, '/login');
    assert.equal(await guest.locator('.school-v2').count(), 0);
    await visit(guest, '/student/search');
    await guest.getByText(lesson.title, { exact: true }).first().waitFor();
    for (const route of ['/student/dashboard', '/student/campus', '/student/campus/preview']) {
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
  await guest.getByRole('heading', { name: /check your inbox/i }).waitFor();
  assert.equal(state.registrations, 1);
  await guest.getByRole('link', { name: /resend verification email/i }).click();
  await guest.waitForURL('**/verify-email');
  await visit(guest, '/student/search');
  await guest.getByText(lesson.title, { exact: true }).first().waitFor();
  await visit(signedIn, '/student/bookings');
  await signedIn.getByRole('heading', { name: '내 예약' }).waitFor();
  await visit(signedIn, '/student/payment?enrollment=' + enrollmentId);
  await signedIn.getByRole('heading', { name: teacher.name + '쌤' }).waitFor();
  assert.ok(await signedIn.getByRole('button', { name: '유료 결제 준비 중' }).isDisabled());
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
  await adminPage.getByRole('heading', { name: '운영 관리' }).waitFor();
  await adminPage.getByText('아직 등록된 데이터가 없습니다.').waitFor();
  assert.equal(await adminPage.locator('.school-v2').count(), 0);
  const preview = await openTab(signedIn.context(), errors);
  await visit(preview, '/student/campus/preview');
  await preview.getByText(student.name, { exact: true }).first().waitFor();
  const logout = await openTab(signedIn.context(), errors);
  await visit(logout, '/student/bookings');
  await logout.getByRole('button', { name: '내 계정 메뉴' }).click();
  await logout.getByRole('button', { name: '로그아웃', exact: true }).click();
  await logout.waitForURL('**/student');
  await signedIn.waitForURL('**/login?**');
  await signedIn.getByText('완료한 테스트 수업', { exact: true }).first().waitFor({ state: 'hidden' });
  await preview.getByText(student.name, { exact: true }).first().waitFor({ state: 'hidden' });
  assert.deepEqual(errors, [], 'Console, hydration or unexpected network errors');
}

(async () => {
  const fixture = await startFixture();
  let next, browser;
  try {
    next = await openApp();
    const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
    browser = await chromium.launch({ executablePath: fs.existsSync(chrome) ? chrome : undefined });
    await verifyBrowser(browser);
    if (!development) {
      // Even a locally preview-enabled bundle must deny this route on a production host.
      const guardPort = 33854;
      const productionHost = await openApp(guardPort, 'production');
      try {
        const denied = await fetch('http://localhost:' + guardPort + '/student/campus/preview');
        assert.equal(denied.status, 404);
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
