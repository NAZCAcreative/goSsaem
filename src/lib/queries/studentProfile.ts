import { createClient } from '@/lib/supabase/client';
import type { LanguageLevel } from '@/types';
import { listMyCoupons } from './coupons';

export type StudentProfile = {
  name: string;
  avatarUrl: string | null;
  koreanLevel: LanguageLevel;
  nativeLanguage: string | null;
  displayFlag: string;
};

export async function getStudentProfile(userId: string): Promise<StudentProfile | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('profiles')
    .select('name, avatar_url, korean_level, native_language, display_flag')
    .eq('id', userId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;
  return { name: data.name, avatarUrl: data.avatar_url, koreanLevel: data.korean_level, nativeLanguage: data.native_language, displayFlag: data.display_flag ?? '' };
}

export async function getStudentProfileForEdit(userId: string) {
  const [profile, preferences] = await Promise.all([
    getStudentProfile(userId),
    createClient().from('account_preferences').select('flag_country').eq('user_id', userId).maybeSingle(),
  ]);
  if (preferences.error) throw new Error(preferences.error.message);
  if (!profile) throw new Error('학생 프로필을 찾을 수 없습니다.');
  return { ...profile, country: preferences.data?.flag_country ?? null };
}

export type StudentStats = {
  bookingsCount: number;
  wishlistCount: number;
  reviewsCount: number;
  availableCouponsCount: number;
};

async function countRows(table: 'enrollments' | 'wishlists' | 'reviews', column: 'student_id', userId: string): Promise<number> {
  const supabase = createClient();
  const { count, error } = await supabase.from(table).select('id', { count: 'exact', head: true }).eq(column, userId);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function getStudentStats(userId: string): Promise<StudentStats> {
  const [bookingsCount, wishlistCount, reviewsCount, couponsResult] = await Promise.all([
    countRows('enrollments', 'student_id', userId),
    countRows('wishlists', 'student_id', userId),
    countRows('reviews', 'student_id', userId),
    listMyCoupons(userId),
  ]);

  return {
    bookingsCount,
    wishlistCount,
    reviewsCount,
    availableCouponsCount: couponsResult.length,
  };
}
