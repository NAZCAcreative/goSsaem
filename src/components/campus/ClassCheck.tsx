'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckCheck, HeartHandshake, MicOff, PenLine, Play, Square } from 'lucide-react';
import { GUEST_NOTE_LENGTH, writeCheer } from '@/lib/campus/room-visit';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import { loadClassArrivals, PRESENT_SHARE } from '@/lib/campus/lesson-class';
import { loadPraises, PRAISE_LENGTH, writePraise } from '@/lib/campus/my-room';
import { listSessionRoster, upsertAttendance, type AttendanceStatus } from '@/lib/queries/attendance';
import hud from './CampusHud.module.css';
import styles from './ClassRoom.module.css';

/**
 * The teacher's class check, inside the classroom: start and end the class, see who is in the room, and mark each
 * student present, late or absent. A student who sits down while the class runs is noted by the classroom, and that
 * becomes their attendance when the class ends; the teacher's own mark always wins.
 */
export function ClassCheck({ sessionId, teacherId, running, canRun, busy, onRun, here, muteAll }: {
  sessionId: string; teacherId: string; running: boolean;
  /** Whether the lesson can still be started. */ canRun: boolean; busy: boolean; onRun: (on: boolean) => Promise<boolean>;
  /** The ids of the students who are in the classroom now. */ here: Set<string>;
  /** Switches every student's microphone off, while the teacher is in the video lesson. */ muteAll?: () => void;
}) {
  const { t } = useSchoolLanguage();
  const roster = useQuery({ queryKey: ['class-roster', sessionId], queryFn: () => listSessionRoster(sessionId), staleTime: 0, refetchInterval: running ? 8000 : 30_000 });
  const arrivals = useQuery({ queryKey: ['class-arrivals', sessionId], queryFn: () => loadClassArrivals(sessionId), staleTime: 0, refetchInterval: running ? 8000 : 30_000 });
  const arrived = arrivals.data ?? {};
  const praises = useQuery({ queryKey: ['class-praises', sessionId], queryFn: () => loadPraises(sessionId), staleTime: 0 });
  const [saving, setSaving] = useState(false), [problem, setProblem] = useState(''), [ending, setEnding] = useState(false), [muted, setMuted] = useState(false);
  const rows = roster.data ?? [];
  async function save(marks: [string, AttendanceStatus][]) {
    if (saving || !marks.length) return;
    setSaving(true); setProblem('');
    try {
      await Promise.all(marks.map(([enrollment, status]) => upsertAttendance(enrollment, status, teacherId)));
      await roster.refetch();
    } catch { setProblem(t('The attendance could not be saved. Please try again.', '출석을 저장하지 못했어요. 다시 시도해 주세요.')); } finally { setSaving(false); }
  }
  async function run(on: boolean) {
    setProblem(''); setEnding(false);
    if (!await onRun(on)) setProblem(on ? t('The class could not be started. Please try again.', '수업을 시작하지 못했어요. 다시 시도해 주세요.') : t('The class could not be ended. Please try again.', '수업을 끝내지 못했어요. 다시 시도해 주세요.'));
    else { void roster.refetch(); void arrivals.refetch(); }
  }
  const waiting = rows.filter(row => !row.status && (here.has(row.studentId) || arrived[row.studentId]));
  const labels: [AttendanceStatus, string][] = [['present', t('Present', '출석')], ['late', t('Late', '지각')], ['left_early', t('Left early', '조퇴')], ['absent', t('Absent', '결석')]];
  /** The mark the classroom would give now: present from 70% of the class spent in the video lesson, otherwise late or left early. */
  const due = (studentId: string): AttendanceStatus => { const one = arrived[studentId]; return !one ? 'absent' : one.share >= PRESENT_SHARE ? 'present' : one.status === 'late' ? 'late' : 'left_early'; };
  return <div className={styles.check} data-class-check="">
    <article className={hud.card} data-phase={running ? 'live' : undefined}>
      <h4>{running ? t('Class in progress', '수업 중이에요') : t('Class not started', '수업 시작 전이에요')}</h4>
      <p>{running ? t('Students are seated and stay at their desks until you end the class.', '학생들은 방석에 앉아 있고, 수업을 끝낼 때까지 자리를 지켜요.')
        : t('When you start, every student in the classroom is seated on a cushion. When you end the class, those who were in the video lesson for 70% of it are marked present, the others late or left early, and those who never joined absent. You can change any mark.', '시작하면 교실에 있는 학생이 모두 방석에 앉아요. 수업을 끝내면 수업 시간의 70% 이상 화상 수업에 참여한 학생은 출석, 그보다 적으면 지각·조퇴, 화상 수업에 들어오지 않은 학생은 결석으로 기록돼요. 기록은 언제든 고칠 수 있어요.')}</p>
      <div className={styles.checkActions}>
        {!running ? <button type="button" className={hud.primary} disabled={busy || !canRun} onClick={() => void run(true)} data-class-start=""><Play size={15} aria-hidden />{t('Start class', '수업 시작')}</button>
          : !ending ? <button type="button" className={hud.ghost} disabled={busy} onClick={() => setEnding(true)} data-class-end=""><Square size={14} aria-hidden />{t('End class', '수업 끝내기')}</button>
          : <><button type="button" className={hud.primary} disabled={busy} onClick={() => void run(false)} data-class-end-confirm="">{t('Yes, end it', '네, 끝낼게요')}</button>
            <button type="button" className={hud.ghost} onClick={() => setEnding(false)}>{t('Keep going', '계속하기')}</button></>}
        {muteAll && <button type="button" className={hud.ghost} onClick={() => { muteAll(); setMuted(true); window.setTimeout(() => setMuted(false), 2500); }} data-class-mute-all="">
          <MicOff size={15} aria-hidden />{muted ? t('Microphones off', '마이크를 껐어요') : t('Mute everyone', '모두 음소거')}</button>}
      </div>
      {!canRun && !running && <small>{t('This lesson is over or was cancelled.', '끝났거나 취소된 수업이에요.')}</small>}
    </article>
    <section className={styles.block}>
      <h3><CheckCheck size={14} aria-hidden />{t('Attendance', '출석 체크')} <small>{rows.filter(row => row.status && row.status !== 'absent').length}/{rows.length}</small></h3>
      {waiting.length > 0 && <button type="button" className={hud.primary + ' ' + styles.wide} disabled={saving} onClick={() => void save(waiting.map(row => [row.enrollmentId, arrived[row.studentId] ? due(row.studentId) : 'present']))} data-class-check-all="">
        {t('Mark the ' + waiting.length + ' who came now', '교실에 온 ' + waiting.length + '명 지금 출석 처리')}</button>}
      {roster.isError ? <p className={styles.notice} data-bad="" role="alert">{t('The roster could not be loaded.', '수강생 명단을 불러오지 못했어요.')}</p>
        : !rows.length ? <p className={styles.tip}>{roster.isPending ? t('Loading the roster…', '명단을 불러오는 중…') : t('No students are booked yet.', '아직 예약한 학생이 없어요.')}</p>
        : <ul className={styles.roster}>{rows.map(row => <li key={row.enrollmentId} data-here={here.has(row.studentId) || undefined}>
          <span><b translate="no">{row.studentName}</b><small>{here.has(row.studentId) ? t('In the classroom', '교실에 있어요') : arrived[row.studentId] ? t('Joined the video lesson, left the room', '화상 수업에 왔다가 나갔어요') : t('Not here yet', '아직 안 왔어요')}
            {arrived[row.studentId] ? ' · ' + t('in the video lesson ' + Math.round(arrived[row.studentId].share * 100) + '% of the class', '화상 수업 참여 ' + Math.round(arrived[row.studentId].share * 100) + '%') : ''}</small></span>
          <span className={styles.marks} role="group" aria-label={t('Attendance of ' + row.studentName, row.studentName + ' 출석')}>
            {labels.map(([status, label]) => <button key={status} type="button" data-mark={status} aria-pressed={row.status === status} disabled={saving}
              onClick={() => void save([[row.enrollmentId, status]])}>{label}</button>)}
          </span>
          {praises.data && <PraiseLine key={praises.data[row.studentId] ?? ''} sessionId={sessionId} studentId={row.studentId} name={row.studentName} line={praises.data[row.studentId] ?? ''} onSaved={() => void praises.refetch()} />}
          <CheerLine studentId={row.studentId} name={row.studentName} /></li>)}</ul>}
      {rows.length > 0 && praises.data && <p className={styles.tip}>{t('A line of praise is framed in the student’s own room when the lesson is over.', '칭찬 한 줄은 수업이 끝나면 학생의 방에 액자로 걸려요.')} {t('A word of encouragement goes to the letter box of their room right away; only they can read it.', '격려 메시지는 바로 학생 방의 편지함에 도착하고, 그 학생만 읽을 수 있어요.')}</p>}
      {problem && <p className={styles.notice} data-bad="" role="alert">{problem}</p>}
    </section>
  </div>;
}

