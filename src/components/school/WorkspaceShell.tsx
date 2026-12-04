'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import Link from 'next/link';
import { BookOpen, CalendarDays, ChevronDown, Compass, DoorOpen, MapPin, MessageCircle, UserRound } from 'lucide-react';
import { useSchoolLanguage } from './SchoolUI';
import { TopNavigation } from '@/components/shared/TopNavigation';
import { isSchoolWorkspacePath, type SchoolSection } from '@/lib/school-flags';
import { CAMPUS_MENU, campusPlace } from '@/lib/campus/campus-menu';
import { useAuthStore } from '@/stores/auth-store';
import styles from './Workspace.module.css';

const icons: Partial<Record<SchoolSection, typeof Compass>> = { find: Compass, lessons: CalendarDays, chat: MessageCircle, record: BookOpen, settings: UserRound };

/** The campus menu: back to the map first, then only what a student needs for lessons. */
function SchoolSidebar({ active, onSelect }: { active: SchoolSection; onSelect: () => void }) {
  const { t } = useSchoolLanguage();
  const student = useAuthStore(state => state.user?.role === 'student');
  const place = campusPlace(active);
  return <UiCopy><nav className={styles.sideLinks} aria-label={t('Campus menu', '캠퍼스 메뉴')}>
    <p className={styles.place}><MapPin size={14} aria-hidden />{t(place.placeEn, place.placeKo)}</p>
    <Link className={styles.toCampus} href={student ? '/student/campus/plaza' : '/student'} onNavigate={onSelect} data-to-campus=""><DoorOpen size={17} aria-hidden />{student ? t('Back to the plaza', '광장으로 나가기') : t('To the school gate', '교문으로 가기')}</Link>
    {CAMPUS_MENU.filter(item => student || !item.members).map(({ key, en, ko, href }) => {
      const Icon = icons[key] ?? Compass;
      return <Link key={key} href={href} onNavigate={onSelect} aria-current={key === active ? 'page' : undefined}><Icon size={17} aria-hidden />{t(en, ko)}</Link>;
    })}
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

  function select() {
    if (mobileMenu.current) mobileMenu.current.open = false;
    setNews(false);
  }
  const place = campusPlace(active);
  // Every screen keeps the campus behind it: the painting of the place this menu belongs to.
  const backdrop = { '--campus-backdrop': 'url(/campus/maps/' + place.place + '/spring.webp)' } as CSSProperties;
  return <UiCopy><div className={styles.shell} data-school-workspace={mode} data-campus-place={place.place} style={backdrop}>
    <div className={'school-v2 ' + styles.shellHeader} lang={lang}><TopNavigation workspace /></div>
    <div className={styles.workspace}>
      <aside className={styles.side} data-school-sidebar="" lang={lang}><SchoolSidebar active={active} onSelect={select} /></aside>
      <div className={styles.body} ref={pane} data-school-content="">
        {(mode === 'school' || mode === 'service') && <details ref={mobileMenu} className={styles.mobileMenu} lang={lang}>
          <summary><span><MapPin size={14} aria-hidden />{t(place.placeEn, place.placeKo)}</span>{t('Campus menu', '캠퍼스 메뉴')}<ChevronDown size={16} aria-hidden /></summary>
          <SchoolSidebar active={active} onSelect={select} />
        </details>}
        {mode === 'school' || mode === 'preview'
          ? <div className={'school-v2 ' + styles.frame} lang={lang}>{children}</div>
          : children}
      </div>
    </div>
  </div></UiCopy>;
}
