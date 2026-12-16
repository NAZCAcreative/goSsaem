'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BookHeart, Camera, ChevronDown, ChevronRight, ChevronUp, Feather, History, Mail, PencilLine, Shuffle, Trash2, Waves } from 'lucide-react';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import { ProfileFlag } from '@/components/shared/ProfileFlag';
import type { CharacterLook } from '@/lib/campus/character-look';
import { GUEST_NOTE_LENGTH, GUEST_PAPER, clearGuestNotes, guestHistoryKey, guestbookKey, lettersKey, loadGuestHistory, loadGuestbook, loadLetters, readLetters, removeGuestNote, removeMyPhoto, roomHref, roomOfKey, sendToFriend, uploadMyPhoto, writeGuestNote, type GuestNote, type LetterBox, type RoomVisit } from '@/lib/campus/room-visit';
import { useAuthStore } from '@/stores/auth-store';
import { CARD_INTERESTS } from '@/lib/campus/student-card';
import { SheetDialog } from './CampusLessonCall';
import { SafetyActions } from './SafetyActions';
import { CharacterPortrait } from './CharacterView';
import { LEVELS } from './StudentCard';
import hud from './CampusHud.module.css';
import { RoomNews } from './RoomNews';
import styles from './RoomDoor.module.css';

/** A face for someone: their photo if they have one, else their character, else the first letter of their name. */
function Face({ name, avatarUrl, look, large }: { name: string; avatarUrl?: string | null; look?: CharacterLook | null; large?: boolean }) {
  return <span className={styles.face} data-large={large || undefined} aria-hidden="true">
    {avatarUrl ? <span className={styles.photo} style={{ backgroundImage: 'url(' + JSON.stringify(avatarUrl) + ')' }} />
      : look ? <CharacterPortrait look={look} view="face" /> : <b translate="no">{name.match(/[\p{L}\p{N}]/u)?.[0] ?? '?'}</b>}
  </span>;
}

/** In one's own profile: put up a photo of one's own in place of the character, change it, or take it away. */
function MyPhoto({ studentId, has }: { studentId: string; has: boolean }) {
  const { t } = useSchoolLanguage();
  const queries = useQueryClient(), pick = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState('');
  async function change(work: () => Promise<unknown>, failed: string) {
    if (busy) return;
    setBusy(true); setProblem('');
    try {
      await work();
      queries.setQueryData(roomOfKey(studentId), undefined);
      await queries.invalidateQueries({ queryKey: roomOfKey(studentId) });
      void useAuthStore.getState().fetchMe();
    } catch { setProblem(failed); } finally { setBusy(false); }
  }
  return <div className={styles.photoTools} data-room-photo="">
    <input ref={pick} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={event => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 15 * 1024 * 1024) { setProblem(t('Choose a JPG, PNG or WebP picture of 15MB or less.', '15MB 이하의 JPG·PNG·WebP 사진을 골라 주세요.')); return; }
      void change(() => uploadMyPhoto(studentId, file), t('The photo could not be put up. Please try again.', '사진을 올리지 못했어요. 다시 시도해 주세요.'));
    }} />
    <button type="button" className={hud.ghost} disabled={busy} onClick={() => pick.current?.click()} data-room-photo-upload=""><Camera size={16} aria-hidden />{busy ? t('Putting it up…', '올리는 중…') : has ? t('Change my photo', '내 사진 바꾸기') : t('Put up my photo', '내 사진 올리기')}</button>
    {has && <button type="button" className={hud.ghost} disabled={busy} onClick={() => void change(() => removeMyPhoto(studentId), t('The photo could not be taken away. Please try again.', '사진을 지우지 못했어요. 다시 시도해 주세요.'))} data-room-photo-remove=""><Trash2 size={16} aria-hidden />{t('Use my character', '캐릭터로 되돌리기')}</button>}
    <small>{t('The middle of the picture is cut square. Visitors to your room see it.', '사진 가운데를 정사각형으로 잘라 올려요. 방에 온 친구에게 보여요.')}</small>
    {problem && <p role="alert">{problem}</p>}
  </div>;
}

