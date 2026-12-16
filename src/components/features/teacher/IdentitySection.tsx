'use client';

import { useEffect, useState } from 'react';
import { FileText, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { useUiLanguage } from '@/lib/i18n/language';
import { EVIDENCE_ACCEPT, IDENTITY_DOCUMENTS, credentialFileUrl, getMyTeacherIdentity, removeTeacherIdentity, submitTeacherIdentity,
  type IdentityDocumentType, type TeacherIdentity } from '@/lib/queries/teacherApplications';

const TYPES = Object.keys(IDENTITY_DOCUMENTS) as IdentityDocumentType[];
const field = 'min-h-12 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-4 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary';

/**
 * The teacher's identity document: a passport or another ID, sent as one file. It is never shown to students or other teachers;
 * the teacher and the administrators alone can open it. Sent the moment a file is chosen, and replaceable at any time.
 */
export function IdentitySection({ teacher }: { teacher: string }) {
  const { t } = useUiLanguage();
  const [held, setHeld] = useState<TeacherIdentity | null>(null), [ready, setReady] = useState(false);
  const [type, setType] = useState<IdentityDocumentType>('passport'), [busy, setBusy] = useState(false), [problem, setProblem] = useState('');
  useEffect(() => {
    let live = true;
    getMyTeacherIdentity().then(found => { if (live) { setHeld(found); if (found) setType(found.docType); setReady(true); } })
      .catch(error => { if (live) { setProblem(error instanceof Error ? error.message : ''); setReady(true); } });
    return () => { live = false; };
  }, [teacher]);
  async function run(work: () => Promise<TeacherIdentity | null>) {
    if (busy) return;
    setBusy(true); setProblem('');
    try { setHeld(await work()); }
    catch (error) { setProblem(error instanceof Error ? error.message : t('Something went wrong. Try again.', '처리하지 못했습니다. 다시 시도해주세요.')); }
    finally { setBusy(false); }
  }
  async function open(path: string) {
    const tab = window.open('', '_blank');
    try { const url = await credentialFileUrl(path); if (tab) tab.location.href = url; else window.location.href = url; }
    catch (error) { tab?.close(); setProblem(error instanceof Error ? error.message : t('The file could not be opened.', '파일을 열지 못했습니다.')); }
  }
  const status = held && { pending: t('Being checked', '확인 중'), approved: t('Checked', '확인 완료'), rejected: t('Please send it again', '다시 올려주세요') }[held.status];
  return <section className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-4 sm:p-5" data-teacher-identity="">
    <div className="flex flex-wrap items-center gap-2">
      <ShieldCheck size={18} className="text-primary" aria-hidden />
      <h3 className="font-bold text-on-surface">{t('Identity document', '신분증 확인')}</h3>
      {status && <span className={'rounded-full px-2.5 py-1 text-xs font-semibold ' + (held!.status === 'approved' ? 'bg-emerald-100 text-emerald-800' : held!.status === 'rejected' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800')}>{status}</span>}
    </div>
    <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">{t('Send a passport or another ID with your name and photo. Only you and the school’s administrators can open it; it is never shown to students.',
      '이름과 사진이 보이는 여권 또는 신분증을 올려주세요. 본인과 학교 관리자만 열 수 있고, 학생에게는 절대 보이지 않습니다.')}</p>
    {held?.status === 'rejected' && held.feedback && <p translate="no" className="mt-2 whitespace-pre-wrap rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{held.feedback}</p>}
    <label className="mt-3 block text-sm font-semibold text-on-surface">{t('Kind of document', '신분증 종류')}
      <select className={field + ' mt-1'} value={type} disabled={busy} onChange={event => setType(event.target.value as IdentityDocumentType)}>
        {TYPES.map(one => <option key={one} value={one}>{t(IDENTITY_DOCUMENTS[one].en, IDENTITY_DOCUMENTS[one].ko)}</option>)}
      </select>
    </label>
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <label className={'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-primary px-4 text-sm font-semibold text-primary ' + (!ready || busy ? 'pointer-events-none opacity-50' : '')}>
        <Upload size={16} aria-hidden />{busy ? t('Sending…', '올리는 중…') : held ? t('Send another file', '파일 다시 올리기') : t('Send my ID', '신분증 올리기')}
        <input type="file" accept={EVIDENCE_ACCEPT} className="sr-only" disabled={!ready || busy} onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void run(() => submitTeacherIdentity(teacher, type, file, held?.filePath));
        }} />
      </label>
      {held && <button type="button" onClick={() => void open(held.filePath)} className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-primary hover:bg-primary/5">
        <FileText size={16} aria-hidden />{t('View my file', '올린 파일 보기')}</button>}
      {held && <button type="button" disabled={busy} onClick={() => void run(async () => { await removeTeacherIdentity(held); return null; })}
        className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm text-on-surface-variant hover:bg-surface-container-low disabled:opacity-50">
        <Trash2 size={16} aria-hidden />{t('Remove', '삭제')}</button>}
    </div>
    <p className="mt-2 text-xs text-on-surface-variant">{t('PDF, JPG, PNG or WebP up to 10MB.', 'PDF·JPG·PNG·WebP, 10MB 이하.')}</p>
    {problem && <p role="alert" className="mt-2 text-sm text-error">{problem}</p>}
  </section>;
}
