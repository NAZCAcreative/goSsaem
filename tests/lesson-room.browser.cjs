// Run with node tests/lesson-room.browser.cjs. All accounts, bookings and notes live on loopback.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');
const { createServerClient } = require('@supabase/ssr');
const { startCampusFixture, student, plazaStudents, teacher, password } = require('./helpers/campus-fixture.cjs');
const { openLessonRoomFixture } = require('./helpers/lesson-room-fixture.cjs');
const { CLASSROOM_LINK } = require('../src/lib/campus/classroom.ts');

const students = [student, plazaStudents[0]];
const extraNotes = [[plazaStudents[1], '오늘 배운 표현, 함께 써 봐요!'], [plazaStudents[2], '시장에 가면 뭐가 맛있어요?']];
const hostname = '127.0.0.1', port = 34635;
const origin = 'http://' + hostname + ':' + port, api = 'http://' + hostname + ':' + (port + 1);
const rpcNames = new Set(['public_lesson_catalog', 'lesson_booking_slots', 'reserve_lesson', 'checkout_free_booking',
  'lesson_room', 'lesson_room_write', 'lesson_room_erase', 'session_access']);

// Use the migrated database for the room and checkout RPCs. Only the PostgREST
// projections used by these pages need adapting to the isolated HTTP fixture.
function lessonRequests(store, failedMeetingLookups) {
  return async ({ name, url, account, body, method }) => {
    if (url.pathname.includes('/rpc/') && rpcNames.has(name)) {
      if (name === 'session_access' && failedMeetingLookups.delete(account?.id)) {
        return { value: { message: 'Meeting lookup unavailable' }, status: 503 };
      }
      try { return { value: await store.rpc(account?.id, name, body) }; }
      catch (error) { return { value: { code: error.code, message: error.message }, status: 400 }; }
    }
    if (!account || method !== 'GET') return;
    const eq = field => url.searchParams.get(field)?.replace(/^eq\./, '') ?? null;
    if (name === 'teacher_lessons') return store.db.query('select * from teacher_lessons where teacher_id=$1 and is_published', [eq('teacher_id')]);
    if (name === 'teacher_profiles' && eq('profile_id') === teacher.id) return { rows: [{ profile_id: teacher.id, profiles: { name: teacher.name } }] };
    if (name === 'lesson_sessions' && account.id === teacher.id && eq('teacher_id') === teacher.id) {
      return store.db.query('select id,title,scheduled_at,capacity,enrolled_count from lesson_sessions where teacher_id=$1 order by scheduled_at,id', [teacher.id]);
    }
    if (name !== 'enrollments') return;
    if (eq('lesson_sessions.type') === 'free_trial') return { rows: [] };
    if (account.id === teacher.id) {
      return store.db.query(`select e.id,e.student_id,json_build_object('name',p.name) as profiles,
        '[]'::json as attendance_records from enrollments e join profiles p on p.id=e.student_id
        join lesson_sessions s on s.id=e.session_id where s.teacher_id=$1 and ($2::uuid is null or s.id=$2)
        and e.status='confirmed'`, [teacher.id, eq('session_id')]);
    }
    const statusFilter = url.searchParams.get('status');
    const statuses = statusFilter?.startsWith('in.(') ? statusFilter.slice(4, -1).split(',')
      : statusFilter?.startsWith('eq.') ? [eq('status')] : null;
    return store.db.query(`select e.*, json_build_object('id',s.id,'title',s.title,'scheduled_at',s.scheduled_at,'status',s.status,
      'duration_minutes',s.duration_minutes,'teacher_lesson_id',s.teacher_lesson_id,'teacher_id',s.teacher_id,
      'profiles',json_build_object('name',p.name),'teacher_lessons',json_build_object('price',l.price,'currency',l.currency)) as lesson_sessions
      from enrollments e join lesson_sessions s on s.id=e.session_id join profiles p on p.id=s.teacher_id
      join teacher_lessons l on l.id=s.teacher_lesson_id where e.student_id=$1 and ($2::uuid is null or e.id=$2)
      and ($3::text[] is null or e.status::text=any($3))`, [account.id, eq('id'), statuses]);
  };
}

async function campusPage(browser, account, errors, options = {}) {
  const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', ...options });
  const cookies = [];
  if (account) {
    const auth = createServerClient(api, 'local-fixture', { cookies: {
      getAll: () => [], setAll: items => cookies.push(...items.map(({ name, value }) => ({ name, value, url: origin }))),
    } });
    const { error } = await auth.auth.signInWithPassword({ email: account.email, password });
    if (error) throw error;
  }
  await context.addCookies([...cookies, { name: 'gossaem-school-language', value: 'en', url: origin }]);
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    // A failed font @import reports an error on the app's entire stylesheet in Chrome.
    if (url.origin === 'https://fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' });
    return [origin, api].includes(url.origin) || ['data:', 'blob:'].includes(url.protocol) ? route.continue() : route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(25000);
  page.setDefaultNavigationTimeout(90000);
  page.on('pageerror', cause => errors.push({ path: new URL(page.url()).pathname,
    error: (cause.stack || cause.message).split('\n').slice(0, 7).join('\n') }));
  return page;
}

