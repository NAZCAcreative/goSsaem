import { useQuery } from '@tanstack/react-query';
import { createClient } from '@/lib/supabase/client';
import type { CharacterLook } from './character-look';

/** What a student told the school on their first visit. Only they can read it. */
export type Welcome = { welcomed: boolean; gender: CharacterLook['gender'] | null; age: string | null };
export const AGE_GROUPS = ['teens', 'twenties', 'thirties', 'forties', 'fifties'] as const;
export const WELCOME_LEVELS = ['beginner', 'elementary', 'intermediate', 'advanced'] as const;

export async function loadWelcome(): Promise<Welcome> {
  const { data, error } = await createClient().rpc('student_welcome_get');
  if (error) throw error;
  const row = (data ?? {}) as { welcomed?: unknown; gender?: unknown; age?: unknown };
  return { welcomed: row.welcomed === true, gender: row.gender === 'm' || row.gender === 'f' ? row.gender : null, age: typeof row.age === 'string' ? row.age : null };
}
/** Saves the answers; a question left unanswered is passed as null and changes nothing. */
export async function saveWelcome(answers: { gender: string | null; age: string | null; level: string | null }) {
  const { data, error } = await createClient().rpc('student_welcome_set', { p_gender: answers.gender, p_age: answers.age, p_level: answers.level });
  return !error && data === true;
}
/** Why a student learns Korean and how they learn it now. Both are optional and may hold several answers. */
export const WELCOME_REASONS = ['culture', 'travel', 'work_study', 'topik', 'family', 'interest'] as const;
export const WELCOME_METHODS = ['apps', 'videos', 'private', 'group', 'books', 'none'] as const;
export async function saveWelcomeMore(reasons: string[], methods: string[]) {
  const { data, error } = await createClient().rpc('student_welcome_more', { p_reasons: reasons, p_methods: methods });
  return !error && data === true;
}
export const welcomeKey = (id?: string) => ['student-welcome', id];
export function useStudentWelcome(id?: string) {
  return useQuery({ queryKey: welcomeKey(id), enabled: Boolean(id), staleTime: 5 * 60_000, queryFn: loadWelcome });
}
