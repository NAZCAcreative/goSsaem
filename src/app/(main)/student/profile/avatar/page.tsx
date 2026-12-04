import { localizedMetadata } from '@/lib/i18n/server';
import { redirect } from 'next/navigation';
import { SchoolIdentityBoundary } from '@/components/school/SchoolIdentityBoundary';
import { WorkspaceAuthIssue } from '@/components/school/WorkspaceDashboard';
import { CharacterMaker } from '@/components/campus/CharacterMaker';
import { readSchoolIdentity } from '@/lib/school-identity';

export const dynamic = 'force-dynamic';
export async function generateMetadata() {
  return localizedMetadata({ title: '내 아바타 · 고쌤' });
}

export default async function MyAvatarPage() {
  const identity = await readSchoolIdentity();
  if (identity.kind === 'error') return <WorkspaceAuthIssue />;
  if (identity.kind !== 'student') redirect('/login?role=student&next=%2Fstudent%2Fprofile%2Favatar');
  return <SchoolIdentityBoundary owner={identity.student.id}>
    <CharacterMaker key={identity.student.id} student={identity.student} />
  </SchoolIdentityBoundary>;
}
