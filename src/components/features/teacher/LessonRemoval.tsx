'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useUiLanguage } from '@/lib/i18n/language';
import { cancelTeacherSession, previewLessonRemoval, previewSessionCancel, removeTeacherLesson,
  type LessonRemovePreview, type SessionCancelPreview } from '@/lib/queries/teacherLessons';

const icon = (name: string, className = 'mr-1.5 text-[20px]') => <span translate="no" aria-hidden="true" className={'material-symbols-outlined ' + className}>{name}</span>;

/** A modal for one decision that cannot be undone: what will happen is read first, then confirmed. Escape and "close" leave everything as it was. */
function Sheet({ title, tone, glyph, busy, onClose, children }: { title: string; tone: 'error' | 'primary'; glyph: string; busy: boolean; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null, overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    element.showModal();
    return () => { element.close(); document.body.style.overflow = overflow; if (previous?.isConnected) previous.focus(); };
  }, []);
  return <dialog ref={dialog} aria-labelledby="removal-title" onCancel={event => { event.preventDefault(); if (!busy) onClose(); }} data-removal-dialog=""
    className="m-auto w-[calc(100%_-_2rem)] max-w-lg rounded-2xl border-0 bg-surface p-0 text-on-surface shadow-2xl backdrop:bg-black/50 backdrop:backdrop-blur-sm">
    <div className="max-h-[85dvh] overflow-y-auto p-6">
      <div className="flex items-start gap-3">
        <span className={'flex h-11 w-11 shrink-0 items-center justify-center rounded-full ' + (tone === 'error' ? 'bg-error-container text-error' : 'bg-primary-fixed text-primary')}>{icon(glyph, 'text-[22px]')}</span>
        <h2 id="removal-title" className="min-w-0 flex-1 break-keep pt-1.5 text-xl font-bold">{title}</h2>
      </div>
      {children}
    </div>
  </dialog>;
}
const line = 'flex items-start gap-2 text-sm leading-6';
const quiet = 'inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-outline-variant px-4 text-[15px] font-semibold disabled:opacity-50';
const danger = 'inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-error px-4 text-[15px] font-bold text-on-error disabled:opacity-50';

/** Runs one step for each id, one after another, and says how many worked and the first failure. */
async function each<T>(ids: string[], step: (id: string) => Promise<T>) {
  const done: T[] = []; let failed = 0, first = '';
  for (const id of ids) {
    try { done.push(await step(id)); } catch (cause) { failed += 1; if (!first) first = cause instanceof Error ? cause.message : String(cause); }
  }
  return { done, failed, first };
}

