import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { teacherLoginNext } from '@/lib/auth-redirect';
import { StaffroomBoard } from '@/components/features/teacher/StaffroomBoard';

export default async function StaffroomPage() {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect(teacherLoginNext('/teacher/world/staffroom'));
  const { data: member, error } = await db.rpc('staffroom_member');
  if (error) throw error;
  if (!member) redirect('/student');
  return <StaffroomBoard key={user.id} owner={user.id} />;
}
