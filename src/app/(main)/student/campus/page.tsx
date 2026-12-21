import { notFound, redirect } from 'next/navigation';
import { connection } from 'next/server';
import { allowCampusPreviewOnServer, campusPlazaBackend, schoolEnabled } from '@/lib/school-flags';
import { CampusDirectory } from '@/components/school/CampusViews';
import { sitePlacesOnServer } from '@/lib/server/site-places';

export default async function CampusPage() {
  if (!schoolEnabled) notFound();
  await connection();
  // The room list was a dashboard page; the campus itself is the list now.
  const plazaOpen = !!campusPlazaBackend() && (await sitePlacesOnServer()).plaza;
  if (plazaOpen) redirect('/student/campus/plaza');
  return <CampusDirectory preview={allowCampusPreviewOnServer()} plazaOpen={plazaOpen} />;
}
