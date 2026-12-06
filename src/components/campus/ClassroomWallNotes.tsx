'use client';

import { useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import type { RoomNote } from '@/lib/campus/lesson-room';
import styles from './ClassroomWallNotes.module.css';

const pageSize = 6;

export function ClassroomWallNotes({ notes, colors, onOpen }: {
  notes: RoomNote[];
  colors: ReadonlyMap<string, string>;
  onOpen: (note: RoomNote) => void;
}) {
  const { t } = useSchoolLanguage();
  const [requestedPage, setPage] = useState(0);
  // The writer keeps their place on the wall as new lines replace the first one.
  const papers = useMemo(() => Array.from(new Map(notes.map(note => [note.author, note])).values()), [notes]);
  if (!papers.length) return null;
  const pages = Math.ceil(papers.length / pageSize);
  const page = Math.min(requestedPage, pages - 1);
  const visible = papers.slice(page * pageSize, (page + 1) * pageSize);
  return <div className={styles.wall} role="group" aria-label={t('Classroom note board', '교실 포스트잇 게시판')}
    data-class-wall="" data-dense={visible.length > 3 || undefined}
    onPointerDownCapture={event => event.stopPropagation()}>
    <div className={styles.papers}>
      {visible.map(note => <button key={note.author} type="button" className={styles.paper}
        style={{ backgroundColor: colors.get(note.author) }} data-wall-note={note.author}
        aria-label={note.name + ' · ' + (note.kind === 'wish' ? t('What I want to learn', '배우고 싶은 것') : t('Guestbook', '방명록')) + ' · ' + note.body}
        onClick={() => onOpen(note)}>
        <b translate="no" dir="auto">{note.name}</b><span translate="no" dir="auto">{note.body}</span>
      </button>)}
    </div>
    {pages > 1 && <button type="button" className={styles.next}
      aria-label={t('Next notes', '다음 포스트잇') + ' (' + (page + 1) + '/' + pages + ')'}
      onClick={() => setPage((page + 1) % pages)}>
      <span>{page + 1}/{pages}</span><ChevronRight size={17} aria-hidden />
    </button>}
  </div>;
}
