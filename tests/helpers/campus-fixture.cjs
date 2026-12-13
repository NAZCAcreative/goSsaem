const http = require('node:http');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const { openAvatarFixture, avatarCalls } = require('./avatar-fixture-db.cjs');

// Synthetic records shared by the local preview and isolated browser tests.
const password = 'only-for-this-local-fixture';
const student = { id: '10000000-0000-4000-8000-000000000001', name: 'Test Student', role: 'student', email: 'student@campus.invalid', countryCode: 'US' };
const plazaStudents = ['Hana', 'Ken', 'Mina'].map((name, index) => ({
  id: '10000000-0000-4000-8000-00000000000' + (index + 2),
  name, role: 'student', email: name.toLowerCase() + '@campus.invalid', countryCode: ['KR','JP','CA'][index],
}));
const teacher = { id: '20000000-0000-4000-8000-000000000002', name: 'Test Teacher', role: 'teacher', email: 'teacher@campus.invalid' };
const operator = { id: '60000000-0000-4000-8000-000000000006', name: 'Test Operator', role: 'student', email: 'operator@campus.invalid', countryCode: 'GB' };
const enrollmentId = '30000000-0000-4000-8000-000000000003';
const sessionId = '40000000-0000-4000-8000-000000000004';
const lesson = {
  id: '50000000-0000-4000-8000-000000000005', teacher_id: teacher.id, teacher_name: teacher.name,
  title: '캠퍼스 테스트 수업', type: 'group', level: '초급', category: '회화', description: 'Local fixture',
  price: 7000, currency: 'KRW', duration_minutes: 50, capacity: 3, supported_languages: ['한국어'],
  scheduling_mode: 'request', sessions: [], next_start: null, image_url: null,
};
const sessionStart = '2030-05-22T09:00:00Z';
const authUser = account => ({ id: account.id, email: account.email, aud: 'authenticated', role: 'authenticated', identities: [], app_metadata: {}, user_metadata: {}, created_at: '2025-01-01T00:00:00Z' });

