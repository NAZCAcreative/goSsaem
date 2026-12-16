'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import { loadClassRun, setClassRun, type ClassRun } from '@/lib/campus/lesson-class';

/**
 * Whether the teacher has started this lesson's class. Everyone in the classroom reads it from the database; the
 * teacher's change is also called out to the room, so the others read again at once and do not wait for the next look.
 */
export function useLessonClass(sessionId: string) {
  const key = ['lesson-class', sessionId], cache = useQueryClient();
  const query = useQuery({ queryKey: key, queryFn: () => loadClassRun(sessionId), staleTime: 0, refetchInterval: 15_000 });
  const { refetch } = query, line = useRef<RealtimeChannel | null>(null);
  useEffect(() => {
    const supabase = createClient();
    const room = line.current = supabase.channel('campus-class-run-' + sessionId, { config: { broadcast: { self: false } } });
    room.on('broadcast', { event: 'changed' }, () => { void refetch(); }).subscribe();
    return () => { line.current = null; void supabase.removeChannel(room); };
  }, [sessionId, refetch]);
  const [busy, setBusy] = useState(false);
  /** Starts or ends the class. False when the database refused. */
  const change = useCallback(async (on: boolean) => {
    setBusy(true);
    try {
      const run = await setClassRun(sessionId, on);
      if (!run) return false;
      cache.setQueryData<ClassRun>(['lesson-class', sessionId], run);
      if (line.current?.state === 'joined') void line.current.send({ type: 'broadcast', event: 'changed', payload: {} });
      return true;
    } finally { setBusy(false); }
  }, [sessionId, cache]);
  return { run: query.data, change, busy };
}
