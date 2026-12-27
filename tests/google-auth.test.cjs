const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function compile(file, imports, globals = {}) {
  // These isolated auth fixtures exercise the Korean interface.
  imports = { '@/lib/i18n/UiCopy': { UiCopy: ({ children }) => children }, '@/lib/i18n/language': { useUiLanguage: () => ({ lang: 'ko', t: (_en, ko) => ko }) }, '@/components/school/SchoolUI': { SchoolLanguageSelect: () => null }, ...imports };
  if (file === 'src/stores/auth-store.ts') imports = { ...imports, '@/lib/error-message': compile('src/lib/error-message.ts', {}), '@/lib/captcha': { captchaToken: async () => undefined } };
  if (file === 'src/app/auth/callback/route.ts') imports = { ...imports,
    '@/lib/profile-flag': profileFlags,
    '@/lib/queries/signupCountry': compile('src/lib/queries/signupCountry.ts', { '@/lib/profile-flag': profileFlags }),
  };
  const context = { exports: {}, URL, URLSearchParams, setTimeout, clearTimeout, ...globals, require: name => imports[name] ?? require(name) };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, context);
  return context.exports;
}
const redirects = compile('src/lib/auth-redirect.ts', {});
const profileFlags = compile('src/lib/profile-flag.ts', {
  'flag-icons/country.json': { default: require('flag-icons/country.json') },
  './i18n/country-labels.json': { default: require('../src/lib/i18n/country-labels.json') },
});
const schoolOff = compile('src/lib/school-flags.ts', {}, { process: { env: { NEXT_PUBLIC_SCHOOL_V2: 'false' } } });
const schoolBrand = compile('src/components/shared/SchoolBrand.tsx', {
  'next/link': { default: props => require('react').createElement('a', props) },
});

