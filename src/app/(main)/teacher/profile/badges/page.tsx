'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CredentialSection } from '@/components/features/teacher/CredentialSection';
import { IdentitySection } from '@/components/features/teacher/IdentitySection';
import { PageLoading } from '@/components/shared/PageLoading';
import { useUiLanguage } from '@/lib/i18n/language';
import { getTeacherApplicationForm, type TeacherApplicationForm } from '@/lib/queries/teacherApplications';
import { useAuthStore } from '@/stores/auth-store';

/** Where an approved teacher asks for a badge later, or sends a better file after one was refused. */
export default function TeacherBadgesPage() {
  const { t } = useUiLanguage();
  const user = useAuthStore(state => state.user);
  const [form, setForm] = useState<TeacherApplicationForm | null>(null);
  const [failed, setFailed] = useState(false), [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    setFailed(false);
    getTeacherApplicationForm().then(data => { if (!cancelled) setForm(data); }).catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [user?.id, retry]);
  if (!form && !failed) return <PageLoading />;
  return <main className="mx-auto w-full max-w-3xl space-y-6 px-container-margin pb-32 pt-stack-lg text-on-surface">
    <Link href="/teacher/profile" className="inline-flex min-h-11 items-center text-sm text-primary">← {t('My profile', '내 프로필')}</Link>
    <div>
      <h1 className="font-headline-lg text-headline-lg">{t('Verified badges', '인증 배지')}</h1>
      <p className="mt-2 break-keep text-sm leading-relaxed text-on-surface-variant">{t('Send evidence of a credential and, once the team has checked it, a badge appears beside your name in search and on your profile.',
        '자격을 증명하는 파일을 올리면 운영자 확인 후 검색 결과와 프로필의 이름 옆에 배지가 표시돼요.')}</p>
    </div>
    {failed && <div><p role="alert" className="text-sm text-error">{t('Your badges could not be loaded.', '인증 정보를 불러오지 못했습니다.')}</p>
      <button type="button" className="min-h-11 text-sm font-semibold text-primary" onClick={() => setRetry(value => value + 1)}><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">refresh</span>{t('Try again', '다시 불러오기')}</button></div>}
    {form && user && <div className="mb-4"><IdentitySection teacher={user.id} /></div>}
    {form && user && <CredentialSection teacher={user.id} credentials={form.credentials} onChange={setForm} />}
  </main>;
}
