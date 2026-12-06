import { localizedMetadata } from '@/lib/i18n/server';
import { notFound, redirect } from 'next/navigation';
import { RoomScene } from '@/components/campus/RoomScene';
import { SchoolIdentityBoundary } from '@/components/school/SchoolIdentityBoundary';
import { WorkspaceAuthIssue } from '@/components/school/WorkspaceDashboard';
import { defaultLook } from '@/lib/campus/plaza-avatar';
import { isRoomId, STUDENT_ONLY_ROOMS } from '@/lib/campus/room-maps';
import { attendedPaidLesson } from '@/lib/server/student-tier';
import { campusPlazaBackend } from '@/lib/school-flags';
import { readSchoolIdentity } from '@/lib/school-identity';
import { currentStudentLook, studentCharacterLook } from '@/lib/server/student-avatar';

export const dynamic = 'force-dynamic';
export async function generateMetadata() {
  return localizedMetadata({ title: 'Campus · GO SSAEM' });
}

/** A room entered through a door on the plaza. Students only; visitors are sent to the gate. */
export default async function CampusRoomPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string }> }) {
  const { id } = await params, { from } = await searchParams;
  if (!campusPlazaBackend() || !isRoomId(id)) notFound();
  const identity = await readSchoolIdentity();
  if (identity.kind === 'error') return <WorkspaceAuthIssue />;
  if (identity.kind !== 'student') redirect('/student?' + new URLSearchParams({ auth: 'login', next: '/student/campus/room/' + id }));
  // A failed check counts as not yet a full student: the classroom stays shut.
  const full = await attendedPaidLesson(identity.student.id).catch(() => false);
  if (STUDENT_ONLY_ROOMS.includes(id) && !full) redirect('/student/campus/plaza');
  const [look, initialCharacter] = await Promise.all([
    currentStudentLook(identity.student.id).catch(() => defaultLook()),
    studentCharacterLook(identity.student.id).catch(() => undefined),
  ]);
  return <SchoolIdentityBoundary owner={identity.student.id}>
    <RoomScene key={id} room={id} from={typeof from === 'string' ? from : undefined} student={identity.student} look={look} initialCharacter={initialCharacter} full={full} />
  </SchoolIdentityBoundary>;
}