/** Cancelling sessions, one or several chosen together: who is affected and what happens to their money, then the reason they will be sent. */
export function CancelSessionDialog({ sessionIds, onClose, onDone }: { sessionIds: string[]; onClose: () => void; onDone: (message: string) => void }) {
  const { lang, t } = useUiLanguage();
  const [previews, setPreviews] = useState<(SessionCancelPreview & { id: string })[] | null>(null), [reason, setReason] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const key = sessionIds.join(',');
  useEffect(() => {
    let live = true;
    Promise.all(key.split(',').map(async id => ({ id, ...(await previewSessionCancel(id)) })))
      .then(value => { if (live) setPreviews(value); }, cause => { if (live) setError(cause instanceof Error ? cause.message : String(cause)); });
    return () => { live = false; };
  }, [key]);
  const open = (previews ?? []).filter(one => one.open), closed = (previews?.length ?? 0) - open.length;
  const booked = open.reduce((sum, one) => sum + one.booked, 0), paid = open.reduce((sum, one) => sum + one.paid, 0), soon = open.some(one => one.booked > 0 && one.hoursBefore < 24);
  const recent = open[0]?.recent ?? 0, many = sessionIds.length > 1, one = !many ? previews?.[0] : undefined;
  const text = reason.trim(), ready = open.length > 0 && (booked === 0 || text.length >= 10);
  async function submit() {
    if (!ready || busy) return;
    setBusy(true); setError('');
    const result = await each(open.map(item => item.id), id => cancelTeacherSession(id, text));
    const students = result.done.reduce((sum, item) => sum + item.students, 0), refunds = result.done.reduce((sum, item) => sum + item.refunds, 0);
    if (!result.done.length) { setError(result.first); setBusy(false); return; }
    onDone((many ? t(`${result.done.length} session(s) cancelled.`, `일정 ${result.done.length}개를 취소했습니다.`) : t('The session was cancelled.', '일정을 취소했습니다.'))
      + (students ? ' ' + t(`${students} student(s) were told.`, `학생 ${students}명에게 알렸습니다.`) : '')
      + (refunds ? ' ' + t(`${refunds} refund(s) were passed to the operators.`, `환불 ${refunds}건은 운영팀에 넘겼습니다.`) : '')
      + (result.failed ? ' ' + t(`${result.failed} could not be cancelled: `, `${result.failed}개는 취소하지 못했습니다: `) + result.first : ''));
  }
  const when = one?.startsAt ? new Date(one.startsAt).toLocaleString(lang === 'ko' ? 'ko-KR' : 'en-US', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }) + ' KST' : '';
  const reasons: [string, string][] = [
    [t('I am unwell and cannot teach that day.', '몸이 좋지 않아 그날 수업을 진행하기 어렵습니다.'), t('Unwell', '건강 문제')],
    [t('Something urgent came up at that time.', '그 시간에 피할 수 없는 급한 일정이 생겼습니다.'), t('Urgent matter', '급한 일정')],
    [t('My internet or equipment is not working.', '인터넷이나 장비에 문제가 생겨 수업을 열 수 없습니다.'), t('Equipment', '장비·인터넷')],
  ];
  return <Sheet title={many ? t(`Cancel ${sessionIds.length} sessions?`, `일정 ${sessionIds.length}개를 취소할까요?`) : t('Cancel this session?', '이 일정을 취소할까요?')} tone="error" glyph="event_busy" busy={busy} onClose={onClose}>
    {!previews && !error && <p role="status" className="mt-4 text-sm text-on-surface-variant">{t('Checking bookings…', '예약 현황을 확인하는 중…')}</p>}
    {previews && <>
      {one && <p className="mt-4 rounded-xl bg-surface-container p-3 text-sm"><b translate="no" className="block break-words text-[15px]">{one.title}</b><span className="text-on-surface-variant">{when}</span></p>}
      {open.length === 0 ? <p role="alert" className="mt-4 text-sm text-error">{many ? t('None of these can be cancelled: they have started, ended, or been cancelled.', '취소할 수 있는 일정이 없습니다. 이미 시작했거나 끝났거나 취소된 일정입니다.') : t('This session has already started, ended, or been cancelled.', '이미 시작했거나 끝났거나 취소된 일정입니다.')}</p>
      : <>
        <ul className="mt-4 space-y-2">
          {closed > 0 && <li className={line + ' text-on-surface-variant'}>{icon('info', 'text-[20px]')}<span>{t(`${closed} already started, ended or cancelled are skipped.`, `이미 시작했거나 끝났거나 취소된 ${closed}개는 건너뜁니다.`)}</span></li>}
          {booked === 0 ? <li className={line}>{icon('check_circle', 'text-[20px] text-primary')}<span>{t('Nobody has booked. Cancelled right away, and nobody is notified.', '예약한 학생이 없습니다. 바로 취소되고, 알림이 가는 사람도 없습니다.')}</span></li> : <>
            <li className={line}>{icon('group', 'text-[20px] text-error')}<span><b>{t(`${booked} booking(s) by students.`, `학생 예약이 ${booked}건 있습니다.`)}</b> {t('Each student gets a notification with your reason.', '모두에게 아래 사유와 함께 취소 알림이 갑니다.')}</span></li>
            {paid > 0 && <li className={line}>{icon('payments', 'text-[20px] text-error')}<span>{t(`${paid} paid booking(s) are refunded in full by the operators after they check.`, `결제한 예약 ${paid}건은 운영팀이 확인한 뒤 전액 환불합니다.`)}</span></li>}
            {booked - paid > 0 && <li className={line}>{icon('event_busy', 'text-[20px] text-on-surface-variant')}<span>{t(`${booked - paid} free or unpaid booking(s) are cancelled at once.`, `무료·결제 전 예약 ${booked - paid}건은 바로 취소됩니다.`)}</span></li>}
            {soon && <li className={line + ' rounded-lg bg-error-container/40 p-2 font-semibold text-error'}>{icon('schedule', 'text-[20px]')}<span>{t('Less than 24 hours remain for a booked session. Students may already be getting ready.', '예약된 수업까지 24시간이 남지 않았습니다. 학생이 이미 준비하고 있을 수 있습니다.')}</span></li>}
            {recent > 0 && <li className={line + ' text-on-surface-variant'}>{icon('history', 'text-[20px]')}<span>{t(`You cancelled ${recent} booked session(s) in the last 30 days. The operators can see this.`, `최근 30일 동안 예약된 일정을 ${recent}번 취소했습니다. 이 횟수는 운영팀도 볼 수 있습니다.`)}</span></li>}
          </>}
        </ul>
        {booked > 0 && <>
          <label className="mt-5 block text-sm font-semibold" htmlFor="cancel-reason">{t('Reason sent to the students (10 characters or more)', '학생에게 보낼 취소 사유 (10자 이상)')}</label>
          <div className="mt-2 flex flex-wrap gap-2">{reasons.map(([full, short]) => <button key={short} type="button" disabled={busy} onClick={() => setReason(full)} aria-pressed={reason === full}
            className={'min-h-9 rounded-full border px-3 text-sm ' + (reason === full ? 'border-primary bg-primary/10 font-semibold text-primary' : 'border-outline-variant')}>{short}</button>)}</div>
          <textarea id="cancel-reason" data-cancel-reason="" value={reason} onChange={event => setReason(event.target.value)} maxLength={500} rows={3} disabled={busy}
            placeholder={t('Students read this as it is written.', '학생이 그대로 읽게 됩니다.')} className="mt-2 w-full rounded-xl border border-outline-variant bg-surface-container-lowest p-3 text-[15px] focus:border-primary focus:outline-none" />
          <p className="mt-1 text-right text-xs text-on-surface-variant">{text.length} / 500</p>
        </>}
      </>}
    </>}
    {error && <p role="alert" className="mt-4 text-sm text-error">{error}</p>}
    <div className="mt-6 flex gap-3">
      <button type="button" className={quiet} disabled={busy} onClick={onClose}>{icon('arrow_back')}{t('Keep as it is', '그대로 두기')}</button>
      {(!previews || open.length > 0) && <button type="button" className={danger} disabled={!ready || busy} onClick={() => void submit()} data-cancel-session-confirm="">{icon('event_busy')}{busy ? t('Cancelling…', '취소하는 중…') : many ? t(`Cancel ${open.length}`, `${open.length}개 취소하기`) : t('Cancel the session', '일정 취소하기')}</button>}
    </div>
  </Sheet>;
}

