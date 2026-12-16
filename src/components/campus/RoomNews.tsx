'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, GraduationCap, Megaphone, Send, UserPlus } from 'lucide-react';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import { ProfileFlag } from '@/components/shared/ProfileFlag';
import { GUEST_NOTE_LENGTH, campusNewsKey, greetStudent, loadCampusNews, type CampusNews } from '@/lib/campus/room-visit';
import { SheetDialog } from './CampusLessonCall';
import { openOverRoom } from './RoomPages';
import hud from './CampusHud.module.css';
import styles from './RoomNews.module.css';

/**
 * The news ribbon under the profile in one's own room: who just enrolled and which lessons teachers just opened, one at
 * a time. Pressing it opens the list, where a newcomer can be greeted (the hello goes to their letter box) and a new
 * lesson can be opened.
 */
export function RoomNews() {
  const { t } = useSchoolLanguage();
  const news = useQuery({ queryKey: campusNewsKey, queryFn: loadCampusNews, staleTime: 60_000, retry: 1 });
  // `held` is the item whose button hangs under the ribbon (the ribbon stops turning meanwhile); `open` the item the list was opened on.
  const [at, setAt] = useState(0), [open, setOpen] = useState<string | null>(null), [held, setHeld] = useState(false);
  const items = news.data ?? [];
  // Each item runs across the ribbon once and the next follows it. Where motion is turned down the line stands still and turns on a timer.
  useEffect(() => {
    if (items.length < 2 || open !== null || held || !window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => setAt(index => index + 1), 4500);
    return () => window.clearInterval(timer);
  }, [items.length, open, held]);
  // The button under the ribbon goes away after a while, or with Escape.
  useEffect(() => {
    if (!held) return;
    const timer = window.setTimeout(() => setHeld(false), 8000), away = (event: KeyboardEvent) => { if (event.key === 'Escape') setHeld(false); };
    window.addEventListener('keydown', away);
    return () => { window.clearTimeout(timer); window.removeEventListener('keydown', away); };
  }, [held]);
  if (items.length === 0) return null;
  const now = items[at % items.length], key = now.kind + now.id, words = headline(now, t);
  return <>
    <div className={styles.ribbon} data-room-news="" data-held={held || open !== null || undefined}>
      {/* The words: pressing them drops the one thing to do about this news just under the ribbon. */}
      <button type="button" className={styles.words} onClick={() => setHeld(!held)} aria-expanded={held} data-room-news-line="">
        <Megaphone size={16} aria-hidden /><span className={styles.line}><span key={key + ' ' + at} className={styles.run} style={{ animationDuration: (7 + words.length * .18).toFixed(1) + 's' }} onAnimationEnd={() => setAt(index => index + 1)} data-room-news-run="">{words}</span></span>
      </button>
      {/* The arrow: the whole list. */}
      <button type="button" className={styles.more} onClick={() => { setHeld(false); setOpen(key); }} aria-haspopup="dialog" aria-label={t('All school news, ' + items.length, '학교 소식 모두 보기, ' + items.length + '개')} data-room-news-all="">
        <b>{items.length}</b><ChevronRight size={18} aria-hidden />
      </button>
      {held && <div className={styles.drop} data-room-news-drop="">
        {now.kind === 'lesson' ? <Link href={'/lessons/' + now.id} prefetch={false} className={hud.primary} data-room-news-lesson="" onClick={event => { if (event.metaKey || event.ctrlKey || event.shiftKey) return; event.preventDefault(); setHeld(false); openOverRoom({ href: '/lessons/' + now.id, title: now.title ?? t('Lesson', '수업') }); }}><GraduationCap size={15} aria-hidden />{t('See the lesson', '수업 보러 가기')}</Link>
          : now.greeted ? <span className={styles.done}>{t('Your hello is in their letter box.', '인사를 편지함에 넣어 두었어요.')}</span>
          : <button type="button" className={hud.primary} onClick={() => { setHeld(false); setOpen(key); }} aria-haspopup="dialog"><Send size={14} aria-hidden />{t('Say hello', '인사 남기기')}</button>}
      </div>}
    </div>
    {open !== null && <SheetDialog title={t('School news', '학교 소식')} onClose={() => setOpen(null)}><NewsList items={items} first={open} onLesson={item => { setOpen(null); openOverRoom({ href: '/lessons/' + item.id, title: item.title ?? t('Lesson', '수업') }); }} /></SheetDialog>}
  </>;
}

