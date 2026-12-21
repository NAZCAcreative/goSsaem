'use client';
import { CountBadge } from './CountBadge';
import { UiCopy } from '@/lib/i18n/UiCopy';
import { SchoolLanguageSelect } from '@/components/school/SchoolUI';

import { SchoolBrand } from './SchoolBrand';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { NotificationLayer } from './NotificationLayer';
import { countUnreadNotifications, subscribeToNotifications } from '@/lib/queries/notifications';
import { useAuthStore } from '@/stores/auth-store';
import { useNavigationStore, isNavItemActive } from '@/stores/navigation-store';
import { createClient } from '@/lib/supabase/client';
import { TeacherWorkspaceNavigation } from './TeacherWorkspaceNavigation';
import { isTeacherWorkspace } from '@/lib/teacher-navigation';
import { LogoutButton } from './LogoutButton';
import { StudentNavigation } from './StudentNavigation';
import { isSchoolWorkspacePath, schoolSectionFor } from '@/lib/school-flags';


export function TopNavigation({ workspace = false }: { workspace?: boolean }) {
  const pathname = usePathname();
  const role = useAuthStore(state => state.user?.role);
  if (Boolean(schoolSectionFor(pathname, role)) !== workspace) return null;
  return <NavigationBar workspace={workspace} />;
}

