'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BellRing, Clock3, DoorOpen, X } from 'lucide-react';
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
 * Where to join a lesson: its own classroom, where the video lesson is held.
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
  return <div className={hud.entry} data-classroom-entry={access.isError ? 'failed' : access.isPending ? 'checking' : opensAt ? 'upcoming' : !link ? 'closed' : 'open'}>
    <p><b translate="no">{lesson.title}</b>{lesson.teacherName && <> · <span translate="no">{lesson.teacherName}</span></>}</p>
    {access.isError ? <>
      <p role="alert">{t('Could not confirm access to this lesson.', '이 수업에 입장할 수 있는지 확인하지 못했어요.')}</p>
      <button type="button" className={hud.ghost} onClick={() => void access.refetch()}>{t('Try again', '다시 시도')}</button>
    </> : access.isPending ? <p role="status">{t('Checking the classroom…', '교실을 확인하는 중…')}</p>
    : opensAt ? <>
      <div className={hud.entryTiming} role="status">
        <p>{t('Lesson entry opens ' + ENTRY_LEAD_MINUTES + ' minutes before class.', '수업 시작 ' + ENTRY_LEAD_MINUTES + '분 전부터 참여할 수 있어요.')}</p>
        <div><Clock3 size={19} aria-hidden /><span>{t('Entry opens', '참여 가능 시간')}<time dateTime={opensAt}>{formatLessonTime(opensAt, zone)}</time></span></div>
      </div>
      {onClose && <button type="button" className={hud.primary} onClick={onClose}>{t('OK', '확인')}</button>}
    </> : !link ? <p role="status">{t('This lesson is closed for entry.', '지금은 이 수업에 입장할 수 없어요.')}</p> : <>
      <p>{t('The lesson is held by video in its own classroom. Go in and press “Enter lesson” once your teacher opens it.', '수업은 이 수업의 교실에서 화상으로 진행돼요. 교실에 들어가 선생님이 수업을 열면 “수업 들어가기”를 눌러 주세요.')}</p>
      <div className={hud.entryActions}>
        <a className={hud.primary} href={link.url} data-classroom-go=""><DoorOpen size={15} aria-hidden />{t('Go to classroom', '교실 가기')}</a>
      </div>
    </>}
  </div>;
}
