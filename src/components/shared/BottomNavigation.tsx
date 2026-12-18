'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import Link from 'next/link';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { MY_ROOM } from '@/lib/campus/campus-menu';
import { openOverRoom } from '@/components/campus/RoomPages';
import { schoolSectionFor, schoolEnabled } from '@/lib/school-flags';
import { useAuthStore } from '@/stores/auth-store';
import { useUnreadMessages } from '@/hooks/useUnreadMessages';
import { useNavigationStore, isNavItemActive, GUEST_STUDENT_ITEMS } from '@/stores/navigation-store';

const SchoolMobileNavigation = dynamic(() => import('@/components/school/SchoolMobileNavigation'));

/** Counted only where the messages tab is drawn, so one menu asks once. */
function UnreadBadge() {
  const unread = useUnreadMessages();
  return unread > 0 ? <b data-unread-messages="" className="absolute left-[calc(50%+6px)] top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-error px-1 text-[11px] font-extrabold leading-none text-white ring-2 ring-white">{unread > 99 ? '99+' : unread}</b> : null;
}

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
    pathname.startsWith('/teacher/classroom/') || // the classroom is the whole screen: its own button leads out
    pathname === '/admin' ||
    pathname.startsWith('/admin/') ||
    pathname.startsWith('/signup')
  ) {
    return null;
  }

  if (schoolSectionFor(pathname, user?.role) || pathname === MY_ROOM) {
    return <SchoolMobileNavigation member={user?.role === 'student'} pending={!isHydrated} />;
  }

  return (
    <UiCopy><nav
      aria-label="모바일 하단 메뉴"
      className="global-bottom-nav fixed bottom-0 left-0 z-[70] flex h-[var(--bottom-nav-height)] w-full items-center justify-around border-t border-outline-variant/40 bg-surface-container-lowest px-2 pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      {items.map((item) => {
        const active = isNavItemActive(item, pathname);
        const overRoom = pathname.startsWith('/teacher/classroom/');

        return (
          <Link
            key={item.id || item.label}
            href={user && item.href === `/${currentRole}` ? `/${currentRole}/home` : item.href}
            aria-current={active ? 'page' : undefined}
            // In the teacher's classroom a menu opens over the room, as a layer: the class and its video are not left.
            onClick={overRoom ? event => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.button) return; event.preventDefault(); openOverRoom({ href: user && item.href === `/${currentRole}` ? `/${currentRole}/home` : item.href, title: event.currentTarget.querySelector('span:last-child')?.textContent?.trim() || item.label }); } : undefined}
            data-opens-layer={overRoom || undefined}
            className={`relative flex h-14 min-w-0 flex-1 max-w-20 flex-col items-center justify-center rounded-xl px-0.5 py-1.5 transition-all active:scale-[0.98] ${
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
            {/* New messages show on the messages tab wherever one is, as they arrive. */}
            {/^\/(student|teacher)\/chat$/.test(item.href) && <UnreadBadge />}
          </Link>
        );
      })}
    </nav></UiCopy>
  );
}