test('one-click test student requires the local development host and its disposable API', () => {
  const env = {
    NODE_ENV: 'development', NEXT_PUBLIC_LOCAL_STUDENT_TEST: 'true',
    NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:33855', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'local-fixture',
    NEXT_PUBLIC_LOCAL_STUDENT_EMAIL: 'student@campus.invalid', NEXT_PUBLIC_LOCAL_STUDENT_PASSWORD: 'fixture-only',
  };
  const account = (origin, changes = {}) => compile('src/lib/local-student-test.ts', {}, {
    process: { env: { ...env, ...changes } },
  }).localStudentTestAccount({ origin });
  const local = 'http://localhost:3005';
  assert.equal(account(local).email, env.NEXT_PUBLIC_LOCAL_STUDENT_EMAIL);
  assert.equal(account('http://127.0.0.1:3005').password, env.NEXT_PUBLIC_LOCAL_STUDENT_PASSWORD);
  for (const origin of ['https://school.example', 'http://localhost:3000', 'http://localhost.example:3005']) {
    assert.equal(account(origin), null);
  }
  for (const change of [
    { NODE_ENV: 'production' }, { NEXT_PUBLIC_LOCAL_STUDENT_TEST: undefined },
    { NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co' }, { NEXT_PUBLIC_SUPABASE_ANON_KEY: 'another-project' },
    { NEXT_PUBLIC_LOCAL_STUDENT_EMAIL: '' }, { NEXT_PUBLIC_LOCAL_STUDENT_PASSWORD: '' },
  ]) assert.equal(account(local, change), null);
});

test('campus preview requires both feature flags and a recognized non-production environment', () => {
  const permits = overrides => compile('src/lib/school-flags.ts', {}, {
    process: { env: { NEXT_PUBLIC_SCHOOL_V2: 'true', NEXT_PUBLIC_CAMPUS_PREVIEW: 'true', ...overrides } },
  }).allowCampusPreviewOnServer();
  assert.equal(permits({ NODE_ENV: 'development' }), true);
  assert.equal(permits({ NODE_ENV: 'production' }), false);
  for (const stage of ['development', 'preview']) {
    assert.equal(permits({ NODE_ENV: 'production', VERCEL_ENV: stage }), true);
    assert.equal(permits({ NODE_ENV: 'production', NEXT_PUBLIC_VERCEL_ENV: stage }), true);
  }
  for (const stage of ['production', 'unknown']) {
    assert.equal(permits({ NODE_ENV: 'development', VERCEL_ENV: stage, NEXT_PUBLIC_VERCEL_ENV: 'preview' }), false);
    assert.equal(permits({ NODE_ENV: 'development', VERCEL_ENV: 'preview', NEXT_PUBLIC_VERCEL_ENV: stage }), false);
  }
  assert.equal(permits({ NODE_ENV: 'development', NEXT_PUBLIC_SCHOOL_V2: 'false' }), false);
  assert.equal(permits({ NODE_ENV: 'development', NEXT_PUBLIC_CAMPUS_PREVIEW: 'false' }), false);
});

test('student landing sends a teacher session to the teacher workspace only from the logo', () => {
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  let state = { user: null, isHydrated: true };
  const studentNavigation=compile('src/components/shared/StudentNavigation.tsx',{
    './SchoolBrand': schoolBrand, './CountBadge': { CountBadge: () => null },
    './ProfileFlag': { ProfileFlag: () => null },
    '@/components/school/SchoolUI': { SchoolLanguageSelect: () => null },
    'next/link':{default:props=>React.createElement('a',props)},'next/image':{default:()=>null},'next/navigation':{usePathname:()=>'/student'},
    './StudentNavigation.module.css':{default:{}},'./LogoutButton':{LogoutButton:()=>null},
    '@/lib/sitePlaces': { usePlazaOpen: () => false, useTeacherWorldOpen: () => false }, '@/lib/campus/campus-menu': compile('src/lib/campus/campus-menu.ts', {}), '@/lib/school-flags': schoolOff, './StudentMenu': { useStudentMenu: () => [] },
    '@/stores/auth-store':{useAuthStore:selector=>selector(state)},
    '@/stores/navigation-store':{isNavItemActive:(item,path)=>item.href===path,useNavigationStore:selector=>selector({getItems:()=>[{id:'home',href:'/student',label:'홈',isActive:true},{id:'bad',href:'/teacher/home',label:'쌤 공간',isActive:true}]})},
  });
  const { StudentLanding } = compile('src/components/features/StudentLanding.tsx', {
    '@/components/shared/SchoolBrand': schoolBrand,
    'next/link': { default: props => React.createElement('a', props) },
    'next/image': { default: () => null },
    './StudentLanding.module.css': { default: {} },
    '@/components/shared/StudentExperience.module.css':{default:{}},
    './LessonDiscovery': { LessonCard: () => null },
    '@/components/shared/StudentNavigation':studentNavigation,
    '@/components/shared/DiscoveryGateway':{DiscoveryGateway:()=>null},
    '@/components/features/teacher/SsaemAwards': { SsaemAwards: () => null },
    './TeacherSpotlight':{TeacherSpotlight:()=>null},
    '@/lib/queries/lessonCatalog': {},
    '@/stores/auth-store': { useAuthStore: selector => selector(state) },
    '@/stores/navigation-store': { useNavigationStore: selector => selector({getItems:()=>[{id:'home',href:'/student',label:'홈',isActive:true},{id:'bad',href:'/teacher/home',label:'쌤 공간',isActive:true}]}) },
  });
  for (const role of [null,'student','teacher']) {
    state.user = role ? {role} : null;
    const markup = renderToStaticMarkup(React.createElement(StudentLanding));
    // The logo alone leads a teacher back to their dashboard; the menu still drops every teacher link.
    assert.equal((markup.match(/href="\/teacher(?:\/|\?|")/g)??[]).length, role==='teacher'?1:0);
    if(role==='teacher') assert.match(markup,/<a[^>]*href="\/teacher\/home"[^>]*aria-label="홈으로 이동"|aria-label="홈으로 이동"[^>]*href="\/teacher\/home"/);
    if(role==='student') assert.match(markup,/href="\/student\/home"/);
    else assert.match(markup,/href="\/login\?role=student/);
  }
});

test('teacher landing keeps its header and hides login for authenticated and pending sessions', () => {
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  let state = { user: null, isHydrated: false };
  const { TeacherLanding } = compile('src/components/features/TeacherLanding.tsx', {
    '@/components/shared/SchoolBrand': schoolBrand,
    'next/link': { default: props => React.createElement('a', props) },
    'next/image': { default: () => null },
    './TeacherLanding.module.css': { default: {} },
    '@/stores/auth-store': { useAuthStore: selector => selector(state) },
    '@/lib/supabase/client': { createClient: () => { throw Error('Unexpected server request'); } },
  });
  const render = () => renderToStaticMarkup(React.createElement(TeacherLanding));
  let markup = render();
  assert.match(markup, /data-landing-header/);
  assert.doesNotMatch(markup, /href="\/login/);
  state.isHydrated = true;
  assert.match(render(), /href="\/login/);
  for (const role of ['teacher', 'student']) {
    state.user = { role };
    markup = render();
    assert.match(markup, /data-landing-header/);
    assert.match(markup, /왜 Go Ssaem인가요/);
    assert.match(markup, /href="\/teacher\/home"/);
    assert.doesNotMatch(markup, /href="\/student\/home"/);
    if (role === 'student') assert.match(markup, /현재 학생 계정으로 로그인/);
    assert.doesNotMatch(markup, /href="\/login|href="\/signup/);
  }
});

test('login resumes a matching session only after hydration and preserves role errors', () => {
  const React = require('react');
  let state = { user: { role: 'teacher' }, isHydrated: false };
  let params = new URLSearchParams('next=/teacher/home');
  let destinations = [];
  const flags = compile('src/lib/school-flags.ts', {}, { process: { env: { NEXT_PUBLIC_SCHOOL_V2: 'false' } } });
  const { default: LoginPage } = compile('src/app/(auth)/login/page.tsx', {
    '@/components/shared/SchoolBrand': schoolBrand,
    react: { ...React, useState: value => [value, () => {}], useEffect: effect => effect() },
    'next/image': { default: () => null },
    'next/link': { default: () => null },
    'next/navigation': { useRouter: () => ({ replace: url => destinations.push(url) }), useSearchParams: () => params },
    '@/lib/auth-redirect': redirects,
    '@/lib/school-flags': flags,
    '@/stores/auth-store': { useAuthStore: selector => selector(state) },
    '@/components/shared/PageLoading': { PageLoading: () => null },
    '@/components/shared/GoogleAuthButton': { GoogleAuthButton: () => null },
    '@/components/shared/AlertDialog': { showError() {}, useAlertState: value => [value, () => {}] },
  }, { window: { location: { replace: url => destinations.push(url) } } });
  const render = () => LoginPage().props.children.type();
  assert.match(require('react-dom/server').renderToStaticMarkup(render()), /이메일 주소/);
  assert.deepEqual(destinations, []);
  state.isHydrated = true;
  render();
  assert.deepEqual(destinations, ['/teacher/home']);
  destinations = [];
  params = new URLSearchParams('role=student&error=student_account_required');
  render();
  assert.deepEqual(destinations, []);
  state.user = null;
  params = new URLSearchParams('next=/teacher/home');
  render();
  assert.deepEqual(destinations, []);
  state.user = { role: 'student' };
  params = new URLSearchParams('role=teacher&next=/teacher/home&error=teacher_account_required');
  const { renderToStaticMarkup } = require('react-dom/server');
  const mismatchMarkup = renderToStaticMarkup(render());
  assert.match(mismatchMarkup, /현재 학생 계정으로 로그인되어 있습니다/);
  assert.deepEqual(destinations, []);
  state.user = { role: 'teacher' };
  render();
  assert.deepEqual(destinations, ['/teacher/home']);
  flags.schoolEnabled = true;
  state.user = { role: 'student' };
  destinations = [];
  params = new URLSearchParams('role=student');
  render();
  assert.deepEqual(destinations, ['/student']);
  params = new URLSearchParams({ next: '/student/booking/confirm?lesson=a&teacher=b' });
  render();
  assert.equal(destinations.at(-1), params.get('next'));
  // A signed-out student has no login screen of their own: they are sent to the gate, where the login layer opens.
  state.user = null;
  destinations = [];
  render();
  assert.deepEqual(destinations, ['/student?' + new URLSearchParams({ auth: 'login', next: params.get('next') })]);
  params = new URLSearchParams('role=student&error=student_account_required');
  render();
  assert.equal(destinations.at(-1), '/student?auth=login&error=student_account_required');
  params = new URLSearchParams('role=teacher');
  state.user = { role: 'teacher' };
  render();
  assert.equal(destinations.at(-1), '/teacher/home');
});

test('teacher middleware preserves entry intent for guests, students and teachers', async () => {
  let role = null;
  let profileMissing = false;
  let applicationStatus = 'approved';
  let applicationError = false;
  let authRequests = 0;
  const cookieJar = () => ({ getAll: () => [{ name: 'session', value: 'refreshed' }], set() {} });
  const { middleware } = compile('src/middleware.ts', {
    '@/lib/auth-redirect': redirects,
    '@/lib/school-flags': schoolOff,
    'next/server': { NextResponse: {
      next: () => ({ cookies: cookieJar() }),
      redirect: url => ({ destination: new URL(url), cookies: cookieJar(), headers: new Map() }),
    } },
    '@supabase/ssr': { createServerClient: () => ({
      rpc: async () => ({ data: applicationStatus ? { status: applicationStatus } : null, error: applicationError }),
      auth: { getUser: async () => { authRequests++; return { data: { user: role ? { id: 'fixture' } : null } }; } },
      from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: profileMissing ? null : { role } }) }) }) }),
    }) },
  }, { process: { env: { NEXT_PUBLIC_SUPABASE_URL: 'https://example.test', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'fixture' } } });
  const visit = path => middleware({ url: `https://example.test${path}`, nextUrl: new URL(path, 'https://example.test'), cookies: cookieJar() });
  await visit('/login?role=teacher&error=teacher_account_required');
  await visit('/signup/teacher');
  assert.equal(authRequests, 0);
  for (const currentRole of [null, 'student', 'teacher']) {
    role = currentRole;
    for (const path of ['/teacher/home', '/teacher/profile?tab=career']) {
      const result = await visit(path);
      if (role === 'teacher') { assert.equal(result.destination, undefined); continue; }
      assert.equal(result.destination.pathname, '/login');
      assert.equal(result.destination.searchParams.get('role'), 'teacher');
      assert.equal(result.destination.searchParams.get('next'), path);
      assert.equal(result.destination.searchParams.get('error'), role ? 'teacher_account_required' : null);
    }
    assert.equal((await visit('/teacher')).destination, undefined);
  }
  role = 'student';
  assert.equal((await visit('/student/home')).destination, undefined);
  role = 'teacher';
  for (applicationStatus of ['not_applied', 'review_pending', 'needs_changes', 'review_rejected', null]) {
    assert.equal((await visit('/teacher/home')).destination.pathname, '/teacher/apply');
    assert.equal((await visit('/teacher/lessons')).destination.pathname, '/teacher/apply');
    assert.equal((await visit('/teacher/apply')).destination, undefined);
    assert.equal((await visit('/teacher/profile/edit?from=application')).destination, undefined);
  }
  applicationStatus = 'approved'; applicationError = true;
  assert.equal((await visit('/teacher/home')).destination.pathname, '/teacher/apply');
  assert.equal((await visit('/teacher/apply')).destination, undefined);
  applicationError = false;
  const approvedEntry = await visit('/teacher/apply');
  assert.equal(approvedEntry.destination.pathname, '/teacher/home');
  assert.equal(approvedEntry.headers.get('Cache-Control'), 'private, no-store');
  profileMissing = true;
  const missing = (await visit('/teacher/home')).destination;
  assert.equal(missing.searchParams.get('error'), 'profile_unavailable');
  assert.equal(missing.searchParams.get('role'), 'teacher');
  assert.equal(missing.searchParams.get('next'), '/teacher/home');
});

