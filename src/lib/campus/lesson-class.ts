import { createClient } from '@/lib/supabase/client';

/** When the teacher started the class in the classroom, and when they ended it. */
export type ClassRun = { startedAt: string | null; endedAt: string | null };
const NONE: ClassRun = { startedAt: null, endedAt: null };
/** A class nobody ended closes by itself this long after the lesson's time is up, so no student stays locked in. */
const GRACE_MINUTES = 30;
/** A class started up to this long before its time is that lesson starting a little early. */
const EARLY_MINUTES = 30;

/**
 * Whether the class is running now: the teacher started it and has not ended it. A forgotten class stops counting
 * half an hour after the lesson's end (or after its length, when it was started late or long before its time).
 */
export function classRunning(run: ClassRun | null | undefined, scheduledAt: string, durationMinutes: number, now = Date.now()) {
  if (!run?.startedAt || run.endedAt) return false;
  const length = durationMinutes * 60_000;
  const started = Date.parse(run.startedAt), planned = Date.parse(scheduledAt);
  // Started well ahead of its time (a lesson held early, or tried out): it runs its own length from then, not until the planned day.
  const until = planned - started > EARLY_MINUTES * 60_000 ? started + length : Math.max(planned + length, started + length);
  return now < until + GRACE_MINUTES * 60_000;
}

function read(data: unknown): ClassRun {
  const run = data as Partial<ClassRun> | null;
  return run ? { startedAt: run.startedAt ?? null, endedAt: run.endedAt ?? null } : NONE;
}

export async function loadClassRun(sessionId: string): Promise<ClassRun> {
  const { data, error } = await createClient().rpc('lesson_class_state', { p_session: sessionId });
  if (error) throw new Error(error.message);
  return read(data);
}

/** The teacher starts or ends the class. Null when it could not be done. */
export async function setClassRun(sessionId: string, on: boolean): Promise<ClassRun | null> {
  const { data, error } = await createClient().rpc('lesson_class_set', { p_session: sessionId, p_on: on });
  return error || !data ? null : read(data);
}

/** How often a seated student's classroom tells the school they are still there. The school counts the time between two beats as seated, up to fifty seconds. */
export const SEAT_BEAT_MS = 20_000;
/** The share of the class a student must spend in the video lesson to be marked present by the classroom. */
export const PRESENT_SHARE = .7;

/**
 * One beat from a student who is in the video lesson of a running class. That time adds up to their attendance when the teacher ends
 * the class: 70% or more is present, less is late or left early, unless the teacher marked them by hand.
 */
export async function beatInClass(sessionId: string): Promise<void> {
  await createClient().rpc('lesson_class_beat', { p_session: sessionId });
}

/** For the teacher: the students who sat down while the class ran, and the mark that is waiting for each. */
export type ClassArrival = { /** Whether they first sat down in time, or more than ten minutes in. */ status: 'present' | 'late'; /** The share of the class they have sat through so far, 0 to 1. */ share: number };
export async function loadClassArrivals(sessionId: string): Promise<Record<string, ClassArrival>> {
  const { data, error } = await createClient().rpc('lesson_class_arrivals', { p_session: sessionId });
  if (error) throw new Error(error.message);
  const rows = (data as { studentId: string; status: string; seated?: number; total?: number }[] | null) ?? [];
  return Object.fromEntries(rows.map(row => [row.studentId, { status: row.status === 'late' ? 'late' : 'present', share: Math.min(1, Math.max(0, (row.seated ?? 0) / Math.max(60, row.total ?? 0))) }]));
}
