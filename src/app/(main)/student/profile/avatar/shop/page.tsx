import { localizedMetadata } from '@/lib/i18n/server';
import { redirect } from 'next/navigation';
import { AvatarShop } from '@/components/campus/AvatarShop';
import { SchoolIdentityBoundary } from '@/components/school/SchoolIdentityBoundary';
import { WorkspaceAuthIssue } from '@/components/school/WorkspaceDashboard';
import { readSchoolIdentity } from '@/lib/school-identity';
import { AVATAR_SHOP_OPEN } from '@/lib/school-flags';

export const dynamic = 'force-dynamic';
export async function generateMetadata() {
  return localizedMetadata({ title: '캠퍼스 상점 · 고쌤' });
}

export default async function ShopPage() {
  if (!AVATAR_SHOP_OPEN) redirect('/student/campus/plaza');
  const identity = await readSchoolIdentity();
  if (identity.kind === 'error') return <WorkspaceAuthIssue />;
  if (identity.kind !== 'student') redirect('/login?role=student&next=%2Fstudent%2Fprofile%2Favatar%2Fshop');
  return <SchoolIdentityBoundary owner={identity.student.id}><AvatarShop key={identity.student.id} owner={identity.student.id} /></SchoolIdentityBoundary>;
}
