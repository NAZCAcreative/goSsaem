'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { DoorOpen } from 'lucide-react';
import { useSchoolLanguage } from '@/components/school/SchoolUI';

const plaza = '/student/campus/plaza';

export function ClosedClassRoom({ returnToPlaza = false }: { returnToPlaza?: boolean }) {
  const { t } = useSchoolLanguage();
  // A direct request may already be streaming the classroom's loading screen.
  // Leave that document after hydration instead of redirecting the pending route.
  useEffect(() => { if (returnToPlaza) window.location.replace(plaza); }, [returnToPlaza]);

  return <main className="school-v2 grid min-h-dvh place-content-center gap-4 px-6">
    <h1 className="font-headline text-xl font-bold">{t('Classroom', '교실')}</h1>
    <p role="status">{returnToPlaza
      ? t('This classroom is open to students booked for this lesson.', '이 교실은 이 수업을 예약한 학생이 이용할 수 있어요.')
      : t('Your booking for this lesson is no longer active, so the classroom is closed to you.', '이 수업 예약이 더 이상 유효하지 않아 교실에 머물 수 없어요.')}</p>
    <Link href={plaza} replace prefetch={false} className="school-button justify-self-start"><DoorOpen size={15} aria-hidden />{t('To the plaza', '광장으로')}</Link>
  </main>;
}
