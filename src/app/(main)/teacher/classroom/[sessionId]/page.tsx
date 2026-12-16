import { notFound, redirect } from 'next/navigation';
import { TeacherClassRoom } from '@/components/campus/TeacherClassRoom';
import { teacherLoginNext } from '@/lib/auth-redirect';
import type { LessonRoom } from '@/lib/campus/lesson-room';
import { localizedMetadata } from '@/lib/i18n/server';
import { teacherNickname } from '@/lib/i18n/teacher-format';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export async function generateMetadata() {
  return localizedMetadata({ title: 'Classroom · GO SSAEM' });
}

/** The classroom of one lesson session, for the teacher who teaches it: the same room the booked students are in. */
export default async function TeacherClassRoomPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sessionId)) notFound();
  const login = teacherLoginNext('/teacher/classroom/' + sessionId);
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) redirect(login);
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect(login);
  const { data: profile } = await db.from('profiles').select('role, name').eq('id', user.id).single();
  if (profile?.role !== 'teacher') redirect(login);
  const { data } = await db.rpc('lesson_room', { p_session: sessionId });
  const room = data as LessonRoom | null;
  if (!room || room.role !== 'teacher') notFound();
  return <TeacherClassRoom key={sessionId} sessionId={sessionId} owner={user.id} name={teacherNickname(profile.name)} initial={room} />;
}
