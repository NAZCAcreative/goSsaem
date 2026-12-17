'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, BellRing, CalendarDays, Frame, Search } from 'lucide-react';
import { useCampusLessons } from '@/components/campus/CampusLessonPanel';
import { MY_ROOM, studentMenuKey } from '@/lib/campus/campus-menu';
import { lessonRoomHref } from '@/lib/campus/classroom';
import { loadMyRoom } from '@/lib/campus/my-room';
import { formatLessonTime } from '@/lib/time';
import { useTimeZone } from '@/lib/use-time-zone';
import { useAuthStore } from '@/stores/auth-store';
import { useSchoolLanguage } from './SchoolUI';
import styles from './Workspace.module.css';

/** Booking and paying are a step of their own: nothing else is suggested while a student is in them.
 *  The list of one's bookings and a booking's own page already show the lesson and its way into the classroom. */
const BUSY = ['/student/booking', '/student/bookings', '/student/payment', '/student/confirmation'];

/**
 * The one thing to do next, so a student never has to work out which menu comes now: enter the lesson that is open,
 * look at the frame a teacher left, go to the next lesson's classroom, or find a class when none is booked.
 */
export function NextStep() {
  const student = useAuthStore(state => state.user?.role === 'student' ? state.user.id : null);
  return student ? <Step key={student} student={student} /> : null;
}

function Step({ student }: { student: string }) {
  const { t } = useSchoolLanguage();
  const zone = useTimeZone(), pathname = usePathname();
  const mine = useCampusLessons(student);
  const room = useQuery({ queryKey: ['my-room', student], queryFn: loadMyRoom, staleTime: 60_000 });
  const [seen, setSeen] = useState<string[] | null>(null);
  useEffect(() => {
    try { setSeen((JSON.parse(window.localStorage.getItem('gossaem-myroom-seen-' + student) ?? 'null') as { frames?: string[] } | null)?.frames ?? []); } catch { setSeen([]); }
  }, [student, pathname]);
  if (mine.loading || BUSY.some(path => pathname === path || pathname.startsWith(path + '/'))) return null;
  const frame = seen && room.data?.frames.find(one => !seen.includes(one.sessionId)), next = mine.lessons[0];
  const step = mine.ready ? { Icon: BellRing, live: true, title: t('Your lesson is open', '수업이 열렸어요'), detail: mine.ready.title, href: lessonRoomHref(mine.ready.sessionId), action: t('Enter the classroom', '교실 입장') }
    : frame ? { Icon: Frame, title: t('A new frame hangs in your room', '기숙사에 새 액자가 걸렸어요'), detail: t('From ' + frame.teacherName, frame.teacherName + ' 쌤이 남긴 한 줄'), href: MY_ROOM, action: t('See my room', '기숙사 보기') }
    : next ? { Icon: CalendarDays, title: t('Next lesson', '다음 수업'), detail: next.title + ' · ' + formatLessonTime(next.scheduledAt, zone), href: lessonRoomHref(next.sessionId), action: t('Go to the classroom', '교실 가기') }
    : mine.failed || studentMenuKey(pathname) === 'find' ? null
    : { Icon: Search, title: t('No lesson booked yet', '아직 예약한 수업이 없어요'), detail: t('Pick a class and your classroom opens.', '수업을 고르면 내 교실이 열려요.'), href: '/student/search', action: t('Find a class', '수업 찾기') };
  // A lesson that is open is announced everywhere. The other hints belong with lessons: on settings, the profile, coupons and records they are left out.
  if (!step || (!('live' in step) && studentMenuKey(pathname) === 'me' && pathname.replace(/\/$/, '') !== '/student')) return null;
  return <aside className={styles.nextStep} data-next-step="" data-live={step.live || undefined} aria-label={t('What to do next', '다음 할 일')}>
    <step.Icon size={18} aria-hidden />
    <p><b>{step.title}</b><span translate="no">{step.detail}</span></p>
    <Link href={step.href} prefetch={false}>{step.action}<ArrowRight size={15} aria-hidden /></Link>
  </aside>;
}
