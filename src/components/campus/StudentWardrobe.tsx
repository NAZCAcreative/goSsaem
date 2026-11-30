'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import type { SchoolStudent } from '@/lib/school-identity';
import { ProfileFlag } from '@/components/shared/ProfileFlag';
import { OwnedWardrobe } from './OwnedWardrobe';
import styles from './AvatarSettingsCard.module.css';

export function StudentWardrobe({ student }: { student: SchoolStudent }) {
  const router = useRouter();
  return <UiCopy><main className={styles.wardrobe} aria-labelledby="wardrobe-title">
    <Link href="/account" className={styles.back}><ArrowLeft size={16} />설정</Link>
    <div className={styles.heading}>
      <h1 id="wardrobe-title">내 아바타</h1>
      <div className={styles.name}><strong translate="no">{student.name}</strong><ProfileFlag flag={student.displayFlag} /></div>
    </div>
    <OwnedWardrobe owner={student.id} onClose={() => router.push('/account')} />
  </main></UiCopy>;
}