function startCampusFixture({ port, appPort, appPorts = [appPort], testMode = false, restFixture, profileFile, avatarDirectory, seedKen = false, equipSeedKen = false, legacyRoom,
  state = { dashboard: 'populated', registrations: 0 } }) {
  let avatarStore;
  const savedProfiles = profileFile && fs.existsSync(profileFile) ? JSON.parse(fs.readFileSync(profileFile, 'utf8')) : {};
  const access = new Map();
  const refresh = new Map();
  const origins = new Set(appPorts.flatMap(value => ['http://localhost:' + value, 'http://127.0.0.1:' + value]));
  const upcomingAt = testMode ? sessionStart : new Date(Date.now() + 2 * 86400000).toISOString();
  const completed = {
    id: testMode ? lesson.id : '30000000-0000-4000-8000-000000000013',
    sessionId: '40000000-0000-4000-8000-000000000014', title: '완료한 테스트 수업',
    scheduledAt: testMode ? sessionStart : new Date(Date.now() - 2 * 86400000).toISOString(),
    duration: 50, teacherName: teacher.name, attendance: 'present',
  };
  function booking(id, session, title, scheduledAt, status) {
    return { id, session_id: session, student_id: student.id, status, reserved_price: lesson.price, reserved_currency: 'KRW',
      expires_at: status === 'pending_payment' ? new Date(Date.now() + 15 * 60000).toISOString() : null,
      lesson_sessions: { id: session, status: status === 'completed' ? 'completed' : 'scheduled',
        title, duration_minutes: 50, scheduled_at: scheduledAt, teacher_id: teacher.id, teacher_lesson_id: lesson.id,
        teacher_lessons: { price: lesson.price, currency: 'KRW' }, profiles: { name: teacher.name } } };
  }
  const upcomingBooking = booking(enrollmentId, sessionId, lesson.title, upcomingAt, testMode ? 'pending_payment' : 'confirmed');
  const completedBooking = booking(completed.id, completed.sessionId, completed.title, completed.scheduledAt, 'completed');
  function discard(session) {
    access.delete(session.token);
    refresh.delete(session.refresh);
  }
  function issue(account) {
    const session = { account, token: randomUUID(), refresh: randomUUID(), issued: Date.now() };
    access.set(session.token, session);
    refresh.set(session.refresh, session);
    return { access_token: session.token, refresh_token: session.refresh, token_type: 'bearer', expires_in: 3600, user: authUser(account) };
  }
  async function handle(req, res) {
    const localHost = '127.0.0.1:' + server.address().port;
    const url = new URL(req.url, 'http://' + localHost);
    const origin = req.headers.origin;
    const headers = {
      'Access-Control-Allow-Methods': 'GET, POST, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': req.headers['access-control-request-headers'] || 'authorization, apikey, content-type, x-client-info',
      'Access-Control-Expose-Headers': 'content-range', 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Vary: 'Origin',
    };
    function reply(value, status = 200) {
      res.writeHead(status, headers);
      res.end(value === undefined || req.method === 'HEAD' ? undefined : JSON.stringify(value));
    }
    if (![localHost, 'localhost:' + server.address().port].includes(req.headers.host) || (origin && !origins.has(origin))) return reply({}, 403);
    if (origin) headers['Access-Control-Allow-Origin'] = origin;
    if (req.method === 'OPTIONS') return reply(undefined, 204);
    let raw = '';
    for await (const part of req) {
      raw += part;
      if (raw.length > 65536) return reply({ message: 'Request too large' }, 413);
    }
    let body;
    try { body = raw ? JSON.parse(raw) : {}; } catch { return reply({ message: 'Invalid JSON' }, 400); }
    if (!body || typeof body !== 'object') return reply({ message: 'Expected a JSON object' }, 400);
    const now = Date.now();
    for (const stored of refresh.values()) if (now - stored.issued > 7 * 86400000) discard(stored);
    const session = access.get(req.headers.authorization?.replace(/^Bearer /, ''));
    const account = session && now - session.issued < 3600000 ? session.account : null;
    if (url.pathname === '/auth/v1/token' && req.method === 'POST') {
      const grant = url.searchParams.get('grant_type');
      if (grant === 'refresh_token') {
        const stored = refresh.get(body.refresh_token);
        if (!stored) return reply({ code: 'refresh_token_not_found', message: 'Invalid fixture refresh token' }, 400);
        discard(stored);
        return reply(issue(stored.account));
      }
      const allowed = testMode ? [student, teacher, operator, ...plazaStudents] : [student, teacher, ...plazaStudents];
      const login = allowed.find(person => person.email === body.email && body.password === password);
      if (grant !== 'password' || !login) return reply({ code: 'invalid_credentials', message: 'Invalid login credentials' }, 400);
      return reply(issue(login));
    }
    if (url.pathname === '/auth/v1/user' && req.method === 'GET') return account ? reply(authUser(account)) : reply({ message: 'No fixture session' }, 401);
    if (url.pathname === '/auth/v1/logout' && req.method === 'POST') {
      if (!account) return reply({ message: 'No fixture session' }, 401);
      const scope = url.searchParams.get('scope') || 'global';
      for (const stored of refresh.values()) {
        if (stored.account.id === account.id && (scope === 'global' || (scope === 'local' ? stored === session : scope === 'others' && stored !== session))) discard(stored);
      }
      return reply(undefined, 204);
    }
    if (testMode && url.pathname === '/auth/v1/signup' && req.method === 'POST' && body.email === 'admission@campus.invalid') {
      if (body.data?.role !== 'student') return reply({ message: 'Expected student registration metadata' }, 400);
      state.registrations++;
      return reply({ ...authUser({ ...student, email: body.email }), identities: [{ id: student.id }] });
    }
    if (!url.pathname.startsWith('/rest/v1/')) return reply({}, 404);
    const name = url.pathname.split('/').pop();
    if (testMode && restFixture) {
      const result = await restFixture({ name, url, account, body, method: req.method });
      if (result) {
        if ('rows' in result) return reply(req.headers.accept?.includes('vnd.pgrst.object') ? result.rows[0] ?? null : result.rows);
        return reply(result.value, result.status);
      }
    }
    if (url.pathname.startsWith('/rest/v1/rpc/')) {
      if (!['GET', 'POST', 'HEAD'].includes(req.method)) return reply({ message: 'Read-only fixture' }, 405);
      if (name === 'public_lesson_catalog') return reply({ items: [lesson], total: 1, categories: ['회화'], levels: ['초급'] });
      if (name === 'public_profile_lessons') {
        const includesTeacher = Array.isArray(body.p_teachers) && body.p_teachers.includes(teacher.id);
        return reply(includesTeacher ? [{ teacher_id: teacher.id, lesson_id: lesson.id,
          lesson_type: lesson.type, next_start: lesson.next_start, remaining: null }] : []);
      }
      if (name === 'search_teachers') return reply({ items: [{
        id: teacher.id, name: teacher.name, avatarUrl: null, avatarIsGenerated: false, headline: '대화 연습',
        specialties: ['회화'], ratingAvg: 0, ratingCount: 0, minPrice: lesson.price, recentBookings: 0, isVerified: true,
      }], total: 1 });
      if (!account) return reply({ message: 'Sign in required' }, 401);
      if (Object.hasOwn(avatarCalls, name)) {
        if (req.method !== 'POST') return reply({ message: 'POST required' }, 405);
        try {
          return reply(await (await avatarStore).rpc(account.id, name, body));
        } catch (error) {
          return reply({ code: error.code, message: error.message }, error.code === '42501' ? 403 : 400);
        }
      }
      if (name === 'my_chat_rooms') return reply([]);
      if (name === 'my_chat_unread_count') return reply(0);
      if (name === 'my_account_restriction') return reply(null);
      if (name === 'admin_is_authorized') return reply(testMode && account.id === operator.id);
      if (name === 'admin_list' && testMode && account.id === operator.id) return reply({ rows: [], total: 0, page: 1, pageSize: 20 });
      if (name === 'my_teacher_application' && account.id === teacher.id) return reply({ status: 'approved', feedback: '', reviewed_at: sessionStart, updated_at: sessionStart });
      if (name === 'my_next_lesson' && account.role === 'student') return reply(account.id === student.id && state.dashboard === 'populated' ? { enrollmentId, sessionId, title: lesson.title, teacherName: teacher.name, scheduledAt: upcomingAt, durationMinutes: 50 } : null);
      if (name === 'my_learning_report' && account.role === 'student') {
        if (state.dashboard === 'error') return reply({ message: 'Local fixture read failed' }, 503);
        return reply(account.id === student.id && state.dashboard === 'populated'
          ? { upcoming: 1, completed: 1, minutes: 50, lessons: [completed] }
          : { upcoming: 0, completed: 0, minutes: 0, lessons: [] });
      }
      return testMode ? reply(null) : reply({ message: 'This operation is unavailable in the read-only preview' }, 405);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return reply({ message: 'Read-only fixture' }, 405);
    let rows = [];
    const match = (column, value) => {
      const filter = url.searchParams.get(column);
      return !filter || filter === 'eq.' + value || (filter.startsWith('in.(') && filter.slice(4, -1).split(',').includes(value));
    };
    if (name === 'profiles' && account && match('id', account.id)) rows = [{ id: account.id, role: account.role, email: account.email,
      ...await (await avatarStore).profile(account.id) }];
    if (name === 'teacher_profiles' && account?.id === teacher.id && url.searchParams.get('profile_id') === 'eq.' + teacher.id) {
      rows = [{ profile_id: teacher.id, headline: null, bio: null, specialties: [], is_verified: true,
        rating_count: 0, rating_avg: 0, profiles: { name: teacher.name, avatar_url: null }, teacher_lessons: [] }];
    }
    if (name === 'account_preferences' && account && match('user_id', account.id)) {
      rows = [{ time_zone: 'Asia/Seoul', flag_country: null,
        ...await (await avatarStore).appearance(account.id) }];
    }
    if (name === 'lesson_sessions' && account?.id === student.id && state.dashboard === 'populated' && url.searchParams.get('enrollments.student_id') === 'eq.' + student.id) {
      rows = [{ id: sessionId, title: lesson.title, scheduled_at: upcomingAt, enrollments: [{ id: enrollmentId }] }];
    }
    if (name === 'enrollments' && account?.id === student.id && match('student_id', student.id)) {
      if (testMode) rows = url.searchParams.get('id') === 'eq.' + enrollmentId ? [upcomingBooking] : [];
      else {
        rows = [upcomingBooking, completedBooking].filter(row => match('id', row.id) && match('status', row.status));
        const offset = Number(url.searchParams.get('offset') || 0);
        rows = rows.slice(offset, offset + Number(url.searchParams.get('limit') || rows.length));
      }
    }
    headers['Content-Range'] = rows.length ? '0-' + (rows.length - 1) + '/' + rows.length : '*/0';
    return reply(req.headers.accept?.includes('vnd.pgrst.object') ? rows[0] || null : rows);
  }
  const server = http.createServer((req, res) => {
    void handle(req, res).catch(() => {
      if (!res.headersSent) res.writeHead(400);
      res.end();
    });
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      avatarStore = openAvatarFixture({ directory: avatarDirectory, accounts: [student,teacher,operator,...plazaStudents],
        seedStudent: seedKen ? student : null, equipSeedKen, profiles: savedProfiles, legacyRoom });
      let closing;
      server.closeAvatarStore = () => closing ??= avatarStore.then(store => store.close());
      server.once('close', () => { void server.closeAvatarStore().catch(() => {}); });
      avatarStore.then(() => resolve(server), error => { server.close(); reject(error); });
    });
  });
}

module.exports = { startCampusFixture, password, student, plazaStudents, teacher, operator, lesson, enrollmentId };
