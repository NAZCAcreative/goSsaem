'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, Compass, GraduationCap } from 'lucide-react';
import { getLessonCatalog, lessonPrice, readCatalogFilters } from '@/lib/queries/lessonCatalog';
import { searchTeachers } from '@/lib/queries/teachers';
import { useAuthStore } from '@/stores/auth-store';
import { LocalStudentEntry } from './LocalStudentEntry';
import {
  ClassPriceCard, SchoolBrand, SchoolButton, SchoolEmptyState, SchoolHeroArt,
  SchoolLoadingState, SchoolTopBar, StudentAvatar, useSchoolLanguage,
} from './SchoolUI';
import styles from './SchoolLanding.module.css';

export function SchoolHero({ preview }: { preview: boolean }) {
  const { t } = useSchoolLanguage();
  const student = useAuthStore(s => s.isHydrated && s.user?.role === 'student');
  return <section className={styles.hero} aria-labelledby="school-welcome-title">
    <SchoolHeroArt />
    <div className={styles.heroCopy}>
      <h1 id="school-welcome-title">{t('Learn Korean.', '한국어를 배우고,')}<br />{t('Make Friends.', '친구를 만나고,')}<br />{t('Live the Campus Life.', '캠퍼스를 즐겨요.')}</h1>
      <p>{t('Your Korean school, wherever you are.', '어디에서든 만나는 나의 한국어 학교.')}</p>
      <ClassPriceCard />
      <div className={styles.heroActions}>
        <SchoolButton href={student ? '/student/dashboard' : '/signup/student'}>{student ? t('My school', '나의 학교') : t('Join our school', '입학하기')}</SchoolButton>
        {preview && <Link href="/student/campus/plaza?from=student" prefetch={false} className="school-button school-button-secondary">{t('Enter campus', '캠퍼스 입장')}</Link>}
        <SchoolButton href="/student/search" secondary>{t('Find a class', '수업 찾기')}</SchoolButton>
      </div>
      <LocalStudentEntry />
    </div>
  </section>;
}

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
  return <section className={styles.directory} aria-labelledby="school-directory-title">
    <div className={styles.directoryHeading}>
      <h2 id="school-directory-title">{t('Find your classroom', '나에게 맞는 수업 찾기')}</h2>
      <div className={styles.selector} role="group" aria-label={t('Explore', '탐색 대상')}>
        <button type="button" aria-pressed={classes} onClick={() => setSection('classes')}>{t('Classes', '수업')}</button>
        <button type="button" aria-pressed={!classes} onClick={() => setSection('teachers')}>{t('Teachers', '선생님')}</button>
      </div>
    </div>
    {result.isPending ? <SchoolLoadingState /> : result.isError ? <div className={styles.directoryState} role="alert">
      <span>{t('The directory could not be loaded.', '목록을 불러오지 못했어요.')}</span>
      <button type="button" onClick={() => void result.refetch()}>{t('Try again', '다시 시도')}</button>
    </div> : !result.data?.items.length ? <SchoolEmptyState>{classes ? t('New classes will appear here as teachers publish them.', '쌤이 수업을 공개하면 이곳에서 볼 수 있어요.') : t('There are no public teacher profiles to show yet.', '현재 공개된 쌤 프로필이 없어요.')}</SchoolEmptyState> :
      <div className={styles.results}>{classes ? lessons.data?.items.slice(0, 3).map(lesson =>
        <Link key={lesson.id} href={'/lessons/' + lesson.id}><BookOpen size={20} aria-hidden="true" />
          <strong>{lesson.title}</strong><span>{lesson.teacher_name} · {lesson.duration_minutes}{t(' min', '분')}</span>
          <b>{lesson.price === 0 ? t('Free', '무료') : lessonPrice(lesson)}</b>
        </Link>
      ) : teachers.data?.items.slice(0, 3).map(teacher =>
        <Link key={teacher.id} href={'/teachers/' + teacher.id}><StudentAvatar name={teacher.name} imageUrl={teacher.avatarIsGenerated ? null : teacher.avatarUrl} />
          <strong>{teacher.name}</strong><span>{teacher.headline || teacher.specialties.join(' · ')}</span>
        </Link>
      )}</div>}
    <Link className={styles.textLink} href={classes ? '/student/search' : '/student/teachers'}>{classes ? t('Browse all classes', '전체 수업 둘러보기') : t('Browse all teachers', '전체 쌤 둘러보기')}</Link>
  </section>;
}

export function SchoolLanding({ preview }: { preview: boolean }) {
  const { lang, t } = useSchoolLanguage();
  return <div className="school-v2" lang={lang}>
    <SchoolTopBar />
    <main>
      <SchoolHero preview={preview} />
      <div className={styles.schoolLife}>
        <div className={styles.campusImage}><Image src="/campus/illustrations/plaza-postcard.webp" alt={t('Cherry trees around the campus plaza fountain', '벚꽃이 핀 캠퍼스 광장 분수')} fill sizes="(max-width: 720px) 94vw, 40vw" /></div>
        <div className={styles.campusCopy}><div className={styles.landmark}><Compass size={19} aria-hidden="true" /> {t('Virtual campus', '가상 캠퍼스')}</div>
          <h2>{t('A walk around campus', '우리 학교 둘러보기')}</h2>
          <p>{t('Step into the plaza, find the student café, and see where Korean clubs will meet. Explore the school before your first class.', '광장과 학생 카페를 걷고, 동아리가 모일 공간을 살펴보세요. 첫 수업 전에 우리 학교를 미리 만날 수 있어요.')}</p>
          <Link href={preview ? '/student/campus/plaza?from=student' : '/student/campus'} prefetch={false} className="school-button school-button-secondary">{preview ? t('Walk around the plaza', '광장 산책하기') : t('Explore campus spaces', '캠퍼스 공간 둘러보기')}</Link>
        </div>
      </div>
      <PublicDirectory />
    </main>
    <footer className={styles.footer}><SchoolBrand /><Link href="/guide"><GraduationCap size={18} aria-hidden="true" />{t('School guide', '이용 안내')}</Link><Link href="/support">{t('Help', '고객센터')}</Link></footer>
  </div>;
}
