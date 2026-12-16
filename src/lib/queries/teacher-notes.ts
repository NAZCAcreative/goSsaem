import { createClient } from '@/lib/supabase/client';

/** A note between two teachers, as the reader sees it. */
export type TeacherNote = { id: string; mine: boolean; body: string; at: string };
/** A colleague who has written since the teacher last looked. */
export type NoteSender = { id: string; name: string; count: number };
export const NOTE_LENGTH = 1000;

/** The latest notes with one colleague, oldest first. Reading them marks theirs as read. */
export async function readTeacherNotes(colleague: string) {
  const { data, error } = await createClient().rpc('teacher_note_thread', { p_with: colleague });
  if (error) throw error;
  return data as unknown as TeacherNote[];
}
export async function sendTeacherNote(colleague: string, body: string) {
  const { data, error } = await createClient().rpc('send_teacher_note', { p_to: colleague, p_body: body });
  if (error) throw error;
  return data as unknown as TeacherNote;
}
export async function unreadTeacherNotes() {
  const { data, error } = await createClient().rpc('teacher_note_inbox');
  if (error) throw error;
  return data as unknown as NoteSender[];
}
/** Calls `onNote` with the sender's id whenever a colleague writes to this teacher. Returns how to stop listening. */
export function watchTeacherNotes(teacher: string, onNote: (sender: string) => void) {
  const db = createClient();
  const signal = db.channel('teacher-notes-' + teacher + '-' + crypto.randomUUID())
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'teacher_notes', filter: 'recipient_id=eq.' + teacher },
      ({ new: row }) => { if (typeof row?.sender_id === 'string') onNote(row.sender_id); })
    .subscribe();
  return () => { void db.removeChannel(signal); };
}
