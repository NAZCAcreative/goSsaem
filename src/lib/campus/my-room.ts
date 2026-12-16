import { createClient } from '@/lib/supabase/client';
import { ROOM_THINGS, type RoomLayout } from './myroom3d';

/** A lesson the student attended: one book on the shelf of their room. */
export type RoomLesson = { sessionId: string; title: string; teacherName: string; at: string };
/** A teacher's line of praise for a lesson that is over: one frame on the wall. */
export type RoomFrame = RoomLesson & { body: string };
/** What a student's own room holds, newest first. `attended` counts every lesson, also those the shelf no longer lists. */
export type MyRoom = { attended: number; lessons: RoomLesson[]; frames: RoomFrame[] };

export const PRAISE_LENGTH = 60;

/** The plant grows through thirty stages, from a sprout to a full tree: the first twenty by lessons attended, one each, the last ten by tests passed. */
export const PLANT_LESSON_STAGES = 20, PLANT_TEST_STAGES = 10, PLANT_STAGES = PLANT_LESSON_STAGES + PLANT_TEST_STAGES;
/** How far the plant has grown: 0 a pot of soil, 30 full grown. */
export function plantStage(attended: number, tests = 0) {
  return Math.min(PLANT_LESSON_STAGES, Math.max(0, Math.floor(attended))) + Math.min(PLANT_TEST_STAGES, Math.max(0, Math.floor(tests)));
}

export async function loadMyRoom(): Promise<MyRoom> {
  const { data, error } = await createClient().rpc('my_room');
  if (error) throw new Error(error.message);
  const room = data as Partial<MyRoom> | null;
  return { attended: Number(room?.attended ?? 0), lessons: room?.lessons ?? [], frames: room?.frames ?? [] };
}

/** For the teacher: the line written for each student of a lesson, by student id. */
export async function loadPraises(sessionId: string): Promise<Record<string, string>> {
  const { data, error } = await createClient().rpc('lesson_praises_of', { p_session: sessionId });
  if (error) throw new Error(error.message);
  return (data as Record<string, string> | null) ?? {};
}

/** The teacher writes one line for a student; an empty line takes it back. False when it was refused. */
export async function writePraise(sessionId: string, studentId: string, body: string): Promise<boolean> {
  const { data, error } = await createClient().rpc('lesson_praise_set', { p_session: sessionId, p_student: studentId, p_body: body });
  return !error && data === true;
}

/** Where the student has put the things in their room; things they never moved are left out. */
export async function loadRoomLayout(): Promise<RoomLayout> {
  const { data, error } = await createClient().rpc('my_room_layout');
  if (error) throw new Error(error.message);
  return readRoomLayout(data);
}
/** A kept arrangement, read with care: only known things, each with a place. */
export function readRoomLayout(raw: unknown): RoomLayout {
  const saved = (raw && typeof raw === 'object' ? raw : {}) as Record<string, { u?: unknown; v?: unknown; r?: unknown; s?: unknown } | undefined>, layout: RoomLayout = {};
  for (const id of ROOM_THINGS) { const at = saved[id]; if (at && typeof at.u === 'number' && typeof at.v === 'number') layout[id] = { u: at.u, v: at.v, r: typeof at.r === 'number' ? at.r : 0, ...(id === 'rug' && typeof at.s === 'number' ? { s: at.s } : {}) }; }
  return layout;
}
/** Keeps a new arrangement. False when it was refused. */
export async function saveRoomLayout(layout: RoomLayout): Promise<boolean> {
  const { data, error } = await createClient().rpc('my_room_layout_set', { p_layout: layout });
  return !error && data === true;
}