/**
 * The plate by a room's door: whose room it is, how many came by today and ever, and the way on to the rooms of
 * people connected to it. The same plate hangs in a student's own room and in a room they are visiting.
 */
export function RoomDoor({ visit, look }: { visit: RoomVisit; /** The owner's character, for when they have no photo. */ look: CharacterLook | null }) {
  const { t } = useSchoolLanguage();
  const [open, setOpen] = useState<'who' | 'surf' | null>(null);
  // A message to a friend who came by, written right in the list of rooms.
  const [writing, setWriting] = useState<string | null>(null), [note, setNote] = useState(''), [sending, setSending] = useState(false), [sent, setSent] = useState<'ok' | 'no' | null>(null);
  async function sendNote(event: FormEvent, to: string) {
    event.preventDefault();
    const line = note.trim();
    if (!line || sending) return;
    setSending(true); setSent(null);
    if (await sendToFriend(to, line)) { setNote(''); setSent('ok'); } else setSent('no');
    setSending(false);
  }
  const { owner } = visit, level = owner.level ? LEVELS[owner.level] : null;
  const likes = owner.interests.map(key => CARD_INTERESTS.find(interest => interest.key === key)).filter(item => item !== undefined);
  const counts = <span className={styles.counts} data-room-visits=""><span>TODAY <b>{visit.today}</b></span><i aria-hidden="true" /><span>TOTAL <b>{visit.total}</b></span></span>;
  const whose = visit.mine ? t('My profile', '내 프로필') : t(owner.name + '’s profile', owner.name + '님의 프로필');

  return <>
    <div className={styles.door} data-room-door="">
      <button type="button" className={styles.snap} onClick={() => setOpen('who')} aria-haspopup="dialog" data-room-profile=""
        aria-label={whose + ' · ' + t(visit.today + ' visitors today, ' + visit.total + ' in all', '오늘 방문 ' + visit.today + '명, 전체 ' + visit.total + '명')}>
        <i className={styles.tape} aria-hidden="true" />
        <Face name={owner.name} avatarUrl={owner.avatarUrl} look={look} large />
        <span className={styles.name}><ProfileFlag flag={owner.flag} symbolOnly /><b translate="no">{owner.name}</b></span>
      </button>
      <div className={styles.side}>
        {(owner.intro || likes.length > 0 || visit.mine) && <button type="button" className={styles.about} onClick={() => setOpen('who')} aria-haspopup="dialog" data-room-about="">
          {owner.intro && <span className={styles.say} translate="no" dir="auto">{owner.intro}</span>}
          {likes.length > 0 && <span className={styles.likes}>{likes.slice(0, 4).map(item => <i key={item.key}>{item.icon} {t(item.en, item.ko)}</i>)}{likes.length > 4 && <i>+{likes.length - 4}</i>}</span>}
          {!owner.intro && !likes.length && <span className={styles.say} data-empty="">{t('Add a few words and your hobbies', '하고 싶은 말과 취미를 적어 보세요')}</span>}
        </button>}
        {counts}
        <div className={styles.ways}>
          <button type="button" className={styles.way} onClick={() => setOpen('surf')} aria-haspopup="dialog" data-room-surf=""><Waves size={17} aria-hidden /><span>{t('FRIEND WAVE', '파도타기')}</span></button>
        </div>
      </div>
      {visit.mine && <RoomNews />}
    </div>

    {open === 'who' && <SheetDialog centered title={whose} onClose={() => setOpen(null)}>
      <div className={styles.profile} data-room-profile-sheet="">
        <div className={styles.head}>
          <Face name={owner.name} avatarUrl={owner.avatarUrl} look={look} large />
          <div>
            <h4><ProfileFlag flag={owner.flag} symbolOnly /><span translate="no">{owner.name}</span></h4>
            <small>{level ? t(level[0], level[1]) + ' · ' : ''}{t('Korean learner', '한국어 학습자')}</small>
            {owner.favoriteWord && <span className={styles.word} title={t('Favourite Korean word', '좋아하는 한국어')} lang="ko" translate="no">{owner.favoriteWord}</span>}
          </div>
        </div>
        {visit.mine && <MyPhoto studentId={owner.id} has={Boolean(owner.avatarUrl)} />}
        {counts}
        {owner.intro && <p className={styles.intro} translate="no" dir="auto">{owner.intro}</p>}
        {likes.length > 0 && <section aria-label={t('Hobbies and interests', '취미·관심사')}>
          <h5>{t('Hobbies and interests', '취미·관심사')}</h5>
          <div className={styles.tags}>{likes.map(item => <span key={item.key}>{item.icon} {t(item.en, item.ko)}</span>)}</div>
        </section>}
        {!owner.intro && !likes.length && <p className={styles.quiet}>{visit.mine ? t('Write a few words and choose your hobbies, so visitors can get to know you.', '소개와 취미를 적어 두면 놀러 온 친구가 나를 알 수 있어요.')
          : t('No introduction yet.', '아직 소개를 쓰지 않았어요.')}</p>}
        <p className={styles.quiet}>{t('The shelf holds ' + visit.attended + (visit.attended === 1 ? ' lesson.' : ' lessons.'), '책장에 수업 ' + visit.attended + '번이 꽂혀 있어요.')}</p>
        {visit.mine && <>
          {!visit.open && <p className={styles.closed} role="note">{t('Your room is closed: friends can visit once you share your student card.', '지금은 방이 닫혀 있어요. 학생증을 공개하면 친구가 놀러 올 수 있어요.')}</p>}
          <Link href="/student/profile/card" prefetch={false} className={hud.primary}><PencilLine size={16} aria-hidden />{t('Edit my profile', '프로필 고치기')}</Link>
        </>}
      </div>
    </SheetDialog>}

    {open === 'surf' && <SheetDialog title={t('FRIEND WAVE', '파도타기')} onClose={() => setOpen(null)}>
      <div className={styles.waves} data-room-surf-sheet="">
        <p className={styles.quiet}>{visit.mine ? t('Hop over to the rooms of your classmates and of friends who came by.', '같은 반 친구와 기숙사에 다녀간 친구의 방으로 건너가요.')
          : t('Hop on to the rooms of ' + owner.name + '’s classmates and visitors.', owner.name + '님의 같은 반 친구와 다녀간 친구의 방으로 건너가요.')}</p>
        {visit.surf.length > 0 ? <nav className={styles.people} aria-label={t('Rooms to visit', '놀러 갈 방')}>{visit.surf.map(person =>
          <div key={person.id} className={styles.mate}><Link href={roomHref(person.id)} prefetch={false} data-room-surf-to={person.id} data-kind={person.kind}>
            <Face name={person.name} avatarUrl={person.avatarUrl} />
            <span className={styles.name}><ProfileFlag flag={person.flag} symbolOnly /><b translate="no">{person.name}</b></span>
            <small>{person.kind === 'class' ? t('Classmate', '같은 반 친구') : t('Came by', '다녀간 친구')}</small>
            <i aria-hidden="true"><ChevronRight size={18} /></i>
          </Link>
            {visit.mine && person.kind === 'visitor' && <button type="button" className={styles.noteTo} onClick={() => { setWriting(writing === person.id ? null : person.id); setNote(''); setSent(null); }} aria-expanded={writing === person.id}
              aria-label={t('Write to ' + person.name, person.name + '님에게 메시지 쓰기')} data-room-surf-write={person.id}><Mail size={18} aria-hidden /></button>}
            {writing === person.id && <form className={styles.noteForm} onSubmit={event => void sendNote(event, person.id)}>
              <input value={note} onChange={event => { setNote(event.target.value); setSent(null); }} maxLength={GUEST_NOTE_LENGTH} enterKeyHint="send" autoComplete="off" disabled={sending} autoFocus
                placeholder={t('Thanks for coming by…', '놀러 와 줘서 고마워요…')} aria-label={t('A message for ' + person.name, person.name + '님에게 보낼 메시지')} />
              <button type="submit" className={hud.primary} disabled={sending || !note.trim()}>{t('Send', '보내기')}</button>
              {sent && <p role={sent === 'no' ? 'alert' : 'status'} data-ok={sent === 'ok' || undefined}>{sent === 'ok' ? t('Sent. Replies arrive under Messages, Friends.', '보냈어요. 답장은 메시지의 친구 탭에 도착해요.') : t('It could not be sent. Up to twenty a day go to one friend.', '보내지 못했어요. 한 친구에게 하루 스무 번까지 보낼 수 있어요.')}</p>}
            </form>}
          </div>)}</nav>
          : <p className={styles.none}>{t('No rooms to ride to yet. Classmates and visitors who share their cards show up here.', '아직 건너갈 방이 없어요. 같은 수업을 듣거나 놀러 온 친구가 학생증을 공개하면 여기에 보여요.')}</p>}
        {visit.random && <Link href={roomHref(visit.random)} prefetch={false} className={styles.lucky} data-room-surf-random="">
          <i aria-hidden="true"><Shuffle size={20} /></i>
          <span><b>{t('Visit a room at random', '아무 방이나 가 보기')}</b><small>{t('Whose room will it be? Knock and see.', '누구의 방일까요? 똑똑, 문을 두드려 봐요.')}</small></span>
          <ChevronRight size={20} aria-hidden />
        </Link>}
      </div>
    </SheetDialog>}
  </>;
}