test('an existing student session completes its missing country on direct dashboard and plaza visits', async () => {
  const { NextRequest } = require('next/server');
  const env = {
    NODE_ENV: 'production', NEXT_PUBLIC_SUPABASE_URL: 'https://example.test', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'fixture',
  };
  const profile = { role: 'student', display_flag: null };
  const { middleware } = compile('src/middleware.ts', {
    '@/lib/auth-redirect': redirects,
    '@/lib/school-flags': compile('src/lib/school-flags.ts', {}, { process: { env } }),
    '@supabase/ssr': { createServerClient: () => ({
      auth: { getUser: async () => ({ data: { user: { id: 'returning-student' } } }) },
      from: () => ({ select: columns => ({ eq: () => ({
        single: async () => ({ data: columns.includes('display_flag') ? profile : { role: profile.role } }),
      }) }) }),
    }) },
  }, { process: { env } });
  const visit = (path, method = 'GET') => middleware(new NextRequest(new URL(path, 'https://school.example'), { method }));
  for (const path of ['/student/dashboard', '/student/campus/plaza?from=home&wardrobe=1']) {
    profile.display_flag = null;
    const first = await visit(path);
    const picker = new URL(first.headers.get('location'));
    assert.equal(picker.pathname, '/student/profile/country');
    assert.equal(picker.searchParams.get('next'), path);
    assert.equal(first.headers.get('Cache-Control'), 'private, no-store');
    assert.equal((await visit(picker)).headers.get('location'), null);
    assert.equal((await visit(path, 'POST')).headers.get('location'), null);
    for (const chosen of ['KR', 'school', 'hidden']) {
      profile.display_flag = chosen;
      assert.equal((await visit(path)).headers.get('location'), null);
    }
  }
  profile.display_flag = null;
  assert.equal((await visit('/student/profile/edit')).headers.get('location'), null);
  profile.role = 'teacher';
  const mismatch = new URL((await visit('/student/campus/plaza')).headers.get('location'));
  assert.equal(mismatch.searchParams.get('error'), 'student_account_required');
});

test('approval entry reloads the document instead of reusing a cached router redirect', () => {
  let destination;
  const navigation = compile('src/lib/auth-redirect.ts', {}, { window: { location: { replace: value => { destination = value; } } } });
  navigation.enterTeacherDashboard();
  assert.equal(destination, '/teacher/home');
});

