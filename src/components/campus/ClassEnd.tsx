'use client';

import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Send, Star } from 'lucide-react';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import { createReview, type PendingReviewTarget } from '@/lib/queries/reviews';
import { SheetDialog } from './CampusLessonCall';
import hud from './CampusHud.module.css';
import styles from './ClassEnd.module.css';

const COLORS = ['#e2574c', '#f2b43c', '#3f9d6b', '#3f7fd0', '#c85fb1', '#f08a3c'];
const BURSTS = [{ x: 22, y: 34, at: 0 }, { x: 76, y: 28, at: .35 }, { x: 50, y: 20, at: .7 }, { x: 30, y: 62, at: 1.1 }, { x: 72, y: 60, at: 1.4 }];

/** The class has just ended: fireworks over the room and one line, for a few seconds. It takes no presses. */
export function ClassEndCheer({ onDone }: { onDone: () => void }) {
  const { t } = useSchoolLanguage();
  useEffect(() => { const timer = window.setTimeout(onDone, 4200); return () => window.clearTimeout(timer); }, [onDone]);
  return <div className={styles.cheer} role="status" data-class-end-cheer="">
    {BURSTS.map((burst, index) => <span key={index} className={styles.burst} style={{ left: burst.x + '%', top: burst.y + '%', '--at': burst.at + 's' } as React.CSSProperties} aria-hidden="true">
      {Array.from({ length: 14 }, (_, spark) => <i key={spark} style={{ '--turn': spark * (360 / 14) + 'deg', '--ink': COLORS[(spark + index) % COLORS.length] } as React.CSSProperties} />)}</span>)}
    <strong>{t('Class finished!', '수업 끝~!')}</strong>
  </div>;
}

/**
 * Asked of a student on the way out of a finished class, in two steps: the stars first, then a few words.
 * It can be put off; the review can still be written later from the student's own pages.
 */
export function LeaveReview({ target, studentId, onLeave, onClose }: { target: PendingReviewTarget; studentId: string; /** Go on out of the classroom. */ onLeave: () => void; /** Stay in the classroom. */ onClose: () => void }) {
  const { t } = useSchoolLanguage();
  const [step, setStep] = useState<1 | 2>(1), [rating, setRating] = useState(0), [text, setText] = useState(''), [busy, setBusy] = useState(false), [problem, setProblem] = useState('');
  const send = async () => {
    if (busy || !rating || !text.trim()) return;
    setBusy(true); setProblem('');
    try { await createReview({ studentId, teacherId: target.teacherId, sessionId: target.sessionId, rating, text }); onLeave(); }
    catch { setProblem(t('The review could not be saved. Please try again.', '후기를 저장하지 못했어요. 다시 시도해 주세요.')); setBusy(false); }
  };
  return <SheetDialog title={t('How was the class?', '오늘 수업은 어땠어요?')} onClose={onClose}>
    <div className={styles.review} data-leave-review={step}>
      <p className={styles.steps} aria-label={t('Step ' + step + ' of 2', '2단계 중 ' + step + '단계')}><i data-on="" /><i data-on={step === 2 ? '' : undefined} /><span>{step} / 2</span></p>
      <p className={styles.about}><b translate="no">{target.sessionTitle}</b><span translate="no">{target.teacherName}</span></p>
      {step === 1 ? <>
        <div className={styles.stars} role="group" aria-label={t('Choose a rating', '별점 선택')}>{[1, 2, 3, 4, 5].map(value =>
          <button key={value} type="button" aria-pressed={rating === value} aria-label={t(value + ' of 5', value + '점')} data-on={value <= rating || undefined} data-review-star={value} onClick={() => setRating(value)}><Star size={34} aria-hidden /></button>)}</div>
        <p className={styles.hint}>{rating ? t(rating + ' of 5', rating + '점을 골랐어요.') : t('Press a star to rate the class.', '별을 눌러 수업을 평가해 주세요.')}</p>
        <div className={styles.foot}>
          <button type="button" className={hud.ghost} onClick={onLeave} data-review-later="">{t('Later', '나중에 쓰기')}</button>
          <button type="button" className={hud.primary} disabled={!rating} onClick={() => setStep(2)} data-review-next="">{t('Next', '다음')}<ArrowRight size={15} aria-hidden /></button>
        </div>
      </> : <>
        <label className={styles.words}><span>{t('Tell us about the class', '수업 후기를 남겨 주세요')}</span>
          <textarea rows={4} maxLength={2000} value={text} onChange={event => setText(event.target.value)} autoFocus data-review-text=""
            placeholder={t('What was good, and what could be better?', '좋았던 점과 아쉬웠던 점을 자유롭게 적어 주세요.')} /></label>
        <p className={styles.hint}>{t('Your review is shown on the teacher’s profile, with your name hidden.', '후기는 이름을 가린 채 선생님 프로필에 공개돼요.')}</p>
        {problem && <p className={styles.problem} role="alert">{problem}</p>}
        <div className={styles.foot}>
          <button type="button" className={hud.ghost} onClick={() => setStep(1)} disabled={busy}><ArrowLeft size={15} aria-hidden />{t('Back', '뒤로')}</button>
          <button type="button" className={hud.primary} disabled={busy || !text.trim()} onClick={() => void send()} data-review-send=""><Send size={15} aria-hidden />{busy ? t('Saving…', '저장하는 중…') : t('Save and leave', '후기 남기고 나가기')}</button>
        </div>
      </>}
    </div>
  </SheetDialog>;
}
