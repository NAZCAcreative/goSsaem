'use client';

import Link from 'next/link';
import { PageLoading } from '@/components/shared/PageLoading';
import { PLAZA_OPEN, STUDENT_HOME } from '@/lib/campus/campus-menu';
import { useSchoolLanguage } from '@/components/school/SchoolUI';

export default function Loading() {
  const { t } = useSchoolLanguage();
  return <>
    <noscript><p className="p-4 text-center">
      <Link href={STUDENT_HOME} prefetch={false} className="underline">{PLAZA_OPEN ? t('To the plaza', '광장으로') : t('To the dorm', '기숙사로')}</Link>
    </p></noscript>
    <PageLoading />
  </>;
}