test('an unresponsive session lookup stops blocking the UI after eight seconds', () => {
  const React = require('react');
  const timers = new Map();
  let nextTimer = 0;
  const state = { user: null, isHydrated: false, authError: null, syncUser: async () => null,
    failHydration: message => { state.authError = message; state.isHydrated = true; } };
  const store = selector => selector(state);
  store.getState = () => state;
  store.setState = patch => Object.assign(state, patch);
  const { Providers } = compile('src/app/providers.tsx', {
    react: { ...React, useMemo: factory => factory(), useEffect: effect => effect(), useRef: value => ({ current: value }) },
    '@tanstack/react-query': { QueryClient: class {}, QueryClientProvider: () => null },
    '@/stores/auth-store': { useAuthStore: store },
    '@/lib/supabase/client': { createClient: () => ({ auth: {
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      getSession: () => new Promise(() => {}),
      getUser: () => new Promise(() => {}),
    } }) },
  }, { setTimeout: (callback, delay) => { timers.set(++nextTimer, { callback, delay }); return nextTimer; }, clearTimeout: timer => timers.delete(timer) });
  const tree = Providers({ children: null });
  tree.props.children[0].type();
  assert.equal(state.isHydrated, false);
  const watchdog = [...timers.values()].find(timer => timer.delay === 8000);
  assert.ok(watchdog);
  watchdog.callback();
  assert.equal(state.isHydrated, true);
  assert.match(state.authError, /지연/);
  assert.equal(state.user, null);
});

test('Google OAuth uses PKCE callback and blocks external destinations; failures allow retry', async () => {
  let options;
  let assigned;
  let fail = true;
  const { useAuthStore: store } = compile('src/stores/auth-store.ts', {
    '@/lib/auth-redirect': redirects,
    'zustand/middleware': { persist: config => config },
    '@/lib/supabase/client': { createClient: () => ({ auth: {
      signInWithOAuth: async input => {
        options = input;
        return fail ? { error: new Error('Unavailable'), data: {} } : { error: null, data: { url: 'https://provider.example/authorize' } };
      },
    } }) },
  }, { window: { location: { origin: 'https://vora.example', assign: url => { assigned = url; } } } });
  await assert.rejects(store.getState().loginWithGoogle('//evil.example'));
  assert.equal(store.getState().isLoading, false);
  assert.equal(new URL(options.options.redirectTo).searchParams.get('next'), '/student/home');
  fail = false;
  await store.getState().loginWithGoogle('/student/bookings?tab=upcoming', 'student');
  assert.equal(options.provider, 'google');
  const callback = new URL(options.options.redirectTo);
  assert.equal(callback.origin + callback.pathname, 'https://vora.example/auth/callback');
  assert.equal(callback.searchParams.get('next'), '/student/bookings?tab=upcoming');
  assert.equal(callback.searchParams.get('role'), 'student');
  assert.equal(callback.searchParams.has('country'), false);
  assert.equal(assigned, 'https://provider.example/authorize');
  assert.equal(store.getState().isLoading, true);
  store.setState({ isLoading: false });
  await store.getState().loginWithGoogle('/student/dashboard', 'student', 'JP');
  assert.equal(new URL(options.options.redirectTo).searchParams.get('country'), 'JP');
});

test('Google signup requires a selected nationality while the login button accepts returning students', () => {
  const attempts = [], errors = [];
  const { GoogleAuthButton } = compile('src/components/shared/GoogleAuthButton.tsx', {
    '@/lib/profile-flag': profileFlags,
    '@/stores/auth-store': { useAuthStore: select => select({ loginWithGoogle: (...args) => attempts.push(args), isLoading: false }) },
  });
  const click = signupCountry => GoogleAuthButton({
    next: '/student/dashboard', entryRole: 'student', signupCountry, onError: value => errors.push(value),
  }).props.children.props.onClick();
  for (const invalid of ['', 'ZZ']) {
    click(invalid);
    assert.equal(errors.at(-1), '국적을 선택해주세요.');
    assert.equal(attempts.length, 0);
  }
  click('JP');
  click(undefined);
  assert.deepEqual(attempts, [['/student/dashboard', 'student', 'JP'], ['/student/dashboard', 'student', undefined]]);
});

test('callback exchanges code and preserves destination on success or cancellation', async () => {
  let exchanged;
  let role = 'student';
  const { GET } = compile('src/app/auth/callback/route.ts', {
    '@/lib/auth-redirect': redirects,
    'next/server': { NextResponse: { redirect: url => String(url) } },
    '@/lib/supabase/server': { createClient: async () => ({ auth: {
      exchangeCodeForSession: async code => { exchanged = code; return { data: { user: { id: 'user-1' } }, error: code === 'bad' }; },
    }, from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: { role } }) }) }) }) }) },
  });
  assert.equal(await GET({ url: 'https://vora.example/auth/callback?code=good&next=/student/bookings' }), 'https://vora.example/student/bookings');
  assert.equal(exchanged, 'good');
  const mismatch = new URL(await GET({ url: 'https://vora.example/auth/callback?code=good&next=/teacher/home' }));
  assert.equal(mismatch.pathname, '/login');
  assert.equal(mismatch.searchParams.get('error'), 'teacher_account_required');
  assert.equal(mismatch.searchParams.get('next'), '/teacher/home');
  role = 'teacher';
  const studentEntry = new URL(await GET({ url: 'https://vora.example/auth/callback?code=good&role=student' }));
  assert.equal(studentEntry.searchParams.get('error'), 'student_account_required');
  assert.equal(studentEntry.searchParams.get('role'), 'student');
  assert.equal(await GET({ url: 'https://vora.example/auth/callback?code=good&next=/support' }), 'https://vora.example/teacher/home');
  for (const query of ['error=access_denied', 'code=bad', '']) {
    const result = new URL(await GET({ url: `https://vora.example/auth/callback?${query}&next=/student/bookings` }));
    assert.equal(result.pathname, '/login');
    assert.equal(result.searchParams.get('next'), '/student/bookings');
    assert.equal(result.searchParams.get('error'), query.startsWith('error') ? 'auth_cancelled' : 'auth_callback_failed');
  }
});

test('teacher login goes directly home regardless of the previous destination', () => {
  for (const next of [null, '/', '/teacher', '/student', '/support', '/teacher/profile', '/student/home', '//evil.example']) {
    assert.equal(redirects.loginAuthNext(next, 'teacher'), '/teacher/home');
  }
  assert.equal(redirects.loginAuthNext('/student/bookings?tab=upcoming', 'student'), '/student/bookings?tab=upcoming');
  assert.equal(redirects.loginAuthNext(null, 'student'), '/student/home');
  for (const next of ['/teacher', '/teacher/home', '/teacher/profile']) {
    const mismatch = new URL(redirects.loginAuthNext(next, 'student'), 'https://vora.example');
    assert.equal(mismatch.pathname, '/login');
    assert.equal(mismatch.searchParams.get('error'), 'teacher_account_required');
  }
});

