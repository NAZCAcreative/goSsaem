'use client';

import { ChevronRight, Plus } from 'lucide-react';
import { noteColor } from '@/lib/campus/note-colors';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import type { RoomNote } from '@/lib/campus/lesson-room';
import styles from './ClassroomWallNotes.module.css';

// Paper centres on the 1536 × 1024 classroom map, in newest-first reading order.
const spots = [
  { x: 409, y: 174, surface: 'wall' },
  { x: 1175, y: 376, surface: 'desk' },
  { x: 1127, y: 174, surface: 'wall' },
  { x: 361, y: 376, surface: 'desk' },
  { x: 285, y: 560, surface: 'desk' },
  { x: 1251, y: 560, surface: 'desk' },
] as const;

export function ClassroomWallNotes({ notes, colors, page, onPageChange, onCompose, onOpen }: {
  notes: RoomNote[];
  colors: ReadonlyMap<string, string>;
  page: number;
  onPageChange: (page: number) => void;
  onCompose?: () => void;
  onOpen: (note: RoomNote) => void;
}) {
  const { t } = useSchoolLanguage();
  if (!notes.length && !onCompose) return null;
  const pageSize = spots.length;
  const pages = Math.max(1, Math.ceil(notes.length / pageSize));
  const currentPage = Math.min(page, pages - 1);
  // Room notes arrive oldest first. Keep every sheet, with the newest one at the front.
  const end = notes.length - currentPage * pageSize;
  const visible = notes.slice(Math.max(0, end - pageSize), end).reverse();
  return <div className={styles.wall} role="group" aria-label={t('Classroom note board', '교실 메모 게시판')}
    data-class-wall="" onPointerDownCapture={event => event.stopPropagation()}>
    {visible.map((note, index) => {
      const spot = spots[index];
      return <button key={note.id} type="button" className={styles.paper}
        style={{ left: spot.x, top: spot.y, backgroundColor: noteColor(note, colors) }}
        data-note-surface={spot.surface} data-wall-note={note.author} data-wall-note-id={note.id}
        aria-label={note.name + ' · ' + (note.kind === 'wish' ? t('What I want to learn', '배우고 싶은 것') : t('Class note', '교실 메모')) + ' · ' + note.body}
        onClick={() => onOpen(note)}>
        <span className={styles.message} translate="no" dir="auto">{note.body}</span>
        <b className={styles.signature} translate="no" dir="auto">{note.name}</b>
      </button>;
    })}
    {(onCompose || pages > 1) && <div className={styles.tools}>
      {onCompose && <button type="button" className={styles.add} data-wall-compose="" onClick={onCompose}>
        <Plus size={21} strokeWidth={2.5} aria-hidden />{t('Add a note', '교실 메모 붙이기')}
      </button>}
      {pages > 1 && <button type="button" className={styles.next}
        aria-label={t('Next notes', '다음 메모') + ' (' + (currentPage + 1) + '/' + pages + ')'}
        onClick={() => onPageChange((currentPage + 1) % pages)}>
        <span>{currentPage + 1}/{pages}</span><ChevronRight size={18} aria-hidden />
      </button>}
    </div>}
  </div>;
}
