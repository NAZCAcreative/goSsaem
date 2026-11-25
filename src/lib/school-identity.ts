import { createClient } from '@/lib/supabase/server';

export type SchoolStudent = { id: string; name: string; avatarUrl: string | null };
type Identity = { kind: 'student'; student: SchoolStudent } | { kind: 'guest' | 'wrong-role' | 'error' };

export async function readSchoolIdentity(): Promise<Identity> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return { kind: 'guest' };
  try {
    const db = await createClient();
    const { data, error } = await db.auth.getUser();
    if (!data.user) {
      return { kind: error && error.name !== 'AuthSessionMissingError' ? 'error' : 'guest' };
    }
    const profile = await db.from('profiles').select('id, role, name, avatar_url').eq('id', data.user.id).maybeSingle();
    if (profile.error || !profile.data) return { kind: 'error' };
    if (profile.data.role !== 'student') return { kind: 'wrong-role' };
    return { kind: 'student', student: { id: profile.data.id, name: profile.data.name, avatarUrl: profile.data.avatar_url } };
  } catch {
    return { kind: 'error' };
  }
}
