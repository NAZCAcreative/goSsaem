import { createClient } from '@/lib/supabase/server';

/** `name` is what the campus shows: the student's nickname when they chose one. `accountName` is the name on the account. */
export type SchoolStudent = { id: string; name: string; accountName: string; avatarUrl: string | null; displayFlag: string; updatedAt: string };
type Identity = { kind: 'student'; student: SchoolStudent } | { kind: 'guest' | 'wrong-role' | 'error' };

export async function readSchoolIdentity(): Promise<Identity> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return { kind: 'guest' };
  try {
    const db = await createClient();
    const { data, error } = await db.auth.getUser();
    if (!data.user) {
      return { kind: error && error.name !== 'AuthSessionMissingError' ? 'error' : 'guest' };
    }
    const profile = await db.from('profiles').select('id, role, name, avatar_url, display_flag, updated_at').eq('id', data.user.id).maybeSingle();
    if (profile.error || !profile.data) return { kind: 'error' };
    if (profile.data.role !== 'student') return { kind: 'wrong-role' };
    const card = await db.from('student_cards').select('nickname').eq('student_id', profile.data.id).maybeSingle();
    const nickname = card.data?.nickname?.trim();
    return { kind: 'student', student: {
      id: profile.data.id, name: nickname || profile.data.name, accountName: profile.data.name, avatarUrl: profile.data.avatar_url,
      displayFlag: profile.data.display_flag ?? '', updatedAt: profile.data.updated_at,
    } };
  } catch {
    return { kind: 'error' };
  }
}
