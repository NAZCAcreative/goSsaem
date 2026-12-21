import { localizedMetadata } from '@/lib/i18n/server';
import { notFound, redirect } from 'next/navigation';
import { SchoolIdentityBoundary } from '@/components/school/SchoolIdentityBoundary';
import { Plaza } from '@/components/campus/Plaza';
import { isPlazaArrivalEntrance } from '@/lib/campus/plaza-map';
import { campusPlazaBackend } from '@/lib/school-flags';
import { sitePlacesOnServer } from '@/lib/server/site-places';
import { MY_ROOM } from '@/lib/campus/campus-menu';
import { readSchoolIdentity } from '@/lib/school-identity';
import { currentStudentLook, studentCharacterLook } from '@/lib/server/student-avatar';
import { WorkspaceAuthIssue } from '@/components/school/WorkspaceDashboard';

export const dynamic = 'force-dynamic';
export async function generateMetadata() {
  return localizedMetadata({ title: 'Campus Plaza · GO SSAEM' });
}

export default async function PlazaPage({ searchParams }: {
  searchParams: Promise<{ fitting?: string; from?: string; wardrobe?: string; greeting?:string }>;
}) {
  const backend = campusPlazaBackend();
  if (!backend) notFound();
  const identity = await readSchoolIdentity();
  if (identity.kind === 'error') return <WorkspaceAuthIssue />;
  const { fitting, from, wardrobe, greeting } = await searchParams;
  if (identity.kind !== 'student') {
    const next = '/student/campus/plaza' + (wardrobe === '1' ? '?wardrobe=1' : greeting==='1' ? '?greeting=1' : '');
    redirect('/login?' + new URLSearchParams({role:'student', next}));
  }
  // Put away by the administrators: a student's home is their own room.
  if (!(await sitePlacesOnServer()).plaza) redirect(MY_ROOM);
  const home = from === 'home' ? '/student/home' : '/student';
  const arrive = from === 'hall' ? 'classroom' : isPlazaArrivalEntrance(from) ? from : undefined;
  const initialCharacter = await studentCharacterLook(identity.student.id).catch(() => undefined);
  const initialLook = initialCharacter === null
    ? await currentStudentLook(identity.student.id).catch(() => undefined)
    : undefined;
  return <SchoolIdentityBoundary owner={identity.student.id}>
    <Plaza key={identity.student.id + ':' + (arrive ?? '')} student={identity.student} initialCharacter={initialCharacter} initialLook={initialLook} hosted={backend === 'supabase'} home={home} arrive={arrive} fitting={fitting === '1'} wardrobe={wardrobe === '1'} greet={greeting==='1'} />
  </SchoolIdentityBoundary>;
}
