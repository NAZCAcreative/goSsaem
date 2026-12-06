import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { classroomDestination, lessonRoomHref } from '@/lib/campus/classroom';
import type { LessonRoom } from '@/lib/campus/lesson-room';
import { localizedMetadata, requestLanguage } from '@/lib/i18n/server';
import type { SessionAccess } from '@/lib/queries/launch';
import { campusPlazaBackend } from '@/lib/school-flags';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  return localizedMetadata({ title: 'Classroom · GO SSAEM' });
}

async function lookupMeeting(sessionId: string) {
  try {
    const db = await createClient();
    // A pending reservation can visit the map. Only a student on this class roster can join its call.
    const snapshot = await db.rpc('lesson_room', { p_session: sessionId });
    if (snapshot.status === 401 || snapshot.status === 403) return 'denied';
    if (snapshot.error) return 'failed';
    const room = snapshot.data as unknown as LessonRoom | null;
    if (room?.role !== 'student' || !room.members.some(member => member.id === room.me)) return 'denied';
    const { data, error, status } = await db.rpc('session_access', { p_session: sessionId });
    if (status === 401 || status === 403 || error?.code === '42501') return 'denied';
    if (error || !data) return 'failed';
    return classroomDestination(data as unknown as SessionAccess) ?? 'closed';
  } catch {
    return 'failed';
  }
}

export default async function JoinLessonPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  if (!campusPlazaBackend() || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sessionId)) notFound();

  const result = await lookupMeeting(sessionId);
  if (typeof result === 'object') redirect(result.url);

  const language = await requestLanguage();
  const t = (en: string, ko: string) => language === 'ko' ? ko : en;
  const room = lessonRoomHref(sessionId);
  const messages = {
    denied: t('You need a confirmed booking to open this lesson link.', '이 수업 링크는 예약이 확정된 후에 열 수 있어요.'),
    closed: t('The lesson link opens ten minutes before class and closes when class ends.', '수업 링크는 시작 10분 전부터 수업이 끝날 때까지 열 수 있어요.'),
    failed: t('We couldn’t check the lesson link. Please try again.', '수업 링크를 확인하지 못했어요. 다시 시도해 주세요.'),
  };

  return <main className="school-v2 grid min-h-dvh place-content-center gap-4 px-6" data-class-meeting-state={result}>
    <h1 className="font-headline text-xl font-bold">{t('Lesson link', '수업 링크')}</h1>
    <p role="status">{messages[result]}</p>
    <div className="flex flex-wrap gap-2">
      <a href={room + '/join'} className="school-button">{t('Try again', '다시 시도')}</a>
      <Link href={room} prefetch={false} className="school-button school-button-secondary">{t('Back to classroom', '교실로 돌아가기')}</Link>
    </div>
  </main>;
}
