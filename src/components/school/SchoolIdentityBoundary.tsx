'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { useEffect, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/stores/auth-store';
import { SchoolLoadingState, useSchoolLanguage } from './SchoolUI';

/** Server data is scoped to its verified owner, even if the session changes in another tab. */
export function SchoolIdentityBoundary({ owner, children }: { owner: string; children: ReactNode }) {
  const router = useRouter();
  const { lang, t } = useSchoolLanguage();
  const ready = useAuthStore(s => s.isHydrated);
  const error = useAuthStore(s => s.authError);
  const matches = useAuthStore(s => s.user?.role === 'student' && s.user.id === owner);
  useEffect(() => {
    if (ready && !error && !matches) router.refresh();
  }, [ready, error, matches, owner, router]);
  if (ready && !error && matches) return children;
  if (error) return <UiCopy><div lang={lang} role="alert" className="school-state">
    {t('Your session could not be verified.', '로그인 상태를 확인할 수 없어요.')} {' '}
    <button type="button" onClick={() => window.location.reload()}>{t('Try again', '다시 확인')}</button>
  </div></UiCopy>;
  return <UiCopy><SchoolLoadingState>{t('Checking your session…', '로그인 상태 확인 중…')}</SchoolLoadingState></UiCopy>;
}
