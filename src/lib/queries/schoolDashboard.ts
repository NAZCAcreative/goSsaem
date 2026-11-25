import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import type { SchoolStudent } from '@/lib/school-identity';

const nextLesson = z.object({
  enrollmentId: z.string().uuid(), sessionId: z.string().uuid(), title: z.string(),
  teacherName: z.string(), scheduledAt: z.string(), durationMinutes: z.number()
}).nullable();
const learningReport = z.object({
  completed: z.number(), minutes: z.number(), upcoming: z.number(),
  lessons: z.array(z.object({
    id: z.string().uuid(), title: z.string(), scheduledAt: z.string(), attendance: z.enum(['present', 'late', 'absent']).nullable()
  }))
});
const currentLessons = z.array(z.object({
  id: z.string().uuid(), title: z.string(), scheduled_at: z.string(),
  enrollments: z.array(z.object({ id: z.string().uuid() })).nonempty()
}));
const zone = z.object({ time_zone: z.string() }).nullable();

async function section<T>(
  request: PromiseLike<{ data: unknown; error: unknown }>, schema: z.ZodType<T>
): Promise<{ data: T; unavailable: false } | { data: null; unavailable: true }> {
  try {
    const result = await request;
    const parsed = schema.safeParse(result.data);
    if (!result.error && parsed.success) return { data: parsed.data, unavailable: false };
  } catch {
    // Other sections can still be displayed when one request fails.
  }
  return { data: null, unavailable: true };
}

export async function readStudentWorkspace(student: SchoolStudent) {
  const db = await createClient();
  const now = Date.now();
  const [next, learning, current, preferences] = await Promise.all([
    section(db.rpc('my_next_lesson'), nextLesson),
    section(db.rpc('my_learning_report', { p_page: 1 }), learningReport),
    section(db.from('lesson_sessions')
      .select('id, title, scheduled_at, enrollments!inner(id, student_id, status)')
      .eq('enrollments.student_id', student.id).eq('enrollments.status', 'confirmed')
      .in('status', ['scheduled', 'ongoing'])
      .gte('scheduled_at', new Date(now).toISOString())
      .order('scheduled_at').order('id').limit(4), currentLessons),
    section(db.from('account_preferences').select('time_zone').eq('user_id', student.id).maybeSingle(), zone)
  ]);
  const active = next.data;
  const start = active ? Date.parse(active.scheduledAt) : NaN;
  if (!current.unavailable && active && start <= now && start + active.durationMinutes * 60_000 > now) {
    // Sessions may keep the scheduled status until attendance is recorded after class.
    const activeRow: z.infer<typeof currentLessons>[number] = {
      id: active.sessionId, title: active.title, scheduled_at: active.scheduledAt, enrollments: [{ id: active.enrollmentId }]
    };
    current.data = [activeRow, ...current.data.filter(row => row.id !== active.sessionId)].slice(0, 4);
  }
  return { next, learning, current, timeZone: preferences.data?.time_zone || 'Asia/Seoul' };
}

export type WorkspaceData = Awaited<ReturnType<typeof readStudentWorkspace>>;
