import { createClient } from '@/lib/supabase/client';
import { canVisitClassroom, type ClassroomBooking } from '@/lib/campus/classroom';

export type CampusLesson = ClassroomBooking & {
  enrollmentId: string;
  sessionId: string;
  title: string;
  durationMinutes: number;
  teacherName: string;
};

type SessionRow = {
  id: string; status: string; scheduled_at: string; duration_minutes: number; title: string;
  profiles: { name: string } | { name: string }[] | null;
};

/** Upcoming and ongoing classes the student can visit, soonest first. */
export async function listMyCampusLessons(studentId: string, db = createClient()): Promise<CampusLesson[]> {
  const { data, error } = await db
    .from('enrollments')
    .select('id, status, expires_at, lesson_sessions(id, status, scheduled_at, duration_minutes, title, profiles!lesson_sessions_teacher_id_fkey(name))')
    .eq('student_id', studentId)
    .in('status', ['pending_payment', 'confirmed']);
  if (error) throw new Error(error.message);
  const now = Date.now();
  return (data ?? [])
    .map((row): CampusLesson | null => {
      const session = (Array.isArray(row.lesson_sessions) ? row.lesson_sessions[0] : row.lesson_sessions) as SessionRow | null;
      if (!session || session.status === 'cancelled' || session.status === 'completed') return null;
      const teacher = Array.isArray(session.profiles) ? session.profiles[0] : session.profiles;
      return {
        enrollmentId: row.id, sessionId: session.id, title: session.title, scheduledAt: session.scheduled_at,
        durationMinutes: session.duration_minutes, teacherName: teacher?.name ?? '',
        status: row.status, sessionStatus: session.status, expiresAt: row.expires_at,
      };
    })
    .filter((lesson): lesson is CampusLesson => lesson !== null && canVisitClassroom(lesson, now)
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
