'use client';

import { Price } from '@/lib/money';
import Link, { useLinkStatus } from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { BellRing, CalendarClock, Clock3, GraduationCap, RefreshCw, School, Star, Video } from 'lucide-react';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import { canEnterLesson, canVisitClassroom, lessonPhase, lessonRoomHref, minutesUntil, type LessonPhase } from '@/lib/campus/classroom';
import { listMyCampusLessons, type CampusLesson } from '@/lib/queries/campusLessons';
import { getLessonCatalog, lessonBookingHref, matchingSession, readCatalogFilters, type CatalogLesson } from '@/lib/queries/lessonCatalog';
import { listFeaturedTeachers, type TeacherCard } from '@/lib/queries/teachers';
import { formatLessonTime } from '@/lib/time';
import { useTimeZone } from '@/lib/use-time-zone';
import styles from './CampusHud.module.css';

export type LessonTab = 'mine' | 'open' | 'teachers';
export type TimedLesson = CampusLesson & { phase: LessonPhase };

/** The student's booked lessons, re-read every two minutes and re-timed every 20 seconds. */
export function useCampusLessons(studentId: string) {
  const [lessons, setLessons] = useState<CampusLesson[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    const load = () => listMyCampusLessons(studentId)
      .then(rows => { if (active) { setLessons(rows); setFailed(false); } })
      .catch(() => { if (active) setFailed(true); })
      .finally(() => { if (active) setLoading(false); });
    void load();
    const refresh = setInterval(load, 120000);
    // Coming back from booking in another tab or window shows the new lesson at once.
    window.addEventListener('focus', load);
    return () => { active = false; clearInterval(refresh); window.removeEventListener('focus', load); };
  }, [studentId, revision]);
  useEffect(() => {
    const clock = setInterval(() => setNow(Date.now()), 20000);
    return () => clearInterval(clock);
  }, []);
  const reload = useCallback(() => { setLoading(true); setRevision(value => value + 1); }, []);
  const timed: TimedLesson[] = lessons
    .map(lesson => ({ ...lesson, phase: lessonPhase(lesson.scheduledAt, lesson.durationMinutes, now) }))
    .filter(lesson => lesson.phase !== 'ended' && canVisitClassroom(lesson, now));
  return { lessons: timed, loading, failed, reload, now, ready: timed.find(lesson => lesson.status === 'confirmed' && canEnterLesson(lesson.phase)) };
}

function useLoaded<T>(enabled: boolean, load: () => Promise<T>) {
  const [state, setState] = useState<{ data?: T; failed: boolean; loading: boolean }>({ failed: false, loading: false });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    setState(previous => ({ ...previous, loading: true, failed: false }));
    load().then(data => { if (active) setState({ data, failed: false, loading: false }); })
      .catch(() => { if (active) setState({ failed: true, loading: false }); });
    return () => { active = false; };
    // The loaders are stable module functions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, revision]);
  return { ...state, retry: () => setRevision(value => value + 1) };
}

const loadOpenLessons = () => getLessonCatalog(readCatalogFilters(new URLSearchParams({ type: 'all', scheduled: 'true' })));
const loadTeachers = () => listFeaturedTeachers(8);

function ClassroomLinkLabel() {
  const { t } = useSchoolLanguage();
  const { pending } = useLinkStatus();
  return <><School size={16} aria-hidden /><span aria-live="polite">
    {pending ? t('Entering…', '입장 중…') : t('Visit classroom', '교실 가기')}
  </span></>;
}

