'use client';

import { useQuery } from '@tanstack/react-query';
import { myLevel } from '@/lib/queries/staffroom';
import { LevelBadge } from './Bits';

/** The signed-in teacher's own level as a tag, for the menu and anywhere the teacher's name is shown. Shows nothing until it is known. */
export function MyLevelBadge({ owner, full = false, className = '' }: { owner: string; full?: boolean; className?: string }) {
  const mine = useQuery({ queryKey: ['teacher-level', owner], queryFn: myLevel, staleTime: 5 * 60_000 });
  return mine.data ? <LevelBadge level={mine.data.level} full={full} className={className} /> : null;
}
