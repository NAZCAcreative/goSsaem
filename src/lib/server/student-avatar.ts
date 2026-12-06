import { createClient } from '@/lib/supabase/server';
import { readAvatarLook, type AvatarLook, type EquippedAvatar } from '@/lib/campus/plaza-avatar';
import type { AvatarWardrobeState } from '@/lib/campus/avatar-wardrobe';
import { readCharacterLook, type CharacterLook } from '@/lib/campus/character-look';

export async function getStudentWardrobe(): Promise<AvatarWardrobeState> {
  const db = await createClient();
  const { data, error } = await db.rpc('student_wardrobe');
  if (error || !data) throw new Error('학생 옷장을 불러오지 못했습니다.');
  return data as unknown as AvatarWardrobeState;
}

export async function accountAvatar(id: string): Promise<EquippedAvatar> {
  const db = await createClient();
  const { data, error } = await db.from('account_preferences').select('campus_appearance, avatar_updated_at, wardrobe_initialized_at').eq('user_id', id).maybeSingle();
  if (error) throw new Error(error.message);
  const look = readAvatarLook(data?.campus_appearance);
  if (look && data?.wardrobe_initialized_at && data.avatar_updated_at) return { look, updatedAt: data.avatar_updated_at };
  const state = await getStudentWardrobe();
  return { look: state.look, updatedAt: state.updatedAt };
}

export async function currentStudentLook(id: string) {
  return (await accountAvatar(id)).look;
}

/** The student's code-built character, or null if they have not made one (or the column is not there yet). */
export async function studentCharacterLook(id: string): Promise<CharacterLook | null> {
  const db = await createClient();
  const { data, error } = await db.from('account_preferences').select('character_look').eq('user_id', id).maybeSingle();
  if (error) {
    if (error.code === '42703') return null;
    throw new Error(error.message);
  }
  return readCharacterLook(data?.character_look);
}

/** The characters of the named students, for drawing them on the campus. A student without one is left out. */
export async function plazaCharacterLooks(ids: string[]): Promise<Record<string, CharacterLook>> {
  if (!ids.length) return {};
  const db = await createClient();
  const { data, error } = await db.rpc('plaza_character_looks', { p_ids: ids });
  // Before the database has this function, everyone simply keeps the earlier avatar.
  if (error) {
    if (error.code === 'PGRST202' || error.code === '42883') return {};
    throw new Error(error.message);
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('아바타를 불러오지 못했습니다.');
  const looks: Record<string, CharacterLook> = {};
  for (const [id, value] of Object.entries(data)) { const look = readCharacterLook(value); if (look) looks[id] = look; }
  return looks;
}

export async function persistCharacterLook(look: CharacterLook) {
  const db = await createClient();
  const { data, error } = await db.rpc('save_character_look', { p_look: look });
  if (error || !data) throw new Error('캐릭터를 저장하지 못했습니다.');
  return data;
}

export class AvatarEquipRejected extends Error {}

export async function persistStudentLook(look: AvatarLook, instanceId: string | null = null) {
  const db = await createClient();
  const { data, error } = await db.rpc('equip_student_avatar', { p_look: look, p_instance: instanceId });
  if (error && ['42501','22023'].includes(error.code)) throw new AvatarEquipRejected('이 차림으로 장착할 수 없어요.');
  if (error || !data) throw new Error('아바타를 저장하지 못했습니다.');
  return data;
}