async function verifyGuestChat(browser, errors, viewport) {
  const page = await campusPage(browser, null, errors, { viewport });
  const socketEvents = [];
  try {
    // Acknowledge the visitor's local Realtime connection so the real chat UI can send.
    await page.context().routeWebSocket('**/realtime/v1/**', socket => {
      socket.onMessage(message => {
        if (typeof message !== 'string') return;
        const [join, ref, topic, event] = JSON.parse(message);
        socketEvents.push(event);
        if (ref) socket.send(JSON.stringify([join, ref, topic, 'phx_reply', { status: 'ok', response: {} }]));
      });
    });
    await page.goto(origin + '/student');
    const chat = page.locator('[data-gate-chat]');
    const toggle = chat.locator('[data-gate-chat-toggle]');
    const input = chat.locator('[data-gate-chat-input]');
    await input.waitFor();
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true', 'The gate chat starts open');
    assert.equal(await input.evaluate(el => el === document.activeElement), false, 'The open chat waits for the visitor to focus the composer');
    assert.match(await chat.evaluate(el => getComputedStyle(el).backgroundColor), /^rgba\(.+, 0\.\d+\)$/, 'The chat background starts translucent');
    await chat.locator('[data-online=true]').waitFor({ state: 'attached' });
    await toggle.click();
    await input.waitFor({ state: 'hidden' });
    const compact = await chat.boundingBox();
    assert.ok(compact && compact.width * compact.height < viewport.width * viewport.height * .035,
      'The closed chat leaves the map in view');
    await toggle.click();
    const message = 'Hello from the gate!';
    await input.fill(message);
    await input.press('Enter');
    await chat.locator('[data-gate-line][data-own=true]').getByText(message, { exact: true }).waitFor();
    const size = await chat.boundingBox();
    const menu = await page.locator('[data-walk-gate]').boundingBox();
    assert.ok(size && size.x >= 0 && size.y >= 0 && size.x + size.width <= viewport.width + 1
      && size.y + size.height <= viewport.height + 1, 'The open chat fits the viewport');
    assert.ok(menu && (size.x + size.width <= menu.x || size.y + size.height <= menu.y + 1),
      'The chat leaves the gate menu accessible');
    await chat.locator('[data-gate-chat-settings]').click();
    await chat.locator('[data-gate-server]').waitFor();
    assert.equal(await chat.getByText('Visitors only see this while they are here. Nothing is saved.', { exact: true }).count(), 0);
    const slider = chat.locator('[data-gate-transparency]');
    const colors = () => chat.evaluate(el => ({
      surface: getComputedStyle(el).backgroundColor,
      text: getComputedStyle(el.querySelector('[data-gate-chat-toggle]')).color,
    }));
    const original = await colors();
    await slider.press('End');
    await page.waitForFunction(previous => getComputedStyle(document.querySelector('[data-gate-chat]')).backgroundColor !== previous, original.surface);
    const changed = await colors();
    const transparency = await slider.inputValue();
    assert.notEqual(changed.surface, original.surface);
    assert.equal(changed.text, original.text);
    await chat.locator('[data-gate-chat-settings]').click();
    if (viewport.width < 600) {
      await page.screenshot({ path: '.tmp/classroom-notes/guest-chat-mobile.png', animations: 'disabled',
        style: 'nextjs-portal { display: none; }' });
    }
    await input.press('Escape');
    await chat.locator('button[aria-expanded=false]:focus').waitFor();
    assert.equal(await input.count(), 0);
    await page.locator('[data-plaza-stage]').focus();
    await page.keyboard.press('Enter');
    await chat.locator('[data-gate-chat-input]:focus').waitFor().catch(async error => {
      const state = await chat.evaluate(el => ({ open: el.dataset.open, focus: document.activeElement?.outerHTML.slice(0, 140) }));
      throw new Error('Chat shortcut did not focus the message field: ' + JSON.stringify(state), { cause: error });
    });
    await page.reload();
    await input.waitFor();
    await chat.locator('[data-gate-chat-settings]').click();
    assert.equal(await slider.inputValue(), transparency, 'Transparency survives a reload');
  } catch (error) {
    const state = await page.locator('[data-gate-chat]').evaluate(el => ({
      markup: el.outerHTML.slice(0, 800), focused: document.activeElement?.outerHTML.slice(0, 160),
    })).catch(() => null);
    throw new Error('Guest gate at ' + viewport.width + ' px: ' + JSON.stringify({ socketEvents, state, errors }), { cause: error });
  } finally { await page.context().close(); }
}

