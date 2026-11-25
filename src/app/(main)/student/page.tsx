import type { Metadata } from 'next';
import { connection } from 'next/server';
import { StudentLanding } from '@/components/features/StudentLanding';
import { allowCampusPreviewOnServer, campusPreviewRequested, schoolEnabled } from '@/lib/school-flags';
import { SchoolLanding } from '@/components/school/SchoolLanding';

export const metadata: Metadata = {
  title: '한국어 배우기 · 학생 | GoSsaem',
  description: '나에게 맞는 한국어 쌤을 찾고, 1:1 수업과 그룹 수업으로 한국어를 배워보세요.',
};

export default async function StudentEntryPage() {
  if (campusPreviewRequested) await connection();
  return schoolEnabled ? <SchoolLanding preview={allowCampusPreviewOnServer()} /> : <StudentLanding />;
}
