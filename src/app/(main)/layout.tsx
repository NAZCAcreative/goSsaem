'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { useAuthStore } from '@/stores/auth-store';
import { PageLoading } from '@/components/shared/PageLoading';
import { usePathname } from 'next/navigation';
import { startTransition, useEffect, useRef, useState } from 'react';
import { isSchoolWorkspacePath, schoolSectionFor } from '@/lib/school-flags';
import { SchoolShell } from '@/components/school/WorkspaceShell';
import { WelcomeGate } from '@/components/campus/WelcomeQuestions';
import { useUiLanguage } from '@/lib/i18n/language';
import { hideTravel, isMapPath, showTravel } from '@/lib/travel';

export default function MainLayout({ children }: { children: React.ReactNode }) {
  const isHydrated = useAuthStore((state) => state.isHydrated);
  const role = useAuthStore((state) => state.user?.role);
  const pathname = usePathname();
  const { t } = useUiLanguage();
  const travelLabel = useRef((path: string) => path);
  travelLabel.current = (path: string) => path.includes('/class') ? t('Going to the classroom…', '교실로 가는 중…') : t('On the way…', '이동하는 중…');
  const isPublicPage = pathname === '/awards' || pathname === '/student' || pathname === '/student/home' || pathname === '/teacher' || pathname.startsWith('/teachers/') || pathname.startsWith('/lessons/') || pathname === '/student/search' || pathname === '/student/teachers';
  // The school dashboard authenticates on the server; its public previews do not need session hydration.
  // The page is let in as a transition: React then keeps the loading sign until the page is ready and swaps once.
  // Let in at once, the page would first put up the loading sign of its own boundary, and React holds a page back
  // 0.3 s after such a sign.
  const [ready, setReady] = useState(isHydrated);
  useEffect(() => { if (isHydrated) startTransition(() => setReady(true)); else setReady(false); }, [isHydrated]);
  const content = isPublicPage || isSchoolWorkspacePath(pathname) || (isHydrated && ready) ? children : <PageLoading />;
  // The campus maps are full-screen worlds with their own floating menu, so they render outside the dashboard shell.
  const fullScreenMap = pathname === '/student/campus/plaza' || pathname.startsWith('/student/campus/room/') || pathname.startsWith('/student/campus/class/') || pathname.startsWith('/teacher/classroom/') || pathname === '/student'
    // The plant's thirty stages are a page of the room: it has its own way back and no dashboard menu around it.
    || pathname === '/student/campus/plant';
  useEffect(() => {
    if (window.parent === window || window.name !== 'teacher-world-page') return;
    const close = () => window.parent.postMessage({ source: 'teacher-world-return' }, window.location.origin);
    if (pathname === '/teacher/world') { close(); return; }
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || document.querySelector('dialog:modal')) return;
      const dialogs = document.querySelectorAll('[role="dialog"],[role="alertdialog"]');
      if (Array.from(dialogs).some(el => !el.closest('[aria-hidden="true"], [inert]') && el.getClientRects().length && getComputedStyle(el).visibility === 'visible')) return;
      event.preventDefault();
      close();
    }
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [pathname]);
  // A page opened over the student's room (RoomPageLayer) stays a page: a link in it that leads to a map of the campus takes the whole window there, and Escape gives the room back.
  useEffect(() => {
    if (window.parent === window || window.name !== 'student-room-page') return;
    // Over the teacher's own classroom the teacher's pages are what the layer is for: there only another classroom takes the whole window.
    let overClass = false; try { overClass = window.parent.location.pathname.startsWith('/teacher/classroom/'); } catch { /* Another origin: not ours. */ }
    const whole = (path: string) => path === '/student' || (path.startsWith('/student/campus/') && path !== '/student/campus/plant') || (overClass ? path.startsWith('/teacher/classroom/') : path.startsWith('/teacher/'));
    // The layer comes down first: it is a modal, and the travelling sign would otherwise lie under it.
    const lower = () => window.parent.postMessage({ source: 'student-room-return' }, window.location.origin);
    // A running class holds the window: the room is told, and says so itself.
    const heldIn = () => { try { if (!('classHeld' in window.parent.document.documentElement.dataset)) return false; } catch { return false; } window.parent.postMessage({ source: 'class-hold' }, window.location.origin); return true; };
    if (whole(pathname)) { if (heldIn()) return; lower(); showTravel(window.parent, travelLabel.current(pathname)); window.parent.location.replace(window.location.href); return; }
    // A link to a map (the classroom, a room) is followed by the whole window at once, without first loading the map inside the layer.
    function leave(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!link || (link.target && link.target !== '_self') || link.origin !== window.location.origin || !whole(link.pathname)) return;
      event.preventDefault(); event.stopPropagation();
      if (heldIn()) return;
      // The press is answered at once: the map is a whole new page and can take a moment to arrive.
      lower(); showTravel(window.parent, travelLabel.current(link.pathname));
      window.parent.location.assign(link.href);
    }
    document.addEventListener('click', leave, true);
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || document.querySelector('dialog:modal')) return;
      event.preventDefault();
      window.parent.postMessage({ source: 'student-room-return' }, window.location.origin);
    }
    window.addEventListener('keydown', escape);
    return () => { window.removeEventListener('keydown', escape); document.removeEventListener('click', leave, true); };
  }, [pathname]);
  // A link to a map pressed in the window itself gets the same sign; it goes when the map has arrived.
  useEffect(() => {
    hideTravel(window);
    if (window.parent !== window) return;
    function leave(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!link || (link.target && link.target !== '_self') || link.origin !== window.location.origin || !isMapPath(link.pathname) || link.pathname === window.location.pathname) return;
      showTravel(window, travelLabel.current(link.pathname));
    }
    const back = () => hideTravel(window);
    document.addEventListener('click', leave);
    window.addEventListener('pageshow', back);
    return () => { document.removeEventListener('click', leave); window.removeEventListener('pageshow', back); };
  }, [pathname]);
  const section = fullScreenMap ? null : schoolSectionFor(pathname, role);
  // A student on their first visit is asked a few things before anything else.
  return <>{section ? <UiCopy><SchoolShell section={section} path={pathname}>{content}</SchoolShell></UiCopy> : content}<WelcomeGate /></>;
}