test('account role determines home and prevents crossing student/teacher routes', () => {
  assert.equal(redirects.loginAuthNext(null, 'teacher', 'teacher'), '/teacher/home');
  assert.equal(redirects.loginAuthNext(null, 'student', 'student'), '/student/home');
  assert.match(redirects.loginAuthNext(null, 'student', 'teacher'), /error=teacher_account_required/);
  assert.match(redirects.loginAuthNext(null, 'teacher', 'student'), /error=student_account_required/);
  assert.equal(redirects.roleAuthNext(null, 'teacher'), '/teacher/home');
  assert.equal(redirects.roleAuthNext(null, 'student'), '/student/home');
  assert.equal(redirects.roleAuthNext('/teacher/profile', 'student'), '/login?role=teacher&next=%2Fteacher%2Fprofile&error=teacher_account_required');
  assert.equal(redirects.roleAuthNext('/student/bookings?tab=upcoming', 'teacher'), '/login?role=student&next=%2Fstudent%2Fbookings%3Ftab%3Dupcoming&error=student_account_required');
  for (const path of ['/student','/student/home','/student/search?q=여행']) assert.equal(redirects.roleAuthNext(path,'teacher'),path);
  assert.equal(redirects.roleAuthNext('/teacher/lessons?tab=all', 'teacher'), '/teacher/lessons?tab=all');
  assert.equal(redirects.roleAuthNext('/teachers/public-id', 'student'), '/teachers/public-id');
  assert.equal(redirects.roleAuthNext('/login', 'teacher'), '/teacher/home');
  assert.equal(redirects.roleAuthNext('//evil.example', 'teacher'), '/teacher/home');
  assert.equal(redirects.roleAuthNext('/signup/teacher', 'teacher'), '/teacher/home');
  assert.equal(redirects.roleAuthNext('/teacher/register/complete?title=test&price=100', 'teacher'), '/teacher/lessons/new/complete?title=test&price=100');
});

