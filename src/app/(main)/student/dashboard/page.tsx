import { Suspense } from 'react';
import { notFound, redirect } from 'next/navigation';
import { allowCampusPreviewOnServer, schoolEnabled } from '@/lib/school-flags';
import { readSchoolIdentity, type SchoolStudent } from '@/lib/school-identity';
import { readStudentWorkspace } from '@/lib/queries/schoolDashboard';
import { WorkspaceAuthIssue, WorkspaceDashboard, WorkspaceLoading } from '@/components/school/WorkspaceDashboard';
import { SchoolIdentityBoundary } from '@/components/school/SchoolIdentityBoundary';

export const dynamic = 'force-dynamic';

async function DashboardData({ student }: { student: SchoolStudent }) {
  const data = await readStudentWorkspace(student);
  return <SchoolIdentityBoundary owner={student.id}><WorkspaceDashboard student={student} data={data} plazaOpen={allowCampusPreviewOnServer()} /></SchoolIdentityBoundary>;
}

export default async function DashboardPage() {
  if (!schoolEnabled) notFound();
  const identity = await readSchoolIdentity();
  if (identity.kind === 'error') return <WorkspaceAuthIssue />;
  if (identity.kind !== 'student') {
    const mismatch = identity.kind === 'wrong-role' ? '&error=student_account_required' : '';
    redirect('/login?role=student&next=%2Fstudent%2Fdashboard' + mismatch);
  }
  return <Suspense fallback={<WorkspaceLoading />}><DashboardData student={identity.student} /></Suspense>;
}
