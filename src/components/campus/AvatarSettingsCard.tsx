'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Flag, Shirt } from 'lucide-react';
import { readAvatarLook } from '@/lib/campus/plaza-avatar';
import { ProfileFlag } from '@/components/shared/ProfileFlag';
import type { Profile } from '@/types';
import { AvatarSprite } from './PlazaAvatar';
import styles from './AvatarSettingsCard.module.css';

export function useStudentAvatar(id?: string) {
  return useQuery({
    queryKey: ['campus-avatar', id], enabled: Boolean(id), staleTime: 0,
    queryFn: async ({ signal }) => {
      const response = await fetch('/api/campus/avatar', { cache: 'no-store', signal });
      if (!response.ok) throw new Error('아바타를 불러오지 못했습니다.');
      return readAvatarLook(await response.json());
    },
  });
}

export function AvatarSettingsCard({ student }: { student: Profile }) {
  const { data: look } = useStudentAvatar(student.id);
  return <UiCopy><section className={styles.card} aria-labelledby="account-avatar-title">
    <div className={styles.preview} aria-hidden="true">
      {look ? <AvatarSprite look={look} resolution={160} /> : <Shirt size={35} />}
    </div>
    <div className={styles.info}>
      <h2 id="account-avatar-title">내 아바타</h2>
      <div className={styles.name}><strong translate="no">{student.name}</strong><ProfileFlag flag={student.displayFlag} /></div>
      <div className={styles.links}>
        <Link href="/student/profile/avatar" prefetch={false}><Shirt size={16} />옷장 열기<ChevronRight size={15} /></Link>
        <Link href="/student/profile/avatar/shop" prefetch={false}>캠퍼스 상점</Link>
        <Link href="/student/profile/edit#profile-flag"><Flag size={16} />국기 공개 설정</Link>
      </div>
    </div>
  </section></UiCopy>;
}
