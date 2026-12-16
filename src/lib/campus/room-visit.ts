import { createClient } from '@/lib/supabase/client';
import { readCharacterLook, type CharacterLook } from './character-look';
import { readRoomLayout } from './my-room';
import type { RoomLayout } from './myroom3d';

/** Someone whose room can be ridden on to: a classmate of the room's owner, or someone who came by lately. */
export type RoomNeighbour = { id: string; name: string; flag: string; avatarUrl: string | null; kind: 'class' | 'visitor' };
/** A student's room as the reader may see it. Reading another student's room counts as today's visit. */
export type RoomVisit = {
  mine: boolean; /** Whether the owner shares their card, and so lets others visit. */ open: boolean;
  owner: { id: string; name: string; avatarUrl: string | null; flag: string; level: string | null; intro: string; favoriteWord: string; interests: string[] };
  gender: 'm' | 'f' | null; look: CharacterLook | null; layout: RoomLayout; attended: number; frames: number;
  /** Visitors today (Korean time) and ever; one person counts once a day. */ today: number; total: number;
  surf: RoomNeighbour[]; /** Any other open room, for a ride to somewhere new. */ random: string | null;
};

export const roomOfKey = (id: string) => ['room-of', id];
export const roomHref = (id: string) => '/student/campus/room/of/' + id;

/** Null when the room is closed to the reader: its owner does not share their card, or is not a student. */
export async function loadRoomOf(studentId: string): Promise<RoomVisit | null> {
  const { data, error } = await createClient().rpc('student_room_of', { p_student: studentId });
  if (error) throw new Error(error.message);
  const room = data as (Partial<Omit<RoomVisit, 'look' | 'layout'>> & { look?: unknown; layout?: unknown }) | null;
  if (!room?.owner) return null;
  return {
    mine: room.mine === true, open: room.open === true, owner: { ...room.owner, interests: room.owner.interests ?? [] },
    gender: room.gender === 'm' || room.gender === 'f' ? room.gender : null, look: readCharacterLook(room.look), layout: readRoomLayout(room.layout),
    attended: Number(room.attended ?? 0), frames: Number(room.frames ?? 0), today: Number(room.today ?? 0), total: Number(room.total ?? 0),
    surf: room.surf ?? [], random: room.random ?? null,
  };
}

/**
 * The line a writer has in a room's guestbook: one each, the newest they wrote. `lines` counts all they have written there,
 * `own` marks the reader's own, `mine` means the reader may take it down, `open` that its writer's own room can be visited.
 */
export type GuestNote = { id: string; body: string; color: number; at: string; authorId: string; owner: boolean; name: string; flag: string; avatarUrl: string | null; open: boolean; mine: boolean; own?: boolean; lines?: number };
/** One of the lines a writer left in a room over time. */
export type GuestLine = { id: string; body: string; at: string; mine: boolean };
export type Guestbook = { count: number; notes: GuestNote[] };
export const GUEST_NOTE_LENGTH = 100;
/** The papers a line can be written on. The database knows them by number. */
export const GUEST_PAPER = ['#fff3c4', '#ffdfe4', '#d8eefb', '#dff3d6', '#e9e0fb', '#ffe3cc'];
export const guestbookKey = (id: string) => ['room-guestbook', id];
export const guestHistoryKey = (roomId: string, authorId: string) => ['room-guestbook', roomId, 'history', authorId];

