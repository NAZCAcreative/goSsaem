'use client';

import { useUiLanguage } from '@/lib/i18n/language';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { useAlertState } from '@/components/shared/AlertDialog';

import Link from 'next/link';
import { SchoolLogo } from '@/components/shared/SchoolBrand';
import { SchoolLanguageSelect } from '@/components/school/SchoolUI';
import { GoogleAuthButton } from '@/components/shared/GoogleAuthButton';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { showToast } from '@/components/shared/Toast';
import { useAuthStore } from '@/stores/auth-store';
import { schoolEnabled } from '@/lib/school-flags';
import { loginAuthNext } from '@/lib/auth-redirect';
import { AuthPanel } from '@/components/school/AuthPanel';
import { isCountryCode } from '@/lib/profile-flag';
import { useCountryGuess } from '@/lib/use-country-guess';
import { CountryOptions } from '@/components/features/CountryOptions';

/** `onRole` puts both kinds of account on one page: a switch at the top of the form changes which one is being made. */
export function SignupForm({ role, next, onRole }: { role: 'student' | 'teacher'; next?: string; onRole?: (role: 'student' | 'teacher') => void }) {
  const router = useRouter();
  const { t } = useUiLanguage();
  const register = useAuthStore((s) => s.register);
  const isLoading = useAuthStore((s) => s.isLoading);

  const [verificationSent, setVerificationSent] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [country, setCountry] = useState('');
  useCountryGuess(country, setCountry);
  const [errorMessage, setErrorMessage] = useAlertState<string | null>(null);
  const [schoolError, setSchoolError] = useState<string | null>(null);
  const schoolStudent = schoolEnabled && role === 'student';
  // The page with the switch keeps one form for both; the school's own admission panel is for a student-only entrance.
  const school = schoolStudent && !onRole;
  const studentNext = schoolStudent ? next || '/student' : undefined;
  const reportError = school ? setSchoolError : setErrorMessage;

  const handleSubmit = async (language?: 'en' | 'ko') => {
    if (isLoading) return;
    reportError(null);

    if (!name.trim() || !email.trim() || password.length < 8) {
      reportError('이름, 이메일을 입력하고 비밀번호는 8자 이상으로 설정해주세요.');
      return;
    }
    if (role === 'student' && !isCountryCode(country)) {
      reportError('국적을 선택해주세요.');
      return;
    }

    try {
      const result = await register({ role, name, email, password, nativeLanguage: 'en', koreanLevel: 'beginner', countryCode: country, studentNext });
      if (result === 'verify_email') setVerificationSent(true);
      else {
        showToast(school && language === 'en' ? 'Admission complete. Welcome to GO SSAEM!' : school ? '입학을 마쳤어요. 고쌤에 오신 것을 환영해요!' : '회원가입이 완료되어 로그인되었습니다.');
        router.replace(role === 'teacher' ? '/teacher/apply' : loginAuthNext(studentNext ?? null, role, role));
      }
    } catch (err) {
      reportError(err instanceof Error ? err.message : '회원가입에 실패했습니다. 다시 시도해주세요.');
    }
  };

  const loginHref = `/login?role=${role}&next=${encodeURIComponent(role === 'teacher' ? '/teacher/apply' : studentNext ?? '/student/home')}`;
  if (school) return <AuthPanel mode="admission" name={name} onName={setName} country={country} onCountry={setCountry} email={email} onEmail={setEmail}
    password={password} onPassword={setPassword} busy={isLoading} next={studentNext!} alternateHref={loginHref}
    error={schoolError} onError={reportError} onSubmit={handleSubmit} verificationSent={verificationSent} />;
  if (verificationSent) return <UiCopy><main className="mx-auto max-w-lg space-y-5 px-5 py-20"><div className="flex justify-end"><SchoolLanguageSelect /></div><h1 className="text-2xl font-bold">이메일을 확인해주세요</h1><p>{t('Open the verification link sent to ' + email + ', then sign in.', email + ' 주소로 보낸 인증 링크를 확인한 후 로그인해주세요.')}</p><Link className="inline-flex min-h-11 items-center rounded-xl bg-primary px-5 text-white" href={loginHref}>로그인으로 이동</Link><Link href="/verify-email" className="block underline">인증 메일 다시 받기</Link></main></UiCopy>;
  return (
    <UiCopy><div className="bg-background text-on-background min-h-screen flex flex-col font-body-md overflow-x-hidden">

      {/* Background blobs */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute -top-[10%] -left-[10%] w-[50%] h-[50%] rounded-full bg-primary/5 blur-[120px]" />
        <div className="absolute top-[60%] -right-[10%] w-[60%] h-[60%] rounded-full bg-secondary/5 blur-[120px]" />
      </div>

      {/* Main */}
      <main className="relative z-10 flex-grow flex flex-col items-center justify-center py-8 pb-28 px-container-margin pt-section-gap pb-20">
        <div className="w-full max-w-md flex flex-col gap-stack-lg">
          <div className="flex justify-end"><SchoolLanguageSelect /></div>

          {/* Brand header */}
          <div className="flex flex-col items-center text-center gap-stack-sm mb-4">
            <Link href={role === 'teacher' ? '/teacher' : '/student'} className="mb-2 transition-opacity hover:opacity-85" aria-label="GoSsaem 홈으로 이동">
              <SchoolLogo className="h-10 w-auto sm:h-12" priority />
            </Link>
            <h1 className="text-headline-lg-mobile font-headline-lg-mobile md:text-headline-lg md:font-headline-lg text-on-surface">
              {role === 'teacher' ? '쌤 회원가입' : '학생 회원가입'}
            </h1>
            <p className="text-body-md font-body-md text-on-surface-variant px-8">
              {role === 'teacher' ? '가입 → 로그인 → 쌤 신청 → 승인 → 대시보드' : '나에게 맞는 쌤과 한국어를 배워보세요.'}
            </p>
          </div>

          {/* Teacher guidance banner for students */}
          {role === 'student' && !onRole && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-secondary/20 bg-secondary/5 px-4 py-3 sm:px-5 shadow-sm">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-2xl flex-shrink-0" role="img" aria-label="쌤">👩‍🏫</span>
                <div className="text-left min-w-0">
                  <p className="text-sm font-bold text-secondary truncate">쌤이신가요?</p>
                  <p className="text-xs text-on-surface-variant truncate">한국어를 가르치고 전 세계 학생을 만나보세요.</p>
                </div>
              </div>
              <Link
                href="/teacher"
                className="inline-flex items-center gap-1 rounded-xl bg-secondary px-3.5 py-2 text-xs font-bold text-white transition-all hover:bg-secondary/90 hover:shadow-sm shrink-0 active:scale-95"
              >
                <span>쌤 페이지로</span>
                <span aria-hidden="true">→</span>
              </Link>
            </div>
          )}

          {/* Card */}
          <div className="bg-surface-container-lowest rounded-xl p-5 sm:p-8 shadow-[0px_4px_20px_rgba(0,0,0,0.04)] border border-surface-variant/30 w-full fade-in">
            <form
              className="flex flex-col gap-stack-md"
              onSubmit={(event) => {
                event.preventDefault();
                void handleSubmit();
              }}
            >

              {onRole && <div role="group" aria-label="가입 유형" className="grid grid-cols-2 gap-1 rounded-xl bg-surface-container-low p-1">
                {(['student', 'teacher'] as const).map(kind => (
                  <button key={kind} type="button" aria-pressed={role === kind} disabled={isLoading}
                    onClick={() => { setErrorMessage(null); onRole(kind); }}
                    className={`flex min-h-16 flex-col items-center justify-center rounded-lg px-3 py-2 transition-colors disabled:opacity-60 ${role === kind ? 'bg-white text-primary shadow-sm ring-1 ring-primary/20' : 'text-on-surface-variant hover:bg-white/60'}`}>
                    <span className="text-base font-bold">{kind === 'student' ? '학생' : '쌤'}</span>
                    <span className="text-xs">{kind === 'student' ? '한국어를 배워요' : '한국어를 가르쳐요'}</span>
                  </button>
                ))}
              </div>}
              <p className="text-sm text-on-surface-variant">가입한 계정의 역할은 변경할 수 없습니다. 다른 역할로도 이용하려면 별도의 이메일로 가입해주세요.</p>
              {role === 'student' && <div className="grid gap-2 text-sm font-semibold">
                <label htmlFor="signup-country">{t('Nationality', '국적')}</label>
                <select id="signup-country" required autoComplete="off" aria-describedby="signup-country-hint" value={country} onChange={event => setCountry(event.target.value)} className="rounded-xl bg-surface-container-low px-4 py-3">
                  <CountryOptions />
                </select>
                <small id="signup-country-hint">{t('The flag of the country you choose will appear beside your name. You can change it in campus chat.', '선택한 국가의 국기가 이름 옆에 표시됩니다. 캠퍼스 채팅에서 바꿀 수 있어요.')}</small>
              </div>}
              <GoogleAuthButton entryRole={role} signupCountry={role === 'student' ? country : undefined} onError={setErrorMessage} />
              {/* Divider */}
              <div className="flex items-center gap-stack-md my-2">
                <div className="h-px flex-grow bg-outline-variant" />
                <span className="text-label-sm font-label-sm text-outline whitespace-nowrap">또는 이메일로 가입</span>
                <div className="h-px flex-grow bg-outline-variant" />
              </div>

              {/* Name */}
              <div className="flex flex-col gap-stack-sm">
                <label htmlFor="signup-name" className="text-label-lg font-label-lg text-on-surface-variant ml-1">
                  이름
                </label>
                <input
                  id="signup-name"
                  type="text"
                  autoComplete="name"
                  placeholder="홍길동"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  className="w-full bg-surface-container-low border-transparent focus:border-primary focus:ring-0 rounded-xl py-3.5 px-4 text-body-md transition-all"
                />
              </div>

              {/* Email */}
              <div className="flex flex-col gap-stack-sm">
                <label htmlFor="signup-email" className="text-label-lg font-label-lg text-on-surface-variant ml-1">
                  이메일 주소
                </label>
                <input
                  id="signup-email"
                  type="email"
                  autoComplete="email"
                  placeholder="example@gossaem.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="w-full bg-surface-container-low border-transparent focus:border-primary focus:ring-0 rounded-xl py-3.5 px-4 text-body-md transition-all"
                />
              </div>

              {/* Password */}
              <div className="flex flex-col gap-stack-sm">
                <label htmlFor="signup-password" className="text-label-lg font-label-lg text-on-surface-variant ml-1">
                  비밀번호
                </label>
                <input
                  id="signup-password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="8자 이상 입력해주세요"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="w-full bg-surface-container-low border-transparent focus:border-primary focus:ring-0 rounded-xl py-3.5 px-4 text-body-md transition-all"
                />
              </div>

              {errorMessage && (
                <p className="rounded-lg bg-error-container/20 px-4 py-3 text-body-md text-error">{errorMessage}</p>
              )}

              {/* CTA */}
              <button
                type="submit"
                disabled={isLoading}
                className="primary-gradient-btn w-full py-4 rounded-lg text-label-lg font-label-lg font-bold text-white text-center shadow-md active:scale-[0.98] transition-all mt-2 disabled:opacity-60"
              >
                {isLoading ? '가입 중...' : role === 'teacher' ? '쌤으로 가입하기' : '학생으로 가입하기'}
              </button>

              {/* Login link */}
              <div className="text-center mt-4">
                <p className="text-body-md font-body-md text-on-surface-variant">
                  이미 계정이 있으신가요?{' '}
                  <Link href={loginHref} className="inline-flex min-h-11 items-center text-primary font-bold hover:underline ml-1">
                    로그인
                  </Link>
                </p>
              </div>

              {/* Cross-role guidance */}
              {!onRole && <div className="mt-2 border-t border-outline-variant/60 pt-3 text-center">
                {role === 'student' ? (
                  <p className="text-xs text-on-surface-variant">
                    한국어 쌤으로 활동하고 싶으신가요?{' '}
                    <Link href="/teacher" className="font-bold text-secondary hover:underline inline-flex items-center gap-0.5 ml-1">
                      쌤 페이지로 넘어가기 →
                    </Link>
                  </p>
                ) : (
                  <p className="text-xs text-on-surface-variant">
                    한국어를 배우는 학생이신가요?{' '}
                    <Link href="/signup/student" className="font-bold text-primary hover:underline inline-flex items-center gap-0.5 ml-1">
                      학생 회원가입으로 이동 →
                    </Link>
                  </p>
                )}
              </div>}

            </form>
          </div>

          {/* Policy */}
          <div className="text-center px-8">
            <p className="text-label-sm font-label-sm text-outline leading-5">
              가입 시 GoSsaem의{' '}
              <Link href="/policies/terms" className="inline-flex min-h-11 items-center underline">이용약관</Link>
              {' '}및{' '}
              <Link href="/policies/privacy" className="inline-flex min-h-11 items-center underline">개인정보처리방침</Link>에
              확인해주세요.
            </p>
          </div>

        </div>
      </main>



    </div></UiCopy>
  );
}
