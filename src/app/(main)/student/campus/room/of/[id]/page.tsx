import { localizedMetadata } from '@/lib/i18n/server';
import { notFound, redirect } from 'next/navigation';
import { FriendRoom } from '@/components/campus/FriendRoom';
import { SchoolIdentityBoundary } from '@/components/school/SchoolIdentityBoundary';
import { WorkspaceAuthIssue } from '@/components/school/WorkspaceDashboard';
import { campusPlazaBackend } from '@/lib/school-flags';
import { readSchoolIdentity } from '@/lib/school-identity';
import { studentCharacterLook } from '@/lib/server/student-avatar';

export const dynamic = 'force-dynamic';
export async function generateMetadata() {
  return localizedMetadata({ title: 'A friend’s room · GO SSAEM' });
}

/** Another student's room. It opens only if its owner shares their student card; one's own id leads home. */
export default async function FriendRoomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!campusPlazaBackend() || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();
  const identity = await readSchoolIdentity();
  if (identity.kind === 'error') return <WorkspaceAuthIssue />;
  if (identity.kind !== 'student') redirect('/student?' + new URLSearchParams({ auth: 'login', next: '/student/campus/room/of/' + id }));
  if (identity.student.id === id.toLowerCase()) redirect('/student/campus/room/mine');
  const initialCharacter = await studentCharacterLook(identity.student.id).catch(() => undefined);
  return <SchoolIdentityBoundary owner={identity.student.id}>
    <FriendRoom key={id} student={identity.student} ownerId={id.toLowerCase()} initialCharacter={initialCharacter} />
  </SchoolIdentityBoundary>;
}
