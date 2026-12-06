'use client';

import Link from 'next/link';
import { createContext, useContext, useEffect, useReducer, type ReactNode } from 'react';
import { useUiLanguage } from '@/lib/i18n/language';
import { canVisitClassroom, lessonRoomHref, type ClassroomBooking } from '@/lib/campus/classroom';

const CampusClassroomsOpen = createContext(false);

export function CampusClassroomAvailability({ open, children }: { open: boolean; children: ReactNode }) {
  return <CampusClassroomsOpen.Provider value={open}>{children}</CampusClassroomsOpen.Provider>;
}

export function LessonRoomLink({ booking, className }: { booking: ClassroomBooking & { sessionId: string }; className: string }) {
  const open = useContext(CampusClassroomsOpen);
  const { t } = useUiLanguage();
  const [, refresh] = useReducer((tick: number) => tick + 1, 0);
  const visible = open && canVisitClassroom(booking);
  const deadline = booking.status === 'pending_payment' && booking.expiresAt
    ? Math.min(Date.parse(booking.expiresAt), Date.parse(booking.scheduledAt)) : null;
  useEffect(() => {
    if (!visible || deadline === null) return;
    const timer = window.setTimeout(refresh, Math.max(0, deadline - Date.now()));
    return () => window.clearTimeout(timer);
  }, [visible, deadline]);
  if (!visible) return null;
  return <Link className={className} href={lessonRoomHref(booking.sessionId)} prefetch={false} data-class-room="">
    {t('Visit classroom', '우리 반 교실 가기')}
  </Link>;
}
