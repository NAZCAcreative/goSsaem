import type { SchoolSection } from '@/lib/school-flags';

/**
 * The one menu of the student side: their own room first, which is home, then find a class, the lessons they booked,
 * messages, and the plaza. Every screen — maps and pages, wide and narrow — shows these five under the same names and
 * in the same order. In the room itself, finding a class, lessons and messages open as a layer over the room.
 */
export type StudentMenuKey = 'plaza' | 'find' | 'lessons' | 'chat' | 'me';
export type StudentMenuItem = { key: StudentMenuKey; en: string; ko: string; href: string; members?: true };
export const PLAZA = '/student/campus/plaza', MY_ROOM = '/student/campus/room/mine';
/**
 * Whether the plaza is open is the administrators' setting (see lib/sitePlaces). While it is closed nothing in the menus
 * leads to it and home is the student's own room. Screens read it with usePlazaOpen() and pass it in here.
 */
/** Where a student's logo and "back" lead. */
export const studentHomeFor = (plazaOpen: boolean) => plazaOpen ? PLAZA : MY_ROOM;
export const STUDENT_MENU: StudentMenuItem[] = [
  { key: 'me', en: 'My Dorm', ko: '기숙사', href: MY_ROOM, members: true },
  { key: 'find', en: 'Find Classes', ko: '수업 찾기', href: '/student/search' },
  { key: 'lessons', en: 'My Lessons', ko: '내 수업', href: '/student/bookings', members: true },
  { key: 'chat', en: 'Messages', ko: '메시지', href: '/student/chat', members: true },
  { key: 'plaza', en: 'Plaza', ko: '광장', href: PLAZA },
];
/** The menu for this visitor. Someone who has not enrolled stands at the gate: their home is the gate, and what needs an account is left out. */
export function studentMenu(member: boolean, plazaOpen = false): StudentMenuItem[] {
  return member ? STUDENT_MENU.filter(item => plazaOpen || item.key !== 'plaza') : STUDENT_MENU.filter(item => !item.members).map(item => item.key === 'plaza' ? { ...item, en: 'School gate', ko: '교문', href: '/student' } : item);
}
/** What belongs to the student and is reached from their room. */
export const MY_PAGES: { en: string; ko: string; href: string }[] = [
  { en: 'Learning record', ko: '학습 기록', href: '/student/report' },
  { en: 'My info', ko: '내 정보', href: '/student/profile' },
  { en: 'My avatar', ko: '내 아바타', href: '/student/profile/avatar' },
  { en: 'Coupons', ko: '쿠폰', href: '/student/coupons' },
  { en: 'Settings', ko: '설정', href: '/account' },
];

/** The menu a page belongs to, so the same one is lit wherever the page is opened from. */
export function studentMenuKey(path: string, plazaOpen = false): StudentMenuKey | null {
  const [, area, section, part, id] = path.split('?')[0].split('/');
  if (area === 'lessons' || area === 'teachers') return 'find';
  if (area === 'sessions') return 'lessons';
  if (area === 'account' || area === 'support' || area === 'notifications' || area === 'notification-settings') return 'me';
  if (area !== 'student') return null;
  if (section === 'campus') return part === 'class' ? 'lessons' : part === 'room' && id === 'mine' ? 'me' : 'plaza';
  switch (section) {
    case undefined: case '': case 'home': case 'dashboard': return plazaOpen ? 'plaza' : 'me';
    case 'search': case 'teachers': case 'wishlist': return 'find';
    case 'bookings': case 'booking': case 'confirmation': case 'payment': case 'payment-history': return 'lessons';
    case 'chat': return 'chat';
    case 'report': case 'reviews': case 'profile': case 'coupons': return 'me';
    default: return null;
  }
}

/** Every page keeps the campus behind it: the painting of the place its menu belongs to. */
const PLACES: Partial<Record<SchoolSection, string>> = { lessons: 'classroom', chat: 'cafe', record: 'library', settings: 'living' };
export function campusPlace(section: SchoolSection) { return PLACES[section] ?? 'plaza'; }
