'use client';

import { useCallback, useEffect, useRef } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import { useQuery } from '@tanstack/react-query';
import { loadLessonRoom, type LessonRoom } from '@/lib/campus/lesson-room';

export function useLessonRoom(sessionId: string, initial?: LessonRoom) {
  const query = useQuery({
    queryKey: ['lesson-room', sessionId],
    queryFn: ({ signal }) => loadLessonRoom(sessionId, signal),
    initialData: initial,
    staleTime: 0,
    gcTime: 0,
    refetchInterval: 30_000,
  });
  const { refetch } = query;
  // React Query handles tab visibility. A window can also regain focus while still visible.
  useEffect(() => {
    const onFocus = () => { if (!document.hidden) void refetch({ cancelRefetch: false }); };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refetch]);
  // What one person changes in the room (the board, a memo, the teacher's room style) reaches the others at once, not at the next read.
  const line = useRef<RealtimeChannel | null>(null);
  useEffect(() => {
    const supabase = createClient();
    const room = line.current = supabase.channel('campus-class-room-' + sessionId, { config: { broadcast: { self: false } } });
    room.on('broadcast', { event: 'changed' }, () => { void refetch({ cancelRefetch: false }); }).subscribe();
    return () => { line.current = null; void supabase.removeChannel(room); };
  }, [sessionId, refetch]);
  /** Reads the room again and tells everyone else in it to do the same. */
  const reload = useCallback(async () => {
    // The change is already saved when this is called, so the others are told first and do not wait for this page's own read.
    if (line.current?.state === 'joined') void line.current.send({ type: 'broadcast', event: 'changed', payload: {} });
    return refetch();
  }, [refetch]);
  return { ...query, reload };
}
