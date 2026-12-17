'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import Link from 'next/link';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { MY_ROOM } from '@/lib/campus/campus-menu';
import { schoolSectionFor, schoolEnabled } from '@/lib/school-flags';
import { useAuthStore } from '@/stores/auth-store';
import { useNavigationStore, isNavItemActive, GUEST_STUDENT_ITEMS } from '@/stores/navigation-store';

const SchoolMobileNavigation = dynamic(() => import('@/components/school/SchoolMobileNavigation'));

export function BottomNavigation() {
  const pathname = usePathname();
  const user = useAuthStore((state) => state.user);
  const getItems = useNavigationStore((state) => state.getItems);
  const isHydrated = useAuthStore((state) => state.isHydrated);

  const studentArea = pathname === '/student' || pathname.startsWith('/student/') || pathname.startsWith('/lessons/');
  const isTeacher = !studentArea && (user ? user.role === 'teacher' : pathname === '/teacher' || pathname.startsWith('/teacher/'));
  const currentRole = isTeacher ? 'teacher' : 'student';
  const guest = isHydrated && !user && currentRole === 'student';
  const rawItems = guest ? GUEST_STUDENT_ITEMS : getItems(currentRole);
  const items = rawItems.filter((item) => item.isActive && (!studentArea || !/^\/(teacher|signup\/teacher)([/?#]|$)/.test(item.href)));

  // 랜딩, 로그인, 가입, 관리자 화면에서는 숨김
  if (
    ['/', '/login', '/register', '/teacher/apply'].includes(pathname) ||
    pathname === '/student/campus/preview' || pathname === '/student/campus/plaza' || pathname === '/student/campus/plant' || (pathname.startsWith('/student/campus/room/') && pathname !== MY_ROOM) || pathname.startsWith('/student/campus/class/') ||
    (pathname === '/student' && schoolEnabled) || // the school gate is a full-screen map with its own menu
    (pathname === '/teacher' && user?.role !== 'teacher') ||
    pathname === '/admin' ||
    pathname.startsWith('/admin/') ||
    pathname.startsWith('/signup')
  ) {
    return null;
  }

  if (schoolSectionFor(pathname, user?.role) || pathname === MY_ROOM) {
    return <SchoolMobileNavigation member={user?.role === 'student'} />;
  }

  return (
    <UiCopy><nav
      aria-label="모바일 하단 메뉴"
      className="global-bottom-nav fixed bottom-0 left-0 z-[70] flex h-[var(--bottom-nav-height)] w-full items-center justify-around border-t border-outline-variant/40 bg-surface-container-lowest px-2 pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      {items.map((item) => {
        const active = isNavItemActive(item, pathname);

        return (
          <Link
            key={item.id || item.label}
            href={user && item.href === `/${currentRole}` ? `/${currentRole}/home` : item.href}
            aria-current={active ? 'page' : undefined}
            className={`flex h-14 min-w-0 flex-1 max-w-20 flex-col items-center justify-center rounded-xl px-0.5 py-1.5 transition-all active:scale-[0.98] ${
              active
                ? 'bg-primary-container font-bold text-on-primary-container'
                : 'text-on-surface-variant hover:bg-surface-container-low hover:text-primary'
            }`}
          >
            <span
              className="material-symbols-outlined text-[24px] leading-none"
              style={active ? { fontVariationSettings: "'FILL' 1" } : undefined}
            >
              {item.icon}
            </span>
            <span className="mt-1 max-w-full overflow-hidden text-ellipsis whitespace-nowrap text-xs font-semibold leading-tight tracking-tight">{item.label}</span>
          </Link>
        );
      })}
    </nav></UiCopy>
  );
}
