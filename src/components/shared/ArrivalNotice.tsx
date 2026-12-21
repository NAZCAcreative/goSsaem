'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useUiLanguage } from '@/lib/i18n/language';
import { subscribeToNotifications, type NotificationRow } from '@/lib/queries/notifications';
import { useAuthStore } from '@/stores/auth-store';

const STAY = 7000;

/**
 * Says so at once when something arrives — a message or a notification — wherever the person is on the site: a card
 * at the top that leads to it, and goes away by itself. A message from the room that is open on the screen is not
 * announced; it is already being read.
 */
export function ArrivalNotice() {
  const { t } = useUiLanguage();
  const userId = useAuthStore(state => state.user?.id), pathname = usePathname();
  const [shown, setShown] = useState<NotificationRow[]>([]);
  const here = useRef(pathname);
  here.current = pathname;
  useEffect(() => {
    if (!userId) { setShown([]); return; }
    const timers: number[] = [];
    const stop = subscribeToNotifications(userId, arrived => {
      if (arrived.isRead || (arrived.type === 'chat_message' && arrived.linkUrl && here.current === arrived.linkUrl.split('?')[0])) return;
      setShown(list => [...list.filter(one => one.id !== arrived.id), arrived].slice(-3));
      timers.push(window.setTimeout(() => setShown(list => list.filter(one => one.id !== arrived.id)), STAY));
    });
    return () => { stop(); timers.forEach(timer => window.clearTimeout(timer)); };
  }, [userId]);
  if (!shown.length) return null;
  const close = (id: string) => setShown(list => list.filter(one => one.id !== id));
  return <div className="pointer-events-none fixed inset-x-0 top-[72px] z-[110] flex flex-col items-center gap-2 px-3 sm:items-end sm:px-5" data-arrivals="">
    {shown.map(one => {
      const message = one.type === 'chat_message';
      const body = <>
        <span className={'flex h-10 w-10 shrink-0 items-center justify-center rounded-full ' + (message ? 'bg-primary text-on-primary' : 'bg-primary-fixed text-primary')}><span translate="no" aria-hidden="true" className="material-symbols-outlined text-[22px]">{message ? 'chat' : 'notifications_active'}</span></span>
        <span className="min-w-0 flex-1"><span className="block text-xs font-semibold text-primary">{message ? t('New message', '새 메시지') : t('New notification', '새 알림')}</span><b className="block truncate text-[15px]">{one.title}</b>{one.body && <span className="line-clamp-2 block break-words text-sm text-on-surface-variant">{one.body}</span>}</span>
      </>;
      return <div key={one.id} role="status" data-arrival={one.type} className="pointer-events-auto flex w-full max-w-sm items-start gap-1 rounded-2xl border border-outline-variant bg-surface p-2 shadow-xl animate-[fadeIn_0.15s_ease-out]">
        {one.linkUrl ? <Link href={one.linkUrl} onClick={() => close(one.id)} className="flex min-w-0 flex-1 items-start gap-3 rounded-xl p-2 text-left hover:bg-surface-container-low">{body}</Link> : <div className="flex min-w-0 flex-1 items-start gap-3 p-2">{body}</div>}
        <button type="button" onClick={() => close(one.id)} aria-label={t('Close', '닫기')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container-low"><span translate="no" aria-hidden="true" className="material-symbols-outlined text-[20px]">close</span></button>
      </div>;
    })}
  </div>;
}
