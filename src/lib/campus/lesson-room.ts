import { createClient } from '@/lib/supabase/client';

export const ROOM_NOTE_LENGTH = 200;
export type RoomNoteKind = 'guestbook' | 'wish';
export type RoomMember = { id: string; name: string; flag: string; card: boolean; interests: string[]; pair: number | null };
type RoomEntry<K extends string> = { id: string; kind: K; body: string; author: string; name: string; teacher: boolean; at: string };
export type RoomNote = RoomEntry<'guestbook'> | RoomEntry<'wish'>;
type Chalkboard = RoomEntry<'chalkboard'>;
/** `partners`: 'none' for a one-to-one lesson, 'soon' until a day before the lesson, then 'open'. */
export type LessonRoom = {
  role: 'student' | 'teacher'; me: string;
  session: { id: string; title: string; type: string; scheduledAt: string; durationMinutes: number; status: string; teacherName: string };
  partners: 'none' | 'soon' | 'open'; partnersAt: string;
  members: RoomMember[]; notes: (RoomNote | Chalkboard)[];
};
export type RoomWriteResult = 'ok' | 'limit' | 'closed' | 'failed';

/** The lesson's own room. Null when the reader has no booking in it and does not teach it. */
export async function loadLessonRoom(sessionId: string, signal?: AbortSignal): Promise<LessonRoom | null> {
  const request = createClient().rpc('lesson_room', { p_session: sessionId });
  const { data, error } = await (signal ? request.abortSignal(signal) : request);
  if (error) throw new Error(error.message);
  return (data as LessonRoom | null) ?? null;
}

export function getChalkboard(room: LessonRoom) {
  return room.notes.find(note => note.kind === 'chalkboard');
}

export async function writeRoomNote(sessionId: string, kind: RoomNoteKind | 'chalkboard', body: string): Promise<RoomWriteResult> {
  const { data, error } = await createClient().rpc('lesson_room_write', { p_session: sessionId, p_kind: kind, p_body: body });
  const status = error ? 0 : (data as { status?: number } | null)?.status;
  return status === 200 ? 'ok' : status === 429 ? 'limit' : status === 409 ? 'closed' : 'failed';
}

export async function eraseRoomNote(noteId: string): Promise<boolean> {
  const { data, error } = await createClient().rpc('lesson_room_erase', { p_note: noteId });
  return !error && data === true;
}

/** The classmates who share the reader's pair number. */
export function partnersOf(room: LessonRoom, studentId: string): RoomMember[] {
  const pair = room.members.find(member => member.id === studentId)?.pair;
  return pair == null ? [] : room.members.filter(member => member.pair === pair && member.id !== studentId);
}

/** The whole chart: each pair (or three) in order. */
export function partnerChart(room: LessonRoom): RoomMember[][] {
  const groups = new Map<number, RoomMember[]>();
  for (const member of room.members) if (member.pair != null) groups.set(member.pair, [...(groups.get(member.pair) ?? []), member]);
  return [...groups.entries()].sort((a, b) => a[0] - b[0]).map(([, group]) => group);
}
