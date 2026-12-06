import { localizedMetadata } from '@/lib/i18n/server';
import { notFound, redirect } from 'next/navigation';
import { ClassRoomScene } from '@/components/campus/ClassRoomScene';
import { ClosedClassRoom } from '@/components/campus/ClosedClassRoom';
import { SchoolIdentityBoundary } from '@/components/school/SchoolIdentityBoundary';
import { WorkspaceAuthIssue } from '@/components/school/WorkspaceDashboard';
import type { LessonRoom } from '@/lib/campus/lesson-room';
import { defaultLook } from '@/lib/campus/plaza-avatar';
import { campusPlazaBackend } from '@/lib/school-flags';
import { readSchoolIdentity } from '@/lib/school-identity';
import { currentStudentLook, studentCharacterLook } from '@/lib/server/student-avatar';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export async function generateMetadata() {
  return localizedMetadata({ title: 'Classroom · GO SSAEM' });
}

/** The classroom of one lesson session. Only students with a booking in that session get in. */
export default async function LessonClassRoomPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  if (!campusPlazaBackend() || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sessionId)) notFound();
  const identity = await readSchoolIdentity();
  if (identity.kind === 'error') return <WorkspaceAuthIssue />;
  if (identity.kind !== 'student') redirect('/student?' + new URLSearchParams({ auth: 'login', next: '/student/campus/class/' + sessionId }));
  const db = await createClient();
  const { data, error } = await db.rpc('lesson_room', { p_session: sessionId });
  if (error) return <WorkspaceAuthIssue />;
  // No booking in this lesson: back to the plaza, where the lesson list is.
  if (!data) return <ClosedClassRoom returnToPlaza />;
  const [look, initialCharacter] = await Promise.all([
    currentStudentLook(identity.student.id).catch(() => defaultLook()),
    studentCharacterLook(identity.student.id).catch(() => undefined),
  ]);
  return <SchoolIdentityBoundary owner={identity.student.id}>
    <ClassRoomScene key={sessionId} sessionId={sessionId} student={identity.student} look={look} initialCharacter={initialCharacter} initial={data as LessonRoom} />
  </SchoolIdentityBoundary>;
}
