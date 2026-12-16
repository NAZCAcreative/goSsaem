'use client';

import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Ban, Flag } from 'lucide-react';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import { blockStudent, blockedKey, friendThreadsKey, reportStudent } from '@/lib/campus/room-visit';
import styles from './SafetyActions.module.css';

/**
 * What a student can do about another student's writing: report it to the school, or block the writer.
 * Blocking takes the writer's lines out of the reader's room and stops both from writing to each other.
 */
export function SafetyActions({ studentId, name, noteId = null, canBlock = true, onChanged }: {
  studentId: string; name: string; /** The line being reported, when there is one. */ noteId?: string | null;
  /** Blocking is offered where the writing reached the reader: their own room and their messages. */ canBlock?: boolean;
  onChanged?: () => void | Promise<unknown>;
}) {
  const { t } = useSchoolLanguage(), queries = useQueryClient();
  const [open, setOpen] = useState<'report' | 'block' | null>(null), [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false), [said, setSaid] = useState<'reported' | 'blocked' | 'failed' | null>(null);
  async function report(event: FormEvent) {
    event.preventDefault();
    const why = reason.trim();
    if (why.length < 2 || busy) return;
    setBusy(true); setSaid(null);
    if (await reportStudent(studentId, noteId, why)) { setSaid('reported'); setOpen(null); setReason(''); } else setSaid('failed');
    setBusy(false);
  }
  async function block() {
    if (busy) return;
    setBusy(true); setSaid(null);
    if (await blockStudent(studentId, true)) {
      setSaid('blocked'); setOpen(null);
      await Promise.all([queries.invalidateQueries({ queryKey: blockedKey }), queries.invalidateQueries({ queryKey: friendThreadsKey }), queries.invalidateQueries({ queryKey: ['room-guestbook'] }), queries.invalidateQueries({ queryKey: ['room-letters'] })]);
      await onChanged?.();
    } else setSaid('failed');
    setBusy(false);
  }
  return <div className={styles.safety} data-safety="">
    <div className={styles.row}>
      <button type="button" onClick={() => { setOpen(open === 'report' ? null : 'report'); setSaid(null); }} aria-expanded={open === 'report'} data-safety-report=""><Flag size={14} aria-hidden />{t('Report', '신고')}</button>
      {canBlock && <button type="button" onClick={() => { setOpen(open === 'block' ? null : 'block'); setSaid(null); }} aria-expanded={open === 'block'} data-safety-block=""><Ban size={14} aria-hidden />{t('Block', '차단')}</button>}
    </div>
    {open === 'report' && <form className={styles.form} onSubmit={event => void report(event)}>
      <input value={reason} onChange={event => setReason(event.target.value)} maxLength={300} autoComplete="off" disabled={busy}
        placeholder={t('What is wrong? (for example: unkind words)', '어떤 점이 문제인가요? (예: 불쾌한 말)')} aria-label={t('Why you are reporting ' + name, name + '님을 신고하는 이유')} />
      <button type="submit" disabled={busy || reason.trim().length < 2}>{busy ? t('Sending…', '보내는 중…') : t('Send report', '신고 보내기')}</button>
    </form>}
    {open === 'block' && <div className={styles.form}>
      <p>{t('Block ' + name + '? What they wrote leaves your room, and neither of you can write to the other. You can undo it under My things.', name + '님을 차단할까요? 이 친구가 쓴 글이 기숙사에서 지워지고, 서로 글을 남길 수 없어요. 내 정보·기록에서 다시 풀 수 있어요.')}</p>
      <button type="button" onClick={() => void block()} disabled={busy} data-safety-block-yes="">{busy ? t('Blocking…', '차단하는 중…') : t('Block', '차단하기')}</button>
      <button type="button" className={styles.quiet} onClick={() => setOpen(null)} disabled={busy}>{t('Cancel', '취소')}</button>
    </div>}
    {said === 'reported' && <p className={styles.said} role="status">{t('Thank you. The school will look at it.', '신고가 접수됐어요. 학교에서 확인할게요.')}</p>}
    {said === 'blocked' && <p className={styles.said} role="status">{t('Blocked.', '차단했어요.')}</p>}
    {said === 'failed' && <p className={styles.said} role="alert">{t('That could not be done. Please try again later.', '처리하지 못했어요. 잠시 후 다시 시도해 주세요.')}</p>}
  </div>;
}
