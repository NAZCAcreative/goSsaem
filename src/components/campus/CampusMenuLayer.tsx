'use client';

import { useCallback, useEffect, useState, type MouseEvent } from 'react';
import { BookOpen, CalendarDays, Compass, ExternalLink, MessageCircle, UserRound, X } from 'lucide-react';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import { CAMPUS_MENU } from '@/lib/campus/campus-menu';
import hud from './CampusHud.module.css';

const icons: Record<string, typeof Compass> = { find: Compass, lessons: CalendarDays, chat: MessageCircle, record: BookOpen, settings: UserRound };

/**
 * School menus open in a layer over the map instead of replacing it, so the map never has to load again.
 * `link(href)` goes on a menu link: a plain click opens the layer, a modified click still opens a new tab.
 */
export function useMenuLayer() {
  const [href, setHref] = useState<string | null>(null);
  const close = useCallback(() => setHref(null), []);
  const link = useCallback((target: string, after?: () => void) => ({
    href: target,
    onClick: (event: MouseEvent) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button) return;
      event.preventDefault();
      after?.();
      setHref(target);
    },
  }), []);
  return { href, open: setHref, close, link };
}

/** `guest`: someone not signed in sees only the menus that need no account. */
export function CampusMenuLayer({ layer, guest = false }: { layer: ReturnType<typeof useMenuLayer>; guest?: boolean }) {
  const { t } = useSchoolLanguage();
  const { href, open, close } = layer;
  // The page stays loaded after the layer closes, so opening the same menu again is instant.
  const [page, setPage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (href && href !== page) { setPage(href); setLoading(true); }
  }, [href, page]);
  useEffect(() => {
    if (!href) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.stopPropagation(); close(); } };
    // A page inside the layer that leads back to a map (the plaza, a room, the gate) asks this window to go there.
    const onMessage = (event: MessageEvent) => {
      const go = event.origin === window.location.origin && event.data?.source === 'campus-layer' ? event.data.go : null;
      if (typeof go !== 'string' || !go.startsWith('/') || go.startsWith('//')) return;
      setPage(null);
      close();
      if (go.split('?')[0] !== window.location.pathname) window.location.assign(go);
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('message', onMessage);
    return () => { window.removeEventListener('keydown', onKey, true); window.removeEventListener('message', onMessage); };
  }, [href, close]);

  if (!page) return null;
  return <div className={hud.layer} hidden={!href} role="dialog" aria-modal="true" aria-label={t('School menu', '학교 메뉴')} data-menu-layer="">
    <button type="button" className={hud.layerShade} onClick={close} aria-label={t('Close', '닫기')} tabIndex={-1} />
    <section className={hud.panel + ' ' + hud.layerPanel}>
      <header className={hud.layerHead}>
        <nav className={hud.layerTabs} aria-label={t('School menu', '학교 메뉴')}>{CAMPUS_MENU.filter(item => !guest || !item.members).map(item => {
          const Icon = icons[item.key] ?? Compass;
          return <button key={item.href} type="button" aria-current={page === item.href ? 'page' : undefined} onClick={() => open(item.href)}>
            <Icon size={16} aria-hidden /><span>{t(item.en, item.ko)}</span></button>;
        })}</nav>
        <a className={hud.layerTool} href={page} title={t('Open as a full page', '전체 화면으로 열기')} aria-label={t('Open as a full page', '전체 화면으로 열기')}><ExternalLink size={16} aria-hidden /></a>
        <button type="button" className={hud.layerTool} onClick={close} aria-label={t('Close', '닫기')} data-menu-layer-close=""><X size={18} aria-hidden /></button>
      </header>
      <div className={hud.layerBody} aria-busy={loading}>
        {loading && <p className={hud.layerLoading} role="status">{t('Opening…', '여는 중…')}</p>}
        <iframe key={page} src={page} title={t('School menu', '학교 메뉴')} onLoad={() => setLoading(false)} />
      </div>
    </section>
  </div>;
}