export async function loadGuestbook(studentId: string): Promise<Guestbook> {
  const { data, error } = await createClient().rpc('student_room_guestbook', { p_student: studentId });
  if (error) throw new Error(error.message);
  const book = data as Partial<Guestbook> | null;
  return { count: Number(book?.count ?? 0), notes: book?.notes ?? [] };
}
/** Everything one writer left in a room, newest first. */
export async function loadGuestHistory(studentId: string, authorId: string): Promise<GuestLine[]> {
  const { data, error } = await createClient().rpc('student_room_guestbook_history', { p_student: studentId, p_author: authorId });
  if (error) throw new Error(error.message);
  return (data as GuestLine[] | null) ?? [];
}
/** Takes a writer's whole entry down, the lines it replaced included. */
export async function clearGuestNotes(studentId: string, authorId: string): Promise<boolean> {
  const { data, error } = await createClient().rpc('student_room_guestbook_clear', { p_student: studentId, p_author: authorId });
  return !error && data === true;
}
/** Writes the reader's line, in place of the one they had there. False when it was refused: too long, or five already written there today. */
export async function writeGuestNote(studentId: string, body: string, color: number): Promise<boolean> {
  const { data, error } = await createClient().rpc('student_room_guestbook_write', { p_student: studentId, p_body: body, p_color: color });
  return !error && data === true;
}
export async function removeGuestNote(noteId: string): Promise<boolean> {
  const { data, error } = await createClient().rpc('student_room_guestbook_remove', { p_note: noteId });
  return !error && data === true;
}
/** A teacher writes a letter of encouragement to a student they teach: it lands in the letter box of the student's room. False when it was refused. */
export async function writeCheer(studentId: string, body: string): Promise<boolean> {
  const { data, error } = await createClient().rpc('student_room_cheer', { p_student: studentId, p_body: body });
  return !error && data === true;
}

/** A letter of encouragement from a teacher. Only the student it was written to can read it. */
export type RoomLetter = { id: string; body: string; at: string; name: string; avatarUrl: string | null; unread: boolean; /** A teacher's letter, or a hello from another student. */ from?: 'teacher' | 'friend'; flag?: string; authorId?: string; open?: boolean };
export type LetterBox = { unread: number; teacherUnread: number; friendUnread: number; letters: RoomLetter[] };

/** Something new at the school: a student who enrolled (`id` is theirs) or a lesson a teacher opened (`id` is the lesson's, `name` the teacher's). */
export type CampusNews = { kind: 'joined' | 'lesson'; id: string; name: string; flag: string; avatarUrl: string | null; title: string | null; at: string; greeted: boolean };
export const campusNewsKey = ['campus-news'];
export async function loadCampusNews(): Promise<CampusNews[]> {
  const { data, error } = await createClient().rpc('campus_news');
  if (error) throw new Error(error.message);
  return (data as CampusNews[] | null) ?? [];
}
/** A hello to someone who just enrolled; it lands in their letter box. False when it was refused: already greeted, or ten sent today. */
export async function greetStudent(studentId: string, body: string): Promise<boolean> {
  const { data, error } = await createClient().rpc('student_greet', { p_student: studentId, p_body: body });
  return !error && data === true;
}
export const lettersKey = (id: string) => ['room-letters', id];
/** The reader's own letter box. */
export async function loadLetters(): Promise<LetterBox> {
  const { data, error } = await createClient().rpc('student_room_letters');
  if (error) throw new Error(error.message);
  const box = data as Partial<LetterBox> | null;
  return { unread: Number(box?.unread ?? 0), teacherUnread: Number(box?.teacherUnread ?? 0), friendUnread: Number(box?.friendUnread ?? 0), letters: box?.letters ?? [] };
}
/** Marks every letter as opened. */
export async function readLetters(): Promise<boolean> {
  const { data, error } = await createClient().rpc('student_room_letters_read');
  return !error && data === true;
}

/** The longest side of a student's own photo, in pixels: it is cut square and made this small before it is sent. */
const PHOTO_SIDE = 640;
const PHOTO_BUCKET = 'student-photos';

/** Cuts a picture to its middle square and shrinks it, so a phone's large photo uploads quickly. */
async function squarePhoto(file: File): Promise<Blob> {
  const picture = await createImageBitmap(file), side = Math.min(picture.width, picture.height), size = Math.min(PHOTO_SIDE, side);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  canvas.getContext('2d')!.drawImage(picture, (picture.width - side) / 2, (picture.height - side) / 2, side, side, 0, 0, size, size);
  picture.close();
  return new Promise((done, fail) => canvas.toBlob(blob => blob ? done(blob) : fail(new Error('The picture could not be prepared')), 'image/jpeg', .88));
}

