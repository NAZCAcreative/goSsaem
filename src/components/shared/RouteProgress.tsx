'use client';

import { useEffect, useRef } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useUiLanguage } from '@/lib/i18n/language';
import css from './RouteProgress.module.css';

/**
 * A gauge along the top of the window while one screen changes to another, so a press is never met with nothing.
 * It starts when a link to another screen is pressed, and when the app itself asks for another screen (a button that
 * moves on, a redirect); it fills slowly while the screen is fetched and runs to the end when the new screen is shown.
 */
export function RouteProgress() {
  const { t } = useUiLanguage();
  const pathname = usePathname(), search = useSearchParams().toString();
  const bar = useRef<HTMLDivElement>(null);
  const state = useRef({ on: false, value: 0, tick: 0, hide: 0, giveUp: 0, fetching: 0 });
  const show = useRef({ start() {}, done() {} });
  useEffect(() => {
    const now = state.current, element = bar.current;
    if (!element) return;
    const paint = () => { element.style.setProperty('--progress', String(now.value)); element.setAttribute('aria-valuenow', String(Math.round(now.value * 100))); };
    const done = () => {
      if (!now.on) return;
      now.on = false; window.clearInterval(now.tick); window.clearTimeout(now.giveUp);
      now.value = 1; paint(); element.dataset.state = 'done';
      now.hide = window.setTimeout(() => { delete element.dataset.state; element.hidden = true; now.value = 0; paint(); }, 320);
    };
    const start = () => {
      window.clearTimeout(now.hide); window.clearTimeout(now.giveUp);
      // A screen that never comes (the line dropped, the same screen again) does not leave the gauge standing.
      now.giveUp = window.setTimeout(done, 15_000);
      if (now.on) return;
      now.on = true; now.value = .08; element.hidden = false; element.dataset.state = 'on'; paint();
      // Quickly at first, then ever more slowly: it never reaches the end before the screen does.
      now.tick = window.setInterval(() => { now.value += (.92 - now.value) * .09; paint(); }, 180);
    };
    show.current = { start, done };
    // A press on a link to another screen of this site.
    const pressed = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download')) return;
      const to = new URL(link.href, window.location.href);
      if (to.origin !== window.location.origin || (to.pathname === window.location.pathname && to.search === window.location.search)) return;
      start();
    };
    // The app asking the server for another screen: this is how a button that moves on, or a redirect, is seen.
    const plain = window.fetch;
    const watched: typeof window.fetch = (input, init) => {
      let screen = false;
      try {
        const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
        screen = (headers.get('rsc') === '1' || headers.has('next-action')) && !headers.has('next-router-prefetch') && headers.get('purpose') !== 'prefetch';
      } catch { /* Not one of ours. */ }
      if (!screen) return plain(input, init);
      now.fetching++; start();
      // When the answer has come and the screen did not change (the same screen was only refreshed), the gauge ends too.
      const settle = () => { now.fetching = Math.max(0, now.fetching - 1); window.setTimeout(() => { if (!now.fetching) done(); }, 400); };
      return plain(input, init).finally(settle);
    };
    window.fetch = watched;
    document.addEventListener('click', pressed);
    return () => { document.removeEventListener('click', pressed); if (window.fetch === watched) window.fetch = plain; window.clearInterval(now.tick); window.clearTimeout(now.hide); window.clearTimeout(now.giveUp); };
  }, []);
  // The new screen is here.
  useEffect(() => { show.current.done(); }, [pathname, search]);
  return <div ref={bar} hidden className={css.bar} role="progressbar" aria-label={t('Loading the next screen', '다음 화면을 불러오는 중')} aria-valuemin={0} aria-valuemax={100} data-route-progress=""><span /></div>;
}
