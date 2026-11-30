'use server';

import { revalidatePath } from 'next/cache';
import { studentCountryNext } from '@/lib/auth-redirect';
import { setInitialStudentCountry } from '@/lib/queries/signupCountry';
import { createClient } from '@/lib/supabase/server';

export async function saveCountry(owner: string, country: string, next: string): Promise<string | null> {
  const db = await createClient();
  const { data, error } = await db.auth.getUser();
  if (error || !data.user || data.user.id !== owner) return null;
  if (!await setInitialStudentCountry(db, data.user.id, country)) return null;

  revalidatePath('/student/dashboard');
  revalidatePath('/student/campus/plaza');
  revalidatePath('/student/profile');
  return studentCountryNext(typeof next === 'string' ? next : null);
}
