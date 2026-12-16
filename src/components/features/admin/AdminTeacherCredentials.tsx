'use client';

import { useState } from 'react';
import { CREDENTIALS, credentialFileUrl, reviewTeacherCredential, type CredentialKind } from '@/lib/queries/teacherApplications';

export type AdminCredential = { id: string; kind: CredentialKind; detail: string; status: 'pending' | 'approved' | 'rejected'; feedback: string; filePath: string; createdAt: string };
const STATUS = { pending: '확인 대기', approved: '배지 승인', rejected: '반려' };
const button = 'min-h-11 rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50';

/**
 * The evidence a teacher sent for each badge. The administrator opens the file and grants or refuses the badge;
 * this is decided apart from approving the teacher. A refusal needs a reason, which the teacher reads.
 */
export function AdminTeacherCredentials({ credentials, onSaved }: { credentials: AdminCredential[]; onSaved: () => void }) {
  const [busy, setBusy] = useState(''), [problem, setProblem] = useState('');
  const [refusing, setRefusing] = useState(''), [reason, setReason] = useState('');
  async function decide(id: string, status: 'approved' | 'rejected', feedback = '') {
    if (busy) return;
    setBusy(id); setProblem('');
    try { await reviewTeacherCredential(id, status, feedback); setRefusing(''); setReason(''); onSaved(); }
    catch (error) { setProblem(error instanceof Error ? error.message : '처리하지 못했습니다.'); }
    finally { setBusy(''); }
  }
  async function open(path: string) {
    const tab = window.open('', '_blank');
    try { const url = await credentialFileUrl(path); if (tab) tab.location.href = url; else window.location.href = url; }
    catch (error) { tab?.close(); setProblem(error instanceof Error ? error.message : '파일을 열지 못했습니다.'); }
  }
  if (!credentials.length) return <p className="text-sm text-slate-500">올린 증빙이 없습니다. 인증 배지 없이도 쌤 승인은 가능합니다.</p>;
  return <div className="space-y-3">
    {problem && <p role="alert" className="text-sm text-red-600">{problem}</p>}
    <ul className="space-y-3">{credentials.map(item => <li key={item.id} className="rounded-xl border bg-white p-4">
      <div className="flex flex-wrap items-center gap-2">
        <strong>{CREDENTIALS[item.kind]?.ko ?? item.kind}</strong>
        {item.detail && <span translate="no" className="text-sm text-slate-600">{item.detail}</span>}
        <span className={'rounded-full px-2.5 py-1 text-xs font-semibold ' + (item.status === 'approved' ? 'bg-emerald-100 text-emerald-800' : item.status === 'rejected' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800')}>{STATUS[item.status]}</span>
      </div>
      {item.status === 'rejected' && item.feedback && <p translate="no" className="mt-2 whitespace-pre-wrap text-sm text-slate-600">반려 사유: {item.feedback}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={button} onClick={() => void open(item.filePath)}>증빙 파일 열기</button>
        {item.status !== 'approved' && <button type="button" disabled={!!busy} className={button + ' border-primary bg-primary text-white hover:bg-primary'} onClick={() => void decide(item.id, 'approved')}>{busy === item.id ? '처리 중...' : '배지 승인'}</button>}
        {item.status !== 'rejected' && <button type="button" disabled={!!busy} className={button} onClick={() => { setRefusing(refusing === item.id ? '' : item.id); setReason(''); }}>{item.status === 'approved' ? '승인 취소(반려)' : '반려'}</button>}
      </div>
      {refusing === item.id && <form className="mt-3 space-y-2" onSubmit={event => { event.preventDefault(); if (reason.trim().length >= 3) void decide(item.id, 'rejected', reason.trim()); }}>
        <label className="block text-sm font-medium">쌤에게 보이는 반려 사유
          <textarea required minLength={3} maxLength={500} rows={2} value={reason} onChange={event => setReason(event.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary" placeholder="예: 급수와 이름이 보이도록 다시 올려주세요." /></label>
        <button type="submit" disabled={!!busy || reason.trim().length < 3} className={button}>반려 저장</button>
      </form>}
    </li>)}</ul>
  </div>;
}
