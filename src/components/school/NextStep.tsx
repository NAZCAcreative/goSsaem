'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowRight, BellRing } from 'lucide-react';
import { useCampusLessons } from '@/components/campus/CampusLessonPanel';
import { lessonRoomHref } from '@/lib/campus/classroom';
import { useAuthStore } from '@/stores/auth-store';
import { useSchoolLanguage } from './SchoolUI';
import styles from './Workspace.module.css';

/** Booking and paying are a step of their own: nothing else is announced while a student is in them. */
const BUSY = ['/student/booking', '/student/payment', '/student/confirmation'];

/**
 * Said at the top of a student's pages only when it cannot wait: a lesson of theirs is open and can be entered now.
 * A lesson that is still days away, a new frame or "find a class" are not announced here: on a page opened for
 * something else (finding a class, messages) they were in the way. The lessons and their classrooms are found under
 * "my lessons" and by the dorm's classroom button.
 */
export function NextStep() {
  const student = useAuthStore(state => state.user?.role === 'student' ? state.user.id : null);
  return student ? <Step key={student} student={student} /> : null;
}

function Step({ student }: { student: string }) {
  const { t } = useSchoolLanguage();
  const pathname = usePathname();
  const mine = useCampusLessons(student);
  if (mine.loading || !mine.ready || BUSY.some(path => pathname === path || pathname.startsWith(path + '/'))) return null;
  return <aside className={styles.nextStep} data-next-step="" data-live="" aria-label={t('Your lesson is open', '수업이 열렸어요')}>
    <BellRing size={18} aria-hidden />
    <p><b>{t('Your lesson is open', '수업이 열렸어요')}</b><span translate="no">{mine.ready.title}</span></p>
    <Link href={lessonRoomHref(mine.ready.sessionId)} prefetch={false}>{t('Enter the classroom', '교실 입장')}<ArrowRight size={15} aria-hidden /></Link>
  </aside>;
}
