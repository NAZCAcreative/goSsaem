'use client';

import type { CSSProperties, ReactNode } from 'react';
import { useUiLanguage } from '@/lib/i18n/language';
import type { RoomNote } from '@/lib/campus/lesson-room';
import styles from './ClassroomNote.module.css';

export const noteBoardClass = styles.board;
export const noteElementId = (id: string) => 'classroom-note-' + id;

export function ClassroomNote({ note, color, action }: { note: RoomNote; color?: string; action?: ReactNode }) {
  const { t } = useUiLanguage();
  return <li id={noteElementId(note.id)} tabIndex={-1} className={styles.note} style={{ '--paper': color } as CSSProperties}
    data-room-note="" data-classroom-note={note.author}>
    <p className={styles.message} dir="auto" translate="no">{note.body}</p>
    <footer className={styles.signature}>
      <bdi className={styles.name} translate="no">{note.name}</bdi>
      {note.teacher && <span className={styles.teacher}>{t('Teacher', '선생님')}</span>}
      {action}
    </footer>
  </li>;
}
