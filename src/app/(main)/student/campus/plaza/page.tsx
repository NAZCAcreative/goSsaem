import { notFound, redirect } from 'next/navigation';
import { SchoolIdentityBoundary } from '@/components/school/SchoolIdentityBoundary';
import { Plaza } from '@/components/campus/Plaza';
import { allowCampusPreviewOnServer } from '@/lib/school-flags';
import { readSchoolIdentity } from '@/lib/school-identity';
import { WorkspaceAuthIssue } from '@/components/school/WorkspaceDashboard';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Campus Plaza · GO SSAEM' };

export default async function PlazaPage({ searchParams }: {
  searchParams: Promise<{ fitting?: string; from?: string }>;
}) {
  if (!allowCampusPreviewOnServer()) notFound();
  const identity = await readSchoolIdentity();
  if (identity.kind === 'error') return <WorkspaceAuthIssue />;
  if (identity.kind !== 'student') redirect('/login?role=student&next=%2Fstudent%2Fcampus%2Fplaza');
  const { fitting, from } = await searchParams;
  const home = from === 'home' ? '/student/home' : from === 'student' ? '/student' : '/student/dashboard';
  return <SchoolIdentityBoundary owner={identity.student.id}>
    <Plaza key={identity.student.id} student={identity.student} home={home} fitting={fitting === '1'} />
  </SchoolIdentityBoundary>;
}
