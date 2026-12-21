'use client';

import Link from 'next/link';
import { PageLoading } from '@/components/shared/PageLoading';
import { studentHomeFor } from '@/lib/campus/campus-menu';
import { usePlazaOpen } from '@/lib/sitePlaces';
import { useSchoolLanguage } from '@/components/school/SchoolUI';

export default function Loading() {
  const plazaIsOpen = usePlazaOpen(), studentHome = studentHomeFor(plazaIsOpen);
  const { t } = useSchoolLanguage();
  return <>
    <noscript><p className="p-4 text-center">
      <Link href={studentHome} prefetch={false} className="underline">{plazaIsOpen ? t('To the plaza', '광장으로') : t('To the dorm', '기숙사로')}</Link>
    </p></noscript>
    <PageLoading />
  </>;
}
