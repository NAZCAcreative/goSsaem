import { redirect } from 'next/navigation';
import { SchoolIdentityBoundary } from '@/components/school/SchoolIdentityBoundary';
import { WorkspaceAuthIssue } from '@/components/school/WorkspaceDashboard';
import { requestLanguage } from '@/lib/i18n/server';
import { readSchoolIdentity } from '@/lib/school-identity';
import { CardPage } from './CardPage';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  return { title: (await requestLanguage()) === 'ko' ? '내 학생증 · 고쌤' : 'My student ID · GoSsaem' };
}

export default async function StudentCardPage() {
  const identity = await readSchoolIdentity();
  if (identity.kind === 'error') return <WorkspaceAuthIssue />;
  if (identity.kind !== 'student') redirect('/login?' + new URLSearchParams({ role: 'student', next: '/student/profile/card' }));
  return <SchoolIdentityBoundary owner={identity.student.id}>
    <CardPage studentId={identity.student.id} name={identity.student.accountName} flag={identity.student.displayFlag} />
  </SchoolIdentityBoundary>;
}
