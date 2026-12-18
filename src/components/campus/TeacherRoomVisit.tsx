'use client';

import { useMemo } from 'react';
import { startingTeacherLook, useTeacherAvatar } from '@/components/features/teacher/TeacherAvatar';
import { SchoolLoadingState, useSchoolLanguage } from '@/components/school/SchoolUI';
import { UiCopy } from '@/lib/i18n/UiCopy';
import { FriendRoom } from './FriendRoom';

/** A student's room as their teacher visits it: in the teacher's own costume, looking and not changing anything. */
export function TeacherRoomVisit({ owner, name, roomOf, back }: { owner: string; name: string; roomOf: string; /** Where the teacher came from. */ back: string }) {
  const { t } = useSchoolLanguage();
  const saved = useTeacherAvatar(owner);
  const person = useMemo(() => ({ id: owner, name, accountName: name, avatarUrl: null, displayFlag: '', updatedAt: '' }), [owner, name]);
  const teacher = useMemo(() => ({ look: saved.data ?? startingTeacherLook, back }), [saved.data, back]);
  if (saved.isPending) return <UiCopy><SchoolLoadingState>{t('Knocking on the door…', '문을 두드리는 중…')}</SchoolLoadingState></UiCopy>;
  return <FriendRoom student={person} ownerId={roomOf} teacher={teacher} />;
}
