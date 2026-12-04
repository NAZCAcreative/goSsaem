import type { SchoolSection } from '@/lib/school-flags';

/**
 * The only menu a student needs for lessons. Every screen keeps the campus behind it:
 * each menu is a place on campus, and that place's painting is the backdrop of its pages.
 */
export type CampusMenuItem = { key: SchoolSection; en: string; ko: string; href: string; place: string; placeEn: string; placeKo: string; members?: true };
export const CAMPUS_MENU: CampusMenuItem[] = [
  { key: 'find', en: 'Find Classes', ko: '수업 찾기', href: '/student/search', place: 'plaza', placeEn: 'Plaza notice board', placeKo: '광장 게시판' },
  { key: 'lessons', en: 'My Lessons', ko: '내 수업', href: '/student/bookings', place: 'classroom', placeEn: 'Main hall classroom', placeKo: '본관 교실', members: true },
  { key: 'chat', en: 'Messages', ko: '메시지', href: '/student/chat', place: 'cafe', placeEn: 'Student cafe', placeKo: '학생 카페', members: true },
  { key: 'record', en: 'Learning Record', ko: '학습 기록', href: '/student/report', place: 'library', placeEn: 'Library', placeKo: '도서관', members: true },
  { key: 'settings', en: 'My Info', ko: '내 정보', href: '/student/profile', place: 'living', placeEn: 'Dormitory', placeKo: '기숙사', members: true },
];
const elsewhere = { place: 'plaza', placeEn: 'Campus plaza', placeKo: '캠퍼스 광장' };
export function campusPlace(section: SchoolSection) {
  return CAMPUS_MENU.find(item => item.key === section) ?? elsewhere;
}
