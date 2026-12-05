'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BellRing, Copy, DoorOpen, ExternalLink, X } from 'lucide-react';
import { UiCopy } from '@/lib/i18n/UiCopy';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import { CLASSROOM_LINK } from '@/lib/campus/classroom';
import { sessionAccess } from '@/lib/queries/launch';
import type { TimedLesson } from './CampusLessonPanel';
import styles from './Plaza.module.css';
import hud from './CampusHud.module.css';

/** A window over the map, used for every campus sheet. */
export function SheetDialog({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => { dialog.close(); };
  }, []);
  return <UiCopy><dialog ref={ref} className={styles.dialog} data-sheet={title} aria-label={title}
    onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className={styles.dialogInner}>
      <div className={styles.dialogHead}><h2>{title}</h2><button className={styles.iconButton} onClick={onClose} aria-label="닫기 · Close"><X size={19} /></button></div>
      {children}
    </div>
  </dialog></UiCopy>;
}

/** The notice at the top of every map when a booked lesson is about to start or already running. */
export function LessonCallout({ lesson, onEnter, onDismiss }: { lesson: TimedLesson; onEnter: () => void; onDismiss: () => void }) {
  const { t } = useSchoolLanguage();
  return <div className={styles.calloutLayer}><div className={hud.callout} role="status" data-lesson-callout="">
    <BellRing size={20} aria-hidden />
    <span><b translate="no">{lesson.title}</b><small>{lesson.phase === 'live' ? t('Your lesson is in progress.', '수업이 진행 중이에요.') : t('Your lesson is about to start.', '곧 수업이 시작돼요.')}</small></span>
    <button type="button" className={hud.primary} onClick={onEnter}><DoorOpen size={15} aria-hidden />{t('Enter', '입장하기')}</button>
    <button type="button" className={styles.calloutClose} onClick={onDismiss} aria-label={t('Dismiss', '알림 닫기')}><X size={16} /></button>
  </div></div>;
}

/**
 * Where to join a lesson. The link the teacher registered for this session comes first;
 * the shared classroom is used only when the teacher has not registered one.
 */
export function ClassroomEntry({ lesson }: { lesson: TimedLesson }) {
  const { t } = useSchoolLanguage();
  const [link, setLink] = useState<{ url: string; own: boolean }>();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let active = true;
    setLink(undefined); setCopied(false);
    sessionAccess(lesson.sessionId)
      .then(access => access.meetingUrl && /^https:\/\//i.test(access.meetingUrl) ? { url: access.meetingUrl, own: true } : { url: CLASSROOM_LINK, own: false })
      .catch(() => ({ url: CLASSROOM_LINK, own: false }))
      .then(value => { if (active) setLink(value); });
    return () => { active = false; };
  }, [lesson.sessionId]);
  async function copyLink() {
    if (!link) return;
    try { await navigator.clipboard.writeText(link.url); setCopied(true); } catch { setCopied(false); }
  }
  return <div className={hud.entry} data-classroom-entry={link ? link.own ? 'teacher' : 'shared' : 'checking'}>
    <p><b translate="no">{lesson.title}</b>{lesson.teacherName && <> · <span translate="no">{lesson.teacherName}</span></>}</p>
    {!link ? <p role="status">{t('Checking the classroom link…', '교실 링크를 확인하는 중…')}</p> : <>
      <p>{link.own ? t('Open the classroom link your teacher registered to join your lesson.', '선생님이 등록한 교실 링크를 열어 수업에 참여하세요.')
        : t('Open the classroom link below to join your lesson. This is a temporary shared classroom.', '아래 교실 링크를 열어 수업에 참여하세요. 지금은 임시 공용 교실로 연결돼요.')}</p>
      <a className={hud.entryLink} href={link.url} target="_blank" rel="noopener noreferrer" translate="no">{link.url}</a>
      <div className={hud.entryActions}>
        <a className={hud.primary} href={link.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} aria-hidden />{t('Open classroom', '교실 열기')}</a>
        <button type="button" className={hud.ghost} onClick={() => void copyLink()}><Copy size={15} aria-hidden />{copied ? t('Copied', '복사했어요') : t('Copy link', '링크 복사')}</button>
      </div>
    </>}
  </div>;
}
