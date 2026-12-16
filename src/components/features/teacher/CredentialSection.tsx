'use client';

import { useState } from 'react';
import { BadgeCheck, FileText, Trash2, Upload } from 'lucide-react';
import { useUiLanguage } from '@/lib/i18n/language';
import { CREDENTIALS, EVIDENCE_ACCEPT, credentialFileUrl, credentialKinds, removeTeacherCredential, submitTeacherCredential,
  type CredentialKind, type TeacherApplicationForm, type TeacherCredential } from '@/lib/queries/teacherApplications';

const GRADES = ['1급', '2급', '3급'];
const field = 'min-h-12 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-4 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary';

/**
 * The three badges, each earned by sending one piece of evidence. Used in the application and, later, on the teacher's own page.
 * A file is sent the moment it is chosen. Only the teacher and the administrators can open it; students see the badge alone.
 */
export function CredentialSection({ teacher, credentials, onChange }: { teacher: string; credentials: TeacherCredential[]; onChange: (form: TeacherApplicationForm) => void }) {
  const { t } = useUiLanguage();
  const [details, setDetails] = useState<Partial<Record<CredentialKind, string>>>({});
  const [busy, setBusy] = useState<CredentialKind>(), [problem, setProblem] = useState<{ kind: CredentialKind; text: string }>();
  async function run(kind: CredentialKind, work: () => Promise<TeacherApplicationForm>) {
    if (busy) return;
    setBusy(kind); setProblem(undefined);
    try { onChange(await work()); }
    catch (error) { setProblem({ kind, text: error instanceof Error ? error.message : t('Something went wrong. Try again.', '처리하지 못했습니다. 다시 시도해주세요.') }); }
    finally { setBusy(undefined); }
  }
  async function open(path: string) {
    // The tab is opened at once, inside the press, so the browser does not block it while the link is made.
    const tab = window.open('', '_blank');
    try { const url = await credentialFileUrl(path); if (tab) tab.location.href = url; else window.location.href = url; }
    catch { tab?.close(); setProblem(undefined); }
  }
  return <ul className="grid gap-4">
    {credentialKinds.map(kind => {
      const info = CREDENTIALS[kind], held = credentials.find(item => item.kind === kind);
      const detail = details[kind] ?? held?.detail ?? '';
      const licence = kind === 'korean_teacher_license';
      // The licence needs its grade before a file can be sent: the badge shows it.
      const ready = !licence || GRADES.includes(detail);
      const state = !held ? null : held.status === 'approved' ? { text: t('Badge approved', '배지 승인됨'), tone: 'bg-primary-container text-on-primary-container' }
        : held.status === 'rejected' ? { text: t('Needs another file', '다시 올려주세요'), tone: 'bg-error-container text-on-error-container' }
        : { text: t('Being checked', '확인 중'), tone: 'bg-surface-container-high text-on-surface-variant' };
      return <li key={kind} className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <BadgeCheck size={20} className="text-primary" aria-hidden />
          <h3 className="font-semibold">{t(info.en, info.ko)}</h3>
          {state && <span className={'rounded-full px-2.5 py-1 text-xs font-semibold ' + state.tone}>{state.text}</span>}
        </div>
        {held?.status === 'rejected' && held.feedback && <p className="mt-2 rounded-lg bg-surface-container-low p-3 text-sm" translate="no">{held.feedback}</p>}
        <div className="mt-3">
          {licence ? <div role="radiogroup" aria-label={t('Licence grade', '자격증 급수')} className="flex flex-wrap gap-2">
            {GRADES.map(grade => <button key={grade} type="button" role="radio" aria-checked={detail === grade} onClick={() => setDetails(now => ({ ...now, [kind]: grade }))}
              className={'min-h-11 rounded-lg px-4 text-sm font-semibold ' + (detail === grade ? 'bg-primary text-on-primary' : 'bg-surface-container-high text-on-surface-variant')}>{t('Grade ' + grade[0], grade)}</button>)}
          </div> : <input className={field} maxLength={80} value={detail} onChange={event => setDetails(now => ({ ...now, [kind]: event.target.value }))}
            aria-label={t(info.en + ' details', info.ko + ' 설명')} placeholder={t(info.hint.en, info.hint.ko)} />}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className={'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-primary px-4 text-sm font-semibold text-primary ' + (!ready || busy ? 'pointer-events-none opacity-50' : '')}>
            <Upload size={16} aria-hidden />{busy === kind ? t('Sending…', '올리는 중…') : held ? t('Send another file', '파일 다시 올리기') : t('Send evidence', '증빙 파일 올리기')}
            <input type="file" accept={EVIDENCE_ACCEPT} className="sr-only" disabled={!ready || !!busy} onChange={event => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void run(kind, () => submitTeacherCredential(teacher, kind, detail.trim(), file, held?.filePath));
            }} />
          </label>
          {held && <button type="button" onClick={() => void open(held.filePath)} className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-primary hover:bg-primary/5">
            <FileText size={16} aria-hidden />{t('View my file', '올린 파일 보기')}</button>}
          {held && <button type="button" disabled={!!busy} onClick={() => void run(kind, () => removeTeacherCredential(held))}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm text-on-surface-variant hover:bg-surface-container-low disabled:opacity-50">
            <Trash2 size={16} aria-hidden />{t('Remove', '삭제')}</button>}
        </div>
        {!ready && <p className="mt-2 text-xs text-on-surface-variant">{t('Choose the grade first.', '급수를 먼저 선택해주세요.')}</p>}
        {problem?.kind === kind && <p role="alert" className="mt-2 text-sm text-error">{problem.text}</p>}
      </li>;
    })}
    <li className="text-xs leading-relaxed text-on-surface-variant">{t('PDF, JPG, PNG or WebP up to 10MB. Only you and the GoSsaem team can open the file; students see the badge only.',
      'PDF·JPG·PNG·WebP, 최대 10MB. 파일은 본인과 운영자만 열 수 있고, 학생에게는 배지만 보여요.')}</li>
  </ul>;
}
