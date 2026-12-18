'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Fragment, useEffect, useMemo, useRef } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useAuthStore } from '@/stores/auth-store';

/**
 * The profile kept on this device from the last visit, if it is this account's. A page then knows who is signed in at
 * once, without waiting for two trips to the server; the server is still asked right after, and its answer replaces this.
 * It only decides what the page draws: what the account may read or change is decided by the database.
 */
function applyKeptProfile(id: string) {
  const now = useAuthStore.getState();
  if (now.user?.id === id && now.isHydrated) return true;
  try {
    const kept = (JSON.parse(window.localStorage.getItem('vora-auth') ?? 'null') as { state?: { user?: { id?: unknown; role?: unknown } | null } } | null)?.state?.user;
    if (!kept || kept.id !== id || (kept.role !== 'student' && kept.role !== 'teacher' && kept.role !== 'admin')) return false;
    useAuthStore.setState({ user: kept as NonNullable<ReturnType<typeof useAuthStore.getState>['user']>, isAuthenticated: true, isHydrated: true, authError: null });
    return true;
  } catch { return false; }
}

function AuthHydrator() {
  const syncUser = useAuthStore((s) => s.syncUser);
  useEffect(() => {
    let cancelled = false;
    let eventVersion = 0;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    let watchdog: ReturnType<typeof setTimeout>;
    const armWatchdog = () => {
      clearTimeout(watchdog);
      watchdog = setTimeout(() => {
        if (cancelled) return;
        useAuthStore.getState().failHydration('로그인 상태 확인이 지연되고 있습니다. 다시 시도해주세요.');
      }, 8000);
    };
    armWatchdog();
    const supabase = createClient();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      // SIGNED_IN also fires when an existing session regains focus.
      const current = useAuthStore.getState();
      if ((_event === 'SIGNED_IN' || _event === 'TOKEN_REFRESHED' || _event === 'INITIAL_SESSION') && session?.user.id &&
        current.isAuthenticated && !current.authError && current.user?.id === session.user.id) return;
      eventVersion++;
      armWatchdog();
      // Known from the last visit: the page goes on at once, and the profile is read again behind it.
      if (session?.user.id && !useAuthStore.getState().user) applyKeptProfile(session.user.id);
      // Clear a previous account synchronously; defer requests outside Supabase's auth lock.
      if (useAuthStore.getState().user?.id !== session?.user.id) {
        useAuthStore.setState({ user: null, isAuthenticated: false, isHydrated: false });
      }
      const version = eventVersion;
      const timer = setTimeout(() => {
        timers.delete(timer);
        if (!cancelled && version === eventVersion) void syncUser(session?.user.id || null).catch(() => {}).finally(() => {
          if (version === eventVersion) clearTimeout(watchdog);
        });
      }, 0);
      timers.add(timer);
    });
    const initialVersion = eventVersion;
    // The session kept in the browser says who this is without a trip to the server. Nobody signed in: known at once.
    // Signed in: the kept profile is used at once, and the server confirms the account and the profile behind it.
    void supabase.auth.getSession().then(({ data: kept }) => {
      const id = kept.session?.user.id;
      if (cancelled || initialVersion !== eventVersion) return;
      if (!id) return syncUser(null);
      applyKeptProfile(id);
      return supabase.auth.getUser().then(({ data, error }) => {
        if (error) throw error;
        if (!cancelled && initialVersion === eventVersion) return syncUser(data.user?.id || null);
      });
    }).catch(() => {
      if (!cancelled && initialVersion === eventVersion) useAuthStore.getState().failHydration('로그인 서버에 연결하지 못했습니다. 다시 시도해주세요.');
    }).finally(() => { if (initialVersion === eventVersion) clearTimeout(watchdog); });
    return () => { cancelled = true; clearTimeout(watchdog); timers.forEach(clearTimeout); subscription.unsubscribe(); };
  }, [syncUser]);

  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const userId = useAuthStore(s => s.user?.id);
  const queryClient = useMemo(() => new QueryClient({
    defaultOptions: {
      queries: { staleTime: 60 * 1000, retry: 1 },
    },
  // A new cache per identity prevents cross-account data reuse.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [userId]);
  useEffect(() => () => { void queryClient.cancelQueries(); queryClient.clear(); }, [queryClient]);
  // The pages start over when the account changes, so nothing of one account is left on screen for the next. Learning
  // who is signed in on arrival is not a change: starting over then would show the loading sign a second time, and
  // React holds a page back 0.3 s after such a sign.
  const hydrated = useAuthStore(s => s.isHydrated), seen = useRef({ id: userId, settled: hydrated, turn: 0 });
  if (seen.current.id !== userId) { if (seen.current.settled) seen.current.turn++; seen.current.id = userId; }
  seen.current.settled = hydrated;

  return (
    <QueryClientProvider client={queryClient}>
      <AuthHydrator />
      <Fragment key={seen.current.turn}>{children}</Fragment>
    </QueryClientProvider>
  );
}
