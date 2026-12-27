const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function compile(file, imports = {}, globals = {}) {
  const context = { exports: {}, require: name => name in imports ? imports[name] : require(name), console, setTimeout, clearTimeout, process: { env: {} }, ...globals };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText, context);
  return context.exports;
}

function store(token) {
  const sent = {};
  const asked = [];
  const profile = { id: 'u1', name: 'A', role: 'student', korean_level: 'beginner' };
  const client = {
    auth: {
      signInWithPassword: async input => { sent.login = input; return { data: { user: { id: 'u1' } }, error: null }; },
      signUp: async input => { sent.signup = input; return { data: { user: { id: 'u1', identities: [{}] }, session: {} }, error: null }; },
      getSession: async () => ({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
    from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: profile, error: null }), maybeSingle: async () => ({ data: profile, error: null }) }) }) }),
  };
  const { useAuthStore } = compile('src/stores/auth-store.ts', {
    '@/lib/auth-redirect': compile('src/lib/auth-redirect.ts'),
    '@/lib/error-message': compile('src/lib/error-message.ts'),
    '@/lib/captcha': { captchaToken: async action => { asked.push(action); return token; } },
    '@/lib/supabase/client': { createClient: () => client },
    'zustand/middleware': { persist: config => config },
  });
  return { useAuthStore, sent, asked };
}

test('a password sign-in and a sign-up each carry their own bot-check token', async () => {
  const { useAuthStore, sent, asked } = store('token-1');
  await useAuthStore.getState().login(' a@b.co ', 'pw').catch(() => {});
  assert.equal(sent.login.options.captchaToken, 'token-1');
  assert.equal(sent.login.email, 'a@b.co');
  await useAuthStore.getState().register({ role: 'student', name: 'A', email: 'a@b.co', password: 'pw', nativeLanguage: 'en', koreanLevel: 'beginner' }).catch(() => {});
  assert.equal(sent.signup.options.captchaToken, 'token-1');
  assert.deepEqual(asked, ['login', 'signup']);
});

test('with the bot check off, requests go out without a token', async () => {
  const { useAuthStore, sent } = store(undefined);
  await useAuthStore.getState().login('a@b.co', 'pw').catch(() => {});
  assert.equal(sent.login.options.captchaToken, undefined);
});

test('a failed bot check stops the sign-in before anything is sent', async () => {
  const sent = {};
  const { useAuthStore } = compile('src/stores/auth-store.ts', {
    '@/lib/auth-redirect': compile('src/lib/auth-redirect.ts'),
    '@/lib/error-message': compile('src/lib/error-message.ts'),
    '@/lib/captcha': { captchaToken: async () => { throw new Error('보안 확인을 완료하지 못했습니다.'); } },
    '@/lib/supabase/client': { createClient: () => ({ auth: { signInWithPassword: async input => { sent.login = input; return { data: {}, error: null }; } } }) },
    'zustand/middleware': { persist: config => config },
  });
  await assert.rejects(useAuthStore.getState().login('a@b.co', 'pw'), /보안 확인/);
  assert.equal(sent.login, undefined);
  assert.equal(useAuthStore.getState().isLoading, false);
});

test('the check is off without a site key, and the mail forms and the mobile page use it', async () => {
  const { captchaToken } = compile('src/lib/captcha.ts');
  assert.equal(await captchaToken('login'), undefined);
  const recovery = fs.readFileSync('src/components/features/auth/RecoveryForm.tsx', 'utf8');
  assert.equal(recovery.match(/captchaToken: captcha/g).length, 2);
  const page = fs.readFileSync('src/app/api/mobile/captcha/route.ts', 'utf8');
  assert.match(page, /send\(\{off:true\}\)/);
  const app = fs.readFileSync('apps/mobile/src/App.tsx', 'utf8');
  assert.match(app, /options: \{ captchaToken \}/);
});

test('a refused bot check is explained in plain words', () => {
  const { errorMessage } = compile('src/lib/error-message.ts');
  assert.match(errorMessage({ code: 'captcha_failed', message: 'captcha verification process failed' }), /보안 확인/);
});
