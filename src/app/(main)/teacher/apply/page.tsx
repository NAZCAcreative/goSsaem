'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { useEffect, useState } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import { getMyTeacherApplication, getTeacherApplicationForm, type TeacherApplicationData, type TeacherApplicationForm } from '@/lib/queries/teacherApplications';
import { ApplicationWizard } from '@/components/features/teacher/ApplicationWizard';
import { PageLoading } from '@/components/shared/PageLoading';
import { enterTeacherDashboard } from '@/lib/auth-redirect';

const labels: Record<string, string> = { not_applied: '쌤 신청을 준비해주세요', review_pending: '쌤 신청을 검토하고 있습니다', needs_changes: '신청 내용을 보완해주세요', review_rejected: '심사 결과를 확인해주세요', approved: '쌤 승인이 완료되었습니다' };

export default function TeacherApplyPage() {
  const user = useAuthStore(s => s.user);
  const [application, setApplication] = useState<TeacherApplicationData | null>(null);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<TeacherApplicationForm | null>(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    setLoading(true); setError(''); setApplication(null); setForm(null);
    getTeacherApplicationForm().then(data => { if (!cancelled) { setApplication(data); setForm(data); } })
      .catch(() => { if (!cancelled) setError('신청 상태를 불러오지 못했습니다. 다시 확인해주세요.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [user?.id, revision]);
  useEffect(() => {
    if (application?.status !== 'review_pending') return;
    let cancelled = false;
    let checking = false;
    const check = async () => {
      if (cancelled || checking || document.visibilityState === 'hidden') return;
      checking = true;
      try {
        const latest = await getMyTeacherApplication();
        if (!cancelled) { setApplication(latest); setError(''); }
      } catch {
        if (!cancelled) setError('승인 상태를 확인하지 못했습니다. 연결이 복구되면 자동으로 다시 확인합니다.');
      } finally { checking = false; }
    };
    const interval = window.setInterval(() => void check(), 5000);
    const resume = () => void check();
    window.addEventListener('focus', resume);
    document.addEventListener('visibilitychange', resume);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener('focus', resume);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [application?.status, user?.id, revision]);
  useEffect(() => {
    if (application?.status === 'approved') {
      // A document navigation discards any prefetched pre-approval redirect.
      enterTeacherDashboard();
    }
  }, [application?.status]);
  if (loading) return <PageLoading />;
  const status = application?.status;
  const canSubmit = status === 'not_applied' || status === 'needs_changes' || status === 'review_rejected';
  const description = status === 'review_pending'
    ? '신청이 정상적으로 접수되었습니다. 운영자가 소개를 검토하고 있습니다. 승인되면 자동으로 대시보드로 이동합니다.'
    : status === 'approved'
      ? '대시보드로 이동하고 있습니다. 잠시만 기다려주세요.'
      : '5단계로 3분이면 끝나요. 대부분 눌러서 고르면 되고, 단계마다 저장됩니다. 운영자 승인 후 대시보드를 이용할 수 있습니다.';
  return <UiCopy><main className="mx-auto w-full max-w-3xl px-container-margin pb-28 pt-10 sm:pt-16">
    <section aria-labelledby="application-title" className="space-y-6">
      <div className="max-w-2xl"><p className="text-sm font-semibold text-primary">쌤 시작하기</p><h1 id="application-title" className="mt-3 break-keep text-2xl font-bold leading-snug sm:text-3xl">{labels[status || ''] || '신청 상태 확인'}</h1><p className="mt-4 break-keep text-sm leading-7 text-on-surface-variant sm:text-base">{description}</p></div>
      {error && <p role="alert" className="text-sm text-error">{error}</p>}
      {!application && !error && <p>신청 준비 정보를 확인하고 있습니다. 아래 새로고침 버튼으로 다시 확인해주세요.</p>}
      {canSubmit && form && <ApplicationWizard key={form.updated_at} initial={form} onSubmitted={setApplication} />}
      {!canSubmit && application?.feedback && <div className="rounded-lg bg-surface-container-low p-4"><h2 className="font-semibold">운영자 안내</h2><p className="mt-2 whitespace-pre-wrap break-words text-sm">{application.feedback}</p></div>}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        {status === 'approved' && <a href="/teacher/home" className="inline-flex min-h-12 items-center justify-center rounded-lg bg-primary px-5 font-semibold text-on-primary"><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">dashboard</span>대시보드로 이동 →</a>}
        {!canSubmit && <button onClick={() => setRevision(value => value + 1)} className="min-h-12 rounded-lg border border-outline-variant/40 px-5 text-sm"><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">refresh</span>신청 상태 새로고침</button>}
      </div>
    </section>
  </main></UiCopy>;
}
