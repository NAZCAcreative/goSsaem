'use client';

import { useEffect, useState } from 'react';
import { LESSON_CATEGORIES } from '@/lib/lessonOptions';
import { IDENTITY_DOCUMENTS, credentialFileUrl, getAdminTeacherChecks, reviewTeacherIdentity, setTeacherCategories, type AdminTeacherChecks as Checks } from '@/lib/queries/teacherApplications';
import { useLessonConfigStore } from '@/stores/lesson-config-store';
import { useLessonConfigLoaded } from '@/lib/lessonConfigSync';

const STATUS = { pending: '확인 대기', approved: '확인 완료', rejected: '반려' };
const button = 'min-h-11 rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50';

/**
 * Two checks an administrator makes about a teacher, apart from approving them: the identity document they sent,
 * and the subjects they may open lessons in. With no subject ticked the teacher may open any.
 */
export function AdminTeacherChecks({ teacherId }: { teacherId: string }) {
  const [checks, setChecks] = useState<Checks | null>(null), [problem, setProblem] = useState(''), [busy, setBusy] = useState(false);
  const [refusing, setRefusing] = useState(false), [reason, setReason] = useState(''), [picked, setPicked] = useState<string[]>([]), [saved, setSaved] = useState(false);
  useLessonConfigLoaded();
  const configured = useLessonConfigStore(state => state.categories).filter(one => one.isActive).map(one => one.label);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let live = true;
    getAdminTeacherChecks(teacherId).then(found => { if (live) { setChecks(found); setPicked(found.categories ?? []); } })
      .catch(error => { if (live) setProblem(error instanceof Error ? error.message : '불러오지 못했습니다.'); });
    return () => { live = false; };
  }, [teacherId, revision]);
  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true); setProblem(''); setSaved(false);
    try { await work(); setRefusing(false); setReason(''); setRevision(now => now + 1); }
    catch (error) { setProblem(error instanceof Error ? error.message : '처리하지 못했습니다.'); }
    finally { setBusy(false); }
  }
  async function open(path: string) {
    const tab = window.open('', '_blank');
    try { const url = await credentialFileUrl(path); if (tab) tab.location.href = url; else window.location.href = url; }
    catch (error) { tab?.close(); setProblem(error instanceof Error ? error.message : '파일을 열지 못했습니다.'); }
  }
  if (!checks) return problem ? <p role="alert" className="text-sm text-red-600">{problem}</p> : <p role="status" className="text-sm text-slate-500">확인 항목을 불러오는 중...</p>;
  const identity = checks.identity;
  // Subjects the school offers now, and any the teacher was given that are no longer in that list.
  const subjects = Array.from(new Set([...(configured.length ? configured : LESSON_CATEGORIES), ...(checks.categories ?? [])]));
  return <div className="space-y-4" data-admin-teacher-checks="">
    {problem && <p role="alert" className="text-sm text-red-600">{problem}</p>}
    <div className="rounded-xl border bg-white p-4">
      <div className="flex flex-wrap items-center gap-2">
        <strong>신분증</strong>
        {identity ? <>
          <span className="text-sm text-slate-600">{IDENTITY_DOCUMENTS[identity.docType]?.ko ?? identity.docType}</span>
          <span className={'rounded-full px-2.5 py-1 text-xs font-semibold ' + (identity.status === 'approved' ? 'bg-emerald-100 text-emerald-800' : identity.status === 'rejected' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800')}>{STATUS[identity.status]}</span>
        </> : <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">미제출</span>}
      </div>
      {!identity && <p className="mt-2 text-sm text-slate-500">쌤이 아직 신분증을 올리지 않았습니다.</p>}
      {identity?.status === 'rejected' && identity.feedback && <p translate="no" className="mt-2 whitespace-pre-wrap text-sm text-slate-600">반려 사유: {identity.feedback}</p>}
      {identity && <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={button} onClick={() => void open(identity.filePath)}>신분증 파일 열기</button>
        {identity.status !== 'approved' && <button type="button" disabled={busy} className={button + ' border-primary bg-primary text-white hover:bg-primary'} onClick={() => void run(() => reviewTeacherIdentity(teacherId, 'approved', ''))}>확인 완료</button>}
        {identity.status !== 'rejected' && <button type="button" disabled={busy} className={button} onClick={() => { setRefusing(!refusing); setReason(''); }}>반려</button>}
      </div>}
      {identity && refusing && <form className="mt-3 space-y-2" onSubmit={event => { event.preventDefault(); if (reason.trim().length >= 3) void run(() => reviewTeacherIdentity(teacherId, 'rejected', reason.trim())); }}>
        <label className="block text-sm font-medium">쌤에게 보이는 반려 사유
          <textarea required minLength={3} maxLength={500} rows={2} value={reason} onChange={event => setReason(event.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary" placeholder="예: 이름과 사진이 모두 보이도록 다시 올려주세요." /></label>
        <button type="submit" disabled={busy || reason.trim().length < 3} className={button}>반려 저장</button>
      </form>}
    </div>
    <div className="rounded-xl border bg-white p-4">
      <strong>수업을 열 수 있는 분야</strong>
      <p className="mt-1 text-xs text-slate-500">경력 증빙을 보고 체크하세요. 하나도 체크하지 않으면 모든 분야를 열 수 있습니다. 이미 열린 수업은 그대로 유지됩니다.</p>
      <div className="mt-3 flex flex-wrap gap-2">{subjects.map(subject => <label key={subject} className={'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm font-semibold ' + (picked.includes(subject) ? 'border-primary bg-primary/10 text-primary' : 'border-slate-200 text-slate-700')}>
        <input type="checkbox" className="accent-primary" checked={picked.includes(subject)} disabled={busy} onChange={() => { setSaved(false); setPicked(now => now.includes(subject) ? now.filter(one => one !== subject) : [...now, subject]); }} />{subject}</label>)}</div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" disabled={busy} className={button} onClick={() => void run(async () => { await setTeacherCategories(teacherId, picked); setSaved(true); })}>분야 저장</button>
        <span className="text-sm text-slate-500">{picked.length ? '선택한 분야만 개설 가능' : '모든 분야 개설 가능'}</span>
        {saved && <span role="status" className="text-sm font-semibold text-emerald-700">저장했습니다.</span>}
      </div>
    </div>
  </div>;
}