function NavigationBar({ workspace }: { workspace: boolean }) {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  // Until it is known whether someone is signed in, nothing that belongs to a visitor alone (log in, sign up) is shown: a member's page would flash it first.
  const known = useAuthStore((s) => s.isHydrated);
  const getItems = useNavigationStore((s) => s.getItems);

  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isAdmin, setIsAdmin] = useState(false);
  const isAdminArea = pathname === '/admin' || pathname.startsWith('/admin/');
  const isTeacherEntry = user?.role === 'teacher' && (pathname === '/teacher/apply' || pathname === '/teacher/profile/edit');

  // 쌤 모드 판단
  const studentArea = pathname === '/student' || pathname.startsWith('/student/') || pathname.startsWith('/lessons/');
  const isTeacher = !studentArea && (user ? user.role === 'teacher' : pathname === '/teacher' || pathname.startsWith('/teacher/') || pathname === '/signup/teacher');
  const currentRole = isTeacher ? 'teacher' : 'student';

  // A signed-in teacher's home is the teacher dashboard wherever they are, also while looking at a student page: the logo used to lead to the student home first there, and only a second press reached the dashboard.
  // In the admin console home is the console's own first screen (운영 현황).
  const homeHref = isAdminArea ? '/admin' : user ? (user.role === 'teacher' || isTeacher ? '/teacher/home' : '/student/home') : (isTeacher ? '/teacher' : '/student');
  const profileHref = isTeacher ? '/teacher/profile' : '/student/profile';
  const profileLabel = isTeacher ? '쌤 내 정보' : '학생 내 정보';

  // 관리자 페이지에서 설정된 활성화 메뉴 항목들
  const navItems = getItems(currentRole).filter((item) => item.isActive && pathname !== '/teacher/apply' && (!studentArea || !/^\/(teacher|signup\/teacher)([/?#]|$)/.test(item.href)));

  useEffect(() => {
    if (!user) {
      setUnreadCount(0);
      setIsAdmin(false);
      return;
    }
    let cancelled = false;

    // 진입 버튼과 관리자 API가 동일한 DB 권한을 사용한다.
    const checkAdmin = async () => {
      try {
        const supabase = createClient();
        const { data, error } = await supabase.rpc('admin_is_authorized');
        if (!cancelled) setIsAdmin(!error && data === true);
      } catch {
        if (!cancelled) setIsAdmin(false);
      }
    };
    void checkAdmin();

    countUnreadNotifications(user.id)
      .then((count) => {
        if (!cancelled) setUnreadCount(count);
      })
      .catch(() => {});

    const unsubscribe = subscribeToNotifications(user.id, () => {
      setUnreadCount((prev) => prev + 1);
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [user]);

  if (workspace) {
    return <><StudentNavigation schoolWorkspace={isSchoolWorkspacePath(pathname) ? 'school' : 'service'}
      isAdmin={isAdmin} unreadCount={unreadCount} onNotifications={() => { setNotificationsOpen(true); setUnreadCount(0); }} />
      <NotificationLayer open={notificationsOpen} onClose={() => setNotificationsOpen(false)} /></>;
  }
  // 공개 소개 및 인증 화면만 독립 헤더를 사용한다.
  if (
    pathname === '/' ||
    pathname === '/student' ||
    pathname === '/student/campus/plant' || // a page of the room with its own way back
    isSchoolWorkspacePath(pathname) ||
    (pathname === '/teacher' && user?.role !== 'teacher') ||
    pathname === '/login' ||
    pathname.startsWith('/signup')
  ) {
    return null;
  }

  if (user?.role === 'teacher' && isTeacherWorkspace(pathname)) return <><TeacherWorkspaceNavigation isAdmin={isAdmin} unreadCount={unreadCount} onNotifications={() => { setNotificationsOpen(true); setUnreadCount(0); }} /><NotificationLayer open={notificationsOpen} onClose={() => setNotificationsOpen(false)} /></>;

  if(!isTeacher&&!isAdminArea)return <><StudentNavigation isAdmin={isAdmin} unreadCount={unreadCount} onNotifications={()=>{setNotificationsOpen(true);setUnreadCount(0);}}/><NotificationLayer open={notificationsOpen} onClose={()=>setNotificationsOpen(false)}/></>;

  // 비로그인 상태 헤더 (웹 데스크톱 메뉴 + 모바일 대응)
  if (!user || (studentArea && user.role !== 'student')) {
    return (
      <UiCopy><header data-guest-header="" className="global-top-nav sticky top-0 z-[70] flex h-16 w-full items-center justify-between border-b border-surface-container-high/80 bg-background/90 px-container-margin backdrop-blur-md">
        {/* Left: Brand Logo */}
        <SchoolBrand href={homeHref} label="홈으로 이동" />

        {/* Center: Desktop Navigation Bar (웹 전용) */}
        {!isAdminArea && <nav className="hidden lg:flex items-center gap-1 xl:gap-3" aria-label="데스크톱 상단 메뉴">
          {navItems.map((item) => {
            const active = isNavItemActive(item, pathname);
            return (
              <Link
                key={item.id}
                href={user && item.href === `/${currentRole}` ? homeHref : item.href}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold transition-all ${
                  active
                    ? 'bg-primary/10 text-primary font-bold shadow-xs'
                    : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low'
                }`}
              >
                <span
                  className="material-symbols-outlined text-[19px] leading-none"
                  style={active ? { fontVariationSettings: "'FILL' 1" } : undefined}
                >
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>}

        {/* Right: Role Switcher & Auth Actions */}
        <div className="flex items-center gap-2"><SchoolLanguageSelect />
          {isTeacher && !isAdminArea ? (
            <Link
              href="/student"
              className="hidden lg:inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-primary/10 text-xs font-bold text-primary hover:bg-primary/15 transition-all"
            >
              <span>🎒 학생 페이지로</span>
              <span aria-hidden="true">→</span>
            </Link>
          ) : null}
          {(known || user) && <><Link href={isTeacher ? '/login?role=teacher&next=%2Fteacher%2Fhome' : '/login?role=student&next=%2Fstudent%2Fhome'} className="inline-flex min-h-11 items-center whitespace-nowrap rounded-lg px-3 text-sm font-semibold text-on-surface hover:bg-surface-container-low"><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">login</span>로그인</Link>
          <Link href={isTeacher ? '/signup/teacher' : '/signup/student'} className="primary-gradient-btn inline-flex min-h-11 items-center whitespace-nowrap rounded-lg px-3.5 text-sm font-bold text-white shadow-xs"><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">person_add</span>회원가입</Link></>}
        </div>
      </header></UiCopy>
    );
  }

  // 로그인 상태 헤더 (웹 데스크톱 메뉴 + 사용자 정보)
  return (
    <UiCopy><>
      <header className="global-top-nav sticky top-0 z-[70] flex h-16 w-full items-center justify-between border-b border-surface-container-high/80 bg-background/90 px-container-margin backdrop-blur-md">
        {/* Left: Brand Logo */}
        <div className="flex items-center gap-4">
          <SchoolBrand href={homeHref} label="홈으로 이동" />
        </div>

        {/* Center: Desktop Navigation Bar (웹 전용) */}
        {!isAdminArea && <nav className="hidden lg:flex items-center gap-1 xl:gap-3" aria-label="데스크톱 상단 메뉴">
          {navItems.map((item) => {
            const active = isNavItemActive(item, pathname);
            return (
              <Link
                key={item.id}
                href={item.href === `/${currentRole}` ? homeHref : item.href}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold transition-all ${
                  active
                    ? 'bg-primary/10 text-primary font-bold shadow-xs'
                    : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low'
                }`}
              >
                <span
                  className="material-symbols-outlined text-[19px] leading-none"
                  style={active ? { fontVariationSettings: "'FILL' 1" } : undefined}
                >
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>}

        {/* Right: Role Switcher & User Controls */}
        <div className="flex items-center gap-1 sm:gap-2"><SchoolLanguageSelect />
          {isTeacher && !isAdminArea ? (
            <Link
              href="/student"
              className="hidden xl:inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-primary/10 text-xs font-bold text-primary hover:bg-primary/15 transition-all mr-1"
            >
              <span>🎒 학생 모드 둘러보기</span>
              <span aria-hidden="true">→</span>
            </Link>
          ) : null}

          {isAdmin && !isAdminArea && (
            <Link
              href="/admin"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-purple-200 bg-purple-50 text-xs font-bold text-purple-700 hover:bg-purple-100 transition-all shadow-xs"
              title="관리자 콘솔로 이동"
            >
              <span className="material-symbols-outlined text-[16px] leading-none">admin_panel_settings</span>
              <span>관리자</span>
            </Link>
          )}

          <LogoutButton />
          {!isTeacherEntry && <>
          <button
            type="button"
            className="relative flex h-11 w-11 items-center justify-center rounded-lg hover:bg-surface-container-low"
            aria-label="알림"
            aria-expanded={notificationsOpen}
            onClick={() => {
              setNotificationsOpen(true);
              setUnreadCount(0);
            }}
          >
            <span className="material-symbols-outlined text-on-surface-variant">notifications</span>
            <CountBadge count={unreadCount} />
          </button>
          <Link className="flex h-11 w-11 items-center justify-center rounded-lg transition-transform active:scale-[0.98]" href={profileHref} aria-label={profileLabel}>
            {user?.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                alt={profileLabel}
                className="h-9 w-9 rounded-full border-2 border-primary-fixed object-cover shadow-sm"
                src={user.avatarUrl}
              />
            ) : (
              <div className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-primary-fixed bg-primary/10 font-label-lg text-label-lg text-primary shadow-sm">
                {user?.name?.slice(0, 1) ?? '?'}
              </div>
            )}
          </Link>
          </>}
        </div>
      </header>
      <NotificationLayer open={notificationsOpen} onClose={() => setNotificationsOpen(false)} />
    </></UiCopy>
  );
}
