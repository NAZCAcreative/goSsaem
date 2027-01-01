'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Eye, EyeOff, GraduationCap, Mail, X } from 'lucide-react';
import { CountryOptions } from '@/components/features/CountryOptions';
import { GoogleAuthButton } from '@/components/shared/GoogleAuthButton';
import { showToast } from '@/components/shared/Toast';
import { englishAuthError } from '@/components/school/AuthPanel';
import { LocalStudentEntry } from '@/components/school/LocalStudentEntry';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import { ownSideNext } from '@/lib/auth-redirect';
import { isCountryCode } from '@/lib/profile-flag';
import { useCountryGuess } from '@/lib/use-country-guess';
import { useAuthStore } from '@/stores/auth-store';
import styles from './Gate.module.css';

export type GateAuthMode = 'login' | 'signup';

/** Log in or enrol without leaving the gate: the map keeps moving behind this layer. */
const CARRIED = '\u0000carried';
export function GateAuth({ mode, next, onMode, onClose, problem }: { mode: GateAuthMode; next: string; onMode: (mode: GateAuthMode) => void; onClose: () => void;
  /** Why an earlier try did not work (a cancelled Google login, a teacher's account at the students' gate…). */ problem?: string }) {
  const { lang, t } = useSchoolLanguage();
  // Errors are kept in Korean and put into English where they are shown; this one is already in the reader's language, so the state only marks it.
  const carried = !problem ? null : problem === 'auth_cancelled' ? t('The Google login was cancelled. Please try again.', 'Google 로그인이 취소되었어요. 다시 시도해 주세요.')
    : problem === 'student_account_required' ? t('That is a teacher’s account. Please use “Teacher sign in” below, or log in with a student account.', '쌤 계정이에요. 아래 "쌤 로그인"으로 들어가거나, 학생 계정으로 로그인해 주세요.')
    : problem === 'link_used' ? t('That mail link was already used or has expired. If your email is confirmed, log in below. If not, ask for a new confirmation mail.', '메일의 링크가 이미 사용되었거나 만료되었어요. 인증을 마쳤다면 아래에서 로그인해 주세요. 아직이라면 인증 메일을 다시 받아 주세요.')
    : t('The login could not be completed. Please try again.', '로그인을 완료하지 못했어요. 다시 시도해 주세요.');
  // Until the page is ready the form cannot be used: a press sent too early would otherwise go nowhere.
  const [live, setLive] = useState(false);
  useEffect(() => { setLive(true); }, []);
  const login = useAuthStore(state => state.login);
  const register = useAuthStore(state => state.register);
  const busy = useAuthStore(state => state.isLoading);
  const [name, setName] = useState(''), [country, setCountry] = useState('');
  const guessed = useCountryGuess(country, setCountry);
  const [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(carried ? CARRIED : null);
  const [sent, setSent] = useState(false);
  const [entering, setEntering] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const signup = mode === 'signup';
  const disabled = busy || entering || !live;

  useEffect(() => { panel.current?.querySelector<HTMLElement>('input, select')?.focus({ preventScroll: true }); }, [mode]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // A teacher who signs in at the students' gate is told so and taken to the teacher's pages.
  const [teacher, setTeacher] = useState(false);
  function enter(role: string) {
    setTeacher(role === 'teacher');
    setEntering(true);
    window.location.replace(ownSideNext(next, role));
  }
  async function submit() {
    if (disabled) return;
    setError(null);
    try {
      if (!signup) {
        if (!email.trim() || !password) return setError('이메일과 비밀번호를 입력해주세요.');
        const { role } = await login(email, password);
        enter(role);
        return;
      }
      if (!name.trim() || !email.trim() || password.length < 8) return setError('이름, 이메일을 입력하고 비밀번호는 8자 이상으로 설정해주세요.');
      if (!isCountryCode(country)) return setError('국적을 선택해주세요.');
      const result = await register({ role: 'student', name, email, password, nativeLanguage: 'en', koreanLevel: 'beginner', countryCode: country, studentNext: next });
      if (result === 'verify_email') return setSent(true);
      showToast(lang === 'en' ? 'Admission complete. Welcome to GO SSAEM!' : '입학을 마쳤어요. 고쌤에 오신 것을 환영해요!');
      enter('student');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : signup ? '회원가입에 실패했습니다. 다시 시도해주세요.' : '로그인에 실패했습니다.');
    }
  }

  return <UiCopy><div className={styles.scrim} data-gate-auth={mode} onPointerDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div ref={panel} className={styles.auth} role="dialog" aria-modal="true" aria-labelledby="gate-auth-title">
      <button type="button" className={styles.close} onClick={onClose} aria-label={t('Close', '닫기')}><X size={18} /></button>
      <h2 id="gate-auth-title">{sent ? t('Check your inbox', '인증 메일을 확인해주세요') : signup ? t('Enrol at GO SSAEM', '고쌤 학교 입학하기') : t('Welcome back', '다시 오셨네요, 반가워요')}</h2>
      {sent ? <div className={styles.sent} role="status">
        <Mail size={26} aria-hidden />
        <p>{t('Open the verification link sent to', '인증 링크를 보낸 주소')} <strong translate="no">{email}</strong>. {t('Then come back to the gate and log in.', '메일 인증 후 교문에서 로그인해 주세요.')}</p>
        <button type="button" className={styles.submit} onClick={() => { setSent(false); setPassword(''); onMode('login'); }}>{t('Log in', '로그인')}<ArrowRight size={17} aria-hidden /></button>
        <Link href="/verify-email">{t('Resend verification email', '인증 메일 다시 받기')}</Link>
      </div> : <>
        <div className={styles.modes} role="tablist" aria-label={t('Log in or enrol', '로그인 또는 입학')}>
          <button type="button" role="tab" aria-selected={!signup} onClick={() => { setError(null); onMode('login'); }}>{t('Log in', '로그인')}</button>
          <button type="button" role="tab" aria-selected={signup} onClick={() => { setError(null); onMode('signup'); }}>{t('Enrol', '입학하기')}</button>
        </div>
        {error && <p className={styles.error} role="alert">{error === CARRIED ? carried : lang === 'ko' ? error : englishAuthError(error)}</p>}
        {entering && <p className={styles.entering} role="status">{teacher ? t('This is a teacher’s account. Taking you to the teacher’s pages…', '쌤 계정이에요. 쌤 화면으로 이동하고 있어요…') : t('The gate is opening…', '교문이 열리고 있어요…')}</p>}
        <form className={styles.form} method="post" noValidate aria-busy={disabled} onSubmit={event => {
          event.preventDefault();
          const field = event.currentTarget.elements.namedItem('email');
          if (field instanceof HTMLInputElement && field.validity.typeMismatch) { setError('이메일 주소 형식이 올바르지 않습니다.'); field.focus(); return; }
          void submit();
        }}>
          {signup && <label>{t('Name at school', '학교에서 사용할 이름')}
            <input name="name" type="text" required disabled={disabled} autoComplete="name" value={name} onChange={event => setName(event.target.value)} /></label>}
          {signup && <label>{t('Nationality', '국적')}
            <select required disabled={disabled} autoComplete="off" value={country} onChange={event => setCountry(event.target.value)}><CountryOptions locale={lang} /></select>
            <small>{guessed ? t('Chosen from where you are connecting. Change it if it is not your nationality.', '접속 지역으로 골라 두었어요. 국적과 다르면 바꿔 주세요.') : t('Your flag appears beside your name on campus.', '선택한 국기가 캠퍼스에서 이름 옆에 표시돼요.')}</small></label>}
          <label>{t('Email address', '이메일 주소')}
            <input name="email" type="email" required disabled={disabled} autoComplete="email" placeholder="student@example.com" value={email} onChange={event => setEmail(event.target.value)} /></label>
          <label>{t('Password', '비밀번호')}
            <span className={styles.password}>
              <input name="password" type={showPassword ? 'text' : 'password'} required disabled={disabled} minLength={signup ? 8 : undefined}
                autoComplete={signup ? 'new-password' : 'current-password'} value={password} onChange={event => setPassword(event.target.value)} />
              <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? t('Hide password', '비밀번호 숨기기') : t('Show password', '비밀번호 표시')}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button>
            </span>
            {signup && <small>{t('At least 8 characters.', '8자 이상 입력해주세요.')}</small>}</label>
          {!signup && <Link className={styles.forgot} href="/forgot-password">{t('Forgot password?', '비밀번호 찾기')}</Link>}
          {signup && <p className={styles.terms}>{t('By enrolling you agree to our ', '입학하면 ')}<Link href="/policies/terms">{t('Terms', '이용약관')}</Link>{t(' and ', ' 및 ')}<Link href="/policies/privacy">{t('Privacy Policy', '개인정보처리방침')}</Link>{t('.', '에 동의하게 됩니다.')}</p>}
          <button className={styles.submit} type="submit" disabled={disabled}>
            {busy ? t('Please wait…', '잠시 기다려주세요…') : signup ? t('Enrol and enter', '입학하고 들어가기') : t('Enter the campus', '캠퍼스 입장하기')}<ArrowRight size={17} aria-hidden />
          </button>
        </form>
        <div className={styles.or}>{t('or', '또는')}</div>
        <GoogleAuthButton next={next} entryRole="student" signupCountry={signup ? country : undefined} onError={setError}
          label={t('Continue with Google', 'Google로 계속하기')} busyLabel={t('Connecting…', '연결 중…')} />
        {!signup && <LocalStudentEntry next={next} />}
        {/* Teachers join on their own form: the way there is a row of its own, not a line of small print. */}
        {signup && <Link href="/signup?role=teacher" className={styles.teach} data-gate-teacher-signup="">
          <GraduationCap size={20} aria-hidden />
          <span><b>{t('Sign up as a teacher', '쌤으로 가입하기')}</b><small>{t('For those who teach Korean', '한국어를 가르치는 분은 여기로')}</small></span>
          <ArrowRight size={17} aria-hidden />
        </Link>}
        {!signup && <p className={styles.teacher}>{t('Teachers can log in here too: you will be taken to the teacher’s pages.', '쌤도 여기서 로그인하면 쌤 화면으로 이동해요.')}</p>}
      </>}
    </div>
  </div></UiCopy>;
}
