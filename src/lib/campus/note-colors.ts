import type { LessonRoom } from './lesson-room';

/** The eight sheets a writer can choose from, by number. */
export const notePaper = ['#ffe797', '#bde3f3', '#ffc8ce', '#c3e8bd', '#d9cdf5', '#ffcfab', '#aee4d8', '#f3d2eb'];
const paper = notePaper, teacherPaper = '#eedbb1';

/** A note's colour: the sheet its writer chose, or else the colour the room gives that writer. */
export function noteColor(note: { author: string; color?: number | null }, colors: ReadonlyMap<string, string>) {
  return (note.color != null ? notePaper[note.color] : undefined) ?? colors.get(note.author);
}

function preferredSlot(id: string) {
  let hash = 0;
  for (const char of id) hash = (Math.imul(31, hash) + char.charCodeAt(0)) >>> 0;
  return hash % paper.length;
}

function paperAt(slot: number) {
  if (slot < paper.length) return paper[slot];
  // Extend the palette for larger classes without repeating the first eight sheets.
  const n = slot - paper.length;
  return `hsl(${(n * 137.508 + 47) % 360} 68% ${[79, 85, 74][n % 3]}%)`;
}

export function classroomNoteColors(room: Pick<LessonRoom, 'members' | 'notes'>, writer?: string) {
  const colors = new Map<string, string>();
  const occupied = new Set<number>();
  function assign(id: string) {
    if (colors.has(id)) return;
    let slot = preferredSlot(id);
    if (occupied.size < paper.length) {
      while (occupied.has(slot)) slot = (slot + 1) % paper.length;
    } else {
      slot = occupied.size;
    }
    occupied.add(slot);
    colors.set(id, paperAt(slot));
  }
  // The room returns members in enrolment order. Allocate before filtering by board
  // so posting, editing, sorting and switching tabs all use the same colours.
  for (const member of room.members) assign(member.id);
  const teacher = room.notes.find(note => note.teacher)?.author;
  if (teacher) colors.set(teacher, teacherPaper);
  for (const note of room.notes) assign(note.author); // A former classmate's note can still be on the wall.
  if (writer) assign(writer); // A student holding a seat can write before joining the class roster.
  return colors;
}
