import { localizedMetadata } from '@/lib/i18n/server';
import { notFound, redirect } from 'next/navigation';
import { FriendRoom } from '@/components/campus/FriendRoom';
import { SchoolIdentityBoundary } from '@/components/school/SchoolIdentityBoundary';
import { WorkspaceAuthIssue } from '@/components/school/WorkspaceDashboard';
import { campusPlazaBackend } from '@/lib/school-flags';
import { readSchoolIdentity } from '@/lib/school-identity';
import { studentCharacterLook } from '@/lib/server/student-avatar';
import { TeacherRoomVisit } from '@/components/campus/TeacherRoomVisit';
import { teacherNickname } from '@/lib/i18n/teacher-format';
import { createClient } from '@/lib/supabase/server';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const dynamic = 'force-dynamic';
export async function generateMetadata() {
  return localizedMetadata({ title: 'A friend’s room · GO SSAEM' });
}

/** Another student's room. It opens only if its owner shares their student card; one's own id leads home. */
export default async function FriendRoomPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string }> }) {
  const { id } = await params, { from } = await searchParams;
  if (!campusPlazaBackend() || !UUID.test(id)) notFound();
  const identity = await readSchoolIdentity();
  if (identity.kind === 'error') return <WorkspaceAuthIssue />;
  // A teacher may look in on a student's room too (from the student card in their classroom): the same open-card rule holds.
  if (identity.kind === 'wrong-role') {
    const db = await createClient();
    const { data: { user } } = await db.auth.getUser();
    const { data: profile } = user ? await db.from('profiles').select('role, name').eq('id', user.id).single() : { data: null };
    if (user && profile?.role === 'teacher') return <TeacherRoomVisit key={id} owner={user.id} name={teacherNickname(profile.name)} roomOf={id.toLowerCase()}
      back={typeof from === 'string' && UUID.test(from) ? '/teacher/classroom/' + from : '/teacher/lessons'} />;
  }
  if (identity.kind !== 'student') redirect('/student?' + new URLSearchParams({ auth: 'login', next: '/student/campus/room/of/' + id }));
  if (identity.student.id === id.toLowerCase()) redirect('/student/campus/room/mine');
  const initialCharacter = await studentCharacterLook(identity.student.id).catch(() => undefined);
  return <SchoolIdentityBoundary owner={identity.student.id}>
    <FriendRoom key={id} student={identity.student} ownerId={id.toLowerCase()} initialCharacter={initialCharacter} />
  </SchoolIdentityBoundary>;
}