/**
 * The guestbook, as a board along the bottom of the room that is always in view: the newest slips pinned in a row.
 * Pressing it opens the whole book, where a line can be written.
 */
/** When a line was left: the time alone for today's, the date with it for older ones, in the reader's own time. */
function leftAt(at: string, lang: string) {
  const then = new Date(at), now = new Date(), today = then.toDateString() === now.toDateString();
  if (Number.isNaN(then.getTime())) return '';
  const time = then.toLocaleTimeString(lang === 'ko' ? 'ko-KR' : 'en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
  return today ? time : (then.getMonth() + 1) + '.' + then.getDate() + ' ' + time;
}

export function RoomBoard({ roomId, mine, ownerName, letters, readOnly }: { roomId: string; mine: boolean; /** Left out at a closed room, where the owner is not shown. */ ownerName?: string;
  /** In one's own room: the letter box, standing at the right end of the board. Only its owner sees it. */ letters?: { unread: number; onOpen: () => void };
  /** At a closed room the board can be read, not written on. */ readOnly?: boolean }) {
  const { t, lang } = useSchoolLanguage();
  const book = useQuery({ queryKey: guestbookKey(roomId), queryFn: () => loadGuestbook(roomId), staleTime: 30_000, retry: 1 });
  const queries = useQueryClient(), [open, setOpen] = useState(false), [draft, setDraft] = useState(''), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  // The next line of the board is left empty, to be written on then and there.
  async function leave(event: FormEvent) {
    event.preventDefault();
    const line = draft.trim();
    if (!line || busy) return;
    setBusy(true); setFailed(false);
    if (await writeGuestNote(roomId, line, 0)) { setDraft(''); await queries.invalidateQueries({ queryKey: guestbookKey(roomId) }); } else setFailed(true);
    setBusy(false);
  }
  // The board can be slid down out of the way; the choice is kept on this device.
  const [folded, setFolded] = useState(false);
  useEffect(() => { try { setFolded(localStorage.getItem('room-board-folded') === '1'); } catch { /* private mode */ } }, []);
  const fold = (down: boolean) => { setFolded(down); try { localStorage.setItem('room-board-folded', down ? '1' : '0'); } catch { /* private mode */ } };
  const notes = book.data?.notes ?? [], wrote = notes.some(note => note.own), title = mine ? t('My guestbook', '내 방명록') : ownerName ? t(ownerName + '’s guestbook', ownerName + '님의 방명록') : t('Guestbook', '방명록');
  return <>
    <section className={styles.board} aria-label={title} data-room-board="" data-folded={folded || undefined}>
      {letters && <button type="button" className={styles.post} onClick={letters.onOpen} aria-haspopup="dialog" data-room-letters="" data-new={letters.unread > 0 ? '' : undefined}>
        <span className={styles.postBox} aria-hidden><Mail size={22} /></span><span>{t('Letters', '편지함')}</span>{letters.unread > 0 && <b>{letters.unread}</b>}</button>}
      <header>
        <h2><BookHeart size={17} aria-hidden />{t('Guestbook', '방명록')}{(book.data?.count ?? 0) > 0 && <b>{book.data!.count}</b>}</h2>
        {!folded && !readOnly && <form className={styles.lineIn} onSubmit={event => void leave(event)} data-room-line="">
          <Feather size={15} aria-hidden />
          <input value={draft} onChange={event => { setDraft(event.target.value); setFailed(false); }} maxLength={GUEST_NOTE_LENGTH} enterKeyHint="send" autoComplete="off" disabled={busy}
            placeholder={wrote ? t('Rewrite my line…', '내 방명록 고쳐 쓰기…') : t('Leave a line in the guestbook…', '방명록 남기기…')} aria-label={t('A line for the guestbook', '방명록에 남길 한 줄')} />
          <button type="submit" disabled={busy || !draft.trim()}>{wrote ? t('Rewrite', '고치기') : t('Leave', '남기기')}</button>
          {failed && <p role="alert">{t('The line could not be left. Only students can write, and a line can be rewritten five times a day.', '남기지 못했어요. 학생만 쓸 수 있고, 하루에 다섯 번까지 고쳐 쓸 수 있어요.')}</p>}
        </form>}
        {!folded && <button type="button" className={styles.pen} onClick={() => setOpen(true)} aria-haspopup="dialog" data-room-book=""><Feather size={15} aria-hidden />{t('Open', '펼쳐 보기')}</button>}
        <button type="button" className={styles.foldTab} onClick={() => fold(!folded)} aria-expanded={!folded} aria-label={folded ? t('Show the guestbook', '방명록 펼치기') : t('Hide the guestbook', '방명록 숨기기')} title={folded ? t('Show the guestbook', '방명록 펼치기') : t('Hide the guestbook', '방명록 숨기기')} data-room-board-fold="">{folded ? <ChevronUp size={20} aria-hidden /> : <ChevronDown size={20} aria-hidden />}</button>
      </header>
      {folded ? null : notes.length > 0 ? <ul className={styles.strip} tabIndex={0} aria-label={t('Lines on the board, drag down for more', '게시판의 한 줄들, 아래로 끌면 더 보여요')}>{notes.map(note => <li key={note.id}>
        <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog">
          <small><i style={{ backgroundColor: GUEST_PAPER[note.color] ?? GUEST_PAPER[0] }} aria-hidden="true" /><ProfileFlag flag={note.flag} symbolOnly /><b translate="no">{note.name}</b></small>
          <span translate="no" dir="auto">{note.body}</span>
          <time dateTime={note.at}>{leftAt(note.at, lang)}</time>
        </button></li>)}</ul>
        : <p className={styles.blank}>{book.isPending ? t('Opening the guestbook…', '방명록을 펼치는 중…') : book.isError ? t('The guestbook could not be opened.', '방명록을 열지 못했어요.')
          : mine ? t('Lines from friends who visit will be pinned here.', '놀러 온 친구의 한 줄이 여기에 붙어요.') : readOnly ? t('Nothing here yet.', '아직 비어 있어요.') : t('Nothing here yet. Be the first to leave a line.', '아직 비어 있어요. 첫 줄을 남겨 보세요.')}</p>}
    </section>
    {open && <SheetDialog title={title} onClose={() => setOpen(false)}><Guestbook roomId={roomId} mine={mine} readOnly={readOnly} /></SheetDialog>}
  </>;
}

/** The letter box of one's own room: what teachers wrote, each on its own sheet. Opening it marks them read. */
export function RoomLetters({ studentId, onClose }: { studentId: string; onClose: () => void }) {
  const { t } = useSchoolLanguage();
  const queries = useQueryClient(), box = useQuery({ queryKey: lettersKey(studentId), queryFn: loadLetters, staleTime: 30_000, retry: 1 });
  const [busy, setBusy] = useState(false), unread = box.data?.unread ?? 0;
  // Teachers' letters and friends' hellos are kept apart. What was new when the box was opened stays marked while it is open.
  const [tab, setTab] = useState<'teacher' | 'friend' | null>(null), [fresh, setFresh] = useState<{ teacher: number; friend: number } | null>(null);
  useEffect(() => { if (box.data && !fresh) { setFresh({ teacher: box.data.teacherUnread, friend: box.data.friendUnread }); if (!tab) setTab(box.data.teacherUnread === 0 && box.data.friendUnread > 0 ? 'friend' : 'teacher'); } }, [box.data, fresh, tab]);
  // The marks of "new" stay while the box is open; the count on the letter box outside is cleared.
  useEffect(() => { if (unread > 0) void readLetters().then(done => { if (done) queries.setQueryData(lettersKey(studentId), (before: LetterBox | undefined) => before && { ...before, unread: 0 }); }); }, [unread, queries, studentId]);
  async function throwAway(id: string) {
    if (busy) return;
    setBusy(true);
    if (await removeGuestNote(id)) await queries.invalidateQueries({ queryKey: lettersKey(studentId) });
    setBusy(false);
  }
  const shown = tab ?? 'teacher', letters = (box.data?.letters ?? []).filter(letter => (letter.from ?? 'teacher') === shown);
  return <SheetDialog title={t('Letter box', '편지함')} onClose={onClose}>
    <div className={styles.book} data-room-letters-sheet="">
      <div className={styles.tabs} role="tablist" aria-label={t('Who wrote', '보낸 사람')}>
        {(['teacher', 'friend'] as const).map(kind => <button key={kind} type="button" role="tab" aria-selected={shown === kind} onClick={() => setTab(kind)} data-room-letters-tab={kind}>
          {kind === 'teacher' ? t('From teachers', '쌤이 보낸 편지') : t('From friends', '친구가 보낸 인사')}{(fresh?.[kind] ?? 0) > 0 && <b>{fresh![kind]}</b>}</button>)}
      </div>
      {box.isPending ? <p className={styles.quiet} role="status">{t('Opening the letter box…', '편지함을 여는 중…')}</p>
        : box.isError ? <p className={styles.none} role="alert">{t('The letter box could not be opened.', '편지함을 열지 못했어요.')}</p>
        : letters.length === 0 ? <p className={styles.none}>{shown === 'teacher' ? t('No letters yet. When a teacher writes you a word of encouragement, it arrives here.', '아직 편지가 없어요. 쌤이 격려의 말을 보내면 여기로 도착해요.') : t('No hellos yet. When a friend greets you, it arrives here.', '아직 인사가 없어요. 친구가 인사를 남기면 여기로 도착해요.')}</p>
        : <ul className={styles.letters}>{letters.map(letter => <li key={letter.id} data-unread={letter.unread || undefined}>
          {letter.unread && <em>{t('New', '새 편지')}</em>}
          <p translate="no" dir="auto">{letter.body}</p>
          <footer>
            <Face name={letter.name} avatarUrl={letter.avatarUrl} />
            {letter.from === 'friend' ? (letter.open && letter.authorId ? <Link href={roomHref(letter.authorId)} prefetch={false} className={styles.name}><ProfileFlag flag={letter.flag ?? ''} symbolOnly /><b translate="no">{letter.name}</b></Link>
              : <span className={styles.name}><ProfileFlag flag={letter.flag ?? ''} symbolOnly /><b translate="no">{letter.name}</b></span>)
              : <span className={styles.name}><b translate="no">{t(letter.name, letter.name + ' 쌤')}</b></span>}
            <time dateTime={letter.at}>{new Date(letter.at).toLocaleDateString()}</time>
            <button type="button" onClick={() => void throwAway(letter.id)} disabled={busy} aria-label={t('Throw this letter away', '이 편지 버리기')}><Trash2 size={14} aria-hidden /></button>
          </footer>
          {letter.from === 'friend' && letter.authorId && <SafetyActions studentId={letter.authorId} name={letter.name} noteId={letter.id} />}
        </li>)}</ul>}
    </div>
  </SheetDialog>;
}

/** What one writer left in a room before the line that shows now. Opened from their entry in the guestbook. */
function GuestHistory({ roomId, note, onChanged }: { roomId: string; note: GuestNote; onChanged: () => Promise<unknown> }) {
  const { t, lang } = useSchoolLanguage();
  const lines = useQuery({ queryKey: guestHistoryKey(roomId, note.authorId), queryFn: () => loadGuestHistory(roomId, note.authorId), staleTime: 30_000, retry: 1 });
  const [busy, setBusy] = useState(false);
  async function takeDown(id: string) {
    if (busy) return;
    setBusy(true);
    if (await removeGuestNote(id)) await onChanged();
    setBusy(false);
  }
  const earlier = (lines.data ?? []).filter(line => line.id !== note.id);
  if (lines.isPending) return <p className={styles.quiet} role="status">{t('Opening earlier lines…', '지난 글을 펼치는 중…')}</p>;
  if (lines.isError) return <p className={styles.quiet} role="alert">{t('Earlier lines could not be opened.', '지난 글을 열지 못했어요.')}</p>;
  if (earlier.length === 0) return <p className={styles.quiet}>{t('No earlier lines.', '지난 글이 없어요.')}</p>;
  return <ol className={styles.earlier} data-room-book-history="">{earlier.map(line => <li key={line.id}>
    <time dateTime={line.at}>{new Date(line.at).toLocaleDateString(lang === 'ko' ? 'ko-KR' : 'en-GB', { month: 'numeric', day: 'numeric' })} {leftAt(line.at, lang).split(' ').pop()}</time>
    <span translate="no" dir="auto">{line.body}</span>
    {line.mine && <button type="button" onClick={() => void takeDown(line.id)} disabled={busy} aria-label={t('Take this earlier line down', '이 지난 글 지우기')}><Trash2 size={13} aria-hidden /></button>}
  </li>)}</ol>;
}

/** The guestbook: a place to write one's line, and under it a plain list of everyone's, newest first. Each writer has one line; what it replaced is kept as their history. */
function Guestbook({ roomId, mine, readOnly }: { roomId: string; mine: boolean; readOnly?: boolean }) {
  const { t, lang } = useSchoolLanguage();
  const queries = useQueryClient(), book = useQuery({ queryKey: guestbookKey(roomId), queryFn: () => loadGuestbook(roomId), staleTime: 30_000, retry: 1 });
  const [draft, setDraft] = useState(''), [busy, setBusy] = useState(false), [failed, setFailed] = useState<'write' | 'remove' | null>(null), [shown, setShown] = useState<string | null>(null);
  // The history lives under the guestbook's key, so one call refreshes the list and every opened history.
  const refresh = () => queries.invalidateQueries({ queryKey: guestbookKey(roomId) });
  async function leave(event: FormEvent) {
    event.preventDefault();
    const line = draft.trim();
    if (!line || busy) return;
    setBusy(true); setFailed(null);
    if (await writeGuestNote(roomId, line, 0)) { setDraft(''); await refresh(); } else setFailed('write');
    setBusy(false);
  }
  async function takeDown(authorId: string) {
    if (busy) return;
    setBusy(true); setFailed(null);
    if (await clearGuestNotes(roomId, authorId)) await refresh(); else setFailed('remove');
    setBusy(false);
  }
  const when = (at: string) => { const days = Math.max(0, Math.floor((Date.now() - new Date(at).getTime()) / 86_400_000)); return (days === 0 ? t('Today', '오늘') : days === 1 ? t('Yesterday', '어제') : t(days + ' days ago', days + '일 전')) + ' · ' + leftAt(at, lang); };
  const notes = book.data?.notes ?? [], own = notes.find(note => note.own);
  return <div className={styles.book} data-room-book-sheet="">
    {!readOnly && <form className={styles.write} onSubmit={event => void leave(event)}>
      <label htmlFor="guest-line"><Feather size={14} aria-hidden />{own ? t('Rewrite my line', '내 방명록 고쳐 쓰기') : t('Leave a line in the guestbook', '방명록 남기기')}</label>
      {own && <p className={styles.now} translate="no" dir="auto">{own.body}</p>}
      <textarea id="guest-line" rows={2} maxLength={GUEST_NOTE_LENGTH} value={draft} readOnly={busy} onChange={event => setDraft(event.target.value)}
        placeholder={mine ? t('Thanks for stopping by…', '놀러 와 줘서 고마워요…') : t('I stopped by. Your room is lovely…', '놀러 왔다 가요. 방이 참 예뻐요…')} />
      <div>
        <small>{draft.length}/{GUEST_NOTE_LENGTH}</small>
        <button type="submit" className={hud.primary} disabled={busy || !draft.trim()} data-room-book-leave=""><Feather size={14} aria-hidden />{own ? t('Rewrite', '고쳐 쓰기') : t('Leave it', '남기기')}</button>
      </div>
      <p className={styles.rule}>{t('Everyone has one line here. A new line takes the place of the old one, which stays in your history.', '방명록은 한 사람이 한 줄이에요. 새로 쓰면 지금 글이 바뀌고, 이전 글은 지난 글로 남아요.')}</p>
      {failed && <p role="alert">{failed === 'write' ? t('That could not be left. A line can be rewritten five times a day.', '남기지 못했어요. 하루에 다섯 번까지 고쳐 쓸 수 있어요.') : t('That could not be taken down.', '지우지 못했어요.')}</p>}
    </form>}
    {book.isPending ? <p className={styles.quiet} role="status">{t('Opening the guestbook…', '방명록을 펼치는 중…')}</p>
      : book.isError ? <p className={styles.none} role="alert">{t('The guestbook could not be opened.', '방명록을 열지 못했어요.')}</p>
      : notes.length === 0 ? <p className={styles.none}>{mine ? t('No one has written yet. Lines from friends who visit will be pinned here.', '아직 아무도 쓰지 않았어요. 놀러 온 친구의 한 줄이 여기에 붙어요.') : t('The first page is still blank. Be the first to write.', '아직 첫 장이 비어 있어요. 첫 줄을 남겨 보세요.')}</p>
      : <ul className={styles.slips}>{notes.map(note => <li key={note.id} data-owner={note.owner || undefined}>
        <p translate="no" dir="auto">{note.body}</p>
        <footer>
          <Face name={note.name} avatarUrl={note.avatarUrl} />
          {note.open && !note.owner ? <Link href={roomHref(note.authorId)} prefetch={false} className={styles.name}><ProfileFlag flag={note.flag} symbolOnly /><b translate="no">{note.name}</b></Link>
            : <span className={styles.name}><ProfileFlag flag={note.flag} symbolOnly /><b translate="no">{note.name}</b></span>}
          {note.owner && <em>{t('Owner', '방 주인')}</em>}
          <time dateTime={note.at}>{when(note.at)}</time>
          {(note.lines ?? 1) > 1 && <button type="button" className={styles.past} onClick={() => setShown(shown === note.authorId ? null : note.authorId)} aria-expanded={shown === note.authorId} data-room-book-past=""><History size={13} aria-hidden />{t('Earlier ' + ((note.lines ?? 1) - 1), '지난 글 ' + ((note.lines ?? 1) - 1))}</button>}
          {note.mine && <button type="button" onClick={() => void takeDown(note.authorId)} disabled={busy} aria-label={t('Take this entry down, earlier lines included', '이 방명록 지우기 (지난 글 포함)')}><Trash2 size={14} aria-hidden /></button>}
        </footer>
        {!note.own && !note.owner && <SafetyActions studentId={note.authorId} name={note.name} noteId={note.id} canBlock={mine} onChanged={refresh} />}
        {shown === note.authorId && <GuestHistory roomId={roomId} note={note} onChanged={refresh} />}
      </li>)}</ul>}
  </div>;
}
