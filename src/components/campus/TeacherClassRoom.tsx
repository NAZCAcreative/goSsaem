'use client';

import { useMemo } from 'react';
import { startingTeacherLook, useTeacherAvatar } from '@/components/features/teacher/TeacherAvatar';
import { SchoolLoadingState, useSchoolLanguage } from '@/components/school/SchoolUI';
import type { LessonRoom } from '@/lib/campus/lesson-room';
import { defaultLook } from '@/lib/campus/plaza-avatar';
import { UiCopy } from '@/lib/i18n/UiCopy';
import { ClassRoomScene } from './ClassRoomScene';

/** The lesson's classroom as its teacher sees it: they stand by the board in their own costume and run the class. */
export function TeacherClassRoom({ sessionId, owner, name, initial }: { sessionId: string; owner: string; name: string; initial: LessonRoom }) {
  const { t } = useSchoolLanguage();
  const saved = useTeacherAvatar(owner);
  const person = useMemo(() => ({ id: owner, name, accountName: name, avatarUrl: null, displayFlag: '', updatedAt: '' }), [owner, name]);
  const look = useMemo(() => defaultLook(), []);
  const staff = useMemo(() => ({ exit: '/teacher/lessons/attendance', character: saved.data ?? startingTeacherLook }), [saved.data]);
  if (saved.isPending) return <UiCopy><SchoolLoadingState>{t('Opening the classroom…', '교실을 여는 중…')}</SchoolLoadingState></UiCopy>;
  return <ClassRoomScene sessionId={sessionId} student={person} look={look} initial={initial} staff={staff} />;
}
