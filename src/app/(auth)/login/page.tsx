'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { PageLoading } from '@/components/shared/PageLoading';
import { SchoolLogo } from '@/components/shared/SchoolBrand';
import { SchoolLanguageSelect } from '@/components/school/SchoolUI';
import Link from 'next/link';
import { loginAuthNext, TEACHER_AT_STUDENT_ENTRY } from '@/lib/auth-redirect';
import { Suspense, useEffect, useState } from 'react';
import { showError, useAlertState } from '@/components/shared/AlertDialog';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuthStore } from '@/stores/auth-store';
import { GoogleAuthButton } from '@/components/shared/GoogleAuthButton';
import { schoolEnabled } from '@/lib/school-flags';

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const login = useAuthStore((s) => s.login);
  const logout = useAuthStore((s) => s.logout);
  const isLoading = useAuthStore((s) => s.isLoading);
  const user = useAuthStore((s) => s.user);
  const isHydrated = useAuthStore((s) => s.isHydrated);
  const authError = useAuthStore((s) => s.authError);
  const isTeacherEntry = searchParams.get('role') === 'teacher' || (searchParams.get('role') !== 'student' && (searchParams.get('next')?.startsWith('/teacher/') ?? false));
  const entryRole = isTeacherEntry ? 'teacher' : 'student';
  const school = schoolEnabled && !isTeacherEntry;
  const requestedNext = searchParams.get('next');
  const destination = requestedNext ?? (school ? '/student' : null);
  const teacherAccountMismatch = isTeacherEntry && user?.role !== 'teacher' && (user?.role === 'student' || searchParams.get('error') === 'teacher_account_required');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [interactive, setInteractive] = useState(false);
  useEffect(() => { setInteractive(true); }, []);
  const formDisabled = !interactive || isLoading;
  const [, setErrorMessage] = useAlertState<string | null>(null);
  const [schoolError, setSchoolError] = useState<string | null>(null);
  const reportError = school ? setSchoolError : setErrorMessage;
  const callbackError = searchParams.get('error') === 'auth_cancelled'
    ? 'Google 로그인이 취소되었습니다. 다시 시도해주세요.'
    : searchParams.get('error') === 'teacher_account_required'
      ? '학생 계정으로 가입된 이메일입니다. 쌤 계정으로 로그인해주세요. 쌤 계정이 없다면 다른 이메일로 쌤 회원가입을 진행해주세요.'
    : searchParams.get('error') === 'student_account_required'
      ? TEACHER_AT_STUDENT_ENTRY
    : searchParams.get('error') === 'link_used'
      ? '메일의 링크가 이미 사용되었거나 만료되었습니다. 인증을 마쳤다면 아래에서 로그인해주세요. 아직이라면 "인증 메일 다시 받기"로 새 메일을 받아주세요.'
    : searchParams.has('error') ? '로그인을 완료하지 못했습니다. 다시 시도해주세요.' : null;

  useEffect(() => {
    if (!school && callbackError && searchParams.get('error') !== 'teacher_account_required') showError(callbackError);
  }, [callbackError, searchParams, school]);

  const resolvedTeacherMismatch = isTeacherEntry && user?.role === 'teacher' && searchParams.get('error') === 'teacher_account_required';
  const resumeSession = isHydrated && user?.role === entryRole && (!callbackError || resolvedTeacherMismatch);
  useEffect(() => {
    if (resumeSession && user) window.location.replace(loginAuthNext(destination, user.role, entryRole));
  }, [resumeSession, user, destination, entryRole]);
  const errorCode = searchParams.get('error');
  useEffect(() => {
    if (!school || !isHydrated || resumeSession) return;
    const gate = new URLSearchParams({ auth: 'login' });
    if (requestedNext) gate.set('next', requestedNext);
    if (errorCode) gate.set('error', errorCode);
    window.location.replace('/student?' + gate);
  }, [school, isHydrated, resumeSession, requestedNext, errorCode]);

  const handleSubmit = async () => {
    if (isLoading) return;
    reportError(null);
    if (!email.trim() || !password) {
      reportError('이메일과 비밀번호를 입력해주세요.');
      return;
    }
    try {
      const profile = await login(email, password);
      if (entryRole === 'student' && profile.role === 'teacher') {
        // A teacher account is refused here with a message, not sent round to this page again.
        await logout().catch(() => {});
        reportError(TEACHER_AT_STUDENT_ENTRY);
        return;
      }
      window.location.replace(loginAuthNext(destination, profile.role, entryRole));
    } catch (err) {
      reportError(err instanceof Error ? err.message : '로그인에 실패했습니다.');
    }
  };

  // Students log in at the school gate, in the layer over the map: this address only sends them there.
  if (school) return <UiCopy><p role="status" className="p-8 text-center text-sm text-on-surface-variant">로그인 상태를 확인하고 있습니다. 잠시만 기다려주세요.</p></UiCopy>;

  return (
    <UiCopy><div className="bg-background text-on-background flex min-h-[calc(100dvh-64px)] flex-col items-center justify-center py-8 pb-28 px-container-margin font-body-md">
      <div className="w-full max-w-md">
        <div className="flex justify-end"><SchoolLanguageSelect /></div>
        {!isHydrated && <p role="status" className="mb-4 text-sm text-on-surface-variant">로그인 상태를 확인하고 있습니다. 잠시만 기다려주세요.</p>}
        {authError && <div role="alert" className="mb-4 rounded-xl border border-error/20 p-4 text-sm"><p>{authError}</p><a href={`/login?role=${entryRole}&next=${encodeURIComponent(searchParams.get('next') || `/${entryRole}/home`)}`} className="mt-2 inline-flex min-h-11 items-center font-semibold text-primary">연결 다시 확인</a></div>}
        {resumeSession && <div role="status" className="mb-4 rounded-xl bg-primary/5 p-4 text-sm"><p>로그인이 확인되어 이동하고 있습니다.</p><a href={loginAuthNext(searchParams.get('next'), user!.role, entryRole)} className="mt-2 inline-flex min-h-11 items-center font-semibold text-primary">바로 이동하기 →</a></div>}
        <div className="mb-6 flex flex-col items-center gap-stack-sm text-center">
          <Link href={isTeacherEntry ? '/teacher' : '/student'} className="mb-2 transition-opacity hover:opacity-85" aria-label="GoSsaem 홈으로 이동">
            <SchoolLogo className="h-10 w-auto sm:h-12" priority />
          </Link>
          <h1 className="text-xl font-bold text-on-surface">{isTeacherEntry ? '쌤 로그인' : '학생 로그인'}</h1>
        </div>

        {teacherAccountMismatch && (
          <section role="status" className="mb-4 rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm leading-relaxed">
            <h2 className="font-bold text-on-surface">쌤 계정으로 로그인해주세요</h2>
            <p className="mt-2 text-on-surface-variant">현재 학생 계정으로 로그인되어 있습니다. 쌤 대시보드는 쌤 계정으로 이용할 수 있습니다. 아래에서 쌤 계정으로 로그인하면 대시보드로 이동합니다.</p>
            <Link href="/signup/teacher" className="mt-2 inline-flex min-h-11 items-center font-semibold text-primary">쌤 계정 만들기 →</Link>
          </section>
        )}

        {/* Teacher / Student role guidance banner */}
        <div className="mb-4">
          {!isTeacherEntry ? (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-secondary/20 bg-secondary/5 px-4 py-3 sm:px-5 shadow-sm">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-2xl flex-shrink-0" role="img" aria-label="쌤">👩‍🏫</span>
                <div className="text-left min-w-0">
                  <p className="text-sm font-bold text-secondary truncate">쌤이신가요?</p>
                  <p className="text-xs text-on-surface-variant truncate">쌤 페이지 및 전용 로그인 안내</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage(null);
                    router.replace('/login?role=teacher&next=%2Fteacher%2Fhome', { scroll: false });
                  }}
                  className="inline-flex items-center rounded-xl border border-secondary px-2.5 py-1.5 text-xs font-bold text-secondary transition-all hover:bg-secondary/10"
                >
                  쌤 로그인
                </button>
                <Link
                  href="/teacher"
                  className="inline-flex items-center gap-1 rounded-xl bg-secondary px-3 py-1.5 text-xs font-bold text-white transition-all hover:bg-secondary/90 hover:shadow-sm"
                >
                  <span>쌤 페이지</span>
                  <span aria-hidden="true">→</span>
                </Link>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3 sm:px-5 shadow-sm">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-2xl flex-shrink-0" role="img" aria-label="학생">🎒</span>
                <div className="text-left min-w-0">
                  <p className="text-sm font-bold text-primary truncate">학생이신가요?</p>
                  <p className="text-xs text-on-surface-variant truncate">학생 페이지 및 전용 로그인 안내</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage(null);
                    router.replace('/login?role=student&next=%2Fstudent%2Fhome', { scroll: false });
                  }}
                  className="inline-flex min-h-10 items-center rounded-xl border border-primary px-2.5 py-1.5 text-xs font-bold text-primary transition-all hover:bg-primary/10"
                >
                  학생 로그인
                </button>
                <Link
                  href="/student"
                  className="inline-flex min-h-10 items-center gap-1 rounded-xl bg-primary px-3 py-1.5 text-xs font-bold text-white transition-all hover:bg-primary/90 hover:shadow-sm"
                >
                  <span>학생 페이지</span>
                  <span aria-hidden="true">→</span>
                </Link>
              </div>
            </div>
          )}
        </div>

        <form
          method="post"
          className="flex flex-col gap-stack-md rounded-xl border border-surface-variant/30 bg-surface-container-lowest p-5 sm:p-8 shadow-[0px_4px_20px_rgba(0,0,0,0.04)]"
          onSubmit={(event) => {
            event.preventDefault();
            if (!formDisabled) void handleSubmit();
          }}
        >
          <div role="group" aria-label="로그인 유형" className="grid grid-cols-2 gap-1 rounded-xl bg-surface-container-low p-1">
            {(['student', 'teacher'] as const).map((role) => (
              <button key={role} type="button" aria-pressed={entryRole === role} disabled={isLoading}
                onClick={() => {
                  setErrorMessage(null);
                  router.replace(`/login?role=${role}&next=${encodeURIComponent(role === 'teacher' ? '/teacher/home' : '/student/home')}`, { scroll: false });
                }}
                className={`min-h-12 rounded-lg px-4 py-3 text-base font-bold transition-colors disabled:opacity-60 ${entryRole === role ? 'bg-white text-primary shadow-sm ring-1 ring-primary/20' : 'text-on-surface-variant hover:bg-white/60'}`}>
                {role === 'student' ? '학생' : '쌤'}
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-stack-sm">
            <label htmlFor="login-email" className="font-label-lg text-label-lg text-on-surface-variant">
              이메일 주소
            </label>
            <input
              id="login-email"
              disabled={formDisabled}
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="w-full rounded-xl border-transparent bg-surface-container-low px-4 py-3.5 text-body-md focus:border-primary focus:ring-0"
            />
          </div>

          <div className="flex flex-col gap-stack-sm">
            <label htmlFor="login-password" className="font-label-lg text-label-lg text-on-surface-variant">
              비밀번호
            </label>
            <input
              id="login-password"
              disabled={formDisabled}
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="w-full rounded-xl border-transparent bg-surface-container-low px-4 py-3.5 text-body-md focus:border-primary focus:ring-0"
            />
          </div>


          <button
            type="submit"
            disabled={formDisabled}
            className="primary-gradient-btn mt-2 w-full rounded-lg py-4 text-center font-label-lg text-label-lg font-bold text-white shadow-md transition-all active:scale-[0.98] disabled:opacity-60"
          >
            {isLoading ? '로그인 중...' : isTeacherEntry ? '쌤으로 로그인' : '학생으로 로그인'}
          </button>

          <GoogleAuthButton next={searchParams.get('next')} entryRole={entryRole} onError={setErrorMessage} />
          <nav className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-primary"><Link className="inline-flex min-h-11 items-center" href="/forgot-password">비밀번호 재설정</Link><Link className="inline-flex min-h-11 items-center" href="/verify-email">인증 메일 다시 받기</Link><Link className="inline-flex min-h-11 items-center" href="/faq">도움말</Link></nav>

          <p className="mt-2 text-center text-body-md text-on-surface-variant">
            계정이 없으신가요?{' '}
            <Link href={isTeacherEntry ? '/signup/teacher' : '/signup/student'} className="inline-flex min-h-11 items-center font-bold text-primary hover:underline">
              회원가입
            </Link>
          </p>

          <div className="mt-3 border-t border-outline-variant/60 pt-3 text-center">
            {!isTeacherEntry ? (
              <p className="text-xs text-on-surface-variant">
                쌤이신가요?{' '}
                <Link href="/teacher" className="font-bold text-secondary hover:underline inline-flex items-center gap-0.5 ml-1">
                  쌤 안내 및 등록 페이지로 이동 →
                </Link>
              </p>
            ) : (
              <p className="text-xs text-on-surface-variant">
                한국어를 배우는 학생이신가요?{' '}
                <Link href="/student" className="font-bold text-primary hover:underline inline-flex min-h-10 items-center gap-0.5 ml-1">
                  학생 메인 페이지로 이동 →
                </Link>
              </p>
            )}
          </div>
        </form>
      </div>
    </div></UiCopy>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <LoginContent />
    </Suspense>
  );
}
