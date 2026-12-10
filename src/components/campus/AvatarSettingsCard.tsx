'use client';
import { AVATAR_SHOP_OPEN } from '@/lib/school-flags';
import { UiCopy } from '@/lib/i18n/UiCopy';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Flag, Shirt } from 'lucide-react';
import { readAvatarLook } from '@/lib/campus/plaza-avatar';
import { readCharacterLook, type CharacterLook } from '@/lib/campus/character-look';
import { watchCharacterChanges } from '@/lib/campus/character-signal';
import { CharacterPortrait } from './CharacterView';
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

/** The student's own code-built character, once they have made one. */
export function useStudentCharacter(id?: string, initialCharacter?: CharacterLook | null) {
  const queries = useQueryClient();
  // Saved in another tab or on another device: this page shows it, and passes it on to the people around.
  useEffect(() => id ? watchCharacterChanges(changed => { if (changed === id) void queries.invalidateQueries({ queryKey: ['campus-character', id] }); }) : undefined, [id, queries]);
  return useQuery({
    queryKey: ['campus-character', id], enabled: Boolean(id), staleTime: 0,
    initialData: initialCharacter,
    queryFn: async ({ signal }) => {
      const response = await fetch('/api/campus/avatar?view=character', { cache: 'no-store', signal });
      if (!response.ok) throw new Error('아바타를 불러오지 못했습니다.');
      return readCharacterLook(await response.json());
    },
  });
}

/** The characters of other students on the same map, by student id. Looked up as soon as one of them saves a new character, and again now and then in case that signal was missed. */
export function usePeerCharacters(ids: string[]) {
  const list = [...ids].sort().join(',');
  const queries = useQueryClient();
  useEffect(() => list ? watchCharacterChanges(changed => { if (list.split(',').includes(changed)) void queries.invalidateQueries({ queryKey: ['campus-characters'] }); }) : undefined, [list, queries]);
  const lastBatch = useRef<Record<string, CharacterLook | null>>({});
  const { data } = useQuery({
    queryKey: ['campus-characters', list], enabled: list.length > 0, staleTime: 10_000, gcTime: 0, refetchInterval: 20_000,
    queryFn: async ({ signal }) => {
      const response = await fetch('/api/campus/avatar?view=characters&ids=' + list, { cache: 'no-store', signal });
      if (!response.ok) throw new Error('아바타를 불러오지 못했습니다.');
      const values = await response.json() as Record<string, unknown>;
      const looks: Record<string, CharacterLook | null> = {};
      for (const id of ids) looks[id] = readCharacterLook(values[id]);
      return looks;
    },
  });
  // A student joining changes the batch key. Keep the known classmates on screen
  // even if that new batch is still loading or needs to be retried.
  useEffect(() => { if (data) lastBatch.current = data; }, [data]);
  return data ?? lastBatch.current;
}

export function AvatarSettingsCard({ student }: { student: Profile }) {
  const { data: look } = useStudentAvatar(student.id), { data: character } = useStudentCharacter(student.id);
  return <UiCopy><section className={styles.card} aria-labelledby="account-avatar-title">
    <div className={styles.preview} aria-hidden="true">
      {character ? <CharacterPortrait look={character} view="full" /> : character === null && look ? <AvatarSprite look={look} resolution={160} /> : <Shirt size={35} />}
    </div>
    <div className={styles.info}>
      <h2 id="account-avatar-title">내 아바타</h2>
      <div className={styles.name}><strong translate="no">{student.name}</strong><ProfileFlag flag={student.displayFlag} /></div>
      <div className={styles.links}>
        <Link href="/student/profile/avatar" prefetch={false}><Shirt size={16} />캐릭터 꾸미기<ChevronRight size={15} /></Link>
        {AVATAR_SHOP_OPEN && <Link href="/student/profile/avatar/shop" prefetch={false}>캠퍼스 상점</Link>}
        <Link href="/student/profile/edit#profile-flag"><Flag size={16} />국기 공개 설정</Link>
      </div>
    </div>
  </section></UiCopy>;
}
