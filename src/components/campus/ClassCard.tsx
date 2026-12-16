'use client';

import { CalendarDays, Clock, UsersRound } from 'lucide-react';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import type { LessonRoom } from '@/lib/campus/lesson-room';
import { formatLessonTime } from '@/lib/time';
import styles from './ClassCard.module.css';

/**
 * Whose classroom this is: the teacher's picture pinned up like the snapshot in a student's room, and beside it the
 * lesson, when it is, how long it runs and how many of its seats are taken.
 */
export function ClassCard({ session, members, zone, running, slim }: { session: LessonRoom['session']; members: number; zone: string; running: boolean;
  /** One line across the top, for a video call: the faces take the corner where the card was. */ slim?: boolean }) {
  const { t } = useSchoolLanguage();
  const kind = session.type === '1on1' ? t('One-to-one', '1:1 수업') : session.type === 'free_trial' ? t('Free trial', '무료 체험') : t('Group lesson', '그룹 수업');
  const initial = session.teacherName.match(/[\p{L}\p{N}]/u)?.[0] ?? '?';
  if (slim) return <aside className={styles.slim} aria-label={t('About this lesson', '이 수업 안내')} data-class-card="slim">
    <span className={styles.kind} data-running={running || undefined}>{running ? t('In class now', '지금 수업 중') : kind}</span>
    <b translate="no">{session.title}</b>
    <span><Clock size={15} aria-hidden />{t(session.durationMinutes + ' min', session.durationMinutes + '분')}</span>
    <span><UsersRound size={15} aria-hidden />{session.capacity ? members + '/' + session.capacity : members}</span>
  </aside>;
  return <aside className={styles.card} aria-label={t('About this lesson', '이 수업 안내')} data-class-card="">
    <figure className={styles.snap}>
      <i className={styles.tape} aria-hidden="true" />
      <span className={styles.face} style={session.teacherAvatar ? { backgroundImage: 'url(' + JSON.stringify(session.teacherAvatar) + ')' } : undefined} aria-hidden="true">{!session.teacherAvatar && initial}</span>
      <figcaption><span translate="no">{session.teacherName}</span> <small>{t('Teacher', '쌤')}</small></figcaption>
    </figure>
    <div className={styles.about}>
      <span className={styles.kind} data-running={running || undefined}>{running ? t('In class now', '지금 수업 중') : kind}</span>
      <b translate="no">{session.title}</b>
      <ul>
        <li><CalendarDays size={15} aria-hidden />{formatLessonTime(session.scheduledAt, zone)}</li>
        <li><Clock size={15} aria-hidden />{t(session.durationMinutes + ' min', session.durationMinutes + '분')}</li>
        <li><UsersRound size={15} aria-hidden />{session.capacity ? t(members + ' of ' + session.capacity + ' seats', '정원 ' + session.capacity + '명 중 ' + members + '명') : t(members + ' in class', members + '명')}</li>
      </ul>
    </div>
  </aside>;
}
