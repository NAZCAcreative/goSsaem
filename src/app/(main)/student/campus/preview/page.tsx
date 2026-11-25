import { notFound } from 'next/navigation';
import { CampusPreview } from '@/components/school/CampusViews';
import { findCampusRoom } from '@/lib/campus/rooms';
import { readSchoolIdentity } from '@/lib/school-identity';
import { allowCampusPreviewOnServer } from '@/lib/school-flags';

export const dynamic = 'force-dynamic';

export default async function CampusPreviewPage({ searchParams }: { searchParams: Promise<{ room?: string | string[] }> }) {
  if (!allowCampusPreviewOnServer()) notFound();
  const { room: id } = await searchParams;
  if (Array.isArray(id)) notFound();
  const room = findCampusRoom(id);
  if (!room) notFound();
  const identity = await readSchoolIdentity();
  return <CampusPreview room={room} student={identity.kind === 'student' ? identity.student : null} profileError={identity.kind === 'error'} />;
}
