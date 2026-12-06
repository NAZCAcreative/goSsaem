'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { useAuthStore } from '@/stores/auth-store';
import { PageLoading } from '@/components/shared/PageLoading';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { isSchoolWorkspacePath, schoolSectionFor } from '@/lib/school-flags';
import { SchoolShell } from '@/components/school/WorkspaceShell';

export default function MainLayout({ children }: { children: React.ReactNode }) {
  const isHydrated = useAuthStore((state) => state.isHydrated);
  const role = useAuthStore((state) => state.user?.role);
  const pathname = usePathname();
  const isPublicPage = pathname === '/student' || pathname === '/student/home' || pathname === '/teacher' || pathname.startsWith('/teachers/') || pathname.startsWith('/lessons/') || pathname === '/student/search' || pathname === '/student/teachers';
  // The school dashboard authenticates on the server; its public previews do not need session hydration.
  const content = isPublicPage || isSchoolWorkspacePath(pathname) || isHydrated ? children : <PageLoading />;
  // The campus maps are full-screen worlds with their own floating menu, so they render outside the dashboard shell.
  const fullScreenMap = pathname === '/student/campus/plaza' || pathname.startsWith('/student/campus/room/') || pathname.startsWith('/student/campus/class/') || pathname === '/student';
  // Inside the campus menu layer a link back to a map belongs to the window that holds the map.
  useEffect(() => {
    if (fullScreenMap && window.self !== window.top) window.parent.postMessage({ source: 'campus-layer', go: pathname + window.location.search }, window.location.origin);
  }, [fullScreenMap, pathname]);
  const section = fullScreenMap ? null : schoolSectionFor(pathname, role);
  return section ? <UiCopy><SchoolShell section={section} path={pathname}>{content}</SchoolShell></UiCopy> : content;
}
