'use client';

import { usePlazaOpen } from '@/lib/sitePlaces';
import { usePathname } from 'next/navigation';
import { CalendarDays, Compass, Home, MessageCircle, Search } from 'lucide-react';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import { studentMenu, studentMenuKey, type StudentMenuKey } from '@/lib/campus/campus-menu';
import { useAuthStore } from '@/stores/auth-store';

export const studentMenuIcons: Record<StudentMenuKey, typeof Home> = { plaza: Compass, find: Search, lessons: CalendarDays, chat: MessageCircle, me: Home };

/**
 * The student menu as this screen shows it: the same five entries everywhere, with the one this screen belongs to lit.
 * A map knows who is on it from the server and passes `member`; a page reads the signed-in account.
 */
export function useStudentMenu(member?: boolean) {
  const { t } = useSchoolLanguage();
  const pathname = usePathname();
  const signedIn = useAuthStore(state => state.user?.role === 'student');
  const plazaIsOpen = usePlazaOpen();
  const active = studentMenuKey(pathname, plazaIsOpen);
  return studentMenu(member ?? signedIn, plazaIsOpen).map(item => ({ ...item, label: t(item.en, item.ko), Icon: studentMenuIcons[item.key], active: item.key === active }));
}
