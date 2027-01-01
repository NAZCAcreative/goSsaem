export function safeAuthNext(value: string | null): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || /[\\\u0000-\u001f]/.test(value)) return '/student/home';
  return value;
}

/** Resume the student's original page after they choose a country. */
export function studentCountryNext(value: string | null): string {
  const dashboard = '/student/dashboard';
  if (!value || safeAuthNext(value) !== value) return dashboard;
  const url = new URL(value, 'https://school.invalid');
  const path = url.pathname.replace(/\/+$/, '');
  if (url.pathname.startsWith('//') || path === '/student/profile/country') return dashboard;
  const destination = url.pathname + url.search + url.hash;
  return roleAuthNext(destination, 'student') === destination ? destination : dashboard;
}

export function studentCountryHref(value: string | null): string {
  return '/student/profile/country?' + new URLSearchParams({ next: studentCountryNext(value) });
}

export function enterTeacherDashboard(): void {
  window.location.replace('/teacher/home');
}

/** Shown when a teacher account tries the student entrance. */
export const TEACHER_AT_STUDENT_ENTRY = '쌤 계정으로 가입된 이메일입니다. 학생 화면은 학생 계정으로만 들어갈 수 있어요. 쌤은 쌤 로그인을 이용해주세요.';

export function loginAuthNext(value: string | null, role: string, entryRole?: string | null): string {
  if (entryRole === 'student' && role === 'teacher') return '/login?role=student&next=%2Fstudent&error=student_account_required';
  if (entryRole === 'teacher' && role !== 'teacher') return teacherLoginNext(value, true);
  if (role === 'teacher') {
    const next = safeAuthNext(value);
    const path = next.split(/[?#]/)[0];
    // /admin is guarded server-side by admin_is_authorized(); teacher-admins must be able to return there.
    if (['/reset-password','/account','/account/security'].includes(path) || path === '/admin' || path.startsWith('/admin/')) return next;
    return '/teacher/home';
  }
  const pathname = safeAuthNext(value).split(/[?#]/)[0];
  if (pathname === '/teacher' || pathname.startsWith('/teacher/')) {
    return teacherLoginNext(value, true);
  }
  return roleAuthNext(value, role);
}

/** After a password sign-in the account decides where to go, whichever entrance it was typed at:
 *  a teacher lands in the teacher's pages and everyone else in the student's, with no second sign-in. */
export function ownSideNext(value: string | null, role: string): string {
  if (role === 'teacher') return loginAuthNext(value, role);
  const pathname = safeAuthNext(value).split(/[?#]/)[0];
  if (pathname === '/teacher' || pathname.startsWith('/teacher/')) return '/student/home';
  return roleAuthNext(value, role);
}

export function roleAuthNext(value: string | null, role: string): string {
  const home = role === 'teacher' ? '/teacher/home' : '/student/home';
  if (!value) return home;
  if (!value.startsWith('/') || value.startsWith('//') || /[\\\u0000-\u001f]/.test(value)) return home;
  const next = safeAuthNext(value);
  const pathname = next.split(/[?#]/)[0];
  if (role === 'teacher' && (pathname === '/student' || pathname.startsWith('/student/'))) {
    if (['/student', '/student/home', '/student/search', '/student/teachers'].includes(pathname)) return next;
    return `/login?role=student&next=${encodeURIComponent(next)}&error=student_account_required`;
  }
  if (role !== 'teacher' && (pathname === '/teacher' || pathname.startsWith('/teacher/'))) return teacherLoginNext(next, true);
  if (['/login', '/signup', '/register', '/auth/callback'].includes(pathname) || pathname.startsWith('/signup/')) return home;
  if (pathname === '/teacher/register' || pathname.startsWith('/teacher/register/')) return next.replace('/teacher/register', '/teacher/lessons/new');
  return next;
}
export function teacherLoginNext(value: string | null = '/teacher/home', mismatch = false): string {
  const next = safeAuthNext(value);
  const pathname = next.split(/[?#]/)[0];
  const destination = pathname === '/teacher' || pathname.startsWith('/teacher/') ? next : '/teacher/home';
  return `/login?role=teacher&next=${encodeURIComponent(destination)}${mismatch ? '&error=teacher_account_required' : ''}`;
}
