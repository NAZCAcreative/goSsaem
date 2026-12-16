'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useSchoolLanguage } from './SchoolUI';
import { TopNavigation } from '@/components/shared/TopNavigation';
import { isSchoolWorkspacePath, type SchoolSection } from '@/lib/school-flags';
import { campusPlace } from '@/lib/campus/campus-menu';
import { NextStep } from './NextStep';
import styles from './Workspace.module.css';

export function SchoolShell({ section, path, children }: { section: SchoolSection; path: string; children: ReactNode }) {
  const { lang } = useSchoolLanguage();
  const pane = useRef<HTMLDivElement>(null);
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

  const place = campusPlace(active);
  // Every screen keeps the campus behind it: the painting of the place this menu belongs to.
  const backdrop = { '--campus-backdrop': 'url(/campus/maps/' + place + '/spring.webp)' } as CSSProperties;
  // The menu is the row above on a wide screen and the tabs below on a narrow one; the page itself has none of its own.
  return <UiCopy><div className={styles.shell} data-school-workspace={mode} data-campus-place={place} style={backdrop}>
    <div className={'school-v2 ' + styles.shellHeader} lang={lang}><TopNavigation workspace /></div>
    <div className={styles.workspace}>
      <div className={styles.body} ref={pane} data-school-content="">
        {mode !== 'plaza' && mode !== 'preview' && <NextStep />}
        {mode === 'school' || mode === 'preview'
          ? <div className={'school-v2 ' + styles.frame} lang={lang}>{children}</div>
          : children}
      </div>
    </div>
  </div></UiCopy>;
}
