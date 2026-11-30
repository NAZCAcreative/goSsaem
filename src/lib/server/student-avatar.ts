import { createClient } from '@/lib/supabase/server';
import { readAvatarLook, type AvatarLook, type EquippedAvatar } from '@/lib/campus/plaza-avatar';
import type { AvatarWardrobeState } from '@/lib/campus/avatar-wardrobe';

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

export class AvatarEquipRejected extends Error {}

export async function persistStudentLook(look: AvatarLook, instanceId: string | null = null) {
  const db = await createClient();
  const { data, error } = await db.rpc('equip_student_avatar', { p_look: look, p_instance: instanceId });
  if (error && ['42501','22023'].includes(error.code)) throw new AvatarEquipRejected('이 차림으로 장착할 수 없어요.');
  if (error || !data) throw new Error('아바타를 저장하지 못했습니다.');
  return data;
}
