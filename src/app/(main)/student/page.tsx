import { localizedMetadata } from '@/lib/i18n/server';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { StudentLanding } from '@/components/features/StudentLanding';
import { allowCampusPreviewOnServer, schoolEnabled } from '@/lib/school-flags';
import { readSchoolIdentity } from '@/lib/school-identity';
import { SchoolLanding } from '@/components/school/SchoolLanding';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  return localizedMetadata({
    title: '한국어 배우기 · 학생 | GoSsaem',
    description: '나에게 맞는 한국어 쌤을 찾고, 1:1 수업과 그룹 수업으로 한국어를 배워보세요.',
  });
}

export default async function StudentEntryPage() {
  if (!schoolEnabled) return <StudentLanding />;
  const identity = await readSchoolIdentity();
  if (identity.kind === 'student') redirect('/student/dashboard');
  return <SchoolLanding preview={allowCampusPreviewOnServer()} />;
}
