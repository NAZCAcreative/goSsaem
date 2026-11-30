'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { allowCampusPreviewOnServer } from '@/lib/school-flags';
import { readSchoolIdentity } from '@/lib/school-identity';
import type { FlagMode } from '@/lib/profile-flag';
import type { LanguageLevel } from '@/types';

export async function saveStudentProfile(input: {
  owner: string; name: string; koreanLevel: LanguageLevel; nativeLanguage: string | null; flagMode: FlagMode; country: string | null;
}) {
  const db = await createClient();
  const { data } = await db.auth.getUser();
  if (!data.user || data.user.id !== input.owner) return false;
  const { error } = await db.rpc('save_student_profile', {
    p_name: input.name, p_korean_level: input.koreanLevel, p_native_language: input.nativeLanguage,
    p_flag_mode: input.flagMode, p_country: input.country,
  });
  if (error) return false;
  await syncProfile();
  return true;
}

export async function saveStudentFlag(owner: string, mode: FlagMode, country: string | null) {
  const db = await createClient();
  const { data } = await db.auth.getUser();
  if (!data.user || data.user.id !== owner) return null;
  const saved = await db.rpc('save_student_flag', { p_flag_mode: mode, p_country: country });
  if (saved.error) return null;
  await syncProfile();
  return saved.data;
}

async function syncProfile() {
  if (allowCampusPreviewOnServer()) {
    const identity = await readSchoolIdentity();
    if (identity.kind === 'student') {
      const { syncActivePlazaProfile } = await import('@/lib/campus/plaza-server');
      await syncActivePlazaProfile(identity.student);
    }
  }
  revalidatePath('/student/dashboard');
  revalidatePath('/student/campus/plaza');
  revalidatePath('/student/profile');
}
