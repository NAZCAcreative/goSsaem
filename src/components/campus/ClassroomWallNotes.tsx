'use client';

import { ChevronRight, Plus } from 'lucide-react';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import type { RoomNote } from '@/lib/campus/lesson-room';
import styles from './ClassroomWallNotes.module.css';

const pageSize = 6;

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
  const pages = Math.max(1, Math.ceil(notes.length / pageSize));
  const currentPage = Math.min(page, pages - 1);
  // Room notes arrive oldest first. Keep every sheet, with the newest one at the front.
  const end = notes.length - currentPage * pageSize;
  const visible = notes.slice(Math.max(0, end - pageSize), end).reverse();
  return <div className={styles.wall} role="group" aria-label={t('Classroom note board', '교실 포스트잇 게시판')}
    data-class-wall="" data-dense={visible.length > 3 || undefined}
    onPointerDownCapture={event => event.stopPropagation()}>
    {onCompose && <button type="button" className={styles.add} data-wall-compose="" onClick={onCompose}>
      <Plus size={25} strokeWidth={2} aria-hidden />{t('Add a note', '포스트잇 붙이기')}
    </button>}
    {visible.length > 0 && <div className={styles.papers}>
      {visible.map(note => <button key={note.id} type="button" className={styles.paper}
        style={{ backgroundColor: colors.get(note.author) }} data-wall-note={note.author} data-wall-note-id={note.id}
        aria-label={note.name + ' · ' + (note.kind === 'wish' ? t('What I want to learn', '배우고 싶은 것') : t('Guestbook', '방명록')) + ' · ' + note.body}
        onClick={() => onOpen(note)}>
        <b translate="no" dir="auto">{note.name}</b><span translate="no" dir="auto">{note.body}</span>
      </button>)}
    </div>}
    {pages > 1 && <button type="button" className={styles.next}
      aria-label={t('Next notes', '다음 포스트잇') + ' (' + (currentPage + 1) + '/' + pages + ')'}
      onClick={() => onPageChange((currentPage + 1) % pages)}>
      <span>{currentPage + 1}/{pages}</span><ChevronRight size={17} aria-hidden />
    </button>}
  </div>;
}
