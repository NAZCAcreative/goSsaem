'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import Link from 'next/link';
import { ArrowRight, Check, Eye, EyeOff, Mail } from 'lucide-react';
import { useEffect, useState } from 'react';
import { GoogleAuthButton } from '@/components/shared/GoogleAuthButton';
import { LocalStudentEntry } from './LocalStudentEntry';
import { CountryOptions } from '@/components/features/CountryOptions';
import { SchoolBrand, SchoolHeroArt, SchoolLanguageSelect, SchoolMascot, useSchoolLanguage } from './SchoolUI';
import styles from './AuthPanel.module.css';
import { TEACHER_AT_STUDENT_ENTRY } from '@/lib/auth-redirect';

type Mode = 'login' | 'admission';

interface AuthPanelProps {
  mode: Mode;
  email: string;
  password: string;
  name?: string;
  onEmail: (value: string) => void;
  onPassword: (value: string) => void;
  onName?: (value: string) => void;
  country?: string;
  onCountry?: (value: string) => void;
  busy: boolean;
  error: string | null;
  onError: (value: string | null) => void;
  onSubmit: (language: 'en' | 'ko') => Promise<void>;
  next: string;
  alternateHref: string;
  checking?: boolean;
  retryHref?: string;
  resumeHref?: string;
  verificationSent?: boolean;
}

export function englishAuthError(message: string): string {
  if (message === '국적을 선택해주세요.') return 'Select your nationality.';
  if (message === TEACHER_AT_STUDENT_ENTRY) return 'This email is registered as a teacher account. The student campus is for student accounts only. Use teacher sign in instead.';
  if (message.includes('취소되었습니다')) return 'Google sign-in was cancelled. You can try again.';
  if (message.includes('이미 가입')) return 'This email is already registered. Sign in with your email or Google.';
  if (message.includes('이메일 또는 비밀번호')) return 'Check your email and password. If you joined with Google, use Continue with Google.';
  if (message.includes('이메일 인증')) return 'Verify your email before signing in. Check your inbox and spam folder.';
  if (message.includes('8자')) return 'Enter your school name, an email address, and a password of at least 8 characters.';
  if (message.includes('이메일과 비밀번호')) return 'Enter your email address and password.';
  if (message.includes('이메일 주소 형식')) return 'Enter a valid email address.';
  if (message.includes('Google')) return 'Google sign-in could not be started. Please try again.';
  if (/제한된 계정|제한된.*계정/.test(message)) return 'Access to this account is restricted. Contact support for help.';
  if (/잠시 몰려|시도가 너무 많/.test(message)) return 'Too many requests. Please wait and try again.';
  if (/지연|서버에 연결|서버 응답/.test(message)) return 'The connection is taking longer than expected. Please try again.';
  return 'We could not complete your request. Please try again or contact support.';
}

