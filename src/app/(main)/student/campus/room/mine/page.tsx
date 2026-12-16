import { localizedMetadata } from '@/lib/i18n/server';
import { notFound, redirect } from 'next/navigation';
import { MyRoom } from '@/components/campus/MyRoom';
import { SchoolIdentityBoundary } from '@/components/school/SchoolIdentityBoundary';
import { WorkspaceAuthIssue } from '@/components/school/WorkspaceDashboard';
import { campusPlazaBackend } from '@/lib/school-flags';
import { readSchoolIdentity } from '@/lib/school-identity';
import { studentCharacterLook } from '@/lib/server/student-avatar';

export const dynamic = 'force-dynamic';
export async function generateMetadata() {
  return localizedMetadata({ title: 'My room · GO SSAEM' });
}

/** The student's own room, which fills with the lessons they attend. */
export default async function MyRoomPage({ searchParams }: { searchParams?: Promise<{ from?: string | string[] }> }) {
  if (!campusPlazaBackend()) notFound();
  const identity = await readSchoolIdentity();
  if (identity.kind === 'error') return <WorkspaceAuthIssue />;
  if (identity.kind !== 'student') redirect('/student?' + new URLSearchParams({ auth: 'login', next: '/student/campus/room/mine' }));
  // Reached from a classroom, the room offers the way back to it.
  const asked = (await searchParams)?.from, from = typeof asked === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(asked) ? asked : undefined;
  const initialCharacter = await studentCharacterLook(identity.student.id).catch(() => undefined);
  return <SchoolIdentityBoundary owner={identity.student.id}>
    <MyRoom student={identity.student} initialCharacter={initialCharacter} classroom={from} />
  </SchoolIdentityBoundary>;
}
