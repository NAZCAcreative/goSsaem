'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BellRing, Clock3, Copy, DoorOpen, ExternalLink, X } from 'lucide-react';
import { UiCopy } from '@/lib/i18n/UiCopy';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import { classroomDestination, ENTRY_LEAD_MINUTES } from '@/lib/campus/classroom';
import { sessionAccess, type SessionAccess } from '@/lib/queries/launch';
import { formatLessonTime } from '@/lib/time';
import { useTimeZone } from '@/lib/use-time-zone';
import type { TimedLesson } from './CampusLessonPanel';
import styles from './Plaza.module.css';
import hud from './CampusHud.module.css';

/** A window over the map, used for every campus sheet. */
export function SheetDialog({ title, children, onClose, centered }: { title: string; children: ReactNode; onClose: () => void; centered?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => { dialog.close(); };
  }, []);
  return <UiCopy><dialog ref={ref} className={styles.dialog} data-sheet={title} data-placement={centered ? 'center' : undefined} aria-label={title}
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

function millisecondsUntilEntry(session?: SessionAccess) {
  return session?.status === 'scheduled' ? Date.parse(session.opensAt) - Date.parse(session.serverNow) : 0;
}

/**
 * Where to join a lesson. The link the teacher registered for this session comes first;
 * the shared classroom is used only when the teacher has not registered one.
 */
export function ClassroomEntry({ lesson, onClose }: { lesson: Pick<TimedLesson, 'sessionId' | 'title' | 'teacherName'>; onClose?: () => void }) {
  const { t } = useSchoolLanguage();
  const zone = useTimeZone();
  const access = useQuery({
    queryKey: ['campus-classroom-entry', lesson.sessionId],
    queryFn: () => sessionAccess(lesson.sessionId),
    gcTime: 0,
    staleTime: 0,
    retry: false,
    refetchInterval: ({ state }) => {
      const wait = state.status === 'success' ? millisecondsUntilEntry(state.data) : 0;
      return wait > 0 ? Math.min(wait + 100, 86400000) : false;
    },
  });
  const link = access.data && classroomDestination(access.data);
  const opensAt = millisecondsUntilEntry(access.data) > 0 ? access.data?.opensAt : undefined;
  const [copied, setCopied] = useState(false);
  useEffect(() => { setCopied(false); }, [lesson.sessionId, link?.url]);
  async function copyLink() {
    if (!link) return;
    try { await navigator.clipboard.writeText(link.url); setCopied(true); } catch { setCopied(false); }
  }
  return <div className={hud.entry} data-classroom-entry={access.isError ? 'failed' : access.isPending ? 'checking' : opensAt ? 'upcoming' : !link ? 'closed' : link.own ? 'teacher' : 'shared'}>
    <p><b translate="no">{lesson.title}</b>{lesson.teacherName && <> · <span translate="no">{lesson.teacherName}</span></>}</p>
    {access.isError ? <>
      <p role="alert">{t('Could not confirm access to this lesson.', '이 수업에 입장할 수 있는지 확인하지 못했어요.')}</p>
      <button type="button" className={hud.ghost} onClick={() => void access.refetch()}>{t('Try again', '다시 시도')}</button>
    </> : access.isPending ? <p role="status">{t('Checking the classroom link…', '교실 링크를 확인하는 중…')}</p>
    : opensAt ? <>
      <div className={hud.entryTiming} role="status">
        <p>{t('Lesson entry opens ' + ENTRY_LEAD_MINUTES + ' minutes before class.', '수업 시작 ' + ENTRY_LEAD_MINUTES + '분 전부터 참여할 수 있어요.')}</p>
        <div><Clock3 size={19} aria-hidden /><span>{t('Entry opens', '참여 가능 시간')}<time dateTime={opensAt}>{formatLessonTime(opensAt, zone)}</time></span></div>
      </div>
      {onClose && <button type="button" className={hud.primary} onClick={onClose}>{t('OK', '확인')}</button>}
    </> : !link ? <p role="status">{t('This lesson is closed for entry.', '지금은 이 수업에 입장할 수 없어요.')}</p> : <>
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
