'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { DoorOpen } from 'lucide-react';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import { lessonRoomHref } from '@/lib/campus/classroom';
import { roomDoorRoute, roomPlan } from '@/lib/campus/room-maps';
import { studentHomeFor } from '@/lib/campus/campus-menu';
import { usePlazaOpen } from '@/lib/sitePlaces';


function ClassroomNotice({ href, redirect, message, action }: { href: string; redirect: boolean; message: string; action: string }) {
  const { t } = useSchoolLanguage();
  // A direct request may already be streaming the classroom's loading screen.
  // Leave that document after hydration instead of redirecting the pending route.
  useEffect(() => { if (redirect) window.location.replace(href); }, [redirect, href]);

  return <main className="school-v2 grid min-h-dvh place-content-center gap-4 px-6">
    <h1 className="font-headline text-xl font-bold">{t('Classroom', '교실')}</h1>
    <p role="status">{message}</p>
    <Link href={href} replace prefetch={false} className="school-button justify-self-start"><DoorOpen size={15} aria-hidden />{action}</Link>
  </main>;
}

export function ClosedClassRoom({ returnToPlaza = false }: { returnToPlaza?: boolean }) {
  const plazaIsOpen = usePlazaOpen(), studentHome = studentHomeFor(plazaIsOpen);
  const { t } = useSchoolLanguage();
  const exit = roomPlan('classroom').doors.exit;
  return <ClassroomNotice href={returnToPlaza || !plazaIsOpen ? studentHome : roomDoorRoute('classroom', 'exit')} redirect={returnToPlaza}
    action={!plazaIsOpen ? t('To the dorm', '기숙사로') : returnToPlaza ? t('To the plaza', '광장으로') : t(exit.en, exit.ko)}
    message={returnToPlaza
      ? t('This classroom is open to students booked for this lesson.', '이 교실은 이 수업을 예약한 학생이 이용할 수 있어요.')
      : t('Your booking for this lesson is no longer active, so the classroom is closed to you.', '이 수업 예약이 더 이상 유효하지 않아 교실에 머물 수 없어요.')} />;
}

export function OpenBookedClassroom({ sessionId }: { sessionId?: string }) {
  const { t } = useSchoolLanguage();
  return <ClassroomNotice href={sessionId ? lessonRoomHref(sessionId) : '/student/bookings'} redirect
    message={sessionId ? t('Entering your classroom…', '신청한 수업 교실로 이동하고 있어요.') : t('Choose a classroom from your bookings.', '내 예약에서 들어갈 수업 교실을 골라 주세요.')}
    action={sessionId ? t('Go to classroom', '교실 가기') : t('My bookings', '내 예약')} />;
}
