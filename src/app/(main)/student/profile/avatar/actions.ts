'use server';

import { revalidatePath } from 'next/cache';
import { readAvatarLook } from '@/lib/campus/plaza-avatar';
import { allowCampusPreviewOnServer } from '@/lib/school-flags';
import { readSchoolIdentity } from '@/lib/school-identity';
import { AvatarEquipRejected, persistStudentLook } from '@/lib/server/student-avatar';

export async function saveWardrobe(owner: string, value: unknown, instanceId: string | null) {
  const look = readAvatarLook(value);
  const identity = await readSchoolIdentity();
  if (!look || identity.kind !== 'student' || identity.student.id !== owner) return false;
  let revision: string;
  try {
    revision = await persistStudentLook(look, instanceId);
  } catch (error) {
    if (error instanceof AvatarEquipRejected) return false;
    throw error;
  }
  if (allowCampusPreviewOnServer()) {
    const { syncActivePlazaLook } = await import('@/lib/campus/plaza-server');
    await syncActivePlazaLook(owner, look, revision);
  }
  revalidatePath('/student/profile/avatar');
  revalidatePath('/account');
  return true;
}
