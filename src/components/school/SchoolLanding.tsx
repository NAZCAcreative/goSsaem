'use client';
import { Price } from '@/lib/money';
import { UiCopy } from '@/lib/i18n/UiCopy';

import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, BookOpen, Compass, GraduationCap } from 'lucide-react';
import { getLessonCatalog, readCatalogFilters } from '@/lib/queries/lessonCatalog';
import { searchTeachers } from '@/lib/queries/teachers';
import { LocalStudentEntry } from './LocalStudentEntry';
import {
  SchoolEmptyState, SchoolLoadingState, StudentAvatar, useSchoolLanguage,
} from './SchoolUI';
import styles from './SchoolLanding.module.css';
import workspace from './Workspace.module.css';

function PublicDirectory() {
  const { t } = useSchoolLanguage();
  const [section, setSection] = useState<'classes' | 'teachers'>('classes');
  const lessons = useQuery({
    queryKey: ['school', 'public-lessons'],
    queryFn: () => getLessonCatalog(readCatalogFilters(new URLSearchParams('type=all'))),
    enabled: section === 'classes',
  });
  const teachers = useQuery({
    queryKey: ['school', 'public-teachers'],
    queryFn: () => searchTeachers({ query: '', specialty: null, price: 'all', periods: [], sort: 'recommended', page: 1, size: 3 }),
    enabled: section === 'teachers',
  });
  const classes = section === 'classes';
  const result = classes ? lessons : teachers;
  return <UiCopy><section className={workspace.section} aria-labelledby="school-directory-title">
    <div className={styles.directoryHeading}>
      <h2 id="school-directory-title">{t('Find your classroom', '나에게 맞는 수업 찾기')}</h2>
      <div className={styles.selector} role="group" aria-label={t('Explore', '탐색 대상')}>
        <button type="button" aria-pressed={classes} onClick={() => setSection('classes')}>{t('Classes', '수업')}</button>
        <button type="button" aria-pressed={!classes} onClick={() => setSection('teachers')}>{t('Teachers', '쌤')}</button>
      </div>
    </div>
    {result.isPending ? <SchoolLoadingState /> : result.isError ? <div className={styles.directoryState} role="alert">
      <span>{t('The directory could not be loaded.', '목록을 불러오지 못했어요.')}</span>
      <button type="button" onClick={() => void result.refetch()}>{t('Try again', '다시 시도')}</button>
    </div> : !result.data?.items.length ? <SchoolEmptyState>{classes ? t('New classes will appear here as teachers publish them.', '쌤이 수업을 공개하면 이곳에서 볼 수 있어요.') : t('There are no public teacher profiles to show yet.', '현재 공개된 쌤 프로필이 없어요.')}</SchoolEmptyState> :
      <div className={styles.results}>{classes ? lessons.data?.items.slice(0, 3).map(lesson =>
        <Link key={lesson.id} href={'/lessons/' + lesson.id}><BookOpen size={20} aria-hidden="true" />
          <strong translate="no">{lesson.title}</strong><span><span translate="no">{lesson.teacher_name}</span> · {lesson.duration_minutes}{t(' min', '분')}</span>
          <b><Price krw={lesson.price} free={t('Free', '무료')} /></b>
        </Link>
      ) : teachers.data?.items.slice(0, 3).map(teacher =>
        <Link key={teacher.id} href={'/teachers/' + teacher.id}><StudentAvatar name={teacher.name} imageUrl={teacher.avatarIsGenerated ? null : teacher.avatarUrl} />
          <strong translate="no">{teacher.name}</strong><span translate="no">{teacher.headline || teacher.specialties.join(' · ')}</span>
        </Link>
      )}</div>}
    <Link className={styles.textLink} href={classes ? '/student/search' : '/student/teachers'}>{classes ? t('Browse all classes', '전체 수업 둘러보기') : t('Browse all teachers', '전체 쌤 둘러보기')}</Link>
  </section></UiCopy>;
}

export function SchoolLanding({ preview }: { preview: boolean }) {
  const { t } = useSchoolLanguage();
  return <UiCopy><main className={workspace.sections}>
    <header className={workspace.welcome}>
      <div><h1>{t('Welcome to GO SSAEM', '고쌤 학교에 오신 것을 환영해요')}</h1>
        <p>{t('Find a Korean class or meet classmates on campus.', '한국어 수업을 찾고 캠퍼스에서 친구들과 인사해 보세요.')}</p>
        <div className="flex flex-wrap gap-2">
          <Link href="/signup/student" className={workspace.pill}>{t('Join our school', '입학하기')}<ArrowRight size={16} aria-hidden /></Link>
          <Link href="/student/search" className={workspace.outline}>{t('Find a class', '수업 찾기')}</Link>
        </div>
        <LocalStudentEntry />
      </div>
      <div className={workspace.welcomeMap} aria-hidden />
    </header>
    <div className={workspace.twoCols}>
      <Link href={preview ? '/student/campus/plaza?from=student' : '/student/campus'} prefetch={false} className={workspace.future}>
        <Compass size={20} aria-hidden /><div><h2>{t('Virtual campus', '가상 캠퍼스')}</h2><p>{t('Visit the plaza and student café.', '광장과 학생 카페 둘러보기')}</p></div>
      </Link>
      <Link href="/guide" className={workspace.future}><GraduationCap size={20} aria-hidden />
        <div><h2>{t('School guide', '이용 안내')}</h2><p>{t('Learn how to book your first class.', '첫 수업을 찾고 예약하는 방법')}</p></div></Link>
    </div>
    <PublicDirectory />
  </main></UiCopy>;
}
