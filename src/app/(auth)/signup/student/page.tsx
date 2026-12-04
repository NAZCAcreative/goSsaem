import { localizedMetadata } from '@/lib/i18n/server';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SignupForm } from '@/components/features/auth/SignupForm';
import { safeAuthNext } from '@/lib/auth-redirect';
import { schoolEnabled } from '@/lib/school-flags';

export async function generateMetadata(): Promise<Metadata> {
  return localizedMetadata({ title: schoolEnabled ? 'Student admission | GO SSAEM' : '학생 회원가입 | GoSsaem' });
}

export default async function StudentSignupPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  if (!schoolEnabled) return <SignupForm role="student" />;
  // Students enrol in a layer over the school gate; this address only forwards old links there.
  const { next } = await searchParams;
  redirect('/student?' + new URLSearchParams({ auth: 'signup', ...(typeof next === 'string' && next ? { next: safeAuthNext(next) } : {}) }));
}
