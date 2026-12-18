'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import styles from './RoomPages.module.css';

/** A page of the student menu, opened over the room. */
export type RoomPage = { href: string; title: string };
/** The menu entries that open over the room instead of leaving it. */
export const ROOM_PAGE_KEYS = ['find', 'lessons', 'chat'] as const;
const BOOKINGS = '/student/bookings', CHAT = '/student/chat', OPEN = 'student-room-open', FRAME = 'student-room-page', RETURN = 'student-room-return';

/** Asked by a menu outside the room's own header (the tabs along the bottom of a phone): open this page over the room. */
export function openOverRoom(page: RoomPage) { window.dispatchEvent(new CustomEvent<RoomPage>(OPEN, { detail: page })); }

/** The page a menu asked to open over the room, if any, and the way to open and close one. */
export function useRoomPage() {
  const [page, setPage] = useState<RoomPage | null>(null);
  useEffect(() => {
    const open = (event: Event) => setPage((event as CustomEvent<RoomPage>).detail);
    window.addEventListener(OPEN, open);
    return () => window.removeEventListener(OPEN, open);
  }, []);
  return [page, setPage] as const;
}

/**
 * Pages of the school slid up over the room: finding a class, one's lessons, messages. The room stays behind, so closing
 * the layer is coming home. The page inside is the real one, with its own header and menu left out.
 *
 * A page takes a moment to start, so the ones in `warm` are started quietly once the room has settled, one after
 * another, and they are kept. Opening the layer then shows a page that is already there.
 */
export function RoomPageLayer({ page, onClose, warm = [], closeLabel }: { /** The page to show; null while the layer is down. */ page: RoomPage | null; onClose: () => void; /** Pages to have ready before they are asked for. */ warm?: RoomPage[];
  /** What closing leads back to, when it is not the dorm. */ closeLabel?: string }) {
  const { t } = useSchoolLanguage();
  const dialog = useRef<HTMLDialogElement>(null), frames = useRef(new Map<string, HTMLIFrameElement>());
  const [kept, setKept] = useState<{ href: string; title: string; turn: number; ready: boolean }[]>([]);
  const keep = useCallback((next: RoomPage) => setKept(list => list.some(item => item.href === next.href) ? list : [...list, { ...next, turn: 0, ready: false }]), []);
  // Warming: one page at a time, the next when the one before has arrived. Not on a device that asked to save data or has little memory.
  const warmKey = warm.map(item => item.href).join(' '), warmList = useRef(warm);
  warmList.current = warm;
  const shown = page?.href ?? null, wasShown = useRef<string | null>(null);
  useLayoutEffect(() => {
    const el = dialog.current!;
    if (shown) { if (!el.open) el.showModal(); } else if (el.open) el.close();
  }, [shown]);
  useEffect(() => { if (page) keep(page); }, [page, keep]);
  // Coming down: the kept pages stay as they are, ready to be shown again at once. Only the list of one's lessons is
  // loaded afresh, out of sight, after a page where a lesson can be booked was open. A page opened once
  // from somewhere else (a lesson from the news) is let go.
  useEffect(() => {
    const left = wasShown.current;
    // A page that was walked away from inside the layer (search → booking → payment) starts again from its own first
    // screen: opened later, it would otherwise still show the step it was left on, which may no longer exist.
    const strayed = (href: string) => {
      try { const at = frames.current.get(href)?.contentWindow?.location; return !!at && at.pathname !== 'blank' && at.pathname + at.search !== href && at.pathname !== href.split('?')[0]; }
      catch { return true; }
    };
    if (left && !shown) setKept(list => list.filter(item => warmList.current.some(page => page.href === item.href))
      .map(item => (item.href === BOOKINGS && left !== BOOKINGS && left !== CHAT) || (item.href === left && strayed(item.href)) ? { ...item, turn: item.turn + 1, ready: false } : item));
    wasShown.current = shown;
  }, [shown]);
  const waiting = kept.some(item => !item.ready), [settled, setSettled] = useState(false);
  useEffect(() => { const timer = window.setTimeout(() => setSettled(true), 3500); return () => window.clearTimeout(timer); }, []);
  useEffect(() => {
    if (!settled || waiting || shown) return;
    const device = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
    if (device.connection?.saveData || (device.deviceMemory ?? 8) < 4) return;
    const next = warmList.current.find(item => !kept.some(have => have.href === item.href));
    if (next) keep(next);
  }, [settled, waiting, shown, kept, warmKey, keep]);
  useEffect(() => {
    // The page inside says when it wants the room back (Escape pressed in it).
    const back = (event: MessageEvent) => { if (shown && event.origin === location.origin && event.source === frames.current.get(shown)?.contentWindow && event.data?.source === RETURN) onClose(); };
    window.addEventListener('message', back);
    return () => window.removeEventListener('message', back);
  }, [onClose, shown]);
  const ready = kept.find(item => item.href === shown)?.ready ?? false;
  return <dialog ref={dialog} className={styles.layer} aria-label={page?.title} onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target === dialog.current) onClose(); }} data-room-page={shown ?? undefined}>
    <div className={styles.sheet}>
      <header><i aria-hidden="true" /><h2>{page?.title}</h2>
        <button type="button" onClick={onClose} aria-label={closeLabel ?? t('Close and return to the dorm', '닫고 기숙사로 돌아가기')} title={closeLabel} data-room-page-close=""><X size={20} aria-hidden /></button></header>
      <div className={styles.body}>
        {shown && !ready && <p className={styles.wait} role="status">{t('Opening…', '여는 중…')}</p>}
        {kept.map(item => <iframe key={item.href + ' ' + item.turn} ref={el => { if (el) frames.current.set(item.href, el); }} name={FRAME} title={item.title} src={item.href} hidden={item.href !== shown}
          onLoad={() => setKept(list => list.map(other => other.href === item.href && other.turn === item.turn ? { ...other, ready: true } : other))} data-ready={item.ready || undefined} />)}
      </div>
    </div>
  </dialog>;
}
