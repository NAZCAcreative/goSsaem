import { NextResponse } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { safeAuthNext, loginAuthNext, studentCountryHref } from '@/lib/auth-redirect';
import { isCountryCode } from '@/lib/profile-flag';
import { setInitialStudentCountry } from '@/lib/queries/signupCountry';

// 매직링크/OAuth 로그인 후 Supabase가 리다이렉트하는 콜백 엔드포인트.
// ?code=...를 세션 쿠키로 교환한 뒤 원래 목적지(또는 홈)로 보낸다.
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const next = safeAuthNext(searchParams.get('next'));
  const roleHint = searchParams.get('role');
  const country = searchParams.get('country');
  const rawNext = searchParams.get('next');
  const requestedRole = roleHint === 'teacher' || roleHint === 'student' ? roleHint
    : rawNext?.startsWith('/teacher/') ? 'teacher' : rawNext?.startsWith('/student/') ? 'student' : null;

  const tokenHash = searchParams.get('token_hash');
  const otpType = searchParams.get('type');
  const verifiable = tokenHash && isEmailOtpType(otpType);

  if ((code || verifiable) && !searchParams.has('error')) {
    const supabase = await createClient();
    // PKCE ?code= needs the verifier cookie from the browser that asked for the email.
    // token_hash links work on any device, so a reset link opened on a phone still signs in.
    const { data, error } = code
      ? await supabase.auth.exchangeCodeForSession(code)
      : await supabase.auth.verifyOtp({ token_hash: tokenHash!, type: otpType as EmailOtpType });
    if (!error && data.user) {
      const { data: profile } = await supabase.from('profiles').select('*').eq('id', data.user.id).single();
      if (profile) {
        let role = profile.role;
        if (profile.oauth_role_pending === true) {
          const result = await supabase.rpc('complete_oauth_registration', { p_role: requestedRole ?? 'student' });
          if (result.error || !result.data) {
            const failure = new URL('/login', origin);
            failure.searchParams.set('next', next);
            failure.searchParams.set('error', 'oauth_registration_unavailable');
            return NextResponse.redirect(failure);
          }
          const registration = result.data as { role?: string };
          if (registration.role !== 'student' && registration.role !== 'teacher') return NextResponse.redirect(new URL('/login?error=oauth_registration_unavailable', origin));
          role = registration.role;
        } else if (profile.oauth_role_pending === undefined && requestedRole === 'teacher' && role !== 'teacher') {
          const created = Date.parse(data.user.created_at);
          if (Number.isFinite(created) && Date.now() - created < 120000) {
            const failure = new URL('/login', origin);
            failure.searchParams.set('next', next);
            failure.searchParams.set('error', 'oauth_registration_unavailable');
            return NextResponse.redirect(failure);
          }
        }
        const destination = new URL(origin + loginAuthNext(rawNext, role, requestedRole));
        const metadata = data.user.app_metadata;
        const googleAccount = profile.oauth_role_pending === true || metadata?.provider === 'google';
        const googleEntry = (roleHint === 'student' && googleAccount) ||
          (data.session?.provider_token && (googleAccount || metadata?.providers?.includes('google')));
        if (role === 'student' && googleEntry && profile.display_flag === null && destination.pathname !== '/login') {
          const chooseCountry = new URL(studentCountryHref(rawNext), origin);
          if (roleHint !== 'student' || !isCountryCode(country)) return NextResponse.redirect(chooseCountry);
          const saved = await setInitialStudentCountry(supabase, data.user.id, country);
          if (!saved) return NextResponse.redirect(chooseCountry);
        }
        return NextResponse.redirect(destination);
      }
    }
  }

  const loginUrl = new URL('/login', origin);
  // A mail link works once. It is also "used" when a mail scanner opened it first, and then the address is already confirmed.
  loginUrl.searchParams.set('error', searchParams.get('error') === 'access_denied' ? 'auth_cancelled' : verifiable ? 'link_used' : 'auth_callback_failed');
  loginUrl.searchParams.set('next', next);
  if (requestedRole) loginUrl.searchParams.set('role', requestedRole);
  return NextResponse.redirect(loginUrl);
}

const EMAIL_OTP_TYPES = ['signup', 'invite', 'magiclink', 'recovery', 'email_change', 'email'] as const;
function isEmailOtpType(value: string | null): value is EmailOtpType {
  return value !== null && (EMAIL_OTP_TYPES as readonly string[]).includes(value);
}
