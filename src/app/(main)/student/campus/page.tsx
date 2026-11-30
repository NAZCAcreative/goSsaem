import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { allowCampusPreviewOnServer, campusPlazaBackend, schoolEnabled } from '@/lib/school-flags';
import { CampusDirectory } from '@/components/school/CampusViews';

export default async function CampusPage() {
  if (!schoolEnabled) notFound();
  await connection();
  return <CampusDirectory preview={allowCampusPreviewOnServer()} plazaOpen={!!campusPlazaBackend()} />;
}
