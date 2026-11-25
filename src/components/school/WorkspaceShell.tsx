'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { BookOpen, CalendarDays, ChevronDown, Compass, Flag, GraduationCap, Map, Megaphone, Settings, Tent, Users } from 'lucide-react';
import { SchoolTopBar, useSchoolLanguage } from './SchoolUI';
import styles from './Workspace.module.css';

const menu = [
  { key: 'school', en: 'My School', ko: '나의 학교', icon: GraduationCap, href: '/student/dashboard' },
  { key: 'find', en: 'Find Classes', ko: '수업 찾기', icon: Compass, href: '/student/search' },
  { key: 'lessons', en: 'My Lessons', ko: '내 수업', icon: CalendarDays, href: '/student/bookings' },
  { key: 'campus', en: 'Virtual Campus', ko: '가상 캠퍼스', icon: Map, href: '/student/campus' },
  { key: 'friends', en: 'My Class & Friends', ko: '우리 반과 친구', icon: Users },
  { key: 'clubs', en: 'Clubs', ko: '동아리', icon: Tent },
  { key: 'record', en: 'Learning Record', ko: '학습 기록', icon: BookOpen, href: '/student/report' },
  { key: 'missions', en: 'Missions & Rewards', ko: '미션과 보상', icon: Flag },
  { key: 'news', en: 'School News', ko: '학교 소식', icon: Megaphone, href: '/student/dashboard#school-news' },
  { key: 'settings', en: 'Settings', ko: '설정', icon: Settings, href: '/account' }
];

export function SchoolSidebar({ active }: { active: 'school' | 'campus' }) {
  const { t } = useSchoolLanguage();
  return <nav className={styles.sideLinks} aria-label={t('School navigation', '학교 메뉴')}>
    {menu.map(({ key, en, ko, icon: Icon, href }) => href
      ? <Link key={key} href={href} aria-current={key === active ? 'page' : undefined}><Icon size={17} aria-hidden />{t(en, ko)}</Link>
      : <span key={key}><Icon size={17} aria-hidden />{t(en, ko)}<small>{t('Soon', '준비 중')}</small></span>
    )}
  </nav>;
}

export function SchoolShell({ active, children }: { active: 'school' | 'campus'; children: ReactNode }) {
  const { lang, t } = useSchoolLanguage();
  return <div className={'school-v2 ' + styles.frame} lang={lang}>
    <SchoolTopBar compact />
    <div className={styles.workspace}>
      <aside className={styles.side}><SchoolSidebar active={active} /></aside>
      <div className={styles.body}>
        <details className={styles.mobileMenu}>
          <summary>{t('School menu', '학교 메뉴')}<ChevronDown size={16} aria-hidden /></summary>
          <SchoolSidebar active={active} />
        </details>
        {children}
      </div>
    </div>
  </div>;
}
