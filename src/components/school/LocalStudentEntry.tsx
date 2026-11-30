'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { useEffect, useId, useRef, useState } from 'react';
import { loginAuthNext } from '@/lib/auth-redirect';
import { localStudentTestAccount } from '@/lib/local-student-test';
import { createClient } from '@/lib/supabase/client';
import { useAuthStore, withAuthTimeout } from '@/stores/auth-store';
import { useSchoolLanguage } from './SchoolUI';
import styles from './LocalStudentEntry.module.css';

type TestAccount = NonNullable<ReturnType<typeof localStudentTestAccount>>;

export function LocalStudentEntry({ next = '/student/dashboard' }: { next?: string }) {
  const [account, setAccount] = useState<TestAccount | null>(null);
  useEffect(() => { setAccount(localStudentTestAccount(window.location)); }, []);
  return account ? <GuestEntry account={account} next={next} /> : null;
}

function GuestEntry({ account, next }: { account: TestAccount; next: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<'session' | 'login' | null>(null);
  const pending = useRef(false);
  const descriptionId = useId();
  const { t } = useSchoolLanguage();
  const guest = useAuthStore(state => state.isHydrated && !state.user);
  const authBusy = useAuthStore(state => state.isLoading);

  if (!guest) return null;

  async function enter() {
    if (pending.current || useAuthStore.getState().isLoading) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      // A session can exist before the profile has loaded or after a sign-in in another tab.
      const { data, error: sessionError } = await withAuthTimeout(createClient().auth.getSession());
      if (sessionError) throw sessionError;
      const auth = useAuthStore.getState();
      if (!auth.isHydrated || auth.user || auth.isLoading) return;
      if (data.session && data.session.user.email !== account.email) {
        setError('session');
        return;
      }
      // Re-authenticate the sample account because restarting the local server clears its sessions.
      const profile = await auth.login(account.email, account.password);
      window.location.replace(loginAuthNext(next, profile.role, 'student'));
    } catch {
      setError('login');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <UiCopy><div className={styles.entry}>
    <button type="button" className={styles.button} disabled={busy || authBusy} aria-busy={busy}
      aria-describedby={descriptionId} onClick={() => void enter()}>
      {busy ? t('Opening your school…', '학교에 입장하는 중…') : t('Try as a test student', '로컬 테스트 학생으로 입장')}
    </button>
    <small id={descriptionId}>{t('Explore sample classes with a local student account.', '샘플 학생 계정으로 예시 수업을 둘러보세요.')}</small>
    {error && <span role="alert">{error === 'session'
      ? t('You are already signed in. Sign out first to use the test account.', '이미 로그인되어 있어요. 테스트 계정을 사용하려면 먼저 로그아웃하세요.')
      : t('Could not open the local test account. Try again.', '로컬 테스트 계정에 입장하지 못했어요. 다시 시도해주세요.')}</span>}
  </div></UiCopy>;
}
