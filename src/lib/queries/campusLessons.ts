import { createClient } from '@/lib/supabase/client';

export type CampusLesson = {
  enrollmentId: string;
  sessionId: string;
  title: string;
  scheduledAt: string;
  durationMinutes: number;
  teacherName: string;
};

type SessionRow = {
  id: string; scheduled_at: string; duration_minutes: number; title: string;
  profiles: { name: string } | { name: string }[] | null;
};

/** Confirmed lessons that have not ended yet, soonest first. */
export async function listMyCampusLessons(studentId: string): Promise<CampusLesson[]> {
  const { data, error } = await createClient()
    .from('enrollments')
    .select('id, status, lesson_sessions(id, scheduled_at, duration_minutes, title, profiles!lesson_sessions_teacher_id_fkey(name))')
    .eq('student_id', studentId)
    .eq('status', 'confirmed');
  if (error) throw new Error(error.message);
  const now = Date.now();
  return (data ?? [])
    .map(row => {
      const session = (Array.isArray(row.lesson_sessions) ? row.lesson_sessions[0] : row.lesson_sessions) as SessionRow | null;
      if (!session) return null;
      const teacher = Array.isArray(session.profiles) ? session.profiles[0] : session.profiles;
      return {
        enrollmentId: row.id, sessionId: session.id, title: session.title, scheduledAt: session.scheduled_at,
        durationMinutes: session.duration_minutes, teacherName: teacher?.name ?? '',
      };
    })
    .filter((lesson): lesson is CampusLesson => lesson !== null
      && Date.parse(lesson.scheduledAt) + lesson.durationMinutes * 60000 > now)
    .sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt));
}

/**
 * A full student has attended at least one paid lesson: a completed enrollment
 * with a succeeded payment above zero. Display only; anything this unlocks must
 * be checked again on the server.
 */
export async function hasAttendedPaidLesson(studentId: string): Promise<boolean> {
  const { data, error } = await createClient()
    .from('payments')
    .select('id, enrollments!inner(status)')
    .eq('student_id', studentId)
    .eq('status', 'succeeded')
    .gt('amount', 0)
    .eq('enrollments.status', 'completed')
    .limit(1);
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}
