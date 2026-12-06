'use client';

import { useEffect } from 'react';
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
  return query;
}