test('shared navigation follows account role and admin hides participant navigation', () => {
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  let pathname = '/support';
  let role = 'teacher';
  let language = 'en';
  const flags = compile('src/lib/school-flags.ts', {}, { process: { env: { NEXT_PUBLIC_SCHOOL_V2: 'false' } } });
  const navigation = compile('src/stores/navigation-store.ts', { 'zustand/middleware': { persist: config => config } });
  const link = { default: props => React.createElement('a', props) };
  const schoolUi = { useSchoolLanguage: () => ({ lang: language, t: (en, ko) => language === 'ko' ? ko : en }) };
  const campusMenu = compile('src/lib/campus/campus-menu.ts', {});
  const { default: SchoolMobileNavigation } = compile('src/components/school/SchoolMobileNavigation.tsx', {
    'next/link': link,
    './SchoolUI': schoolUi,
    './SchoolMobileNavigation.module.css': { default: { nav: 'school-mobile' } },
    'next/navigation': { usePathname: () => pathname }, '@/lib/campus/campus-menu': campusMenu,
    '@/hooks/useUnreadMessages': { useUnreadMessages: () => 0 }, '@/components/campus/RoomPages': { openOverRoom() {}, ROOM_PAGE_KEYS: ['find', 'lessons', 'chat'] },
    '@/components/shared/StudentMenu': compile('src/components/shared/StudentMenu.tsx', {
      // The plaza is closed, as it is until an administrator opens it.
      '@/lib/sitePlaces': { usePlazaOpen: () => false, useTeacherWorldOpen: () => false }, 
      'next/navigation': { usePathname: () => pathname }, '@/components/school/SchoolUI': schoolUi, '@/lib/campus/campus-menu': campusMenu,
      '@/stores/auth-store': { useAuthStore: selector => selector({ user: role ? { role } : null }) },
    }),
  });
  const { BottomNavigation } = compile('src/components/shared/BottomNavigation.tsx', {
    '@/lib/school-flags': flags,
    '@/lib/campus/campus-menu': campusMenu,
    'next/link': link,
    'next/dynamic': { default: () => SchoolMobileNavigation },
    '@/hooks/useUnreadMessages': { useUnreadMessages: () => 0 }, '@/components/campus/RoomPages': { openOverRoom() {} },
    'next/navigation': { usePathname: () => pathname },
    '@/stores/auth-store': { useAuthStore: selector => selector({ user: role ? { role } : null, isHydrated: true }) },
    '@/stores/navigation-store': navigation,
  });
  assert.match(renderToStaticMarkup(React.createElement(BottomNavigation)), /href="\/teacher\/profile"/);
  assert.match(renderToStaticMarkup(React.createElement(BottomNavigation)), /href="\/teacher\/home"/);
  for (pathname of ['/student','/student/home','/student/search','/lessons/example']) {
    const studentMarkup=renderToStaticMarkup(React.createElement(BottomNavigation));
    assert.match(studentMarkup,/href="\/student\/profile"/);
    assert.doesNotMatch(studentMarkup,/href="\/teacher\//);
  }
  role = 'student';
  assert.match(renderToStaticMarkup(React.createElement(BottomNavigation)), /href="\/student\/profile"/);
  for (pathname of ['/teacher', '/admin', '/admin/members', '/signup/student', '/signup/teacher', '/login']) {
    assert.equal(renderToStaticMarkup(React.createElement(BottomNavigation)), '');
  }
  pathname = '/teacher/lessons/new';
  role = 'teacher';
  const markup = renderToStaticMarkup(React.createElement(BottomNavigation));
  assert.equal((markup.match(/aria-current="page"/g) || []).length, 1);
  assert.match(markup, /href="\/teacher\/lessons" aria-current="page"/);
  flags.schoolEnabled = true;
  const render = () => renderToStaticMarkup(React.createElement(BottomNavigation));
  // The school gate is a full-screen map with its own menu.
  pathname = '/student';
  assert.equal(render(), '');
  // A visitor's tabs: the gate, finding a class, and logging in. Nothing that needs an account.
  role = null;
  for (pathname of ['/student/home', '/student/search']) {
    assert.match(render(), /aria-label="Student menu"/);
    assert.equal((render().match(/<svg/g) || []).length, 3);
    assert.match(render(), /href="\/student"[^>]* aria-label="School gate"/);
    assert.doesNotMatch(render(), /href="\/student\/chat"|material-symbols/);
  }
  // A student's tabs are the school's one menu, in its one order, whatever was saved for the old site's menu.
  role = 'student';
  navigation.useNavigationStore.getState().updateItem('student', 's-profile', { label: 'Custom', href: '/account', icon: 'school', order: 0 });
  for (const [path, current] of [['/student/dashboard', '/student/campus/room/mine'], ['/student/search', '/student/search'], ['/student/bookings', '/student/bookings'], ['/student/chat', '/student/chat'],
    ['/student/profile/edit', '/student/campus/room/mine'], ['/account', '/student/campus/room/mine'], ['/student/campus/room/mine', '/student/campus/room/mine']]) {
    pathname = path;
    const hrefs = [...render().matchAll(/<a href="([^"]+)"/g)].map(match => match[1]);
    // In the student's own room the tab for the room is left out: they are already there.
    const home = path === '/student/campus/room/mine';
    assert.deepEqual(hrefs, [...(home ? [] : ['/student/campus/room/mine']), '/student/search', '/student/bookings', '/student/chat'], path);
    assert.deepEqual([...render().matchAll(/<a href="([^"]+)" aria-current="page"/g)].map(match => match[1]), home ? [] : [current], path);
    assert.doesNotMatch(render(), /Custom/);
  }
  language = 'ko';
  assert.match(render(), /aria-label="수업 찾기"/);
  assert.doesNotMatch(render(), /aria-label="기숙사"/);
  pathname = '/student/search';
  assert.match(render(), /aria-label="기숙사"/);
  pathname = '/student/home';
  assert.match(render(), /school-mobile/);
  pathname = '/student/campus/preview';
  assert.equal(render(), '');
});

test('student dashboard keeps a class in progress until its actual end and bounds the list', async () => {
  const now = Date.parse('2030-05-22T10:00:00Z');
  const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
  const row = (n, minutes) => ({
    id: id(n), title: 'Lesson ' + n, scheduled_at: new Date(now + minutes * 60000).toISOString(),
    enrollments: [{ id: id(100 + n) }],
  });
  const past = row(1, -180), happening = row(2, -5);
  const upcoming = [row(3, 15), row(4, 45), row(5, 90), row(6, 120)];
  let rpcLesson = happening;
  const response = data => Promise.resolve({ data, error: null });
  const db = {
    rpc(name) {
      return name === 'my_next_lesson'
        ? response({ enrollmentId: rpcLesson.enrollments[0].id, sessionId: rpcLesson.id, title: rpcLesson.title,
            teacherName: 'Teacher', scheduledAt: rpcLesson.scheduled_at, durationMinutes: 50 })
        : response({ completed: 0, minutes: 0, upcoming: 4, lessons: [] });
    },
    from() {
      let filtered = [past, happening, ...upcoming];
      return {
        select() { return this; }, eq() { return this; }, in() { return this; }, order() { return this; },
        gte(column, value) { assert.equal(column, 'scheduled_at'); filtered = filtered.filter(item => item.scheduled_at >= value); return this; },
        limit(count) { return response(filtered.slice(0, count)); }, maybeSingle() { return response(null); },
      };
    },
  };
  const { readStudentWorkspace } = compile('src/lib/queries/schoolDashboard.ts', {
    '@/lib/supabase/server': { createClient: async () => db },
  }, { Date: class extends Date { static now() { return now; } } });
  const ids = async () => Array.from((await readStudentWorkspace({ id: id(500) })).current.data, lesson => lesson.id);
  assert.deepEqual(await ids(), [happening.id, ...upcoming.slice(0, 3).map(item => item.id)]);
  rpcLesson = past;
  assert.deepEqual(await ids(), upcoming.map(item => item.id));
  rpcLesson = upcoming[0];
  assert.deepEqual(await ids(), upcoming.map(item => item.id));
});

test('dedicated signup pages fix account role and offer Google signup for both roles', () => {
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const { SignupForm } = compile('src/components/features/auth/SignupForm.tsx', {
    '@/components/features/CountryOptions': { CountryOptions: () => React.createElement('option', { value: 'JP' }, '일본') },
    // The country is pre-selected in the browser only; a first render still starts empty.
    '@/lib/use-country-guess': { useCountryGuess: () => '' },
    '@/lib/profile-flag': profileFlags,
    '@/components/shared/SchoolBrand': schoolBrand,
    '@/lib/school-flags': schoolOff,
    '@/lib/auth-redirect': redirects,
    '@/components/school/AuthPanel': { AuthPanel: () => null },
    'next/link': { default: props => React.createElement('a', props) },
    'next/navigation': { useRouter: () => ({ push() {} }) },
    '@/components/shared/GoogleAuthButton': { GoogleAuthButton: () => React.createElement('button', { 'data-google-auth': true }, 'Google') },
    '@/components/shared/Toast': { showToast() {} },
    '@/components/shared/AlertDialog': { useAlertState: React.useState },
    '@/stores/auth-store': { useAuthStore: selector => selector({ register() {}, isLoading: false }) },
  });
  const student = renderToStaticMarkup(React.createElement(SignupForm, { role: 'student' }));
  const teacher = renderToStaticMarkup(React.createElement(SignupForm, { role: 'teacher' }));
  assert.match(student, /data-google-auth/);
  assert.match(teacher, /data-google-auth/);
  assert.doesNotMatch(student + teacher, /type="radio"/);
  assert.match(student, /학생 회원가입/);
  assert.match(student, /국적/);
  assert.doesNotMatch(teacher, /국적/);
  assert.match(teacher, /쌤 회원가입/);
});

test('registration saves the selected role and rejects duplicate email identities', async () => {
  let submitted;
  let duplicate = false;
  const { useAuthStore: store } = compile('src/stores/auth-store.ts', {
    '@/lib/auth-redirect': redirects,
    'zustand/middleware': { persist: config => config },
    '@/lib/supabase/client': { createClient: () => ({ auth: {
      signUp: async input => {
        submitted = input;
        return { data: { user: { id: 'new-user', identities: duplicate ? [] : [{}] }, session: null }, error: null };
      },
    } }) },
  }, { window: { location: { origin: 'https://vora.example' } } });
  for (const role of ['teacher', 'student']) {
    assert.equal(await store.getState().register({ role, email: ' user@example.com ', password: 'password123', name: 'User', nativeLanguage: 'en', koreanLevel: 'beginner', countryCode: 'BR' }), 'verify_email');
    assert.equal(submitted.options.data.role, role);
    assert.equal(submitted.options.data.country_code, role === 'student' ? 'BR' : undefined);
    assert.equal(submitted.email, 'user@example.com');
    assert.equal(new URL(submitted.options.emailRedirectTo).searchParams.get('next'), `/${role}/home`);
  }
  const destination = '/student/bookings?tab=upcoming';
  await store.getState().register({ role: 'student', email: 'u@example.test', password: 'password123', studentNext: destination });
  const callback = new URL(submitted.options.emailRedirectTo);
  assert.equal(callback.searchParams.get('next'), destination);
  assert.equal(callback.searchParams.get('role'), 'student');
  await store.getState().register({ role: 'student', email: 'u@example.test', password: 'password123', studentNext: '//outside.example' });
  assert.equal(new URL(submitted.options.emailRedirectTo).searchParams.get('next'), '/student/home');
  duplicate = true;
  await assert.rejects(store.getState().register({ role: 'teacher', email: 'user@example.com', password: 'password123' }));
  assert.equal(store.getState().isLoading, false);
});

test('Google teacher signup carries role and requests an account chooser', async () => {
  let options;
  let ready = true;
  const { useAuthStore: store } = compile('src/stores/auth-store.ts', {
    '@/lib/auth-redirect': redirects,
    'zustand/middleware': { persist: config => config },
    '@/lib/supabase/client': { createClient: () => ({ rpc: async () => ({ data: ready }), auth: {
      signInWithOAuth: async input => { options = input; return { data: { url: 'https://provider.example/authorize' } }; },
    } }) },
  }, { window: { location: { origin: 'https://vora.example', assign() {} } } });
  await store.getState().loginWithGoogle('/teacher/home', 'teacher');
  const callback = new URL(options.options.redirectTo);
  assert.equal(callback.searchParams.get('role'), 'teacher');
  assert.equal(callback.searchParams.get('next'), '/teacher/home');
  assert.equal(options.options.queryParams.prompt, 'select_account');
  store.setState({ isLoading: false });
  ready = false;
  options = undefined;
  await assert.rejects(store.getState().loginWithGoogle('/teacher/home', 'teacher'), /설정을 확인하지 못/);
  assert.equal(options, undefined, 'No OAuth account is created before the DB migration is ready');
  assert.equal(store.getState().isLoading, false);
});

test('OAuth finalizes only pending accounts and sends existing student accounts to mismatch notice', async () => {
  let profile = { role: 'student', oauth_role_pending: false };
  let rpcError = null;
  const calls = [];
  const { GET } = compile('src/app/auth/callback/route.ts', {
    '@/lib/auth-redirect': redirects,
    'next/server': { NextResponse: { redirect: value => String(value) } },
    '@/lib/supabase/server': { createClient: async () => ({
      auth: { exchangeCodeForSession: async () => ({ data: { user: { id: 'fixture', created_at: '2020-01-01' } }, error: null }) },
      from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: profile }) }) }) }),
      rpc: async (name, params) => { calls.push({ name, params }); return { data: { role: params.p_role }, error: rpcError }; },
    }) },
  });
  const request = { url: 'https://vora.example/auth/callback?code=good&next=/teacher/home&role=teacher' };
  let result = new URL(await GET(request));
  assert.equal(result.pathname, '/login');
  assert.equal(result.searchParams.get('error'), 'teacher_account_required');
  assert.equal(calls.length, 0, 'Existing students never enter the role-finalization RPC');
  profile = { role: 'student', oauth_role_pending: true };
  assert.equal(await GET(request), 'https://vora.example/teacher/home');
  assert.equal(calls[0].name, 'complete_oauth_registration');
  assert.equal(calls[0].params.p_role, 'teacher');
  rpcError = { message: 'Migration missing' };
  result = new URL(await GET(request));
  assert.equal(result.searchParams.get('error'), 'oauth_registration_unavailable');
  profile = { role: 'teacher', oauth_role_pending: false };
  assert.equal(await GET({ url: 'https://vora.example/auth/callback?code=good' }), 'https://vora.example/teacher/home');
});

