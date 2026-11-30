import { redirect } from 'next/navigation';
import { SchoolIdentityBoundary } from '@/components/school/SchoolIdentityBoundary';
import { WorkspaceAuthIssue } from '@/components/school/WorkspaceDashboard';
import { studentCountryHref, studentCountryNext } from '@/lib/auth-redirect';
import { requestLanguage } from '@/lib/i18n/server';
import { readSchoolIdentity } from '@/lib/school-identity';
import { CountryForm } from './CountryForm';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  return { title: (await requestLanguage()) === 'ko' ? '국적 선택 · 고쌤' : 'Choose your nationality · GoSsaem' };
}

export default async function StudentCountryPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const [identity, params] = await Promise.all([readSchoolIdentity(), searchParams]);
  const next = studentCountryNext(typeof params.next === 'string' ? params.next : null);
  if (identity.kind === 'error') return <WorkspaceAuthIssue />;
  if (identity.kind !== 'student') {
    const login = new URLSearchParams({ role: 'student', next: studentCountryHref(next) });
    if (identity.kind === 'wrong-role') login.set('error', 'student_account_required');
    redirect('/login?' + login);
  }
  if (identity.student.displayFlag) redirect(next);
  return <SchoolIdentityBoundary owner={identity.student.id}>
    <CountryForm owner={identity.student.id} next={next} />
  </SchoolIdentityBoundary>;
}
