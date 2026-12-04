import { localizedMetadata } from '@/lib/i18n/server';
import { notFound, redirect } from 'next/navigation';
import { SchoolIdentityBoundary } from '@/components/school/SchoolIdentityBoundary';
import { Plaza } from '@/components/campus/Plaza';
import { campusPlazaBackend } from '@/lib/school-flags';
import { readSchoolIdentity } from '@/lib/school-identity';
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
  const home = from === 'home' ? '/student/home' : from === 'student' ? '/student' : '/student/dashboard';
  return <SchoolIdentityBoundary owner={identity.student.id}>
    <Plaza key={identity.student.id} student={identity.student} hosted={backend === 'supabase'} home={home} arrive={from === 'hall' ? 'classroom' : from === 'cafe' || from === 'library' || from === 'living' || from === 'learning' ? from : undefined} fitting={fitting === '1'} wardrobe={wardrobe === '1'} greet={greeting==='1'} />
  </SchoolIdentityBoundary>;
}