type Say = (en: string, ko: string) => string;
function headline(item: CampusNews, t: Say) {
  return item.kind === 'joined' ? t(item.name + ' just enrolled', item.name + '님이 새로 왔어요') : t(item.name + ' opened “' + item.title + '”', item.name + ' 쌤이 「' + item.title + '」 수업을 열었어요');
}
function ago(at: string, t: Say) {
  const hours = Math.max(0, Math.floor((Date.now() - new Date(at).getTime()) / 3_600_000));
  return hours < 1 ? t('Just now', '방금') : hours < 24 ? t(hours + 'h ago', hours + '시간 전') : t(Math.floor(hours / 24) + 'd ago', Math.floor(hours / 24) + '일 전');
}

function NewsList({ items, first, onLesson }: { items: CampusNews[]; /** The item the ribbon was showing when it was pressed: it comes first, opened. */ first: string; /** Opens a lesson's page over the room. */ onLesson: (item: CampusNews) => void }) {
  const { t } = useSchoolLanguage();
  const queries = useQueryClient();
  const [picked, setPicked] = useState<string | null>(first), [draft, setDraft] = useState(''), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  const order = [...items.filter(item => item.kind + item.id === first), ...items.filter(item => item.kind + item.id !== first)];
  async function greet(event: FormEvent, id: string) {
    event.preventDefault();
    const line = draft.trim();
    if (!line || busy) return;
    setBusy(true); setFailed(false);
    if (await greetStudent(id, line)) {
      setDraft('');
      queries.setQueryData(campusNewsKey, (before: CampusNews[] | undefined) => before?.map(item => item.kind === 'joined' && item.id === id ? { ...item, greeted: true } : item));
    } else setFailed(true);
    setBusy(false);
  }
  return <ul className={styles.list} data-room-news-list="">{order.map(item => {
    const key = item.kind + item.id, on = picked === key;
    return <li key={key} data-kind={item.kind} data-on={on || undefined}>
      <button type="button" className={styles.row} onClick={() => { setPicked(on ? null : key); setDraft(''); setFailed(false); }} aria-expanded={on}>
        <i aria-hidden="true">{item.kind === 'joined' ? <UserPlus size={17} /> : <GraduationCap size={17} />}</i>
        <span>{item.kind === 'joined' && <ProfileFlag flag={item.flag} symbolOnly />}<span translate="no">{headline(item, t)}</span></span>
        <time dateTime={item.at}>{ago(item.at, t)}</time>
      </button>
      {on && item.kind === 'lesson' && <div className={styles.act}>
        <Link href={'/lessons/' + item.id} prefetch={false} className={hud.primary} data-room-news-lesson="" onClick={event => { if (event.metaKey || event.ctrlKey || event.shiftKey) return; event.preventDefault(); onLesson(item); }}><GraduationCap size={15} aria-hidden />{t('See the lesson', '수업 보러 가기')}</Link>
      </div>}
      {on && item.kind === 'joined' && (item.greeted
        ? <p className={styles.done}>{t('Your hello is in their letter box.', '인사를 편지함에 넣어 두었어요.')}</p>
        : <form className={styles.act} onSubmit={event => void greet(event, item.id)} data-room-news-greet="">
          <input value={draft} onChange={event => { setDraft(event.target.value); setFailed(false); }} maxLength={GUEST_NOTE_LENGTH} enterKeyHint="send" autoComplete="off" disabled={busy} autoFocus
            placeholder={t('Welcome! Nice to meet you…', '반가워요! 잘 지내봐요…')} aria-label={t('A hello for ' + item.name, item.name + '님에게 남길 인사')} />
          <button type="submit" className={hud.primary} disabled={busy || !draft.trim()}><Send size={14} aria-hidden />{t('Say hello', '인사 남기기')}</button>
          {failed && <p role="alert">{t('The hello could not be sent. One hello goes to each newcomer, up to ten a day.', '인사를 보내지 못했어요. 새 친구 한 명에게 한 번, 하루 열 번까지 보낼 수 있어요.')}</p>}
          <small>{t('Only they can read it, in their letter box.', '받는 친구만 편지함에서 볼 수 있어요.')}</small>
        </form>)}
    </li>;
  })}</ul>;
}
