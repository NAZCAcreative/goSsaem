import type { SessionAccess } from '@/lib/queries/launch';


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

export type ClassroomBooking = { status: string; sessionStatus: string; scheduledAt: string; expiresAt: string | null };

/** The campus room also opens while the student's seat is being held for checkout. */
export function canVisitClassroom(booking: ClassroomBooking, now = Date.now()) {
  if (booking.status === 'confirmed' || booking.status === 'completed') return true;
  return booking.status === 'pending_payment' && booking.sessionStatus === 'scheduled' && booking.expiresAt !== null
    && Date.parse(booking.expiresAt) > now && Date.parse(booking.scheduledAt) > now;
}

export function lessonRoomHref(sessionId: string) {
  return '/student/campus/class/' + sessionId;
}

/**
 * Where a student goes to take a lesson: its own classroom on the campus, where the video lesson is held.
 * Open from shortly before the start until the lesson is over. No outside meeting link is used.
 */
export function classroomDestination(access: Pick<SessionAccess, 'id' | 'status' | 'scheduledAt' | 'durationMinutes' | 'serverNow'>) {
  const phase = lessonPhase(access.scheduledAt, access.durationMinutes, Date.parse(access.serverNow));
  if (!canEnterLesson(phase) || (access.status !== 'scheduled' && access.status !== 'ongoing')) return null;
  return { url: lessonRoomHref(access.id) };
}

/** Whole minutes until the start, never negative. */
export function minutesUntil(scheduledAt: string, now: number = Date.now()) {
  return Math.max(0, Math.ceil((Date.parse(scheduledAt) - now) / 60000));
}
