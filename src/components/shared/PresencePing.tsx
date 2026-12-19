'use client';

import { useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useAuthStore } from '@/stores/auth-store';

const EVERY = 120_000;

/**
 * Says "here" for the person signed in, every two minutes while the page is in view and when they come back to it,
 * so the administrators can see how many people are on the site. Shows nothing; a tab left in the background is silent.
 */
export function PresencePing() {
  const userId = useAuthStore(state => state.user?.id);
  useEffect(() => {
    if (!userId) return;
    let last = 0;
    const ping = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < EVERY / 2) return;
      last = Date.now();
      void Promise.resolve(createClient().rpc('presence_ping')).then(() => undefined, () => undefined);
    };
    ping();
    // A little apart for each browser, so everyone does not ask in the same second.
    const timer = window.setInterval(ping, EVERY + Math.round(Math.random() * 15_000));
    document.addEventListener('visibilitychange', ping);
    window.addEventListener('focus', ping);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', ping); window.removeEventListener('focus', ping); };
  }, [userId]);
  return null;
}
