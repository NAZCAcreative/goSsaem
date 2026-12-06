'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useUiLanguage } from '@/lib/i18n/language';
import { eraseRoomNote, loadLessonRoom, partnerChart, ROOM_NOTE_LENGTH, writeRoomNote, type LessonRoom } from '@/lib/campus/lesson-room';

/**
 * What the class left in the lesson's campus classroom, for the teacher: what each student wants to learn,
 * the partner chart and the guestbook, where the teacher can write a welcome too.
 */
export function TeacherLessonRoom({ sessionId }: { sessionId: string }) {
  const { t } = useUiLanguage();
  const [room, setRoom] = useState<LessonRoom | null>(null);
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const load = useCallback(async () => {
    try { setRoom(await loadLessonRoom(sessionId)); setFailed(false); } catch { setFailed(true); }
  }, [sessionId]);
  useEffect(() => { setRoom(null); setText(''); setProblem(''); void load(); }, [load]);
  async function post(event: FormEvent) {
    event.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true); setProblem('');
    const result = await writeRoomNote(sessionId, 'guestbook', text);
    setBusy(false);
    if (result === 'ok') { setText(''); await load(); }
    else setProblem(result === 'limit' ? t('You can leave up to ten lines in one guestbook.', '방명록은 한 수업에 열 줄까지 남길 수 있어요.') : t('That could not be saved. Please try again.', '저장하지 못했어요. 다시 시도해 주세요.'));
  }
  async function erase(id: string) {
    if (busy) return;
    setBusy(true);
    if (await eraseRoomNote(id)) await load();
    setBusy(false);
  }
  if (failed) return <section className="mb-8 rounded-xl border border-surface-container-high bg-surface-container-lowest p-4 text-on-surface-variant" role="alert">
    {t('The classroom notes could not be loaded.', '교실에 남긴 글을 불러오지 못했어요.')}</section>;
  if (!room) return null;
  const wishes = room.notes.filter(note => note.kind === 'wish'), guestbook = room.notes.filter(note => note.kind === 'guestbook');
  const chart = partnerChart(room);
  const card = 'rounded-xl border border-surface-container bg-surface-container-low p-4';
  return <section className="mb-8 rounded-xl border border-surface-container-high bg-surface-container-lowest p-4 shadow-[0px_4px_20px_rgba(0,0,0,0.04)]" data-teacher-room={sessionId}>
    <h2 className="font-headline-md text-headline-md text-on-surface">{t('From the classroom', '우리 반 교실 소식')}</h2>
    <p className="mt-1 font-body-md text-body-md text-on-surface-variant">{t('What your students wrote in this lesson’s campus classroom before class.', '학생들이 수업 전에 캠퍼스 교실에 남긴 글이에요.')}</p>
    <div className="mt-4 grid gap-3 lg:grid-cols-2">
      <article className={card}>
        <h3 className="font-label-lg text-label-lg text-on-surface">{t('What they want to learn', '배우고 싶은 것')} <span className="text-outline">{wishes.length}/{room.members.length}</span></h3>
        {!wishes.length ? <p className="mt-2 text-sm text-on-surface-variant">{t('No one has written yet.', '아직 남긴 학생이 없어요.')}</p>
          : <ul className="mt-2 grid gap-2">{wishes.map(note => <li key={note.id} className="rounded-lg bg-surface-container-lowest p-3">
            <b translate="no" className="text-sm text-on-surface">{note.name}</b>
            <p translate="no" dir="auto" className="mt-1 whitespace-pre-wrap break-words text-sm text-on-surface-variant">{note.body}</p></li>)}</ul>}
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
          <input value={text} onChange={event => setText(event.target.value)} maxLength={ROOM_NOTE_LENGTH} aria-label={t('Guestbook line', '방명록에 남길 말')}
            placeholder={t('Leave a welcome for your class…', '우리 반에 환영 인사를 남겨 보세요…')} className="min-w-0 flex-1 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm" />
          <button type="submit" disabled={busy || !text.trim()} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-primary disabled:opacity-50">{t('Post', '남기기')}</button>
        </form>
        {problem && <p role="alert" className="mt-2 text-sm text-error">{problem}</p>}
        {guestbook.length > 0 && <ul className="mt-3 grid gap-2">{[...guestbook].reverse().map(note => <li key={note.id} className="flex items-start gap-3 rounded-lg bg-surface-container-lowest p-3">
          <div className="min-w-0 flex-1"><b translate="no" className="text-sm text-on-surface">{note.name}</b>{note.teacher && <span className="ml-2 rounded-full bg-primary-fixed px-2 py-0.5 text-xs font-semibold text-on-primary-fixed">{t('Teacher', '선생님')}</span>}
            <p translate="no" dir="auto" className="mt-1 whitespace-pre-wrap break-words text-sm text-on-surface-variant">{note.body}</p></div>
          <button type="button" onClick={() => void erase(note.id)} disabled={busy} className="rounded-lg px-2 py-1 text-xs font-semibold text-on-surface-variant hover:bg-surface-container-high">{t('Delete', '삭제')}</button>
        </li>)}</ul>}
      </article>
    </div>
  </section>;
}
