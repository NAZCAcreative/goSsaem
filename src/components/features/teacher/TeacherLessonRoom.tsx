'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { DoorOpen } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useUiLanguage } from '@/lib/i18n/language';
import { LessonCall } from '@/components/features/lesson/LessonCall';
import { lessonPhase } from '@/lib/campus/classroom';
import { ClassroomNote, noteBoardClass } from '@/components/campus/ClassroomNote';
import { useLessonRoom } from '@/components/campus/useLessonRoom';
import { eraseRoomNote, getChalkboard, partnerChart, ROOM_NOTE_LENGTH, writeRoomNote } from '@/lib/campus/lesson-room';
import { classroomNoteColors, noteColor } from '@/lib/campus/note-colors';

/** The teacher's chalkboard, students' notes and the partner chart for this lesson. */
export function TeacherLessonRoom({ sessionId }: { sessionId: string }) {
  const { t } = useUiLanguage();
  const { data: room, isError, refetch } = useLessonRoom(sessionId);
  const cache = useQueryClient();
  const [text, setText] = useState('');
  const [boardDraft, setBoardDraft] = useState<string | null>(null);
  const [boardNotice, setBoardNotice] = useState<{ message: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const refresh = () => cache.invalidateQueries({ queryKey: ['lesson-room', sessionId], exact: true });
  const saveError = t('That could not be saved. Please try again.', '저장하지 못했어요. 다시 시도해 주세요.');
  async function saveBoard(body: string) {
    if (busy) return;
    setBusy(true);
    setBoardNotice(null);
    try {
      const result = await writeRoomNote(sessionId, 'chalkboard', body);
      if (result === 'ok') {
        await refresh();
        setBoardDraft(null);
        setBoardNotice({ message: body ? t('Saved to the chalkboard.', '교실 칠판에 썼어요.') : t('Chalkboard cleared.', '칠판을 지웠어요.') });
      } else {
        setBoardNotice({ error: true, message: result === 'closed' ? t('This lesson was cancelled.', '취소된 수업이에요.') : saveError });
      }
    } catch {
      setBoardNotice({ error: true, message: saveError });
    } finally {
      setBusy(false);
    }
  }
  async function post(event: FormEvent) {
    event.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true); setProblem('');
    try {
      const result = await writeRoomNote(sessionId, 'guestbook', text);
      if (result === 'ok') { setText(''); await refresh(); }
      else setProblem(result === 'limit' ? t('You can leave up to ten lines in one guestbook.', '방명록은 한 수업에 열 줄까지 남길 수 있어요.') : saveError);
    } catch {
      setProblem(saveError);
    } finally {
      setBusy(false);
    }
  }
  async function erase(id: string) {
    if (busy) return;
    setBusy(true); setProblem('');
    const deleteError = t('That entry could not be deleted. Please try again.', '글을 삭제하지 못했어요. 다시 시도해 주세요.');
    try {
      if (await eraseRoomNote(id)) await refresh();
      else setProblem(deleteError);
    } catch {
      setProblem(deleteError);
    } finally {
      setBusy(false);
    }
  }
  const retry = isError && <p className="my-2 text-sm text-on-surface-variant" role="status">
    {t('The classroom notes could not be refreshed.', '교실 소식을 새로 불러오지 못했어요.')}
    <button type="button" className="ml-2 font-semibold text-primary underline" onClick={() => void refetch()}><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">refresh</span>{t('Try again', '다시 시도')}</button>
  </p>;
  if (room === undefined) return <section className="mb-8 rounded-xl border border-surface-container-high bg-surface-container-lowest p-4 text-on-surface-variant">
    {retry || <p role="status">{t('Loading classroom notes…', '교실 소식을 불러오는 중…')}</p>}</section>;
  if (!room || room.role !== 'teacher') return null;
  const wishes = room.notes.filter(note => note.kind === 'wish'), guestbook = room.notes.filter(note => note.kind === 'guestbook');
  const savedBoard = getChalkboard(room)?.body ?? '';
  const boardText = boardDraft ?? savedBoard;
  const boardLocked = busy || room.session.status === 'cancelled';
  const noteColors = classroomNoteColors(room);
  const chart = partnerChart(room);
  const callOpen = (room.session.status === 'scheduled' || room.session.status === 'ongoing') && lessonPhase(room.session.scheduledAt, room.session.durationMinutes) !== 'ended';
  const card = 'rounded-xl border border-surface-container bg-surface-container-low p-4';
  return <section className="mb-8 rounded-xl border border-surface-container-high bg-surface-container-lowest p-4 shadow-[0px_4px_20px_rgba(0,0,0,0.04)]" data-teacher-room={sessionId}>
    <h2 className="font-headline-md text-headline-md text-on-surface">{t('From the classroom', '우리 반 교실 소식')}</h2>
    {retry}
    <div className="mt-3 rounded-xl border border-surface-container bg-surface-container-low p-4" data-teacher-video-classroom="">
      <h3 className="font-label-lg text-label-lg text-on-surface">{t('Video classroom', '화상 교실')}</h3>
      <p className="mt-1 text-sm text-on-surface-variant">{callOpen ? t('Your booked students join from their campus classroom. Camera, whiteboard and screen sharing are ready.', '예약한 학생들은 캠퍼스 교실에서 들어와요. 카메라, 화이트보드, 화면 공유를 쓸 수 있어요.')
        : t('The lesson is over or was cancelled, so the classroom is closed.', '끝났거나 취소된 수업이라 교실이 닫혔어요.')}</p>
      {callOpen && <p className="mt-1 text-sm text-on-surface-variant">{t('Enter the classroom before the lesson: you stand by the board, start the class, check attendance and teach by video, all in one place.', '수업 전에 교실에 들어가 보세요. 칠판 앞에 서서 수업을 시작하고, 출석을 체크하고, 화상으로 가르치는 것까지 한곳에서 해요.')}</p>}
      {callOpen && <Link href={'/teacher/classroom/' + sessionId} data-teacher-enter-classroom=""
        className="mr-2 mt-3 inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary"><DoorOpen size={17} aria-hidden />{t('Enter classroom', '교실 입장')}</Link>}
      <LessonCall sessionId={sessionId} owner={room.me} name={room.session.teacherName} role="teacher" title={room.session.title} open={callOpen} startsAt={Date.parse(room.session.scheduledAt)}
        className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-lg border border-outline-variant px-4 text-sm font-semibold text-on-surface disabled:opacity-50" />
    </div>
    <p className="mt-1 font-body-md text-body-md text-on-surface-variant">{t('What your students wrote in this lesson’s campus classroom before class.', '학생들이 수업 전에 캠퍼스 교실에 남긴 글이에요.')}</p>
    <div className="mt-4 grid gap-3 lg:grid-cols-2">
      <form data-chalkboard-editor="" className={card + ' lg:col-span-2'}
        onSubmit={event => { event.preventDefault(); void saveBoard(boardText.trim()); }}>
        <h3 className="font-label-lg text-label-lg text-on-surface">{t('Classroom chalkboard', '교실 칠판')}</h3>
        <p className="mt-1 text-sm text-on-surface-variant">{t('Students see this message on the front board when they enter the classroom.', '학생들이 교실에 들어오면 정면 칠판에 이 글이 보여요.')}</p>
        <textarea aria-label={t('Chalkboard message', '칠판에 쓸 말')} dir="auto" value={boardText} disabled={boardLocked}
          maxLength={ROOM_NOTE_LENGTH} rows={3} placeholder={t('What would you like to tell the class?', '우리 반에 하고 싶은 말을 적어 주세요.')}
          onChange={event => { setBoardDraft(event.target.value); setBoardNotice(null); }}
          className="mt-3 block w-full resize-y rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-base font-medium text-on-surface focus-visible:outline-primary" />
        <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
          <span className="mr-auto text-xs tabular-nums text-on-surface-variant">{boardText.length}/{ROOM_NOTE_LENGTH}</span>
          {savedBoard && <button type="button" disabled={boardLocked} onClick={() => void saveBoard('')}
            className="min-h-11 rounded-lg px-3 text-sm font-semibold text-on-surface-variant hover:underline disabled:opacity-50"><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">delete</span>{t('Clear board', '칠판 지우기')}</button>}
          <button type="submit" disabled={boardLocked || boardText.trim() === savedBoard}
            className="min-h-11 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-50"><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">save</span>{t('Save to board', '칠판에 저장')}</button>
        </div>
        {boardNotice && <p role={boardNotice.error ? 'alert' : 'status'} className={'mt-2 text-sm ' + (boardNotice.error ? 'text-error' : 'text-on-surface-variant')}>{boardNotice.message}</p>}
      </form>
      <article className={card}>
        <h3 className="font-label-lg text-label-lg text-on-surface">{t('What they want to learn', '배우고 싶은 것')} <span className="text-outline">{wishes.length}/{room.members.length}</span></h3>
        {!wishes.length ? <p className="mt-2 text-sm text-on-surface-variant">{t('No one has written yet.', '아직 남긴 학생이 없어요.')}</p>
          : <ul className={noteBoardClass}>{wishes.map(note =>
            <ClassroomNote key={note.id} note={note} color={noteColor(note, noteColors)} />
          )}</ul>}
      </article>
      <article className={card}>
        <h3 className="font-label-lg text-label-lg text-on-surface">{t('Partner chart', '짝꿍표')}</h3>
        {room.partners === 'none' ? <p className="mt-2 text-sm text-on-surface-variant">{t('One-to-one lessons have no partners.', '1:1 수업에는 짝꿍이 없어요.')}</p>
          : room.partners === 'soon' ? <p className="mt-2 text-sm text-on-surface-variant">{t('Partners are made one day before class. Students who share interests are paired first.', '짝꿍은 수업 하루 전에 정해져요. 관심사가 겹치는 학생끼리 먼저 짝이 돼요.')}</p>
          : !chart.length ? <p className="mt-2 text-sm text-on-surface-variant">{t('There are not enough students to pair yet.', '아직 짝을 지을 학생이 부족해요.')}</p>
          : <ol className="mt-2 grid gap-2">{chart.map((group, index) => <li key={index} className="rounded-lg bg-surface-container-lowest p-3 text-sm font-semibold text-on-surface" translate="no">
            {group.map(member => member.name).join('  ♥  ')}</li>)}</ol>}
      </article>
      <article className={card + ' lg:col-span-2'}>
        <h3 className="font-label-lg text-label-lg text-on-surface">{t('Guestbook', '방명록')}</h3>
        <form onSubmit={event => void post(event)} className="mt-2 flex gap-2">
          <input value={text} disabled={busy} onChange={event => setText(event.target.value)} maxLength={ROOM_NOTE_LENGTH} aria-label={t('Guestbook line', '방명록에 남길 말')}
            placeholder={t('Leave a line in the guestbook…', '방명록에 한 줄 남겨 주세요…')} className="min-w-0 flex-1 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm" />
          <button type="submit" disabled={busy || !text.trim()} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-primary disabled:opacity-50"><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">send</span>{t('Post', '남기기')}</button>
        </form>
        {problem && <p role="alert" className="mt-2 text-sm text-error">{problem}</p>}
        {guestbook.length > 0 && <ul className={noteBoardClass}>{[...guestbook].reverse().map(note =>
          <ClassroomNote key={note.id} note={note} color={noteColor(note, noteColors)} action={
            <button type="button" onClick={() => void erase(note.id)} disabled={busy}
              className="rounded px-2 py-1 text-xs font-semibold hover:underline focus-visible:outline disabled:opacity-50"><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">delete</span>{t('Delete', '삭제')}</button>
          } />
        )}</ul>}
      </article>
    </div>
  </section>;
}
