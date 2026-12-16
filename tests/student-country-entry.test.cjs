const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

function load(file, imports = {}) {
  const context = { exports: {}, require: id => imports[id] ?? require(id), URL, URLSearchParams };
  const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  });
  runInNewContext(outputText, context);
  return context.exports;
}

const directory = 'src/app/(main)/student/profile/country/';
const redirects = load('src/lib/auth-redirect.ts');

test('the student explicitly chooses a nationality in either interface language', () => {
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const labels = require('../src/lib/i18n/country-labels.json');
  for (const lang of ['en', 'ko']) {
    const language = { useUiLanguage: () => ({ lang, t: (en, ko) => lang === 'en' ? en : ko }) };
    const { CountryForm } = load(directory + 'CountryForm.tsx', {
      '@/lib/i18n/language': language,
      '@/components/features/CountryOptions': load('src/components/features/CountryOptions.tsx', {
        '@/lib/i18n/language': language, '@/lib/profile-flag': { countryOptions: labels },
        '@/lib/i18n/UiCopy': { UiCopy: ({ children }) => children },
      }),
      '@/components/shared/ServicePage': { fieldClass: '', actionClass: '' }, './actions': {},
      // The country is pre-selected in the browser only; a first render still starts empty.
      '@/lib/use-country-guess': { useCountryGuess: () => '' },
    });
    const html = renderToStaticMarkup(React.createElement(CountryForm, { owner: 'owner', next: '/student/dashboard' }));
    assert.match(html, /<option value="" selected="">/);
    assert.match(html, /<button[^>]*disabled=""/);
    assert.ok(html.includes(labels[lang].KR));
    assert.ok(html.includes(lang === 'en' ? 'Choose your nationality' : '국적을 선택해 주세요'));
  }
});

test('only an authenticated student with an unset flag sees the country form', async () => {
  let identity = { kind: 'student', student: { id: 'owner', displayFlag: '' } };
  const { default: page } = load(directory + 'page.tsx', {
    'next/navigation': { redirect: href => { throw new Error(href); } },
    '@/components/school/SchoolIdentityBoundary': { SchoolIdentityBoundary: () => null },
    '@/components/school/WorkspaceDashboard': { WorkspaceAuthIssue: () => null },
    '@/lib/auth-redirect': redirects,
    '@/lib/school-identity': { readSchoolIdentity: async () => identity },
    '@/lib/i18n/server': { requestLanguage: async () => 'en' },
    './CountryForm': { CountryForm: () => null },
  });
  const next = '/student/bookings?tab=upcoming';
  const open = (destination = next) => page({ searchParams: Promise.resolve({ next: destination }) });
  assert.equal((await open()).props.children.props.next, next);
  assert.equal((await open('//elsewhere.invalid')).props.children.props.next, '/student/dashboard');
  for (const flag of ['JP', 'school', 'hidden']) {
    identity.student.displayFlag = flag;
    await assert.rejects(open(), { message: next });
  }
  for (const kind of ['guest', 'wrong-role']) {
    identity = { kind };
    await assert.rejects(open(), error => {
      const login = new URL(error.message, 'https://school.invalid');
      return login.pathname === '/login' && login.searchParams.get('role') === 'student'
        && login.searchParams.get('next') === redirects.studentCountryHref(next);
    });
  }
});

test('a direct country submission checks the session and preserves the winning flag on retry', async () => {
  let user = { id: 'owner' };
  let displayFlag = null;
  let role = 'student';
  let attempts = 0;
  const db = {
    auth: { getUser: async () => ({ data: { user } }) },
    from(table) {
      assert.equal(table, 'profiles');
      return {
        update(changes, options) {
          attempts++;
          assert.equal(options.count, 'exact');
          const filters = {};
          return {
            eq(key, value) { filters[key] = value; return this; },
            is(key, value) {
              assert.deepEqual(filters, { id: 'owner', role: 'student' });
              assert.equal(key, 'display_flag');
              assert.equal(value, null);
              if (role !== filters.role || displayFlag !== null) return { count: 0 };
              displayFlag = changes.display_flag;
              return { count: 1 };
            },
          };
        },
        select(field) {
          assert.equal(field, 'display_flag');
          return { eq() { return this; }, maybeSingle: () => ({ data: role === 'student' ? { display_flag: displayFlag } : null }) };
        },
      };
    },
  };
  const { saveCountry } = load(directory + 'actions.ts', {
    'next/cache': { revalidatePath() {} },
    '@/lib/auth-redirect': redirects,
    '@/lib/supabase/server': { createClient: async () => db },
    '@/lib/queries/signupCountry': load('src/lib/queries/signupCountry.ts', { '@/lib/profile-flag': { isCountryCode: value => ['KR', 'JP'].includes(value) } }),
  });
  const next = '/student/campus/plaza';
  assert.equal(await saveCountry('another-student', 'KR', next), null);
  assert.equal(await saveCountry('owner', 'ZZ', next), null);
  assert.equal(attempts, 0);
  assert.equal(await saveCountry('owner', 'KR', next), next);
  assert.equal(displayFlag, 'KR');
  for (const previous of ['KR', 'school', 'hidden']) {
    displayFlag = previous;
    assert.equal(await saveCountry('owner', 'JP', '//outside.invalid'), '/student/dashboard');
    assert.equal(displayFlag, previous);
  }
  displayFlag = null;
  role = 'teacher';
  assert.equal(await saveCountry('owner', 'JP', next), null);
  assert.equal(displayFlag, null);
  user = null;
  assert.equal(await saveCountry('owner', 'JP', next), null);
});