test('Google students select a country on entry and keep their destination and previous flag choices', async () => {
  const user = { id: 'google-student', created_at: '2020-01-01', app_metadata: { provider: 'google' } };
  const profile = { role: 'student', display_flag: null };
  const session = { provider_token: 'fixture' };
  const updates = [];
  let updateError = null;
  const { GET } = compile('src/app/auth/callback/route.ts', {
    '@/lib/auth-redirect': redirects,
    'next/server': { NextResponse: { redirect: value => String(value) } },
    '@/lib/supabase/server': { createClient: async () => ({
      auth: { exchangeCodeForSession: async () => ({ data: { user, session }, error: null }) },
      rpc: async (name, params) => {
        assert.equal(name, 'complete_oauth_registration');
        assert.equal(params.p_role, 'student');
        return { data: { role: 'student' }, error: null };
      },
      from: table => {
        assert.equal(table, 'profiles');
        return {
          select: () => ({ eq: () => ({ single: async () => ({ data: profile }) }) }),
          update: values => {
            const filters = [];
            updates.push({ country: values.display_flag, filters });
            return {
              eq(column, value) { filters.push(['eq', column, value]); return this; },
              async is(column, value) { filters.push(['is', column, value]); return { count: 1, error: updateError }; },
            };
          },
        };
      },
    }) },
  });
  const origin = 'https://school.example';
  const next = '/student/bookings?tab=upcoming#today';
  const callback = (params = {}) => GET({ url: origin + '/auth/callback?' + new URLSearchParams({ code: 'valid', next, ...params }) });
  const picker = new URL('/student/profile/country', origin);
  picker.searchParams.set('next', next);
  const signup = { role: 'student', country: 'BR' };
  for (const pending of [undefined, true, false]) {
    profile.oauth_role_pending = pending;
    profile.display_flag = null;
    updates.length = 0;
    assert.equal(await callback(signup), origin + next);
    assert.deepEqual(updates, [{ country: 'BR', filters: [['eq', 'id', user.id], ['eq', 'role', 'student'], ['is', 'display_flag', null]] }]);
    assert.equal(await callback(), picker.href);
    assert.equal(await callback({ role: 'student', country: 'ZZ' }), picker.href);
    assert.equal(await callback({ country: 'KR' }), picker.href);
    for (const flag of ['JP', 'hidden', 'school']) {
      profile.display_flag = flag;
      assert.equal(await callback(signup), origin + next);
      assert.equal(await callback(), origin + next);
    }
    assert.equal(updates.length, 1);
  }
  profile.display_flag = null;
  delete session.provider_token;
  for (const next of ['/reset-password', '/account']) {
    assert.equal(await callback({ next }), origin + next, 'Email recovery and verification use the same callback');
  }
  assert.equal(await callback({ role: 'student' }), picker.href);
  user.app_metadata.provider = 'email';
  assert.equal(await callback(signup), origin + next);
  assert.equal(updates.length, 1);
  user.app_metadata.providers = ['email', 'google'];
  session.provider_token = 'fixture';
  assert.equal(await callback(), picker.href);
  assert.equal(new URL(await callback({ role: 'teacher' })).searchParams.get('error'), 'teacher_account_required');
  for (const unsafe of ['//outside.example', 'https://outside.example', '/student/profile/country?next=/student/profile/country']) {
    const destination = new URL(await callback({ next: unsafe }));
    assert.equal(destination.origin + destination.pathname, origin + '/student/profile/country');
    assert.equal(destination.searchParams.get('next'), '/student/dashboard');
  }
  updateError = { message: 'Save failed' };
  assert.equal(await callback(signup), picker.href);
});