export function CampusLessonPanel({ tab, onTab, mine, onEnter }: {
  tab: LessonTab; onTab: (tab: LessonTab) => void;
  mine: ReturnType<typeof useCampusLessons>; onEnter: (lesson: TimedLesson) => void;
}) {
  const { t } = useSchoolLanguage();
  const zone = useTimeZone();
  const [seen, setSeen] = useState<Record<LessonTab, boolean>>({ mine: true, open: tab === 'open', teachers: tab === 'teachers' });
  useEffect(() => { setSeen(previous => previous[tab] ? previous : { ...previous, [tab]: true }); }, [tab]);
  const open = useLoaded(seen.open, loadOpenLessons);
  const teachers = useLoaded(seen.teachers, loadTeachers);
  const tabs: [LessonTab, string][] = [['mine', t('My lessons', '내 수업')], ['open', t('Open lessons', '열린 수업')], ['teachers', t('Teachers', '쌤')]];

  const retry = (action: () => void) => <div className={styles.state} role="alert">
    <p>{t('We could not load this list.', '목록을 불러오지 못했어요.')}</p>
    <button type="button" className={styles.ghost} onClick={action}><RefreshCw size={14} />{t('Try again', '다시 시도')}</button>
  </div>;
  const waiting = <p className={styles.state} role="status">{t('Loading…', '불러오는 중…')}</p>;

  return <section className={styles.lessons} data-campus-lessons="" aria-label={t('Lessons', '수업')}>
    <div className={styles.tabs} role="tablist">{tabs.map(([key, label]) =>
      <button key={key} type="button" role="tab" aria-selected={tab === key} data-lesson-tab={key} onClick={() => onTab(key)}>
        {label}{key === 'mine' && mine.ready && <i className={styles.dot} aria-label={t('Lesson starting', '수업 시작 알림')} />}
      </button>)}</div>

    <div className={styles.list} role="tabpanel">
      {tab === 'mine' && (mine.loading && !mine.lessons.length ? waiting : mine.failed && !mine.lessons.length ? retry(mine.reload)
        : !mine.lessons.length ? <div className={styles.state}>
            <CalendarClock size={26} aria-hidden />
            <p>{t('You have no booked lessons yet.', '아직 예약한 수업이 없어요.')}</p>
            <button type="button" className={styles.primary} onClick={() => onTab('open')}>{t('Browse open lessons', '열린 수업 보기')}</button>
          </div>
        : mine.lessons.map(lesson => {
            const confirmed = lesson.status === 'confirmed';
            const enterable = confirmed && canEnterLesson(lesson.phase);
            return <article key={lesson.enrollmentId} className={styles.lessonCard} data-phase={lesson.phase} data-my-lesson={lesson.enrollmentId}>
              {enterable && <span className={styles.live}><BellRing size={13} aria-hidden />
                {lesson.phase === 'live' ? t('In class now', '지금 수업 중')
                  : t('Starts in ' + minutesUntil(lesson.scheduledAt, mine.now) + ' min', minutesUntil(lesson.scheduledAt, mine.now) + '분 후 시작')}</span>}
              <h4 translate="no">{lesson.title}</h4>
              <div className={styles.lessonDetails}>
                <span className={styles.lessonDate}><CalendarClock size={15} aria-hidden /><time dateTime={lesson.scheduledAt}>{formatLessonTime(lesson.scheduledAt, zone)}</time></span>
                {lesson.teacherName && <span><GraduationCap size={15} aria-hidden /><span translate="no">{lesson.teacherName}</span></span>}
                <span><Clock3 size={14} aria-hidden />{t(lesson.durationMinutes + ' min', lesson.durationMinutes + '분')}</span>
              </div>
              {!confirmed && <small>{t('Awaiting payment', '결제 대기')}</small>}
              <div className={styles.lessonActions}>
                <Link className={styles.roomLink} href={lessonRoomHref(lesson.sessionId)} prefetch={false} data-class-room="">
                  <ClassroomLinkLabel /></Link>
                {confirmed && <button type="button" aria-haspopup="dialog" data-enter-lesson="" onClick={() => onEnter(lesson)}>
                  <Video size={16} aria-hidden />{t('Join lesson', '수업 참여')}</button>}
              </div>
            </article>;
          }))}

      {tab === 'open' && (open.loading ? waiting : open.failed ? retry(open.retry)
        : !open.data?.items.length ? <div className={styles.state}>
            <p>{t('New lessons are being prepared.', '새로운 수업을 준비하고 있어요.')}</p>
            <Link className={styles.ghost} href="/student/search?type=all">{t('See all lessons', '전체 수업 보기')}</Link>
          </div>
        : <>{open.data.items.map((lesson: CatalogLesson) => {
            const session = matchingSession(lesson);
            return <article key={lesson.id} className={styles.card} data-open-lesson={lesson.id}>
              <h4><Link href={'/lessons/' + lesson.id} translate="no">{lesson.title}</Link></h4>
              <p>{session ? formatLessonTime(session.start, zone) : t('Schedule on request', '일정 협의')} · <Price krw={lesson.price} free={t('Free', '무료')} /></p>
              <div className={styles.cardFoot}>
                <span translate="no">{lesson.teacher_name}</span>
                <Link className={styles.primary} href={session ? lessonBookingHref(lesson, session) : '/lessons/' + lesson.id}>
                  {session ? t('Book', '예약하기') : t('Details', '자세히')}</Link>
              </div>
            </article>;
          })}<Link className={styles.more} href="/student/search?type=all">{t('See all lessons', '전체 수업 보기')} →</Link></>)}

      {tab === 'teachers' && (teachers.loading ? waiting : teachers.failed ? retry(teachers.retry)
        : !teachers.data?.length ? <div className={styles.state}>
            <GraduationCap size={26} aria-hidden />
            <p>{t('Meet all of our teachers.', '우리 학교 쌤들을 만나 보세요.')}</p>
            <Link className={styles.ghost} href="/student/teachers">{t('See all teachers', '쌤 모두 보기')}</Link>
          </div>
        : <>{teachers.data.map((teacher: TeacherCard) => <article key={teacher.id} className={styles.card} data-teacher={teacher.id}>
            <h4 translate="no">{teacher.name}</h4>
            {teacher.headline && <p>{teacher.headline}</p>}
            <div className={styles.cardFoot}>
              <span>{teacher.ratingCount > 0 && <><Star size={13} aria-hidden /> {teacher.ratingAvg.toFixed(1)}</>}</span>
              <Link className={styles.primary} href={'/teachers/' + teacher.id}>{t('Profile', '프로필')}</Link>
            </div>
          </article>)}<Link className={styles.more} href="/student/teachers">{t('See all teachers', '쌤 모두 보기')} →</Link></>)}
    </div>
  </section>;
}
