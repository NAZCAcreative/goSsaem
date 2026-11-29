import { Suspense } from 'react';
import { StudentCourseHome } from '@/components/features/LessonDiscovery';
import { PageLoading } from '@/components/shared/PageLoading';
import { connection } from 'next/server';
import { allowCampusPreviewOnServer, campusPreviewRequested } from '@/lib/school-flags';
export default async function StudentHomePage() {
  if (campusPreviewRequested) await connection();
  return <Suspense fallback={<PageLoading />}><StudentCourseHome plazaOpen={allowCampusPreviewOnServer()} /></Suspense>;
}