async function applyForLesson(page, session) {
  await page.goto(origin + '/lessons/' + session.lessonId);
  await page.locator('a[href*="/student/booking/confirm"]').first().click();
  await page.getByRole('button', { name: /예약 확인 단계로 계속하기|continue to confirm booking/i }).click();
  await page.waitForURL('**/student/payment?enrollment=*');
}

async function book(page, session) {
  await applyForLesson(page, session);
  await page.getByRole('button', { name: /무료 예약 확정하기|confirm free (booking|reservation)/i }).click();
  await page.waitForURL('**/student/confirmation?enrollment=*');
}

async function plazaBooking(page, session) {
  await page.goto(origin + '/student/campus/plaza');
  const card = page.locator('[data-my-lesson]:visible').filter({ has: page.locator('a[data-class-room][href$="' + session.id + '"]') });
  const lessonsButton = page.locator('[data-open-lessons]:visible');
  await card.or(lessonsButton).first().waitFor();
  if (!await card.isVisible()) await lessonsButton.click();
  await card.waitFor();
  return card;
}

async function verifyEarlyEntry(page, session) {
  const card = await plazaBooking(page, session);
  const openingRule = /10\s*(minutes|min|분)/i;
  assert.doesNotMatch(await card.innerText(), openingRule);
  await card.locator('[data-enter-lesson]').click();
  const dialog = page.getByRole('dialog').filter({ hasText: openingRule });
  await dialog.waitFor();
  assert.ok(await dialog.getByRole('heading').first().innerText());
  assert.equal(await dialog.locator('a[target="_blank"]').count(), 0);
  assert.equal(Date.parse(await dialog.locator('time').getAttribute('datetime')), Date.parse(session.start) - 10 * 60000);
  const rect = await dialog.boundingBox();
  const { width, height } = page.viewportSize();
  assert.ok(Math.abs(rect.x + rect.width / 2 - width / 2) < 3 && Math.abs(rect.y + rect.height / 2 - height / 2) < 3,
    'The lesson entry notice is centered in the viewport');
  await dialog.getByRole('button', { name: /^(OK|확인)$/i }).click();
  await dialog.waitFor({ state: 'hidden' });
  await card.locator('a[data-class-room]').waitFor();
}

async function enterBookedRoom(page, session) {
  const card = await plazaBooking(page, session);
  await card.locator('a[data-class-room]').click();
  await page.waitForURL('**/student/campus/class/' + session.id);
  const board = page.locator('[data-class-board][data-open=false]');
  const stage = page.locator('[data-plaza-stage]');
  await stage.press('Enter');
  await page.keyboard.insertText('안녕');
  assert.equal(await page.locator('[data-gate-chat-input]:focus').inputValue(), '안녕');
  await page.keyboard.press('Escape');
  assert.ok(await stage.evaluate(el => el === document.activeElement));
  await board.getByRole('button', { expanded: false }).click();
  await page.locator('[data-class-board][data-open=true]').waitFor();
}

async function postStudentNote(page, tab, text) {
  await page.locator('[data-class-tab=' + tab + ']').click();
  const form = page.locator('[data-room-form=' + tab + ']');
  await form.getByRole('textbox').fill(text);
  await form.locator('[type=submit]').click();
  await form.getByRole('status').waitFor();
}

async function postStickyNote(page, opener, text) {
  await page.locator(opener).click();
  const form = page.locator('[data-room-form=guestbook]');
  await form.locator('textarea:focus').waitFor();
  await form.getByRole('textbox').fill(text);
  const viewport = page.viewportSize();
  const mobile = viewport.width < 600;
  if (mobile) {
    assert.ok(await form.getByRole('textbox').evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 16));
    await page.setViewportSize({ width: viewport.width, height: 420 });
  }
  try { await form.locator('[type=submit]').click(); }
  finally { if (mobile) await page.setViewportSize(viewport); }
  await page.locator('[data-wall-note-id]').filter({ hasText: text }).waitFor({ state: 'attached' });
}

function classroomNote(board, author, body) {
  return board.locator('[data-classroom-note="' + author.id + '"]').filter({ hasText: body });
}

async function openMeetingFromRoom(page, sessionId, destination) {
  const link = page.locator('[data-plaza-world] [data-class-lesson-link]');
  await link.waitFor();
  assert.equal(await link.getAttribute('href'), '/student/campus/class/' + sessionId + '/join');
  assert.equal(await link.getAttribute('target'), '_blank');
  const { width, height } = page.viewportSize();
  const rect = await link.boundingBox();
  assert.ok(rect && rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= width + 1 && rect.y + rect.height <= height + 1,
    'A student can see the whole lesson link when entering the classroom');
  await page.context().route(destination, route => route.fulfill({ status: 200, contentType: 'text/html', body: '<title>Fixture meeting</title>' }));
  const [meetingTab] = await Promise.all([page.waitForEvent('popup'), link.click()]);
  await meetingTab.waitForURL(destination);
  await meetingTab.close();
  assert.equal(new URL(page.url()).pathname, '/student/campus/class/' + sessionId);
}