/** Removing lessons, one or several: deleted for good if never booked, put away if it was, left alone while students still hold a session. */
export function RemoveLessonDialog({ lessonIds, onClose, onDone }: { lessonIds: string[]; onClose: () => void; onDone: (message: string) => void }) {
  const { t } = useUiLanguage();
  const [previews, setPreviews] = useState<(LessonRemovePreview & { id: string })[] | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const key = lessonIds.join(',');
  useEffect(() => {
    let live = true;
    Promise.all(key.split(',').map(async id => ({ id, ...(await previewLessonRemoval(id)) })))
      .then(value => { if (live) setPreviews(value); }, cause => { if (live) setError(cause instanceof Error ? cause.message : String(cause)); });
    return () => { live = false; };
  }, [key]);
  const all = previews ?? [], held = all.filter(one => one.booked > 0), free = all.filter(one => one.booked === 0);
  const keep = free.filter(one => one.history).length, gone = free.length - keep, empty = free.reduce((sum, one) => sum + one.empty, 0), many = lessonIds.length > 1;
  const blocked = !!previews && free.length === 0;
  async function submit() {
    if (!free.length || busy) return;
    setBusy(true); setError('');
    const result = await each(free.map(item => item.id), removeTeacherLesson);
    if (!result.done.length) { setError(result.first); setBusy(false); return; }
    const archived = result.done.filter(kind => kind === 'archived').length, deleted = result.done.length - archived;
    onDone([deleted ? (many ? t(`${deleted} deleted.`, `${deleted}개를 삭제했습니다.`) : t('The lesson was deleted.', '수업을 삭제했습니다.')) : '',
      archived ? (many ? t(`${archived} put away.`, `${archived}개를 보관했습니다.`) : t('The lesson was put away.', '수업을 보관했습니다.')) + ' ' + t('Bring them back from "Lessons put away".', '"보관한 수업"에서 되살릴 수 있습니다.') : '',
      result.failed ? t(`${result.failed} could not be removed: `, `${result.failed}개는 처리하지 못했습니다: `) + result.first : ''].filter(Boolean).join(' '));
  }
  const title = blocked ? (many ? t('These lessons cannot be removed yet', '아직 삭제할 수 없는 수업입니다') : t('This lesson cannot be removed yet', '아직 삭제할 수 없는 수업입니다'))
    : many ? t(`Remove ${free.length || lessonIds.length} lessons?`, `수업 ${free.length || lessonIds.length}개를 삭제할까요?`) : keep ? t('Put this lesson away?', '이 수업을 보관할까요?') : t('Delete this lesson?', '이 수업을 삭제할까요?');
  return <Sheet title={title} tone={blocked || gone > 0 ? 'error' : 'primary'} glyph={blocked ? 'block' : gone > 0 ? 'delete_forever' : 'inventory_2'} busy={busy} onClose={onClose}>
    {!previews && !error && <p role="status" className="mt-4 text-sm text-on-surface-variant">{t('Checking bookings…', '예약 현황을 확인하는 중…')}</p>}
    {previews && <>
      {!many && <p className="mt-4 rounded-xl bg-surface-container p-3 text-[15px] font-bold" translate="no">{all[0]?.title}</p>}
      <ul className="mt-4 space-y-2">
        {held.length > 0 && <>
          <li className={line}>{icon('group', 'text-[20px] text-error')}<span><b>{many ? t(`${held.length} lesson(s) still have sessions students hold, and are left as they are.`, `${held.length}개는 학생이 예약한 일정이 남아 있어 그대로 둡니다.`) : t(`Students hold ${held[0].booked} session(s) of this lesson.`, `학생이 예약한 일정이 ${held[0].booked}개 남아 있습니다.`)}</b></span></li>
          <li className={line}>{icon('arrow_upward', 'text-[20px] text-on-surface-variant')}<span>{t('Cancel those sessions first with "Cancel session" in the schedule above, then remove the lesson.', '위 수업 일정에서 "일정 취소"로 그 일정을 먼저 취소한 다음 삭제해 주세요.')}</span></li>
        </>}
        {gone > 0 && <li className={line}>{icon('delete_forever', 'text-[20px] text-error')}<span><b>{many ? t(`${gone} never booked: deleted for good.`, `${gone}개는 예약한 학생이 한 번도 없어 완전히 삭제됩니다.`) : t('Nobody ever booked it, so it is deleted for good.', '예약한 학생이 한 번도 없어서 완전히 삭제됩니다.')}</b> {t('This cannot be undone.', '되돌릴 수 없습니다.')}</span></li>}
        {keep > 0 && <>
          <li className={line}>{icon('inventory_2', 'text-[20px] text-primary')}<span>{many ? t(`${keep} have past bookings: put away instead of deleted.`, `${keep}개는 예약 기록이 있어 지우지 않고 보관합니다.`) : t('It has past bookings, so it is put away instead of deleted.', '예약 기록이 있어서 지우지 않고 보관합니다.')} {t('Past sessions, reviews and settlements stay.', '지난 수업, 후기, 정산 기록은 그대로 남습니다.')}</span></li>
          <li className={line}>{icon('visibility_off', 'text-[20px] text-primary')}<span>{t('Students no longer see it and cannot book it. You can bring it back from "Lessons put away".', '학생에게 더 이상 보이지 않고 새로 예약할 수 없습니다. "보관한 수업"에서 언제든 되살릴 수 있습니다.')}</span></li>
        </>}
        {empty > 0 && <li className={line}>{icon('event_busy', 'text-[20px] text-on-surface-variant')}<span>{t(`${empty} empty session(s) to come go with it.`, `아무도 예약하지 않은 앞으로의 일정 ${empty}개도 함께 없어집니다.`)}</span></li>}
      </ul>
    </>}
    {error && <p role="alert" className="mt-4 text-sm text-error">{error}</p>}
    <div className="mt-6 flex gap-3">
      <button type="button" className={quiet} disabled={busy} onClick={onClose}>{icon(blocked ? 'check' : 'arrow_back')}{blocked ? t('OK', '확인') : t('Keep as it is', '그대로 두기')}</button>
      {previews && !blocked && <button type="button" className={gone > 0 ? danger : quiet.replace('border border-outline-variant', 'bg-primary text-on-primary font-bold')} disabled={busy} onClick={() => void submit()} data-remove-lesson-confirm="">
        {icon(gone > 0 ? 'delete_forever' : 'inventory_2')}{busy ? t('Working…', '처리하는 중…') : many ? t(`Remove ${free.length}`, `${free.length}개 처리하기`) : keep ? t('Put away', '보관하기') : t('Delete', '삭제하기')}</button>}
    </div>
  </Sheet>;
}