/** A line of encouragement for one student, sent to the letter box of their room. It can be sent at any time, several times. */
function CheerLine({ studentId, name }: { studentId: string; name: string }) {
  const { t } = useSchoolLanguage();
  const [writing, setWriting] = useState(false), [draft, setDraft] = useState(''), [busy, setBusy] = useState(false), [state, setState] = useState<'sent' | 'failed' | null>(null);
  if (!writing) return <button type="button" className={styles.praise} onClick={() => { setState(null); setWriting(true); }} data-class-cheer="" data-written={state === 'sent' ? '' : undefined}
    aria-label={t('Encouragement for ' + name, name + ' 격려 메시지')}>
    <HeartHandshake size={13} aria-hidden />{state === 'sent' ? t('Sent to their letter box', '편지함으로 보냈어요') : t('A word of encouragement', '격려 메시지 보내기')}</button>;
  return <form className={styles.praiseForm} onSubmit={async event => {
    event.preventDefault();
    if (busy || !draft.trim()) return;
    setBusy(true); setState(null);
    const sent = await writeCheer(studentId, draft).catch(() => false);
    setBusy(false);
    if (sent) { setDraft(''); setWriting(false); setState('sent'); } else setState('failed');
  }}>
    <input value={draft} onChange={event => setDraft(event.target.value)} maxLength={GUEST_NOTE_LENGTH} autoFocus dir="auto" aria-label={t('Encouragement for ' + name, name + ' 격려 메시지')}
      placeholder={t('e.g. You are improving every week. Keep going!', '예: 매주 실력이 늘고 있어요. 힘내요!')} data-class-cheer-input="" />
    <button type="submit" className={hud.primary} disabled={busy || !draft.trim()}>{t('Send', '보내기')}</button>
    <button type="button" className={hud.ghost} onClick={() => { setDraft(''); setWriting(false); }}>{t('Cancel', '취소')}</button>
    {state === 'failed' && <small role="alert">{t('It could not be sent. Up to five a day reach one student.', '보내지 못했어요. 한 학생에게 하루 다섯 번까지 보낼 수 있어요.')}</small>}
  </form>;
}

