'use client';

import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, BadgeCheck, Send, Star, X } from 'lucide-react';
import { TeacherImage } from '@/components/shared/LearningImage';
import { useUiLanguage } from '@/lib/i18n/language';
import { teacherNickname } from '@/lib/i18n/teacher-format';
import { getTeacherDetail } from '@/lib/queries/teachers';
import { NOTE_LENGTH, readTeacherNotes, sendTeacherNote, type TeacherNote } from '@/lib/queries/teacher-notes';
import { TeacherBadges } from './TeacherBadges';
import css from './ColleagueCard.module.css';

/**
 * A colleague, opened by pressing their character: who they are, and the notes written with them.
 * Notes are kept, so one sent to a colleague who has stepped out is there when they come back.
 */
export function ColleagueCard({ id, name, onClose }: { id: string; /** The name over their character, shown until the profile has loaded. */ name: string; onClose: () => void }) {
  const { t, lang } = useUiLanguage();
  const queries = useQueryClient();
  const dialog = useRef<HTMLDialogElement>(null), log = useRef<HTMLOListElement>(null), input = useRef<HTMLInputElement>(null);
  const [words, setWords] = useState(''), [sending, setSending] = useState(false), [problem, setProblem] = useState('');
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  const profile = useQuery({ queryKey: ['colleague-profile', id], queryFn: () => getTeacherDetail(id), staleTime: 5 * 60_000 });
  const notes = useQuery({
    queryKey: ['teacher-notes', id], staleTime: 0,
    queryFn: async () => {
      const list = await readTeacherNotes(id);
      // Reading marks their notes as read: the count of new ones is looked up again.
      void queries.invalidateQueries({ queryKey: ['teacher-note-inbox'] });
      return list;
    },
  });
  const count = notes.data?.length ?? 0;
  useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight; }, [count]);
  const person = profile.data;
  const shown = person?.name || name;
  const title = lang === 'ko' ? teacherNickname(shown) || '동료 쌤' : shown || 'Colleague';
  async function send(event: FormEvent) {
    event.preventDefault();
    const text = words.trim();
    if (!text || sending) return;
    setSending(true); setProblem('');
    try {
      const made = await sendTeacherNote(id, text);
      queries.setQueryData<TeacherNote[]>(['teacher-notes', id], list => [...(list ?? []), made]);
      setWords('');
    } catch (error) {
      setProblem((error as { code?: string }).code === '54000'
        ? t('That was a lot at once. Try again in a moment.', '잠시 후 다시 보내 주세요. 한꺼번에 너무 많이 보냈어요.')
        : t('The message was not sent. Check your connection and try again.', '메시지를 보내지 못했어요. 연결을 확인하고 다시 시도해 주세요.'));
    } finally {
      setSending(false);
      input.current?.focus();
    }
  }
  const time = (at: string) => new Date(at).toLocaleString(lang === 'ko' ? 'ko-KR' : lang, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  return <dialog ref={dialog} className={css.card} aria-label={title} onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <header className={css.head}>
      <TeacherImage name={shown} avatarUrl={person?.avatarUrl} avatarIsGenerated={person?.avatarIsGenerated} specialties={person?.specialties} className="h-20 w-16 shrink-0 rounded-xl" />
      <div className={css.who}>
        <h2 translate="no">{title}{person?.isVerified && <BadgeCheck size={17} aria-label={t('Verified teacher', '인증된 선생님')} />}</h2>
        {person?.headline && <p translate="no">{person.headline}</p>}
        <TeacherBadges badges={person?.badges} />
        {person && person.ratingCount > 0 && <small><Star size={13} aria-hidden />{person.ratingAvg.toFixed(1)} · {t(person.ratingCount + ' reviews', '후기 ' + person.ratingCount + '개')}</small>}
        {profile.isError && <small role="alert">{t('The profile could not be loaded.', '프로필을 불러오지 못했어요.')}</small>}
        {profile.isSuccess && !person && <small>{t('This teacher has not written a profile yet.', '아직 프로필을 작성하지 않은 선생님이에요.')}</small>}
      </div>
      <button type="button" className={css.close} onClick={onClose} aria-label={t('Close', '닫기')}><X size={21} /></button>
    </header>
    {person && (person.specialties.length > 0 || person.bio) && <section className={css.about}>
      {person.specialties.length > 0 && <ul aria-label={t('Specialties', '전문 분야')}>{person.specialties.slice(0, 6).map(item => <li key={item}>{item}</li>)}</ul>}
      {person.bio && <p translate="no">{person.bio}</p>}
    </section>}
    {person && <a className={css.more} href={'/teachers/' + id} target="_blank" rel="noopener">{t('Open the full profile', '전체 프로필 보기')}<ArrowUpRight size={15} aria-hidden /></a>}
    <ol ref={log} className={css.notes} aria-live="polite" aria-relevant="additions" aria-label={t('Messages with ' + title, title + '과 나눈 메시지')}>
      {notes.isPending && <li className={css.empty}>{t('Loading messages…', '메시지를 불러오는 중…')}</li>}
      {notes.isError && <li className={css.empty} role="alert">{t('Messages could not be loaded.', '메시지를 불러오지 못했어요.')}
        <button type="button" onClick={() => void notes.refetch()}><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">refresh</span>{t('Try again', '다시 시도')}</button></li>}
      {notes.isSuccess && !count && <li className={css.empty}>{t('Write the first message. It is kept, so it can be read later too.', '먼저 메시지를 남겨 보세요. 저장되니까 자리에 없어도 나중에 볼 수 있어요.')}</li>}
      {notes.data?.map(note => <li key={note.id} data-own={note.mine || undefined}>
        <p translate="no" dir="auto">{note.body}</p><time dateTime={note.at}>{time(note.at)}</time></li>)}
    </ol>
    <form className={css.write} onSubmit={send}>
      <input ref={input} value={words} onChange={event => setWords(event.target.value)} maxLength={NOTE_LENGTH} autoComplete="off" enterKeyHint="send" dir="auto" autoFocus
        aria-label={t('Message to ' + title, title + '에게 보낼 메시지')} placeholder={t('Write a message…', '메시지를 입력하세요…')} />
      <button type="submit" disabled={!words.trim() || sending} aria-label={t('Send', '보내기')}><Send size={17} aria-hidden /></button>
    </form>
    <p className={css.status} role="status">{problem || t('Only the two of you can read these messages.', '두 사람만 볼 수 있는 메시지예요.')}</p>
  </dialog>;
}