async function verifyStickyNotes(first, board, wish, welcome, greeting, archivedGreeting) {
  const teacherGreeting = '어서 와요, 우리 반!';
  const announcement = '오늘은 시장에서\n인사해 봐요!';
  const chalkboard = first.locator('[data-class-chalkboard]');
  const editor = board.locator('form[data-chalkboard-editor]');
  for (const text of [teacherGreeting, announcement]) {
    await editor.getByRole('textbox').fill(text);
    const saved = board.page().waitForResponse(r => r.url().endsWith('/rpc/lesson_room_write')
      && r.request().postDataJSON()?.p_kind === 'chalkboard');
    await editor.locator('[type=submit]').click();
    assert.equal((await (await saved).json()).status, 200);
    await first.evaluate(() => window.dispatchEvent(new Event('focus')));
    await chalkboard.getByText(text, { exact: true }).waitFor({ state: 'attached' });
  }
  await first.reload();
  await chalkboard.getByText(announcement, { exact: true }).waitFor();
  assert.equal(await first.locator('[data-chalkboard-editor]').count(), 0);
  assert.equal(await first.locator('[data-wall-note="' + teacher.id + '"]').count(), 0);

  const paperColor = card => card.evaluate(el => getComputedStyle(el).backgroundColor);
  const firstColor = await paperColor(classroomNote(board, students[0], greeting));
  const notes = [[students[0], greeting], [students[1], welcome], ...extraNotes];
  const colors = await Promise.all(notes.map(([author, text]) => paperColor(classroomNote(board, author, text))));
  assert.equal(new Set(colors).size, notes.length, 'Each author has a distinct paper color');
  assert.ok(!colors.includes('rgba(0, 0, 0, 0)'), 'Colored paper is visible');
  assert.equal(colors[0], firstColor, 'A new post does not recolor an existing note');
  assert.equal(await paperColor(classroomNote(board, students[0], wish)), colors[0]);

  // The same author keeps their paper color across boards and viewers.
  await first.evaluate(() => window.dispatchEvent(new Event('focus')));
  const studentBoard = first.locator('[data-class-board]');
  if (await studentBoard.getAttribute('data-open') === 'false') await studentBoard.getByRole('button', { expanded: false }).click();
  await first.locator('[data-class-tab=guestbook]').click();
  await classroomNote(studentBoard, teacher, archivedGreeting).waitFor();
  for (const [i, [author, text]] of notes.entries()) {
    const card = classroomNote(studentBoard, author, text);
    assert.equal(await paperColor(card), colors[i]);
    assert.equal(await card.getByRole('button', { name: /delete|삭제/i }).count(), author.id === students[0].id ? 1 : 0);
  }
  const greetingCard = classroomNote(studentBoard, students[0], greeting);
  const shots = '.tmp/classroom-notes';
  fs.mkdirSync(shots, { recursive: true });
  await greetingCard.scrollIntoViewIfNeeded();
  const screenshot = { animations: 'disabled', style: 'nextjs-portal { display: none; }' };
  await first.screenshot({ ...screenshot, path: path.join(shots, 'classroom-desktop.png') });
  await first.setViewportSize({ width: 375, height: 812 });
  await greetingCard.scrollIntoViewIfNeeded();
  const fits = await greetingCard.getByText(greeting, { exact: true }).evaluate(el => {
    const rect = el.getBoundingClientRect();
    return rect.left >= 0 && rect.right <= window.innerWidth && el.scrollWidth <= el.clientWidth + 1
      && el.scrollHeight <= el.clientHeight + 1 && el.clientHeight > parseFloat(getComputedStyle(el).lineHeight) * 1.8;
  });
  assert.ok(fits, 'A long mobile note wraps to multiple lines without clipping');
  const chatBox = await first.locator('[data-gate-chat]').boundingBox();
  const boardBox = await studentBoard.boundingBox();
  assert.ok(chatBox && boardBox && chatBox.y + chatBox.height <= boardBox.y + 1,
    'The mobile chat control stays above the open board');
  await first.screenshot({ ...screenshot, path: path.join(shots, 'classroom-mobile.png') });
  await first.setViewportSize({ width: 1440, height: 810 });
  await first.locator('[data-class-tab=wish]').click();
  assert.equal(await paperColor(classroomNote(studentBoard, students[0], wish)), colors[0]);

  await studentBoard.getByRole('button', { expanded: true }).click();
  assert.equal(await first.locator('[data-wall-note]').count(), notes.length + 1);
  for (const [i, [author, text]] of notes.entries()) {
    const note = first.locator('[data-wall-note="' + author.id + '"]').filter({ hasText: text });
    assert.equal(await paperColor(note), colors[i]);
  }
  const metrics = await first.locator('[data-wall-note]').evaluateAll(cards => {
    const board = document.querySelector('[data-class-chalkboard]').getBoundingClientRect();
    return cards.map(card => {
      const r = card.getBoundingClientRect();
      return { surface: card.dataset.noteSurface, width: card.offsetWidth, height: card.offsetHeight,
        clear: r.right <= board.left || r.left >= board.right || r.bottom <= board.top || r.top >= board.bottom };
    });
  });
  assert.deepEqual(new Set(metrics.map(note => note.surface)), new Set(['wall', 'desk']));
  assert.ok(metrics.every(note => note.clear && note.width >= 120 && note.height >= 90),
    'The enlarged wall and desk notes keep the central chalkboard clear');
  const boardFont = await chalkboard.locator('[data-chalkboard-text]').evaluate(el => parseFloat(getComputedStyle(el).fontSize));
  assert.ok(boardFont >= 24, 'The teacher message uses large chalk lettering');
  await first.screenshot({ ...screenshot, path: path.join(shots, 'classroom-wall.png') });
  await chalkboard.click();
  const detail = first.locator('[data-class-chalkboard-detail]');
  await detail.filter({ hasText: announcement }).waitFor();
  await first.keyboard.press('Escape');
  await detail.waitFor({ state: 'hidden' });
  await first.setViewportSize({ width: 390, height: 844 });
  await first.waitForFunction(() => {
    const title = document.querySelector('[data-chalkboard-text]').getBoundingClientRect();
    const panel = document.querySelector('[data-class-board]').getBoundingClientRect();
    return title.top >= 0 && title.bottom < panel.top && title.left >= 0 && title.right <= innerWidth;
  });
  await first.screenshot({ ...screenshot, path: path.join(shots, 'classroom-wall-mobile.png') });
  await studentBoard.getByRole('button', { expanded: false }).click();
  await first.locator('[data-class-tab=class]').click();
  await studentBoard.getByRole('button', { name: /read the chalkboard|선생님 칠판 읽기/i }).click();
  await detail.getByText(announcement, { exact: true }).waitFor();
  await first.screenshot({ ...screenshot, path: path.join(shots, 'classroom-chalkboard-mobile.png') });
  await first.keyboard.press('Escape');
  await detail.waitFor({ state: 'hidden' });
  await studentBoard.getByRole('button', { expanded: true }).click();
  await first.setViewportSize({ width: 1440, height: 810 });
  await first.locator('[data-wall-note="' + students[1].id + '"]').click();
  assert.equal(await first.locator('[data-class-tab=guestbook]').getAttribute('aria-selected'), 'true');
  await studentBoard.locator('[data-classroom-note="' + students[1].id + '"]:focus').filter({ hasText: welcome }).waitFor();

  // Multiple messages from the same author remain individual sheets as the wall fills up.
  for (const note of ['See you in class!', 'Let’s share our favourite words.', 'I like learning together.']) {
    await postStickyNote(first, '[data-board-compose]', note);
  }
  await studentBoard.getByRole('button', { expanded: true }).click();
  const visibleNotes = () => first.locator('[data-wall-note-id]').evaluateAll(cards => cards.map(card => card.dataset.wallNoteId));
  const newest = await visibleNotes();
  assert.equal(newest.length, 6);
  const next = first.locator('[data-class-wall]').getByRole('button', { name: /next notes|다음 포스트잇/i });
  await next.click();
  const older = await visibleNotes();
  assert.equal(older.length, 2);
  assert.equal(new Set([...newest, ...older]).size, 8);
  await next.click();
  assert.deepEqual(await visibleNotes(), newest);
}

