'use client';

import Link from 'next/link';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import { useStudentCharacter } from '@/components/campus/AvatarSettingsCard';
import { StudentCardEditor } from '@/components/campus/StudentCard';

export function CardPage({ studentId, name, flag }: { studentId: string; name: string; flag: string }) {
  const { t } = useSchoolLanguage();
  const { data: character } = useStudentCharacter(studentId);
  return <main className="school-v2 mx-auto w-full max-w-5xl px-4 py-8">
    <p className="mb-2 text-sm"><Link href="/student/profile" className="underline">{t('← My info', '← 내 정보')}</Link></p>
    <h1 className="mb-1 text-2xl font-bold">{t('My student ID', '내 학생증')}</h1>
    <p className="mb-7 text-sm opacity-75">{t('Pick a nickname, say what you love about Korea, and choose your colours.', '닉네임을 정하고, 좋아하는 한국을 고르고, 학생증 색을 꾸며 보세요.')}</p>
    <StudentCardEditor studentId={studentId} name={name} flag={flag} character={character} />
  </main>;
}
