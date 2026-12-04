import { Suspense } from 'react';
import { notFound, redirect } from 'next/navigation';
import { campusPlazaBackend, schoolEnabled } from '@/lib/school-flags';
import { readSchoolIdentity, type SchoolStudent } from '@/lib/school-identity';
import { readStudentWorkspace } from '@/lib/queries/schoolDashboard';
import { WorkspaceAuthIssue, WorkspaceDashboard, WorkspaceLoading } from '@/components/school/WorkspaceDashboard';
import { SchoolIdentityBoundary } from '@/components/school/SchoolIdentityBoundary';

export const dynamic = 'force-dynamic';

async function DashboardData({ student }: { student: SchoolStudent }) {
  const data = await readStudentWorkspace(student);
  return <SchoolIdentityBoundary owner={student.id}><WorkspaceDashboard student={student} data={data} plazaOpen={!!campusPlazaBackend()} /></SchoolIdentityBoundary>;
}

export default async function DashboardPage() {
  if (!schoolEnabled) notFound();
  const identity = await readSchoolIdentity();
  if (identity.kind === 'error') return <WorkspaceAuthIssue />;
  if (identity.kind !== 'student') {
    const mismatch = identity.kind === 'wrong-role' ? '&error=student_account_required' : '';
    redirect('/login?role=student&next=%2Fstudent%2Fdashboard' + mismatch);
  }
  // Nothing links here any more: the site opens on the campus. The dashboard stays reachable by its address.
  return <Suspense fallback={<WorkspaceLoading />}><DashboardData student={identity.student} /></Suspense>;
}
