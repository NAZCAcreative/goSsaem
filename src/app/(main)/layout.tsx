'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { useAuthStore } from '@/stores/auth-store';
import { PageLoading } from '@/components/shared/PageLoading';
import { usePathname } from 'next/navigation';
import { isSchoolWorkspacePath, schoolSectionFor } from '@/lib/school-flags';
import { SchoolShell } from '@/components/school/WorkspaceShell';

export default function MainLayout({ children }: { children: React.ReactNode }) {
  const isHydrated = useAuthStore((state) => state.isHydrated);
  const role = useAuthStore((state) => state.user?.role);
  const pathname = usePathname();
  const isPublicPage = pathname === '/student' || pathname === '/student/home' || pathname === '/teacher' || pathname.startsWith('/teachers/') || pathname.startsWith('/lessons/') || pathname === '/student/search' || pathname === '/student/teachers';
  // The school dashboard authenticates on the server; its public previews do not need session hydration.
  const content = isPublicPage || isSchoolWorkspacePath(pathname) || isHydrated ? children : <PageLoading />;
  const section = schoolSectionFor(pathname, role);
  return section ? <UiCopy><SchoolShell section={section} path={pathname}>{content}</SchoolShell></UiCopy> : content;
}
