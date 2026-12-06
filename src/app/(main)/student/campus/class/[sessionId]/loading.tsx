'use client';

import Link from 'next/link';
import { PageLoading } from '@/components/shared/PageLoading';
import { useSchoolLanguage } from '@/components/school/SchoolUI';

export default function Loading() {
  const { t } = useSchoolLanguage();
  return <>
    <noscript><p className="p-4 text-center">
      <Link href="/student/campus/plaza" prefetch={false} className="underline">{t('To the plaza', '광장으로')}</Link>
    </p></noscript>
    <PageLoading />
  </>;
}
