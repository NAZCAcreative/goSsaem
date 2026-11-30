import { Suspense } from 'react';
import { StudentCourseHome } from '@/components/features/LessonDiscovery';
import { PageLoading } from '@/components/shared/PageLoading';
import { redirect } from 'next/navigation';
import { schoolEnabled } from '@/lib/school-flags';
export default async function StudentHomePage() {
  if (schoolEnabled) redirect('/student');
  return <Suspense fallback={<PageLoading />}><StudentCourseHome /></Suspense>;
}
