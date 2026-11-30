import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.generated';
import { isCountryCode } from '@/lib/profile-flag';

/** Complete a student's first choice without replacing a choice saved in another tab. */
export async function setInitialStudentCountry(db: SupabaseClient<Database>, owner: string, country: string): Promise<boolean> {
  if (!isCountryCode(country)) return false;
  const { count, error } = await db.from('profiles').update({ display_flag: country }, { count: 'exact' })
    .eq('id', owner).eq('role', 'student').is('display_flag', null);
  if (error) return false;
  if (count === 1) return true;

  const existing = await db.from('profiles').select('display_flag')
    .eq('id', owner).eq('role', 'student').maybeSingle();
  return !existing.error && existing.data?.display_flag != null;
}
