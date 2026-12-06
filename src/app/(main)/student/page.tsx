import { localizedMetadata } from '@/lib/i18n/server';
import type { Metadata } from 'next';
import { StudentLanding } from '@/components/features/StudentLanding';
import { campusPlazaBackend, schoolEnabled } from '@/lib/school-flags';
import { readSchoolIdentity } from '@/lib/school-identity';
import { GateScene } from '@/components/campus/GateScene';
import { readSeason, seasonAt } from '@/lib/campus/season';
import { safeAuthNext } from '@/lib/auth-redirect';
import { createClient } from '@/lib/supabase/server';
import { studentCharacterLook } from '@/lib/server/student-avatar';

export const dynamic = 'force-dynamic';

async function pinnedGateSeason() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return null;
  try {
    const { data } = await (await createClient()).rpc('campus_gate_season');
    return data as string | null;
  } catch { return null; }
}

export async function generateMetadata(): Promise<Metadata> {
  return localizedMetadata({
    title: '한국어 배우기 · 학생 | GoSsaem',
    description: '나에게 맞는 한국어 쌤을 찾고, 1:1 수업과 그룹 수업으로 한국어를 배워보세요.',
  });
}

export default async function StudentEntryPage({ searchParams }: { searchParams: Promise<{ season?: string; auth?: string; next?: string }> }) {
  if (!schoolEnabled) return <StudentLanding />;
  const identity = await readSchoolIdentity();
  // A signed-in student may stand outside too: they keep their name, character and menus, and walk in through the gate.
  const student = identity.kind === 'student' ? identity.student : null;
  // Visitors meet the school as a place: they wait outside the gate until they enrol.
  // The campus follows the Korean seasons; ?season= previews another one.
  const query = await searchParams;
  // An admin may pin one season for the gate (Admin › Operations); otherwise it follows the calendar.
  const [gateSeason, initialCharacter] = await Promise.all([
    readSeason(query.season) ?? pinnedGateSeason().then(readSeason),
    student ? studentCharacterLook(student.id).catch(() => undefined) : undefined,
  ]);
  const season = gateSeason ?? seasonAt();
  // ?auth=login|signup opens the login layer on top of the map (old sign-up links land here).
  const auth = query.auth === 'login' || query.auth === 'signup' ? query.auth : null;
  const home = campusPlazaBackend() ? '/student/campus/plaza' : '/student/dashboard';
  return <GateScene key={student?.id ?? 'guest'} season={season} auth={student ? null : auth} student={student} initialCharacter={initialCharacter}
    next={typeof query.next === 'string' && query.next ? safeAuthNext(query.next) : home} />;
}