/** Puts the student's own photo on their profile, in place of the one before. Returns its address. */
export async function uploadMyPhoto(studentId: string, file: File): Promise<string> {
  const db = createClient(), path = studentId + '/' + Date.now() + '.jpg';
  const { error } = await db.storage.from(PHOTO_BUCKET).upload(path, await squarePhoto(file), { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (error) throw new Error(error.message);
  const url = db.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
  const before = (await db.from('profiles').select('avatar_url').eq('id', studentId).single()).data?.avatar_url;
  const saved = await db.from('profiles').update({ avatar_url: url, avatar_is_generated: false }).eq('id', studentId).select('id').single();
  if (saved.error) { await db.storage.from(PHOTO_BUCKET).remove([path]); throw new Error(saved.error.message); }
  const old = before?.split('/' + PHOTO_BUCKET + '/')[1];
  if (old?.startsWith(studentId + '/')) void db.storage.from(PHOTO_BUCKET).remove([old]);
  return url;
}

/** Takes the student's own photo away again: their character shows in its place. */
export async function removeMyPhoto(studentId: string): Promise<void> {
  const db = createClient(), before = (await db.from('profiles').select('avatar_url').eq('id', studentId).single()).data?.avatar_url;
  const saved = await db.from('profiles').update({ avatar_url: null, avatar_is_generated: false }).eq('id', studentId).select('id').single();
  if (saved.error) throw new Error(saved.error.message);
  const old = before?.split('/' + PHOTO_BUCKET + '/')[1];
  if (old?.startsWith(studentId + '/')) void db.storage.from(PHOTO_BUCKET).remove([old]);
}

/** A friend to exchange messages with: someone who came to the reader's room, or who wrote to them. `lines` are the last messages between them, oldest first. */
export type FriendThread = { id: string; name: string; flag: string; avatarUrl: string | null; open: boolean; visited: boolean; unread: number; canWrite: boolean; lines: { id: string; body: string; at: string; mine: boolean }[] };
export const friendThreadsKey = ['friend-threads'];
export async function loadFriendThreads(): Promise<FriendThread[]> {
  const { data, error } = await createClient().rpc('student_friend_threads');
  if (error) throw new Error(error.message);
  return (data as FriendThread[] | null) ?? [];
}
/** Sends a message to a friend. False when it was refused: they have not been to the reader's room nor written, or twenty were sent to them today. */
export async function sendToFriend(studentId: string, body: string): Promise<boolean> {
  const { data, error } = await createClient().rpc('student_friend_send', { p_student: studentId, p_body: body });
  return !error && data === true;
}
export async function readFriend(studentId: string): Promise<boolean> {
  const { data, error } = await createClient().rpc('student_friend_read', { p_student: studentId });
  return !error && data === true;
}

/** Students the reader has blocked: nothing passes between the two until the block is taken back. */
export type BlockedStudent = { id: string; name: string; flag: string };
export const blockedKey = ['blocked-students'];
export async function loadBlocked(): Promise<BlockedStudent[]> {
  const { data, error } = await createClient().rpc('student_block_list');
  if (error) throw new Error(error.message);
  return (data ?? []) as BlockedStudent[];
}
/** Blocks a student (their lines leave the reader's room) or takes the block back. */
export async function blockStudent(studentId: string, on: boolean) {
  const { data, error } = await createClient().rpc('student_block_set', { p_student: studentId, p_block: on });
  return !error && data === true;
}
/** Reports a student to the school, with the line they wrote when there is one. Ten reports a day. */
export async function reportStudent(studentId: string, noteId: string | null, reason: string) {
  const { data, error } = await createClient().rpc('student_report', { p_student: studentId, p_note: noteId, p_reason: reason });
  return !error && data === true;
}
