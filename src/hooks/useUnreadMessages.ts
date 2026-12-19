'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { countUnreadChatMessages } from '@/lib/queries/chat';
import { useAuthStore } from '@/stores/auth-store';

const UNREAD_PACE = 90_000;
/** A page that has just read or sent messages says so with this event on the window, and the count is taken again at once. */
export const UNREAD_CHANGED = 'gossaem:unread-changed';

/**
 * How many chat messages the signed-in person has not read, taken again every minute and a half and whenever the page is looked at or changed. The menus
 * show it on their "messages" entry, so a new message is seen wherever one is.
 */
export function useUnreadMessages() {
  const userId = useAuthStore(state => state.user?.id), pathname = usePathname();
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!userId) { setCount(0); return; }
    let alive = true, timer = 0;
    const read = () => { void countUnreadChatMessages().then(next => { if (alive) setCount(next); }).catch(() => {}); };
    // Several changes at once (a room being read marks many messages) are counted once.
    const soon = () => { window.clearTimeout(timer); timer = window.setTimeout(read, 250); };
    read();
    // Asked again every minute and a half while the page is looked at, and whenever it is looked at again. No live line
    // is held for it: those are kept for chat, classrooms and video, where a second matters.
    const beat = window.setInterval(() => { if (document.visibilityState === 'visible') read(); }, UNREAD_PACE + Math.round(Math.random() * 8000));
    const back = () => { if (document.visibilityState === 'visible') soon(); };
    window.addEventListener('focus', back); document.addEventListener('visibilitychange', back); window.addEventListener(UNREAD_CHANGED, soon);
    return () => { alive = false; window.clearTimeout(timer); window.clearInterval(beat); window.removeEventListener('focus', back); document.removeEventListener('visibilitychange', back); window.removeEventListener(UNREAD_CHANGED, soon); };
  }, [userId, pathname]);
  return count;
}
