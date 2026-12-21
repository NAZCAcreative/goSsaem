import { createClient } from '@/lib/supabase/server';

/**
 * Which map worlds the administrators have open, read on the server before a page of one is drawn. If the answer
 * cannot be read the place counts as closed, the same as on the client (lib/sitePlaces).
 */
export async function sitePlacesOnServer(): Promise<{ teacherWorld: boolean; plaza: boolean }> {
  try {
    const db = await createClient();
    const { data, error } = await db.rpc('site_places');
    const value = !error && data && typeof data === 'object' ? data as Record<string, unknown> : {};
    return { teacherWorld: value.teacherWorld === true, plaza: value.plaza === true };
  } catch { return { teacherWorld: false, plaza: false }; }
}
