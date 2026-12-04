/**
 * Temporary classroom destination. Every lesson opens this shared space until
 * each lesson session carries its own room link.
 */
export const CLASSROOM_LINK = 'https://zep.us/play/aWZ5kp';

/** Students may enter this long before the scheduled start. */
export const ENTRY_LEAD_MINUTES = 10;

export type LessonPhase = 'upcoming' | 'soon' | 'live' | 'ended';

/**
 * Where a lesson stands relative to `now`.
 * soon: inside the entry window before the start. live: between start and end.
 */
export function lessonPhase(scheduledAt: string, durationMinutes: number, now: number = Date.now()): LessonPhase {
  const start = Date.parse(scheduledAt);
  if (!Number.isFinite(start)) return 'ended';
  const end = start + Math.max(0, durationMinutes) * 60000;
  if (now >= end) return 'ended';
  if (now >= start) return 'live';
  if (now >= start - ENTRY_LEAD_MINUTES * 60000) return 'soon';
  return 'upcoming';
}

export function canEnterLesson(phase: LessonPhase) {
  return phase === 'soon' || phase === 'live';
}

/** Whole minutes until the start, never negative. */
export function minutesUntil(scheduledAt: string, now: number = Date.now()) {
  return Math.max(0, Math.ceil((Date.parse(scheduledAt) - now) / 60000));
}