export function AuthPanel(props: AuthPanelProps) {
  const { lang, t } = useSchoolLanguage();
  const [showPassword, setShowPassword] = useState(false);
  const [interactive, setInteractive] = useState(false);
  useEffect(() => { setInteractive(true); }, []);
  const formDisabled = !interactive || props.busy || !!props.resumeHref;
  const admission = props.mode === 'admission';
  const fieldId = admission ? 'signup' : 'login';
  const revealLabel = showPassword ? t('Hide password', '비밀번호 숨기기') : t('Show password', '비밀번호 표시');

  return (
    <UiCopy><main className={`school-v2 ${styles.page}`} lang={lang}>
      <div className={styles.shell}>
        <header className={styles.masthead}>
          <SchoolBrand />
          <SchoolLanguageSelect />
        </header>
        <div className={styles.spread}>
          <div className={styles.scene}>
            <div className={styles.art} aria-hidden="true"><SchoolHeroArt /></div>
            <div className={styles.sceneCaption}>
              {admission
                ? <p>{t('Your first day at GO SSAEM starts here.', '고쌤에서의 첫 등교가 여기서 시작돼요.')}</p>
                : <p><span>{t('Learn Korean.', '한국어를 배우고,')}</span><span>{t('Make Friends.', '친구를 만나고,')}</span><span>{t('Live the Campus Life.', '캠퍼스를 즐겨요.')}</span></p>}
              <Link href="/student">{t('Explore the school', '학교 둘러보기')} <ArrowRight size={16} aria-hidden="true" /></Link>
            </div>
          </div>
          <section className={styles.panel} aria-labelledby="school-auth-title">
            <div className={styles.mascot} aria-hidden="true"><SchoolMascot /></div>
            <div className={styles.panelBody}>
              <p className={styles.greeting}>{admission ? t('Nice to meet you!', '반가워요!') : t('Hello!', '안녕하세요!')}</p>
              <h1 id="school-auth-title">
                {props.verificationSent ? t('Check your inbox', '인증 메일을 확인해주세요') : admission ? t('Welcome to your new school!', '새 학교에 오신 것을 환영해요!') : t('Welcome to GO SSAEM.', '고쌤에 오신 것을 환영해요.')}
              </h1>
              {props.verificationSent ? (
                <div className={styles.confirmation} role="status">
                  <Mail size={27} aria-hidden="true" />
                  <p>{t('Open the verification link sent to', '인증 링크를 보낸 주소')} <strong>{props.email}</strong>. {t('Then sign in to enter your student dashboard.', '메일 인증 후 로그인하면 학생 대시보드로 이동합니다.')}</p>
                  <Link className={styles.primary} href={props.alternateHref}>{t('Student sign in', '학생 로그인')} <ArrowRight size={17} aria-hidden="true" /></Link>
                  <Link href="/verify-email">{t('Resend verification email', '인증 메일 다시 받기')}</Link>
                </div>
              ) : (
                <>
                  <p className={styles.intro}>{admission ? t('Create a student account to join GO SSAEM.', '학생 계정을 만들고 고쌤에 입학하세요.') : t('Sign in to your student account.', '학생 계정으로 로그인하세요.')}</p>
                  {props.error && <div className={styles.notice} role="alert">{lang === 'ko' ? props.error : englishAuthError(props.error)}
                    {props.retryHref && <a href={props.retryHref}>{t('Retry connection', '연결 다시 확인')}</a>}
                  </div>}
                  {props.checking && <p className={styles.status} role="status">{t('Checking your session…', '로그인 상태 확인 중…')}</p>}
                  {props.resumeHref && <p className={styles.status} role="status"><Check size={16} aria-hidden="true" />{t('Opening your school…', '학교에 입장하고 있어요…')} <a href={props.resumeHref}>{t('Continue', '바로 이동')}</a></p>}
                  {!interactive && <span role="status" className="sr-only">{t('Preparing your form…', '입력 양식을 준비하고 있어요…')}</span>}
                  <form method="post" className={styles.form} aria-busy={!interactive || props.busy} noValidate onSubmit={(event) => {
                    event.preventDefault();
                    if (formDisabled) return;
                    const emailField = event.currentTarget.elements.namedItem('email');
                    if (emailField instanceof HTMLInputElement && emailField.validity.typeMismatch) {
                      props.onError('이메일 주소 형식이 올바르지 않습니다.');
                      emailField.focus();
                      return;
                    }
                    void props.onSubmit(lang);
                  }}>
                    {admission && <div className={styles.field}>
                      <label htmlFor="signup-name">{t('Name at school', '학교에서 사용할 이름')}</label>
                      <input id="signup-name" name="name" type="text" required disabled={formDisabled} autoComplete="name" value={props.name} onChange={(event) => props.onName?.(event.target.value)} />
                      <small>{t('This name is saved to your student profile.', '학생 프로필에 표시할 이름입니다.')}</small>
                    </div>}
                    {admission && <div className={styles.field}>
                      <label htmlFor="signup-country">{t('Nationality', '국적')}</label>
                      <select id="signup-country" autoComplete="off" aria-describedby="signup-country-hint" required disabled={formDisabled} value={props.country} onChange={event => props.onCountry?.(event.target.value)}>
                        <CountryOptions locale={lang} />
                      </select>
                      <small id="signup-country-hint">{t('The flag of the country you choose will appear beside your name. You can change it in campus chat.', '선택한 국가의 국기가 이름 옆에 표시됩니다. 캠퍼스 채팅에서 바꿀 수 있어요.')}</small>
                    </div>}
                    <div className={styles.field}>
                      <label htmlFor={`${fieldId}-email`}>{t('Email address', '이메일 주소')}</label>
                      <input id={`${fieldId}-email`} name="email" type="email" required disabled={formDisabled} autoComplete="email" placeholder="student@example.com" value={props.email} onChange={(event) => props.onEmail(event.target.value)} />
                    </div>
                    <div className={styles.field}>
                      <div className={styles.fieldLabel}><label htmlFor={`${fieldId}-password`}>{t('Password', '비밀번호')}</label>
                        {!admission && <Link href="/forgot-password">{t('Forgot password?', '비밀번호 찾기')}</Link>}
                      </div>
                      <div className={styles.password}>
                        <input id={`${fieldId}-password`} name="password" type={showPassword ? 'text' : 'password'} required disabled={formDisabled} minLength={admission ? 8 : undefined} autoComplete={admission ? 'new-password' : 'current-password'} value={props.password} onChange={(event) => props.onPassword(event.target.value)} />
                        <button type="button" disabled={formDisabled} onClick={() => setShowPassword(!showPassword)} aria-label={revealLabel} aria-controls={`${fieldId}-password`}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button>
                      </div>
                      {admission && <small>{t('At least 8 characters.', '8자 이상 입력해주세요.')}</small>}
                    </div>
                    {admission && <p className={styles.terms}>{t('Before joining, review our ', '입학 전 ')}<Link href="/policies/terms">{t('Terms', '이용약관')}</Link>{t(' and ', ' 및 ')}<Link href="/policies/privacy">{t('Privacy Policy', '개인정보처리방침')}</Link>{t('.', '을 확인해주세요.')}</p>}
                    <button className={styles.primary} type="submit" disabled={formDisabled} aria-busy={props.busy}>
                      {props.busy ? t('Please wait…', '잠시 기다려주세요…') : admission ? t('Create student account', '학생 계정 만들기') : t('Enter Campus', '캠퍼스 입장하기')} <ArrowRight size={18} aria-hidden="true" />
                    </button>
                  </form>
                  <div className={styles.divider}>{t('or', '또는')}</div>
                  <div className={styles.google}><GoogleAuthButton next={props.next} entryRole="student" signupCountry={admission ? props.country : undefined} onError={props.onError} label={t('Continue with Google', 'Google로 계속하기')} busyLabel={t('Connecting…', '연결 중…')} /></div>
                  {!admission && <LocalStudentEntry next={props.next} />}
                  <p className={styles.switchMode}>{admission ? t('Already enrolled?', '이미 학생 계정이 있나요?') : t('New to GO SSAEM?', '고쌤이 처음인가요?')} <Link href={props.alternateHref}>{admission ? t('Sign in', '로그인') : t('Join our school', '입학하기')}</Link></p>
                  {admission && <p className={styles.info}>{t('You are joining as a student. Teaching requires a separate account. Character creation will open in Phase 2.', '학생 계정으로 입학합니다. 쌤으로 활동하려면 별도 계정이 필요해요. 캐릭터 꾸미기는 2단계에서 열릴 예정입니다.')}</p>}
                </>
              )}
            </div>
          </section>
        </div>
        <footer className={styles.footer}>
          <Link href="/login?role=teacher&next=%2Fteacher%2Fhome">{t('Teacher sign in', '쌤 로그인')}</Link>
          <Link href="/verify-email">{t('Email verification', '이메일 인증')}</Link>
          <Link href="/faq">{t('Help', '도움말')}</Link>
        </footer>
      </div>
    </main></UiCopy>
  );
}
