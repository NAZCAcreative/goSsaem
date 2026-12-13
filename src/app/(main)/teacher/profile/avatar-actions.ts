'use server';

import { readCharacterLook } from '@/lib/campus/character-look';
import { createClient } from '@/lib/supabase/server';

export async function saveTeacherAvatar(owner: string, value: unknown) {
  const look = readCharacterLook(value, 'teacher');
  if (!look) return false;
  const db = await createClient();
  const { data } = await db.auth.getUser();
  if (data.user?.id !== owner) return false;
  const saved = await db.rpc('save_character_look', { p_look: look });
  return !saved.error && !!saved.data;
}
