import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { teacherLoginNext } from '@/lib/auth-redirect';
import { ShareHub } from '@/components/features/teacher/share/ShareHub';

/** The teachers' sharing page. `?share=<material id>` opens the share form on a file from the teacher's own materials. */
export default async function TeacherSharePage({ searchParams }: { searchParams: Promise<{ share?: string }> }) {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect(teacherLoginNext('/teacher/share'));
  const { data: member, error } = await db.rpc('staffroom_member');
  if (error) throw error;
  if (!member) redirect('/student');
  const { share } = await searchParams;
  const first = /^[0-9a-f-]{36}$/i.test(share ?? '') ? share : undefined;
  return <ShareHub key={user.id} owner={user.id} shareFirst={first} />;
}
