'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { SsaemAwards } from '@/components/features/teacher/SsaemAwards';
import { useUiLanguage } from '@/lib/i18n/language';

export default function AwardsPage() {
  const { t } = useUiLanguage();
  return <main className="mx-auto w-full max-w-4xl px-4 pb-24 pt-5">
    <Link href="/" className="inline-flex min-h-11 items-center gap-2"><ArrowLeft size={16} />{t('Home', '홈으로')}</Link>
    <SsaemAwards standalone />
  </main>;
}
