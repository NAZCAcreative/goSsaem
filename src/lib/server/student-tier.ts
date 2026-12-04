import { createClient } from '@/lib/supabase/server';

/**
 * A full student (정식 학생) has attended at least one paid class: a completed enrolment
 * with a succeeded payment above zero. Checked on the server before anything opens on it.
 */
export async function attendedPaidLesson(studentId: string): Promise<boolean> {
  const db = await createClient();
  const { data, error } = await db.from('payments').select('id, enrollments!inner(status)')
    .eq('student_id', studentId).eq('status', 'succeeded').gt('amount', 0).eq('enrollments.status', 'completed').limit(1);
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}