/** One line of praise for one student: a quiet button until the teacher wants to write. */
function PraiseLine({ sessionId, studentId, name, line, onSaved }: { sessionId: string; studentId: string; name: string; line: string; onSaved: () => void }) {
  const { t } = useSchoolLanguage();
  const [writing, setWriting] = useState(false), [draft, setDraft] = useState(line), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  if (!writing) return <button type="button" className={styles.praise} onClick={() => setWriting(true)} data-class-praise="" data-written={line ? '' : undefined}
    aria-label={t('Praise for ' + name, name + ' 칭찬 한 줄') + (line ? ' · ' + line : '')}>
    <PenLine size={13} aria-hidden />{line ? <span translate="no" dir="auto">{line}</span> : t('A line of praise', '칭찬 한 줄')}</button>;
  return <form className={styles.praiseForm} onSubmit={async event => {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setFailed(false);
    const saved = await writePraise(sessionId, studentId, draft).catch(() => false);
    setBusy(false);
    if (saved) { setWriting(false); onSaved(); } else setFailed(true);
  }}>
    <input value={draft} onChange={event => setDraft(event.target.value)} maxLength={PRAISE_LENGTH} autoFocus dir="auto" aria-label={t('Praise for ' + name, name + ' 칭찬 한 줄')}
      placeholder={t('e.g. Your pronunciation was clear today!', '예: 오늘 발음이 또렷했어요!')} data-class-praise-input="" />
    <button type="submit" className={hud.primary} disabled={busy || draft.trim() === line}>{t('Save', '저장')}</button>
    <button type="button" className={hud.ghost} onClick={() => { setDraft(line); setWriting(false); }}>{t('Cancel', '취소')}</button>
    {failed && <small role="alert">{t('It could not be saved. Please try again.', '저장하지 못했어요. 다시 시도해 주세요.')}</small>}
  </form>;
}
