'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { countUnreadChatMessages } from '@/lib/queries/chat';
import { useAuthStore } from '@/stores/auth-store';

/**
 * How many chat messages the signed-in person has not read, kept up to date as messages arrive and are read. The menus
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
    const supabase = createClient();
    // The database only sends the rows this person may see: messages of their own chat rooms.
    const channel = supabase.channel('unread-messages-' + userId + '-' + Math.random().toString(36).slice(2))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_messages' }, soon).subscribe();
    window.addEventListener('focus', soon);
    return () => { alive = false; window.clearTimeout(timer); window.removeEventListener('focus', soon); void supabase.removeChannel(channel); };
  }, [userId, pathname]);
  return count;
}