test('role notices and page themes follow explicit student or teacher entry', () => {
  const roles = compile('src/lib/account-role.ts', {});
  assert.equal(roles.requestedAccountRole('/signup/teacher'), 'teacher');
  assert.equal(roles.requestedAccountRole('/teacher/profile/withdraw'), 'teacher');
  assert.equal(roles.requestedAccountRole('/login', '/teacher/home'), 'teacher');
  assert.equal(roles.requestedAccountRole('/student'), 'student');
  assert.equal(roles.requestedAccountRole('/teachers/public-id'), null);
  assert.equal(roles.requestedAccountRole('/login', '//evil.example'), null);
  assert.match(roles.accountRoleNotice('student').title, /이미 학생으로 가입/);
});

function sessionHarness() {
  const React = require('react');
  const timers = new Map();
  let nextTimer = 0;
  let authEvent;
  let finishProfile;
  let requests = 0;
  const clock = {
    setTimeout: (callback, delay) => { timers.set(++nextTimer, { callback, delay }); return nextTimer; },
    clearTimeout: timer => timers.delete(timer),
  };
  const client = {
    auth: {
      onAuthStateChange: callback => { authEvent = callback; return { data: { subscription: { unsubscribe() {} } } }; },
      getSession: () => new Promise(() => {}),
      getUser: () => new Promise(() => {}),
    },
    from: () => ({ select: () => ({ eq: () => ({ single: () => {
      requests++;
      return new Promise(resolve => { finishProfile = resolve; });
    } }) }) }),
  };
  const { useAuthStore: store } = compile('src/stores/auth-store.ts', {
    '@/lib/auth-redirect': redirects,
    'zustand/middleware': { persist: config => config },
    '@/lib/supabase/client': { createClient: () => client },
  }, clock);
  const selector = select => select(store.getState());
  selector.getState = store.getState;
  selector.setState = store.setState;
  const { Providers } = compile('src/app/providers.tsx', {
    react: { ...React, useMemo: factory => factory(), useEffect: effect => effect(), useRef: value => ({ current: value }) },
    '@tanstack/react-query': { QueryClient: class {}, QueryClientProvider: () => null },
    '@/stores/auth-store': { useAuthStore: selector },
    '@/lib/supabase/client': { createClient: () => client },
  }, clock);
  Providers({ children: null }).props.children[0].type();
  return {
    store,
    requests: () => requests,
    emit: (event, id) => authEvent(event, id ? { user: { id } } : null),
    finish: result => finishProfile(result),
    run: delay => {
      const entry = [...timers].find(([, timer]) => timer.delay === delay);
      assert.ok(entry, `Expected timer with delay ${delay}`);
      timers.delete(entry[0]);
      entry[1].callback();
    },
  };
}
const flushSession = () => new Promise(resolve => setImmediate(resolve));

test('student session restores after the hydration watchdog and survives focus and token refresh', async () => {
  const h = sessionHarness();
  h.emit('INITIAL_SESSION', 'student-1');
  h.run(0);
  h.run(8000);
  assert.equal(h.store.getState().isHydrated, true);
  assert.ok(h.store.getState().authError);
  h.finish({ data: { id: 'student-1', role: 'student' }, error: null });
  await flushSession();
  assert.equal(h.store.getState().isAuthenticated, true);
  assert.equal(h.store.getState().authError, null);
  h.emit('SIGNED_IN', 'student-1');
  h.emit('TOKEN_REFRESHED', 'student-1');
  assert.equal(h.requests(), 1);
  assert.equal(h.store.getState().user.id, 'student-1');
  h.emit('SIGNED_OUT', null);
  assert.equal(h.store.getState().user, null);
  h.run(0);
  await flushSession();
  assert.equal(h.store.getState().isAuthenticated, false);
});
test('profile lookup failure preserves only the verified current account', async () => {
  const h = sessionHarness();
  h.store.setState({ user: { id: 'student-1', role: 'student' }, isAuthenticated: true, isHydrated: true });
  const refresh = h.store.getState().syncUser('student-1');
  h.finish({ data: null, error: { message: 'Network unavailable' } });
  await assert.rejects(refresh);
  assert.equal(h.store.getState().user.id, 'student-1');
  assert.equal(h.store.getState().isAuthenticated, true);
  const changeAccount = h.store.getState().syncUser('student-2');
  assert.equal(h.store.getState().user, null);
  h.finish({ data: null, error: { message: 'Network unavailable' } });
  await assert.rejects(changeAccount);
  assert.equal(h.store.getState().isAuthenticated, false);
});

test('a delayed profile response cannot restore a signed-out session', async () => {
  const h = sessionHarness();
  h.emit('INITIAL_SESSION', 'student-1');
  h.run(0);
  h.run(8000);
  h.emit('SIGNED_OUT', null);
  h.run(0);
  h.finish({ data: { id: 'student-1', role: 'student' }, error: null });
  await flushSession();
  assert.equal(h.store.getState().user, null);
  assert.equal(h.store.getState().isAuthenticated, false);
});
