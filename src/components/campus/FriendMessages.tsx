'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, GraduationCap, Send, Users } from 'lucide-react';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import { ProfileFlag } from '@/components/shared/ProfileFlag';
import { GUEST_NOTE_LENGTH, friendThreadsKey, loadFriendThreads, readFriend, sendToFriend, type FriendThread } from '@/lib/campus/room-visit';
import { SafetyActions } from './SafetyActions';
import styles from './FriendMessages.module.css';

/** The two sides of a student's messages: teachers (the chats of the lessons) and friends (students who came to their room or wrote to them). */
export function MessageTabs({ children }: { /** The teachers' side: the list of chats. */ children: ReactNode }) {
  const { t } = useSchoolLanguage();
  const [tab, setTab] = useState<'teacher' | 'friend'>('teacher');
  useEffect(() => { if (new URLSearchParams(window.location.search).get('tab') === 'friends') setTab('friend'); }, []);
  const threads = useQuery({ queryKey: friendThreadsKey, queryFn: loadFriendThreads, staleTime: 20_000, retry: 1 });
  const unread = (threads.data ?? []).reduce((sum, thread) => sum + thread.unread, 0);
  return <>
    <div className={styles.tabs} role="tablist" aria-label={t('Who the messages are with', '메시지 상대')}>
      <button type="button" role="tab" aria-selected={tab === 'teacher'} onClick={() => setTab('teacher')} data-message-tab="teacher"><GraduationCap size={17} aria-hidden />{t('Teachers', '선생님')}</button>
      <button type="button" role="tab" aria-selected={tab === 'friend'} onClick={() => setTab('friend')} data-message-tab="friend"><Users size={17} aria-hidden />{t('Friends', '친구')}{unread > 0 && <b>{unread}</b>}</button>
    </div>
    {tab === 'teacher' ? children : <FriendMessages threads={threads.data} pending={threads.isPending} failed={threads.isError} />}
  </>;
}

const initial = (name: string) => name.match(/[\p{L}\p{N}]/u)?.[0] ?? '?';

function FriendMessages({ threads, pending, failed }: { threads?: FriendThread[]; pending: boolean; failed: boolean }) {
  const { t } = useSchoolLanguage();
  const [open, setOpen] = useState<string | null>(null);
  if (pending) return <p className={styles.note} role="status">{t('Opening your messages…', '메시지를 여는 중…')}</p>;
  if (failed) return <p className={styles.note} role="alert">{t('Your messages could not be opened.', '메시지를 열지 못했어요.')}</p>;
  if (!threads?.length) return <p className={styles.note}>{t('No friends to write to yet. When a friend comes to your room or writes to you, they show up here.', '아직 메시지를 나눌 친구가 없어요. 친구가 기숙사에 놀러 오거나 메시지를 보내면 여기에 보여요.')}</p>;
  return <ul className={styles.threads} data-friend-threads="">{threads.map(thread => <Thread key={thread.id} thread={thread} open={open === thread.id} onToggle={() => setOpen(open === thread.id ? null : thread.id)} />)}</ul>;
}

function Thread({ thread, open, onToggle }: { thread: FriendThread; open: boolean; onToggle: () => void }) {
  const { t, lang } = useSchoolLanguage();
  const queries = useQueryClient(), log = useRef<HTMLOListElement>(null);
  const [draft, setDraft] = useState(''), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  const last = thread.lines.at(-1), unread = thread.unread;
  // Opening a friend's messages marks them read; the newest is brought into view.
  useEffect(() => {
    if (!open) return;
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
    if (unread > 0) void readFriend(thread.id).then(done => { if (done) queries.setQueryData(friendThreadsKey, (before: FriendThread[] | undefined) => before?.map(item => item.id === thread.id ? { ...item, unread: 0 } : item)); });
  }, [open, unread, thread.id, thread.lines.length, queries]);
  async function send(event: FormEvent) {
    event.preventDefault();
    const line = draft.trim();
    if (!line || busy) return;
    setBusy(true); setFailed(false);
    if (await sendToFriend(thread.id, line)) { setDraft(''); await queries.invalidateQueries({ queryKey: friendThreadsKey }); } else setFailed(true);
    setBusy(false);
  }
  const when = (at: string) => { const then = new Date(at), today = then.toDateString() === new Date().toDateString();
    return today ? then.toLocaleTimeString(lang === 'ko' ? 'ko-KR' : 'en-GB', { hour: '2-digit', minute: '2-digit', hour12: false }) : (then.getMonth() + 1) + '.' + then.getDate(); };
  return <li data-open={open || undefined} data-friend={thread.id}>
    <button type="button" className={styles.row} onClick={onToggle} aria-expanded={open}>
      <span className={styles.face} aria-hidden="true" style={thread.avatarUrl ? { backgroundImage: 'url(' + JSON.stringify(thread.avatarUrl) + ')' } : undefined}>{!thread.avatarUrl && initial(thread.name)}</span>
      <span className={styles.who}>
        <b><ProfileFlag flag={thread.flag} symbolOnly /><span translate="no">{thread.name}</span></b>
        <small translate={last ? 'no' : undefined} dir="auto">{last ? (last.mine ? t('Me: ', '나: ') : '') + last.body : t('Came to your room. Say hello!', '기숙사에 놀러 왔어요. 인사해 보세요!')}</small>
      </span>
      {last && <time dateTime={last.at}>{when(last.at)}</time>}
      {unread > 0 && <em>{unread}</em>}
      <ChevronDown size={18} aria-hidden />
    </button>
    {open && <div className={styles.talk}>
      <SafetyActions studentId={thread.id} name={thread.name} noteId={thread.lines.filter(line => !line.mine).at(-1)?.id ?? null} />
      {thread.lines.length > 0 && <ol ref={log} className={styles.log}>{thread.lines.map(line => <li key={line.id} data-mine={line.mine || undefined}>
        <p translate="no" dir="auto">{line.body}</p><time dateTime={line.at}>{when(line.at)}</time></li>)}</ol>}
      {thread.canWrite ? <form className={styles.write} onSubmit={event => void send(event)}>
        <input value={draft} onChange={event => { setDraft(event.target.value); setFailed(false); }} maxLength={GUEST_NOTE_LENGTH} enterKeyHint="send" autoComplete="off" disabled={busy}
          placeholder={t('Write a message…', '메시지 쓰기…')} aria-label={t('A message for ' + thread.name, thread.name + '님에게 보낼 메시지')} />
        <button type="submit" disabled={busy || !draft.trim()} aria-label={t('Send', '보내기')}><Send size={17} aria-hidden /></button>
        {failed && <p role="alert">{t('The message could not be sent. Up to twenty a day go to one friend.', '보내지 못했어요. 한 친구에게 하루 스무 번까지 보낼 수 있어요.')}</p>}
      </form> : <p className={styles.note}>{t('You can write once they come to your room or write to you.', '이 친구가 기숙사에 놀러 오거나 메시지를 보내면 쓸 수 있어요.')}</p>}
    </div>}
  </li>;
}
