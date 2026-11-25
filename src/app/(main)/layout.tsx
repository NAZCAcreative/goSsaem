'use client';

import { useAuthStore } from '@/stores/auth-store';
import { PageLoading } from '@/components/shared/PageLoading';
import { usePathname } from 'next/navigation';
import { isSchoolWorkspacePath } from '@/lib/school-flags';

export default function MainLayout({ children }: { children: React.ReactNode }) {
  const isHydrated = useAuthStore((state) => state.isHydrated);
  const pathname = usePathname();
  const isPublicPage = pathname === '/student' || pathname === '/student/home' || pathname === '/teacher' || pathname.startsWith('/teachers/') || pathname.startsWith('/lessons/') || pathname === '/student/search' || pathname === '/student/teachers';
  // The school dashboard authenticates on the server; its public previews do not need session hydration.
  return isPublicPage || isSchoolWorkspacePath(pathname) || isHydrated ? children : <PageLoading />;
}