async function run() {
  fs.mkdirSync('.tmp/classroom-notes', { recursive: true });
  const dir = fs.mkdtempSync(path.resolve('.tmp/lesson-room-browser-'));
  let store, fixture, app, web, browser;
  try {
    for (const file of ['src', 'scripts', 'next.config.js', 'tsconfig.json', 'next-env.d.ts', 'tailwind.config.ts', 'postcss.config.js', 'package.json']) {
      fs.cpSync(path.resolve(file), path.join(dir, file), { recursive: true });
    }
    fs.symlinkSync(path.resolve('public'), path.join(dir, 'public'), process.platform === 'win32' ? 'junction' : 'dir');
    Object.assign(process.env, { NODE_ENV: 'development', NEXT_PUBLIC_SUPABASE_URL: api, NEXT_PUBLIC_SUPABASE_ANON_KEY: 'local-fixture',
      NEXT_PUBLIC_SCHOOL_V2: 'true', NEXT_PUBLIC_CAMPUS_PREVIEW: 'true', VERCEL_ENV: 'development', NEXT_PUBLIC_VERCEL_ENV: 'development',
      NEXT_DIST_DIR: '.next', NEXT_TELEMETRY_DISABLED: '1', SUPABASE_SERVICE_ROLE_KEY: '', PAYMENTS_ENABLED: 'false', PAYMENTS_MODE: 'disabled',
      NEXT_PUBLIC_TOSS_CLIENT_KEY: '', TOSS_SECRET_KEY: '', CAMPUS_ROOM_DB_DIR: path.join(dir, 'plaza-db') });
    store = await openLessonRoomFixture({ teacher, students: [student, ...plazaStudents] });
    const failedMeetingLookups = new Set();
    fixture = await startCampusFixture({ port: port + 1, appPort: port, testMode: true, restFixture: lessonRequests(store, failedMeetingLookups) });
    app = require('next')({ dev: true, dir, hostname, port });
    await app.prepare();
    web = http.createServer(app.getRequestHandler());
    await new Promise((resolve, reject) => web.once('error', reject).listen(port, hostname, resolve));
    browser = await chromium.launch(process.platform === 'win32' ? { channel: 'chrome' } : {});
    const errors = [];
    // Warm up the gate route before starting a guest's realtime connection in the dev server.
    await (await fetch(origin + '/student')).arrayBuffer();
    await verifyGuestChat(browser, errors, { width: 1440, height: 900 });
    await verifyGuestChat(browser, errors, { width: 390, height: 844 });
    console.log('Guest gate chat opens, sends and folds on desktop and mobile');
    const [first, second, tutor] = await Promise.all([...students, teacher].map(person => campusPage(browser, person, errors)));
    const [reading, writing] = store.sessions;
    const wish = 'Can we practice ordering tea?', welcome = '반가워요! 같이 한국어로 이야기해 봐요.';
    const greeting = '서울에 가면 시장에서 떡볶이를 주문해 보고 싶어요. 처음 만나는 분에게 자연스럽게 인사하고, 음식을 추천해 달라고 말하는 표현도 함께 연습하면 좋겠어요!';
    console.log('Reserving two places through the lesson and free checkout pages');
    await book(first, reading);
    await book(second, reading);
    const available = await plazaBooking(first, reading);
    await available.locator('[data-enter-lesson]').click();
    const meetingLink = first.getByRole('dialog').locator('[data-classroom-entry=teacher] a[target=_blank]').first();
    await meetingLink.waitFor();
    assert.equal(await meetingLink.getAttribute('href'), reading.meetingUrl);
    await first.keyboard.press('Escape');
    await Promise.all([enterBookedRoom(first, reading), enterBookedRoom(second, reading)]);
    for (const [page, partner] of [[first, students[1]], [second, students[0]]]) {
      await page.locator('[data-class-tab=partner]').click();
      await page.locator('[data-partner=open]').getByText(partner.name, { exact: true }).waitFor();
    }
    await tutor.goto(origin + '/teacher/lessons/attendance?session=' + reading.id);
    const board = tutor.locator('[data-teacher-room="' + reading.id + '"]');
    await board.waitFor();
    await tutor.bringToFront();
    await Promise.all([postStudentNote(first, 'wish', wish), postStudentNote(second, 'guestbook', welcome)]);
    await postStickyNote(first, '[data-wall-compose]', greeting);
    const archivedGreeting = '지난 시간도 즐거웠어요!';
    for (const [author, text] of extraNotes) {
      const { enrollmentId } = await store.rpc(author.id, 'reserve_lesson', { p_lesson: reading.lessonId, p_start: reading.start });
      await store.rpc(author.id, 'checkout_free_booking', { p_enrollment: enrollmentId });
      assert.equal((await store.rpc(author.id, 'lesson_room_write', { p_session: reading.id, p_kind: 'guestbook', p_body: text })).status, 200);
    }
    await store.rpc(teacher.id, 'lesson_room_write', { p_session: reading.id, p_kind: 'guestbook', p_body: archivedGreeting });
    // No navigation, post, focus event or manual refresh on the teacher's page.
    await board.getByText(wish, { exact: true }).waitFor({ timeout: 45000 });
    await board.getByText(welcome, { exact: true }).waitFor();
    await board.getByText(greeting, { exact: true }).waitFor();
    await verifyStickyNotes(first, board, wish, welcome, greeting, archivedGreeting);
    await board.locator('[data-chalkboard-editor]').getByRole('textbox').fill('Unsent draft for the market class');
    console.log('Both classmates and their notes reached the open teacher board');

    // Delay the previous class response until the teacher is looking at the next class.
    let release, intercepted;
    const delayed = new Promise(resolve => { release = resolve; });
    const started = new Promise(resolve => { intercepted = resolve; });
    const pattern = '**/rest/v1/rpc/lesson_room';
    const delayReading = async route => {
      if (route.request().postDataJSON()?.p_session !== reading.id) return route.continue();
      const response = await route.fetch();
      intercepted(); await delayed;
      await route.fulfill({ response }).catch(() => {});
    };
    await tutor.route(pattern, delayReading);
    try {
      await tutor.evaluate(() => window.dispatchEvent(new Event('focus')));
      await Promise.race([started, new Promise((_, reject) => { const t = setTimeout(() => reject(Error('No refresh request to delay')), 10000); t.unref(); })]);
      await tutor.getByRole('button', { name: /다음 일정|next (session|schedule)/i }).click();
      const other = tutor.locator('[data-teacher-room="' + writing.id + '"]');
      const otherEditor = other.locator('[data-chalkboard-editor]').getByRole('textbox');
      await otherEditor.waitFor();
      assert.equal(await otherEditor.inputValue(), '');
      release();
      await tutor.unrouteAll({ behavior: 'wait' });
      await tutor.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(await other.getByText(wish).count(), 0);
      assert.equal(await other.getByText(welcome).count(), 0);
      assert.equal(await board.count(), 0);
    } finally { release(); }
    await first.route('**/rest/v1/rpc/session_access', route => route.fulfill({
      status: 503, json: { message: 'Temporary lesson access lookup failure' },
    }));
    await first.locator('[data-class-enter]').click();
    const failedEntry = first.locator('[data-classroom-entry=failed]');
    await failedEntry.waitFor();
    assert.equal(await failedEntry.getByRole('link').count(), 0);
    await first.unroute('**/rest/v1/rpc/session_access');
    await failedEntry.getByRole('button', { name: /try again|retry|다시 시도/i }).click();
    const meeting = first.locator('[data-classroom-entry=teacher] a[target=_blank]').first();
    await meeting.waitFor();
    assert.equal(await meeting.getAttribute('href'), reading.meetingUrl);
    await first.keyboard.press('Escape');
    await openMeetingFromRoom(first, reading.id, reading.meetingUrl);
    const retry = await first.context().newPage();
    failedMeetingLookups.add(students[0].id);
    await retry.goto(origin + '/student/campus/class/' + reading.id + '/join');
    const failure = retry.locator('[data-class-meeting-state=failed]');
    await failure.waitFor();
    assert.equal(await failure.locator('a[href^=https]').count(), 0);
    await failure.getByRole('link', { name: /try again|다시 시도/i }).click();
    await retry.waitForURL(reading.meetingUrl);
    await retry.close();

    // The same control on a phone opens the shared classroom when the teacher has no link.
    await store.db.query('delete from public.session_meetings where session_id=$1', [reading.id]);
    await second.setViewportSize({ width: 390, height: 844 });
    await second.reload();
    await openMeetingFromRoom(second, reading.id, CLASSROOM_LINK);
    await second.locator('[data-room-exit]').click();
    await second.waitForURL(origin + '/student/campus/room/hall?from=classroom');
    await second.locator('[data-campus-room="hall"]').waitFor();
    await second.goto(origin + '/student/campus/class/' + writing.id);
    await second.waitForURL('**/student/campus/plaza');
    await second.locator('[data-campus-plaza]').waitFor();
    const noScript = await campusPage(browser, students[1], errors, { javaScriptEnabled: false });
    await noScript.goto(origin + '/student/campus/class/' + writing.id);
    await noScript.locator('a[href="/student/campus/plaza"]:visible').first().waitFor();
    assert.equal(await noScript.locator('[data-class-board]').count(), 0);
    const futureRoom = '/student/campus/class/' + writing.id;
    await second.goto(origin + futureRoom + '/join');
    await second.locator('[data-class-meeting-state=denied]').waitFor();
    const seat = await store.rpc(students[1].id, 'reserve_lesson', { p_lesson: writing.lessonId, p_start: writing.start });
    await store.rpc(students[1].id, 'checkout_free_booking', { p_enrollment: seat.enrollmentId });
    await verifyEarlyEntry(second, writing);
    await enterBookedRoom(second, writing);
    await second.locator('[data-class-link-countdown]').waitFor();
    assert.equal(await second.locator('[data-class-lesson-link]').count(), 0);
    await second.goto(origin + futureRoom + '/join');
    await second.locator('[data-class-meeting-state=closed]').waitFor();
    await store.db.query("update enrollments set status='cancelled' where session_id=$1 and student_id=$2", [reading.id, students[0].id]);
    await first.bringToFront();
    await first.evaluate(() => window.dispatchEvent(new Event('focus')));
    await first.getByText(/your booking for this lesson is no longer active|수업 예약이 더 이상 유효하지 않아/i).waitFor();
    assert.equal(await first.locator('[data-class-board]').count(), 0);
    assert.equal(await first.locator('[data-class-lesson-link]').count(), 0);
    await first.getByRole('link', { name: 'To the main hall' }).click();
    await first.waitForURL(origin + '/student/campus/room/hall?from=classroom');
    await first.locator('[data-campus-room="hall"]').waitFor();

    // A new reservation is enough to visit and play, even three days before class and before checkout.
    await applyForLesson(first, writing);
    const enrollmentId = new URL(first.url()).searchParams.get('enrollment');
    await first.locator('a[data-class-room][href$="' + writing.id + '"]').click();
    await first.waitForURL('**/student/campus/class/' + writing.id);
    await first.locator('[data-class-board][data-open=false]').waitFor();
    await first.locator('[data-plaza-stage]').focus();
    await first.keyboard.down('ArrowLeft');
    try { await first.locator('[data-plaza-player][data-motion=walk]').waitFor({ state: 'attached' }); }
    finally { await first.keyboard.up('ArrowLeft'); }
    await first.keyboard.press('ArrowRight');
    await first.keyboard.down('ArrowRight');
    try { await first.locator('[data-plaza-player][data-motion=run]').waitFor({ state: 'attached' }); }
    finally { await first.keyboard.up('ArrowRight'); }
    await first.locator('[data-plaza-player][data-motion=idle]').waitFor({ state: 'attached' });
    await first.setViewportSize({ width: 390, height: 844 });
    await first.reload();
    await postStickyNote(first, '[data-board-compose]', 'Looking forward to class!');
    await first.reload();
    await first.locator('[data-wall-note-id]').filter({ hasText: 'Looking forward to class!' }).waitFor({ state: 'attached' });
    await first.setViewportSize({ width: 1440, height: 900 });
    assert.equal(await first.locator('[data-class-enter]').count(), 0);
    assert.equal(await first.locator('[data-class-lesson-link], [data-class-link-countdown]').count(), 0);
    await enterBookedRoom(first, writing);
    await first.goto(origin + '/student/campus/room/classroom?from=hall');
    await first.waitForURL('**/student/campus/class/' + writing.id);
    await first.locator('[data-class-board][data-open=false]').waitFor();
    await store.db.query("update lesson_sessions set status='cancelled' where id=$1", [reading.id]);
    await store.db.query("update lesson_sessions set scheduled_at=now()+interval '5 minutes' where id=$1", [writing.id]);
    await first.reload();
    await first.locator('[data-class-board][data-open=false]').waitFor();
    assert.equal(await first.locator('[data-class-lesson-link], [data-class-link-countdown]').count(), 0, 'A held seat can visit the room during the entry window but cannot open the meeting');
    const heldSeat = await first.context().newPage();
    await heldSeat.goto(origin + futureRoom + '/join');
    await heldSeat.locator('[data-class-meeting-state=denied]').waitFor();
    await heldSeat.close();
    await store.db.query("update enrollments set expires_at=now()-interval '1 second' where id=$1", [enrollmentId]);
    await first.evaluate(() => window.dispatchEvent(new Event('focus')));
    await first.getByText(/your booking for this lesson is no longer active|수업 예약이 더 이상 유효하지 않아/i).waitFor();
    assert.equal(await first.locator('[data-class-board]').count(), 0);
    assert.deepEqual(errors, []);
    console.log('PASS: reserved and confirmed classroom entry, walking, notes, partners, meeting retry, expired and cancelled access.');
  } catch (error) {
    console.error('Browser pages on failure:', browser?.contexts().flatMap(ctx => ctx.pages().map(p => new URL(p.url()).pathname)));
    throw error;
  } finally {
    await browser?.close();
    if (web?.listening) { web.closeAllConnections(); await new Promise(resolve => web.close(resolve)); }
    await app?.close();
    if (fixture?.listening) { fixture.closeAllConnections(); await new Promise(resolve => fixture.close(resolve)); }
    await fixture?.closeAvatarStore();
    await store?.close();
    const actual = fs.realpathSync(dir);
    assert.equal(path.dirname(actual), fs.realpathSync('.tmp'));
    assert.ok(path.basename(actual).startsWith('lesson-room-browser-'));
    const assets = path.join(actual, 'public');
    if (fs.existsSync(assets)) {
      assert.ok(fs.lstatSync(assets).isSymbolicLink());
      fs.unlinkSync(assets);
    }
    fs.rmSync(actual, { recursive: true, maxRetries: 3, retryDelay: 200 });
  }
}

run().then(() => process.exit(0)).catch(error => { console.error(error); process.exit(1); });
