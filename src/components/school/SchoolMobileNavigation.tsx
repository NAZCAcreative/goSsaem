'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import Link from 'next/link';
import { Bell, BookOpen, CalendarDays, CircleHelp, CirclePlus, GraduationCap, Home, Link2, Megaphone, MessageCircle, Search, Star, UserRound } from 'lucide-react';
import { DEFAULT_STUDENT_ITEMS, isNavItemActive, type NavItem } from '@/stores/navigation-store';
import type { UserRole } from '@/types';
import { useSchoolLanguage } from './SchoolUI';
import styles from './SchoolMobileNavigation.module.css';

const englishLabels: Record<string, string> = {
  's-home': 'Home',
  's-search': 'Find classes',
  's-bookings': 'My lessons',
  's-chat': 'Chat',
  's-profile': 'Profile',
};
const icons: Record<string, typeof Home> = {
  home: Home, search: Search, school: GraduationCap, menu_book: BookOpen,
  calendar_today: CalendarDays, chat_bubble: MessageCircle, person: UserRound,
  add_circle: CirclePlus, star: Star, notifications: Bell, help: CircleHelp,
  campaign: Megaphone, link: Link2,
};

export default function SchoolMobileNavigation({ items, pathname, role }: {
  items: NavItem[];
  pathname: string;
  role?: UserRole;
}) {
  const { lang, t } = useSchoolLanguage();
  return <UiCopy><nav aria-label={t('Mobile navigation', '모바일 하단 메뉴')} lang={lang} className={`global-bottom-nav ${styles.nav}`}>
    {items.map(item => {
      const original = DEFAULT_STUDENT_ITEMS.find(candidate => candidate.id === item.id);
      const label = original?.label === item.label ? t(englishLabels[item.id], item.label) : item.label;
      const Icon = icons[item.icon] || Link2;
      const defaultHome = item.id === 's-home' && item.href === '/student';
      const schoolHome = defaultHome && role === 'student';
      const href = schoolHome ? '/student/dashboard' : defaultHome && role ? '/student/home' : item.href;
      const active = schoolHome ? pathname === '/student/dashboard' : isNavItemActive(item, pathname);
      return <Link key={item.id} href={href}
        aria-current={active ? 'page' : undefined} aria-label={label} title={label}>
        <Icon aria-hidden="true" size={21} strokeWidth={1.8} />
        <span>{label}</span>
      </Link>;
    })}
  </nav></UiCopy>;
}
