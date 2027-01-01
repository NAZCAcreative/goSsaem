import { localizedMetadata } from '@/lib/i18n/server';
import type { Metadata } from 'next';
import { SignupSwitch } from '@/components/features/auth/SignupSwitch';
import { safeAuthNext } from '@/lib/auth-redirect';

export async function generateMetadata(): Promise<Metadata> {
  return localizedMetadata({ title: '회원가입 | GoSsaem' });
}

/** Students and teachers sign up on this one page; ?role= says which form opens first. */
export default async function SignupPage({ searchParams }: { searchParams: Promise<{ role?: string; next?: string | string[] }> }) {
  const { role, next } = await searchParams;
  return <SignupSwitch initial={role === 'teacher' ? 'teacher' : 'student'} next={typeof next === 'string' && next ? safeAuthNext(next) : undefined} />;
}
