'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { BookOpen, CalendarDays, ChevronDown, Compass, Flag, GraduationCap, Map, Megaphone, Settings, Tent, Users } from 'lucide-react';
import { useSchoolLanguage } from './SchoolUI';
import { TopNavigation } from '@/components/shared/TopNavigation';
import { isSchoolWorkspacePath, type SchoolSection } from '@/lib/school-flags';
import { useAuthStore } from '@/stores/auth-store';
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

function SchoolSidebar({ active, onSelect }: { active: SchoolSection; onSelect: (news: boolean) => void }) {
  const { t } = useSchoolLanguage();
  const student = useAuthStore(state => state.user?.role === 'student');
  return <UiCopy><nav className={styles.sideLinks} aria-label={t('School navigation', '학교 메뉴')}>
    {menu.map(({ key, en, ko, icon: Icon, href }) => href
      ? <Link key={key} href={key === 'school' && !student ? '/student' : href} onNavigate={() => onSelect(key === 'news')} aria-current={key === active ? 'page' : undefined}><Icon size={17} aria-hidden />{t(en, ko)}</Link>
      : <span key={key}><Icon size={17} aria-hidden />{t(en, ko)}<small>{t('Soon', '준비 중')}</small></span>
    )}
  </nav></UiCopy>;
}

export function SchoolShell({ section, path, children }: { section: SchoolSection; path: string; children: ReactNode }) {
  const { lang, t } = useSchoolLanguage();
  const pane = useRef<HTMLDivElement>(null);
  const mobileMenu = useRef<HTMLDetailsElement>(null);
  const [news, setNews] = useState(false);
  const mode = path === '/student/campus/plaza' ? 'plaza' : path === '/student/campus/preview' ? 'preview'
    : path === '/student' || isSchoolWorkspacePath(path) ? 'school' : 'service';
  const active = path === '/student/dashboard' && news ? 'news' : section;

  useLayoutEffect(() => {
    const sync = () => setNews(window.location.hash === '#school-news');
    sync();
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    return () => { window.removeEventListener('hashchange', sync); window.removeEventListener('popstate', sync); };
  }, [path]);

  useLayoutEffect(() => {
    const content = pane.current!;
    if (path !== '/student/dashboard' || !news) { content.scrollTop = 0; return; }
    const reveal = () => {
      const target = content.querySelector<HTMLElement>('#school-news');
      target?.scrollIntoView({ block: 'start' });
      return Boolean(target);
    };
    if (reveal()) return;
    // The verified dashboard can stream in after its loading view.
    const observer = new MutationObserver(() => { if (reveal()) observer.disconnect(); });
    observer.observe(content, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [path, news]);

  function select(showNews: boolean) {
    if (mobileMenu.current) mobileMenu.current.open = false;
    setNews(showNews);
  }
  return <UiCopy><div className={styles.shell} data-school-workspace={mode}>
    <div className={'school-v2 ' + styles.shellHeader} lang={lang}><TopNavigation workspace /></div>
    <div className={styles.workspace}>
      <aside className={styles.side} data-school-sidebar="" lang={lang}><SchoolSidebar active={active} onSelect={select} /></aside>
      <div className={styles.body} ref={pane} data-school-content="">
        {(mode === 'school' || mode === 'service') && <details ref={mobileMenu} className={styles.mobileMenu} lang={lang}>
          <summary>{t('School menu', '학교 메뉴')}<ChevronDown size={16} aria-hidden /></summary>
          <SchoolSidebar active={active} onSelect={select} />
        </details>}
        {mode === 'school' || mode === 'preview'
          ? <div className={'school-v2 ' + styles.frame} lang={lang}>{children}</div>
          : children}
      </div>
    </div>
  </div></UiCopy>;
}
