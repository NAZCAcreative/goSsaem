import { localizedMetadata } from '@/lib/i18n/server';
import type { Metadata } from 'next';
import { SignupForm } from '@/components/features/auth/SignupForm';

export async function generateMetadata(): Promise<Metadata> {
  return localizedMetadata({ title: '쌤 회원가입 | GoSsaem' });
}

export default function TeacherSignupPage() {
  return <SignupForm role="teacher" />;
}
