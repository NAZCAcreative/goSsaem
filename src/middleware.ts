import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { roleAuthNext, studentCountryHref, teacherLoginNext } from '@/lib/auth-redirect';
import { allowCampusPreviewOnServer, campusPlazaBackend, schoolEnabled, isSchoolWorkspacePath } from '@/lib/school-flags';

// 로그인 없이 접근 가능한 라우트. 그 외 /student/*, /teacher/*, 알림 등은 전부 로그인이 필요하다.
const PUBLIC_EXACT_PATHS = new Set(['/', '/awards', '/student', '/student/home', '/teacher', '/login', '/onboarding', '/register', '/signup', '/support', '/student/search', '/student/teachers', '/forgot-password', '/reset-password', '/verify-email', '/guide', '/faq', '/teach', '/robots.txt', '/sitemap.xml']);
const PUBLIC_PREFIXES = ['/auth/callback', '/teachers/', '/lessons/', '/signup/', '/policies/', '/api/'];

function isPublicPath(pathname: string): boolean {
  if (PUBLIC_EXACT_PATHS.has(pathname)) return true;
  return PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  const pathname = request.nextUrl.pathname;
  // The standalone avatar comparison and the three original modules it imports are public preview assets.
  if (/^\/dev\/(avatar-(gpt|gpt2|gpt3|claude2|best)|miniroom)\//.test(pathname) || /^\/dev\/clay-proto\/(clay3d|three\.module|BufferGeometryUtils)\.js$/.test(pathname)) return response;
  const studentWorkspace = pathname === '/student/dashboard' || pathname === '/student/campus/plaza' || pathname === '/student/campus/room/mine';
  if (isSchoolWorkspacePath(pathname)) {
    // Return the actual HTTP status before App Router can stream a 200 shell.
    if (!schoolEnabled || (pathname === '/student/campus/preview' && !allowCampusPreviewOnServer()) ||
        (pathname === '/student/campus/plaza' && !campusPlazaBackend())) {
      return new NextResponse('Not found', { status: 404, headers: { 'Cache-Control': 'private, no-store' } });
    }
    if (pathname === '/student/campus/preview') {
      const ids = request.nextUrl.searchParams.getAll('room');
      const { findCampusRoom } = await import('@/lib/campus/rooms');
      if (ids.length > 1 || !findCampusRoom(ids[0])) return new NextResponse('Not found', { status: 404 });
    }
    if (!studentWorkspace) return response;
  }
  // Public auth forms must render without waiting for a remote session lookup.
  if (pathname === '/login' || pathname === '/signup' || pathname.startsWith('/signup/')) return response;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Supabase 프로젝트 연결 전(.env.local 미설정)에는 세션 갱신/보호 라우트 검사를 건너뛴다.
  if (!supabaseUrl || !supabaseAnonKey) {
    return response;
  }

  const supabase = createServerClient(
    supabaseUrl,
    supabaseAnonKey,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet) => {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  // 세션 만료 시 액세스 토큰을 자동 갱신하고 쿠키를 다시 써준다.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && !isPublicPath(pathname)) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', pathname + request.nextUrl.search);
    if (pathname.startsWith('/teacher/')) {
      const redirect = NextResponse.redirect(new URL(teacherLoginNext(pathname + request.nextUrl.search), request.url));
      response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
      return redirect;
    }
    const redirect = NextResponse.redirect(loginUrl);
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  }

  if (user && (pathname.startsWith('/student/') || pathname.startsWith('/teacher/'))) {
    const checkCountry = studentWorkspace && (request.method === 'GET' || request.method === 'HEAD');
    const profiles = supabase.from('profiles');
    const query = checkCountry ? profiles.select('role, display_flag') : profiles.select('role');
    const { data: profile } = await query.eq('id', user.id).single();
    if (!profile) {
      const loginUrl = new URL(pathname.startsWith('/teacher/') ? teacherLoginNext(pathname + request.nextUrl.search) : '/login', request.url);
      loginUrl.searchParams.set('error', 'profile_unavailable');
      const redirect = NextResponse.redirect(loginUrl);
      response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
      return redirect;
    }
    const next = pathname + request.nextUrl.search;
    const chooseCountry = checkCountry && profile.role === 'student' && 'display_flag' in profile && profile.display_flag === null;
    const destination = chooseCountry ? studentCountryHref(next) : roleAuthNext(next, profile.role);
    if (destination !== next) {
      const redirect = NextResponse.redirect(new URL(destination, request.url));
      redirect.headers.set('Cache-Control', 'private, no-store');
      redirect.headers.set('x-middleware-cache', 'no-cache');
      response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
      return redirect;
    }
    if (profile.role === 'teacher' && pathname.startsWith('/teacher/') && pathname !== '/teacher/profile/edit') {
      const { data: application, error } = await supabase.rpc('my_teacher_application');
      const approved = !error && (application as {status?: string} | null)?.status === 'approved';
      const target = pathname === '/teacher/apply' ? (approved ? '/teacher/home' : null) : (!approved ? '/teacher/apply' : null);
      if (target) {
        const redirect = NextResponse.redirect(new URL(target, request.url));
        redirect.headers.set('Cache-Control', 'private, no-store');
        redirect.headers.set('x-middleware-cache', 'no-cache');
        response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
        return redirect;
      }
    }
  }
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|campus/avatars/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mp3)$).*)'],
};
