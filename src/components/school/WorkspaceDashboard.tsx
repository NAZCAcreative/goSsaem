'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import Link from 'next/link';
import { ArrowRight, BookOpen, CalendarDays, Clock, Flag, Leaf, Map, Shirt, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import type { SchoolStudent } from '@/lib/school-identity';
import type { WorkspaceData } from '@/lib/queries/schoolDashboard';
import { lessonRoomHref } from '@/lib/campus/classroom';
import { formatLessonTime } from '@/lib/time';
import { SchoolCard, SchoolEmptyState, SchoolLoadingState, StudentAvatar, useSchoolLanguage } from './SchoolUI';
import styles from './Workspace.module.css';
import { ProfileFlag } from '@/components/shared/ProfileFlag';

function DataIssue() {
  const { t } = useSchoolLanguage();
  return <UiCopy><div className={styles.issue} role="alert">{t('This information could not be loaded.', '정보를 불러오지 못했어요.')}
    <button type="button" onClick={() => window.location.reload()}>{t('Try again', '다시 확인')}</button></div></UiCopy>;
}

export function WorkspaceAuthIssue() {
  const { t } = useSchoolLanguage();
  return <UiCopy><main className={styles.section}><h1>{t('My School', '나의 학교')}</h1><DataIssue /></main></UiCopy>;
}

export function WorkspaceLoading() {
  const { t } = useSchoolLanguage();
  return <UiCopy><main><SchoolLoadingState>{t('Opening your school…', '학교를 여는 중이에요…')}</SchoolLoadingState></main></UiCopy>;
}

function Panel({ title, href, action, children }: { title: string; href?: string; action?: string; children: ReactNode }) {
  return <UiCopy><SchoolCard><div className={styles.panelHead}><h2>{title}</h2>
    {href && <Link href={href} className={styles.textLink}>{action}<ArrowRight size={14} aria-hidden /></Link>}</div>{children}</SchoolCard></UiCopy>;
}

export function StudentLearningSummary({ learning }: { learning: WorkspaceData['learning'] }) {
  const { t } = useSchoolLanguage();
  if (learning.unavailable) return <DataIssue />;
  return <UiCopy><dl className={styles.stats}>
    {[
      { name: t('Upcoming classes', '예정 수업'), value: learning.data.upcoming, icon: CalendarDays },
      { name: t('Classes completed', '완료 수업'), value: learning.data.completed, icon: BookOpen },
      { name: t('Minutes studied', '학습 시간(분)'), value: learning.data.minutes, icon: Clock }
    ].map(({ name, value, icon: Icon }) => <div key={name}><Icon size={18} aria-hidden /><dt>{name}</dt><dd>{value}</dd></div>)}
  </dl></UiCopy>;
}

export function WorkspaceDashboard({ student, data, plazaOpen }: { student: SchoolStudent; data: WorkspaceData; plazaOpen: boolean }) {
  const { lang, t } = useSchoolLanguage();
  const when = (time: string) => formatLessonTime(time, data.timeZone, lang);
  const next = data.next.data;
  const recent = data.learning.data?.lessons.slice(0, 3) || [];
  const attendance = data.learning.data?.lessons.filter(row => row.attendance).slice(0, 3) || [];
  const attendanceLabels = { present: t('Present', '출석'), late: t('Late', '지각'), absent: t('Absent', '결석') };
  return <UiCopy><main className={styles.sections}>
    <header className={styles.welcome}>
      <div><StudentAvatar name={student.name} imageUrl={student.avatarUrl} />
        <h1>{t('Welcome back,', '다시 만나 반가워요,')}<br /><span translate="no">{student.name}</span>{t('.', '님.')} <ProfileFlag flag={student.displayFlag} locale={lang} /></h1>
        <div className="flex flex-wrap gap-2">
          {!student.displayFlag && <Link className={styles.outline} href="/student/profile/country"><Flag size={17} aria-hidden />{t('Choose my country flag', '내 국가 국기 고르기')}</Link>}
          <Link className={styles.pill} href={plazaOpen ? '/student/campus/plaza' : '/student/campus'} prefetch={false}><Map size={17} aria-hidden />{plazaOpen ? t('Enter campus', '캠퍼스 입장') : t('Explore campus', '캠퍼스 둘러보기')}<ArrowRight size={15} aria-hidden /></Link>
          {plazaOpen && <Link className={styles.outline} href="/student/campus/plaza?wardrobe=1" prefetch={false}><Shirt size={17} aria-hidden />{t('Dress my avatar', '내 아바타 꾸미기')}</Link>}
        </div>
      </div>
      <div className={styles.welcomeMap} aria-hidden="true" />
    </header>
    <section className={styles.section} aria-labelledby="school-summary"><h2 id="school-summary">{t('School at a glance', '나의 학교생활')}</h2>
      <StudentLearningSummary learning={data.learning} />
    </section>
    <div className={styles.twoCols}>
      <Panel title={t('Next class', '다음 수업')} href="/student/bookings" action={t('Schedule', '일정')}>
        {data.next.unavailable ? <DataIssue /> : next ? <div className={styles.nextClass}>
          <time dateTime={next.scheduledAt}>{when(next.scheduledAt)}</time><h3 translate="no">{next.title}</h3>
          <p>{next.teacherName} · {next.durationMinutes} {t('min', '분')}</p>
          <div className="flex flex-wrap gap-3">
            {plazaOpen && <Link href={lessonRoomHref(next.sessionId)} prefetch={false} className={styles.textLink} data-class-room="">{t('Visit classroom', '우리 반 교실 가기')}<ArrowRight size={14} aria-hidden /></Link>}
            <Link href={'/student/bookings/' + next.enrollmentId} className={styles.textLink}>{t('Booking details', '예약 상세')}<ArrowRight size={14} aria-hidden /></Link>
          </div>
        </div> : <SchoolEmptyState>{t('Your next booked class will appear here.', '다음 예약 수업이 생기면 여기에 표시돼요.')} <Link href="/student/search" className={styles.textLink}>{t('Find classes', '수업 찾기')}</Link></SchoolEmptyState>}
      </Panel>
      <Panel title={t('My lessons', '현재 수강 수업')} href="/student/bookings" action={t('All', '전체')}>
        {data.current.unavailable ? <DataIssue /> : data.current.data.length ? <ul className={styles.rowList}>{data.current.data.map(row =>
          <li key={row.id}><Link translate="no" href={'/student/bookings/' + row.enrollments[0].id}>{row.title}</Link><time dateTime={row.scheduled_at}>{when(row.scheduled_at)}</time></li>
        )}</ul> : <SchoolEmptyState>{t('You have no active bookings.', '현재 수강 중인 예약이 없어요.')}</SchoolEmptyState>}
      </Panel>
      <Panel title={t('Learning record', '학습 기록')} href="/student/report" action={t('Report', '기록 보기')}>
        {data.learning.unavailable ? <DataIssue /> : recent.length ? <ul className={styles.rowList}>{recent.map(row =>
          <li key={row.id}><Link translate="no" href={'/student/bookings/' + row.id}>{row.title}</Link><time dateTime={row.scheduledAt}>{when(row.scheduledAt)}</time></li>
        )}</ul> : <SchoolEmptyState>{t('Completed classes will appear here.', '수업을 마치면 학습 기록이 표시돼요.')}</SchoolEmptyState>}
      </Panel>
      <Panel title={t('Recent attendance', '최근 출석 현황')}>
        {data.learning.unavailable ? <DataIssue /> : attendance.length ? <ul className={styles.rowList}>{attendance.map(row =>
          <li key={row.id}><span translate="no">{row.title}</span><span>{row.attendance && attendanceLabels[row.attendance]}</span></li>
        )}</ul> : <SchoolEmptyState>{t('No attendance has been recorded for your recent completed classes.', '최근 완료한 수업에 기록된 출석이 없어요.')}</SchoolEmptyState>}
      </Panel>
    </div>
    <section className={styles.section} id="school-news"><h2>{t('School news', '학교 소식')}</h2>
      <div className={styles.news}><Flag size={19} aria-hidden /><p>{t('A school noticeboard is planned. Find your personal class updates in notifications.', '학교 게시판은 준비 중이에요. 개인 수업 소식은 알림에서 확인할 수 있어요.')}</p><Link href="/notifications" className={styles.textLink}>{t('Notifications', '알림 보기')}<ArrowRight size={14} aria-hidden /></Link></div>
    </section>
    <section className={styles.section}><h2>{t('Campus life', '캠퍼스 생활')}</h2>
      <div className={styles.twoCols}>
        <Link className={styles.future} href="/account"><Leaf aria-hidden size={20} /><div><h3>{t('My avatar settings', '내 아바타 설정')}</h3><p>{t('Choose an outfit and the flag beside your name.', '착장과 이름 옆에 표시할 국기를 골라보세요.')}</p></div></Link>
        <div className={styles.future}><Users aria-hidden size={20} /><div><h3>{t('Friends & clubs', '친구와 동아리')}</h3><p>{t('Class groups, friends and clubs are coming in a later phase.', '반 배정·친구·동아리는 후속 단계에서 열려요.')}</p></div></div>
      </div>
    </section>
  </main></UiCopy>;
}
