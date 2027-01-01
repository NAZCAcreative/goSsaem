'use client';

import { useLayoutEffect } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useAuthStore } from '@/stores/auth-store';
import { requestedAccountRole } from '@/lib/account-role';

export function AudienceTheme() {
  const pathname = usePathname();
  const params = useSearchParams();
  const role = useAuthStore(state => state.user?.role);
  // The shared sign-up page takes the colours of the kind of account being made.
  const audience = pathname.startsWith('/admin') ? 'student' : pathname === '/signup' && params.get('role') === 'teacher' ? 'teacher' : requestedAccountRole(pathname, params.get('next')) ?? (role === 'teacher' ? 'teacher' : 'student');
  useLayoutEffect(() => { document.documentElement.dataset.audience = audience; }, [audience]);
  return null;
}
