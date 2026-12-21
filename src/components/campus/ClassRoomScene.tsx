'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';
import { CampusMusic } from './CampusMusic';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { Armchair, BookHeart, CalendarClock, ChevronDown, ClipboardCheck, DoorOpen, ExternalLink, Footprints, Heart, Home, HeartHandshake, Lock, MapPin, NotebookPen, Pin, Presentation, Send, Palette, Sparkles, SquarePen, Trash2, UsersRound, Video } from 'lucide-react';
import { SchoolBrand, useSchoolLanguage } from '@/components/school/SchoolUI';
import { ProfileFlag } from '@/components/shared/ProfileFlag';
import type { CharacterLook } from '@/lib/campus/character-look';
import { canEnterLesson, ENTRY_LEAD_MINUTES, lessonPhase, lessonRoomHref } from '@/lib/campus/classroom';
import { classroomStyle, saveClassroomStyle, type ClassroomStyle } from '@/lib/campus/classroom-styles';
import { classroomNoteColors, noteColor, notePaper } from '@/lib/campus/note-colors';
import { beatInClass, classRunning, SEAT_BEAT_MS } from '@/lib/campus/lesson-class';
import { eraseRoomNote, paintRoomNote, getChalkboard, partnerChart, partnersOf, ROOM_NOTE_LENGTH, writeRoomNote, type LessonRoom, type RoomMember, type RoomNote, type RoomNoteKind } from '@/lib/campus/lesson-room';
import type { AvatarLook } from '@/lib/campus/plaza-avatar';
import { roomDoorRoute, roomScene, TO_MY_ROOM, type RoomDoorId } from '@/lib/campus/room-maps';
import { CARD_INTERESTS } from '@/lib/campus/student-card';
import type { SchoolStudent } from '@/lib/school-identity';
import { formatLessonTime } from '@/lib/time';
import { useTimeZone } from '@/lib/use-time-zone';
import { useStudentCharacter } from './AvatarSettingsCard';
import { SheetDialog } from './CampusLessonCall';
import { getOrCreateRoom } from '@/lib/queries/chat';
import { ClassCheck } from './ClassCheck';
import { ClassRoom3D } from './ClassRoom3D';
import { seatCount } from '@/lib/campus/classroom3d';
import { ClassroomNote, noteBoardClass, noteElementId } from './ClassroomNote';
import { ClassroomWallNotes } from './ClassroomWallNotes';
import { LessonCall } from '@/components/features/lesson/LessonCall';
import { ClosedClassRoom } from './ClosedClassRoom';
import { GateChat } from './GateChat';
import { RoomPageLayer, useRoomPage } from './RoomPages';
import { ClassEndCheer, LeaveReview } from './ClassEnd';
import { getPendingReviewTarget } from '@/lib/queries/reviews';
import { useQuery } from '@tanstack/react-query';
import { ClassCard } from './ClassCard';
import type { PlazaController } from './plaza-controller';
import { PlazaStage, type PlazaPeer } from './PlazaStage';
import { StudentCardView } from './StudentCard';
import { gateId, useGateRoom } from './useGateRoom';
import { useCampusKeyboardInset } from './useCampusKeyboardInset';
import { useLessonClass } from './useLessonClass';
import { useLessonRoom } from './useLessonRoom';
import { usePlazaChatSound } from './usePlazaChatSound';
import { studentHomeFor } from '@/lib/campus/campus-menu';
import { usePlazaOpen } from '@/lib/sitePlaces';
import plaza from './Plaza.module.css';
import hud from './CampusHud.module.css';
import world from './CampusWorld.module.css';
import styles from './ClassRoom.module.css';

type Tab = 'check' | 'class' | 'partner' | 'guestbook';
/** `walk` is the painted room to walk around in; `seat` is the 3D room with desks to sit at. */
type RoomView = 'walk' | 'seat';
type Translate = (en: string, ko: string) => string;
const PARTNER_HELLO = '짝꿍, 반가워요!';

/** "2d 3h", "5h 20m" or "12 min" until a moment. */
function timeLeft(ms: number, t: Translate) {
  const minutes = Math.max(0, Math.round(ms / 60000)), days = Math.floor(minutes / 1440), hours = Math.floor(minutes % 1440 / 60);
  return days ? t(days + 'd ' + hours + 'h', days + '일 ' + hours + '시간') : hours ? t(hours + 'h ' + minutes % 60 + 'm', hours + '시간 ' + minutes % 60 + '분') : t(minutes + ' min', minutes + '분');
}
const interestOf = (key: string) => CARD_INTERESTS.find(item => item.key === key);

function Interests({ keys, shared }: { keys: string[]; shared?: string[] }) {
  const { t } = useSchoolLanguage();
  if (!keys.length) return null;
  return <ul className={styles.likes}>{keys.map(key => {
    const item = interestOf(key);
    return item && <li key={key} data-shared={shared?.includes(key) || undefined}><span aria-hidden="true">{item.icon}</span>{t(item.en, item.ko)}</li>;
  })}</ul>;
}

type ClassRoomProps = { sessionId: string; student: SchoolStudent; look: AvatarLook; initialCharacter?: CharacterLook | null;
  /** The lesson's teacher in their own classroom: their costume, and where the way out leads. */ staff?: { exit: string; character: CharacterLook } };

/**
 * The classroom of one lesson. Only the students who booked it stand here: they see each other walk, talk,
 * leave a guestbook line, say what they want to learn and find out who their partner is.
 */
export function ClassRoomScene({ sessionId, student, look, initialCharacter, initial, staff }: ClassRoomProps & { initial: LessonRoom }) {
  const { data: room = initial, reload } = useLessonRoom(sessionId, initial);
  if (!room) return <ClosedClassRoom />;
  return <ActiveClassRoom room={room} reload={reload} student={student} look={look} initialCharacter={initialCharacter} sessionId={sessionId} staff={staff} />;
}

function ActiveClassRoom({ sessionId, student, look, initialCharacter, room, reload, staff }: ClassRoomProps & {
  room: LessonRoom; reload: () => Promise<unknown>;
}) {
  const plazaIsOpen = usePlazaOpen(), studentHome = studentHomeFor(plazaIsOpen);
  const { t } = useSchoolLanguage();
  const router = useRouter();
  const zone = useTimeZone();
  const controller = useRef<PlazaController | null>(null);
  const scene = useMemo(() => {
    const base = roomScene('classroom');
    // With the plaza closed the classroom door leads straight back to the student's own room.
    const home = plazaIsOpen || staff ? base.entrances.exit : { ...base.entrances.exit, ...TO_MY_ROOM };
    return { ...base, entrances: { ...base.entrances, exit: home }, followHeight: .92 };
  }, [staff, plazaIsOpen]);
  const exit = scene.entrances.exit;
  const { data: ownCharacter } = useStudentCharacter(student.id, initialCharacter);
  const teaching = room.role === 'teacher', character = staff?.character ?? ownCharacter;
  const live = useGateRoom(scene, { name: student.name, look: character, flag: student.displayFlag, key: student.id }, 'campus-class-' + sessionId);
  const playerCharacter = character ?? live.self?.look;
  const sound = usePlazaChatSound(), playSound = sound.play, heard = useRef('');
  useEffect(() => {
    const last = live.lines[live.lines.length - 1];
    if (!last || last.id === heard.current) return;
    heard.current = last.id;
    playSound(!last.own);
  }, [live.lines, playSound]);

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const clock = setInterval(() => setNow(Date.now()), 20000);
    return () => clearInterval(clock);
  }, []);
  // The partners appear the moment the day-before mark passes, without waiting for the next read.
  const partnersAt = Date.parse(room.partnersAt);
  useEffect(() => { if (room.partners === 'soon' && now >= partnersAt) void reload(); }, [room.partners, partnersAt, now, reload]);

  const session = room.session, startsAt = Date.parse(session.scheduledAt);
  const phase = lessonPhase(session.scheduledAt, session.durationMinutes, now), cancelled = session.status === 'cancelled';
  const partners = useMemo(() => partnersOf(room, student.id), [room, student.id]);
  const mine = room.members.find(member => member.id === student.id);
  const meetingScheduled = session.status === 'scheduled' || session.status === 'ongoing';
  const canJoinMeeting = Boolean(mine) && meetingScheduled && canEnterLesson(phase);
  // The video classroom is open from the moment the lesson is booked until it is over.
  const callOpen = (Boolean(mine) || teaching) && meetingScheduled && phase !== 'ended';
  // The class runs from the teacher's "start" to their "end". While it runs a student sits on a cushion and stays in the room.
  const lessonClass = useLessonClass(sessionId);
  const running = !cancelled && classRunning(lessonClass.run, session.scheduledAt, session.durationMinutes, now);
  const locked = running && !teaching, booked = Boolean(mine);
  // Minutes of the lesson left, for the teacher's clock: negative once the lesson's length has run out.
  const left = running && lessonClass.run?.startedAt ? Math.ceil((Date.parse(lessonClass.run.startedAt) + session.durationMinutes * 60_000 - now) / 60_000) : null;
  // Attendance is the time spent in the video lesson: while the class runs, the classroom of a booked student who is in the call says so every twenty seconds, as long as it is on screen.
  const [inCall, setInCall] = useState(false);
  useEffect(() => {
    if (!locked || !booked || !inCall) return;
    const beat = () => { if (document.visibilityState === 'visible') void beatInClass(sessionId).catch(() => {}); };
    beat();
    const timer = window.setInterval(beat, SEAT_BEAT_MS);
    document.addEventListener('visibilitychange', beat);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', beat); };
  }, [locked, booked, inCall, sessionId]);
  const callControl = useRef<{ muteAll: () => void } | null>(null);
  // Which of the booked students are in the room: the room knows people by a digest of their id.
  const memberIds = [...room.members.map(member => member.id), ...(session.teacherId ? [session.teacherId] : [])].join(',');
  const [digests, setDigests] = useState<Record<string, string>>({});
  useEffect(() => {
    let alive = true;
    if (!memberIds || !crypto.subtle) return;
    const ids = memberIds.split(',');
    void Promise.all(ids.map(gateId)).then(made => { if (alive) setDigests(Object.fromEntries(ids.map((id, at) => [id, 'guest-' + made[at]]))); }).catch(() => {});
    return () => { alive = false; };
  }, [memberIds]);
  const here = useMemo(() => new Set(Object.keys(digests).filter(id => live.peers.some(peer => peer.id === digests[id]))), [digests, live.peers]);
  // A name pressed, in the list or over a character. Messages run between a teacher and a student: a student pressing
  // the teacher, or the teacher pressing a student, can write to them. A classmate's name shows their student card.
  const [writing, setWriting] = useState(false), [peopleOpen, setPeopleOpen] = useState(false), [actsSlot, setActsSlot] = useState<HTMLElement | null>(null);
  const message = async (teacherId: string, studentId: string) => {
    if (writing) return;
    setWriting(true);
    try { const id = await getOrCreateRoom(teacherId, studentId); setCardOf(null); setMenuPage({ href: (teaching ? '/teacher/chat/' : '/student/chat/') + id, title: t('Messages', '메시지') }); }
    catch { /* The room could not be opened: the name can be pressed again. */ }
    setWriting(false);
  };
  const pressPerson = (peerId: string) => {
    const account = Object.keys(digests).find(id => digests[id] === peerId);
    if (!account) return;
    setPeopleOpen(false);
    if (!teaching && account === session.teacherId) { void message(account, student.id); return; }
    const member = room.members.find(item => item.id === account);
    if (member) setCardOf(member);
  };
  const joinCall = useRef<(() => void) | null>(null);
  // The faces of the video lesson stand beside this room, so the board panel folds away to leave them the edge.
  const [callStage, setCallStage] = useState<HTMLElement | null>(null);
  const onCallLive = useCallback((on: boolean) => { setInCall(on); if (on) setOpen(false); }, []);
  const chart = useMemo(() => partnerChart(room), [room]);
  const noteColors = useMemo(() => classroomNoteColors(room, student.id), [room, student.id]);
  const chalkboard = getChalkboard(room);
  const studentNotes = useMemo(() => room.notes.filter((note): note is RoomNote => note.kind !== 'chalkboard' && !note.teacher), [room.notes]);
  const [readingChalkboard, setReadingChalkboard] = useState(false);
  const chalkboardTitle = t('Teacher’s chalkboard', '선생님 칠판');
  // The teacher writes on the board from inside the room; students read it.
  const canWriteBoard = room.role === 'teacher' && room.session.status !== 'cancelled';
  const [boardDraft, setBoardDraft] = useState(''), [boardBusy, setBoardBusy] = useState(false), [boardNote, setBoardNote] = useState('');
  const openChalkboard = () => { setBoardDraft(chalkboard?.body ?? ''); setBoardNote(''); setReadingChalkboard(true); };
  async function saveBoard(text: string) {
    if (boardBusy) return;
    setBoardBusy(true); setBoardNote('');
    const result = await writeRoomNote(sessionId, 'chalkboard', text).catch(() => 'failed');
    if (result === 'ok') { await reload(); setReadingChalkboard(false); }
    else setBoardNote(t('The board could not be saved. Angle brackets (< >) cannot be used.', '칠판을 저장하지 못했어요. 꺾쇠(< >)는 쓸 수 없어요.'));
    setBoardBusy(false);
  }
  // The furnishing the teacher chose; a new choice shows at once and is kept for all their lessons.
  const [pickedStyle, setPickedStyle] = useState<ClassroomStyle | null>(null);
  const roomStyle = pickedStyle ?? classroomStyle(room.style);
  async function chooseRoomStyle(next: ClassroomStyle) {
    const before = pickedStyle;
    setPickedStyle(next);
    if (await saveClassroomStyle(next).catch(() => false)) await reload(); else setPickedStyle(before);
  }

  // A heart over the partner's head. The room only knows digests, so the partners' digests are worked out here.
  const partnerIds = partners.map(partner => partner.id).join(',');
  const [hearts, setHearts] = useState<Set<string>>(new Set());
  useEffect(() => {
    let alive = true;
    if (!partnerIds || !crypto.subtle) { setHearts(new Set()); return; }
    void Promise.all(partnerIds.split(',').map(gateId)).then(ids => { if (alive) setHearts(new Set(ids.map(id => 'guest-' + id))); }).catch(() => {});
    return () => { alive = false; };
  }, [partnerIds]);
  const peers = useMemo<PlazaPeer[]>(() => live.peers.map(peer => hearts.has(peer.id) ? { ...peer, name: '♥ ' + peer.name } : peer), [live.peers, hearts]);

  // The classroom is the 3D room; the walking map of it is kept in the code but has no button.
  const view = 'seat' as RoomView;
  const seatView = view === 'seat' || locked;
  const wallColors = useMemo(() => [...studentNotes].reverse().slice(0, 6).map(note => noteColor(note, noteColors) ?? '#ffe58a'), [studentNotes, noteColors]);
  const [tab, setTab] = useState<Tab>(teaching ? 'check' : 'class');
  const [open, setOpen] = useState(teaching);
  const classroom = useRef<HTMLElement>(null);
  // Under a page's own header (the teacher's workspace) the room is as tall as what is left of the screen, so nothing
  // of it, least of all its buttons at the bottom, is below the fold.
  const [headroom, setHeadroom] = useState(0);
  useEffect(() => {
    const measure = () => {
      const el = classroom.current; if (!el) return;
      // The bar of menus fixed along the bottom of a narrow window takes its height away too: the room ends above it.
      const nav = document.querySelector<HTMLElement>('.global-bottom-nav'), foot = nav && getComputedStyle(nav).display !== 'none' ? nav.getBoundingClientRect().height : 0;
      setHeadroom(Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY + foot)));
    };
    measure(); window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }); // After every drawing: the room is not in the page while it loads, and the same number changes nothing.
  const makeRoomForChat = useCallback(() => {
    if (classroom.current && classroom.current.clientWidth <= 860) setOpen(false);
  }, []);
  // The class notes open in a sheet of their own, over the room: the corner panel keeps only the lesson.
  const [notesOpen, setNotesOpen] = useState(false);
  useCampusKeyboardInset(classroom, false);
  const [wallPage, setWallPage] = useState(0);
  const guestbookInput = useRef<HTMLTextAreaElement>(null);
  const [wallSelection, setWallSelection] = useState<string | null>(null);
  useEffect(() => {
    if (!wallSelection) return;
    const paper = document.getElementById(noteElementId(wallSelection));
    paper?.focus({ preventScroll: true });
    paper?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    setWallSelection(null);
  }, [wallSelection]);
  const [cardOf, setCardOf] = useState<RoomMember | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const staffExit = staff?.exit;
  // While the class is running nobody leaves the classroom, the teacher neither: the way out says so and stays shut.
  const inClass = useRef(false);
  inClass.current = running;
  const [held, setHeld] = useState(false);
  const hold = useCallback(() => { setHeld(true); window.setTimeout(() => setHeld(false), 4000); }, []);
  // The class ending while one is in the room is cheered: fireworks and one line.
  const [cheer, setCheer] = useState(false), wasRunning = useRef(false), endCheer = useCallback(() => setCheer(false), []);
  const classEnded = !!lessonClass.run?.endedAt;
  const [endedHere, setEndedHere] = useState(false);
  useEffect(() => { if (wasRunning.current && !running && classEnded) { setCheer(true); setEndedHere(true); } wasRunning.current = running; }, [running, classEnded]);
  // A student leaving a finished class is asked for stars and a few words, once. Whether a review is still owed is
  // read ahead of the press, so the way out answers at once.
  const reviewDue = useQuery({ queryKey: ['class-review-due', sessionId, student.id], queryFn: () => getPendingReviewTarget(sessionId), enabled: !teaching && !staff && !running && (classEnded || phase === 'ended'), staleTime: 0, refetchInterval: query => query.state.data ? false : 8000 });
  const [reviewThen, setReviewThen] = useState<(() => void) | null>(null), reviewAsked = useRef(false);
  // The class ending is the moment for it: once the fireworks are over, a student who was here is asked for stars and a
  // few words without having to leave first. Asked once; leaving afterwards does not ask again.
  const reviewOwed = !!reviewDue.data;
  useEffect(() => { if (endedHere && !cheer && reviewOwed && !reviewAsked.current) { reviewAsked.current = true; setReviewThen(() => () => {}); } }, [endedHere, cheer, reviewOwed]);
  const leaveAfterReview = (go: () => void) => { if (reviewDue.data && !reviewAsked.current) { reviewAsked.current = true; setReviewThen(() => go); } else go(); };
  // "End lesson" under the teacher's picture ends the running class with the video (attendance is written): a lesson
  // the teacher ended is over for everyone, and nobody is left held in a class that only looks to be running.
  const [lessonOpened, setLessonOpened] = useState(false), [menuPage, setMenuPage] = useRoomPage();
  const changeClass = lessonClass.change, classStartedAt = lessonClass.run?.startedAt;
  const endLesson = useCallback(() => {
    if (!inClass.current || !classStartedAt) return;
    void changeClass(false);
  }, [classStartedAt, changeClass]);
  // A running class holds every way out, also a link in a page opened over the room: that page asks here before it takes the window away.
  useEffect(() => {
    if (!running) return;
    document.documentElement.dataset.classHeld = '';
    const asked = (event: MessageEvent) => { if (event.origin === window.location.origin && event.data?.source === 'class-hold') { setMenuPage(null); hold(); } };
    window.addEventListener('message', asked);
    return () => { delete document.documentElement.dataset.classHeld; window.removeEventListener('message', asked); };
  }, [running, hold]); // eslint-disable-line react-hooks/exhaustive-deps -- the layer's setter is stable
  const onEntrance = useCallback((door: RoomDoorId | null) => {
    if (door !== 'exit') return;
    if (inClass.current) { hold(); return; }
    controller.current?.suspend();
    setLeaving(true);
    window.setTimeout(() => router.push(staffExit ?? (plazaIsOpen ? roomDoorRoute('classroom', door) : studentHome)), 420);
  }, [router, staffExit, hold, plazaIsOpen, studentHome]);
  const onBlocked = useCallback(() => { setBlocked(true); window.setTimeout(() => setBlocked(false), 1800); }, []);
  // In the walking room the figure goes to the door; in the 3D room there is no walking, so the way out is taken at once.
  const leave = () => { if (running) { hold(); return; } leaveAfterReview(() => { if (!seatView && controller.current) controller.current.walkTo(exit); else onEntrance('exit'); }); };

  // Writing: one draft per board. The wish starts from what the student wrote before.
  const myWish = room.notes.find(note => note.kind === 'wish' && note.author === student.id)?.body ?? '';
  const [draft, setDraft] = useState<Record<RoomNoteKind, string>>({ guestbook: '', wish: myWish });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: RoomNoteKind; text: string; bad?: boolean } | null>(null);
  function composeGuestbook() {
    controller.current?.suspend();
    // Mount and focus during the tap so a phone can open its keyboard.
    flushSync(() => setNotesOpen(true));
    guestbookInput.current?.focus();
  }
  // The sheet for the next note, remembered on this device; null is the colour the room gives this writer.
  const [sheet, setSheet] = useState<number | null>(null), [painting, setPainting] = useState<string | null>(null);
  useEffect(() => { const kept = Number(window.localStorage.getItem('gossaem-note-sheet') ?? NaN); if (Number.isInteger(kept) && kept >= 0 && kept < notePaper.length) setSheet(kept); }, []);
  function chooseSheet(next: number | null) {
    setSheet(next);
    if (next === null) window.localStorage.removeItem('gossaem-note-sheet'); else window.localStorage.setItem('gossaem-note-sheet', String(next));
  }
  async function paint(id: string, color: number | null) {
    if (busy) return;
    setBusy(true);
    try { if (await paintRoomNote(sessionId, id, color)) { await reload(); setPainting(null); } } finally { setBusy(false); }
  }
  async function submit(event: FormEvent, kind: RoomNoteKind) {
    event.preventDefault();
    const text = draft[kind].trim();
    if (!text || busy || cancelled) return;
    setBusy(true); setNotice(null);
    try {
      const result = await writeRoomNote(sessionId, kind, text).catch(() => 'failed');
      // The sheet chosen for it goes on the note just pinned; if that fails the note keeps the room's colour.
      if (result === 'ok' && kind === 'guestbook' && sheet !== null) await paintRoomNote(sessionId, null, sheet).catch(() => false);
      if (result === 'ok') {
        if (kind === 'guestbook') {
          setDraft(previous => ({ ...previous, guestbook: '' }));
          setWallPage(0);
          guestbookInput.current?.blur();
        }
        setNotice({ kind, text: kind === 'wish' ? t('Saved. Your teacher will read it before class.', '저장했어요. 선생님이 수업 전에 읽어 볼 거예요.') : t('Your note is up in the classroom.', '교실에 메모를 붙였어요.') });
        await reload();
      } else {
        setNotice({ kind, bad: true, text: result === 'limit' ? t('You can pin up to ten guestbook notes per class.', '교실 메모는 한 수업에 열 장까지 붙일 수 있어요.')
          : result === 'closed' ? t('This lesson was cancelled.', '취소된 수업이에요.') : t('That could not be saved. Please try again.', '저장하지 못했어요. 다시 시도해 주세요.') });
        if (kind === 'guestbook') guestbookInput.current?.focus({ preventScroll: true });
      }
    } finally { setBusy(false); }
  }
  async function erase(id: string) {
    if (busy) return;
    setBusy(true);
    if (await eraseRoomNote(id)) await reload();
    setBusy(false);
  }
  const guestbook = room.notes.filter(note => note.kind === 'guestbook'), wishes = room.notes.filter(note => note.kind === 'wish');
  const tabs: [Tab, string, typeof Heart][] = teaching ? [['check', t('Class check', '수업 체크'), ClipboardCheck], ['class', t('Class', '수업'), CalendarClock]]
    : [['class', t('Class', '수업'), CalendarClock], ['partner', t('Partner', '짝꿍'), Heart]];
  /** A row of sheets to choose from; the first is the colour the room gives this writer. */
  const swatches = (chosen: number | null, choose: (next: number | null) => void, label: string) => <span className={styles.swatches} role="group" aria-label={label}>
    {[null, ...notePaper.map((_, index) => index)].map(index => <button key={index ?? 'auto'} type="button" className={styles.swatch} aria-pressed={chosen === index} disabled={busy}
      style={{ backgroundColor: index === null ? noteColors.get(student.id) : notePaper[index] }} onClick={() => choose(index)} data-note-color={index ?? 'auto'}
      aria-label={index === null ? t('My usual colour', '내 기본 색') : t('Colour ' + (index + 1), '색 ' + (index + 1))} title={index === null ? t('My usual colour', '내 기본 색') : undefined}>
      {index === null && <span aria-hidden>A</span>}</button>)}
  </span>;
  const composer = (kind: RoomNoteKind, label: string, hint: string, action: string) => <form className={styles.composer} onSubmit={event => void submit(event, kind)} data-room-form={kind}
    style={kind === 'guestbook' ? { backgroundColor: sheet !== null ? notePaper[sheet] : noteColors.get(student.id) } : undefined}>
    {kind === 'guestbook' && <label className={styles.paperLabel} htmlFor="guestbook-draft"><Pin size={14} aria-hidden />{t('My note', '내 메모')}</label>}
    {kind === 'guestbook' && swatches(sheet, chooseSheet, t('Note colour', '메모 색'))}
    <textarea id={kind === 'guestbook' ? 'guestbook-draft' : undefined} ref={kind === 'guestbook' ? guestbookInput : undefined}
      aria-label={label} placeholder={hint} maxLength={ROOM_NOTE_LENGTH} rows={3} value={draft[kind]} disabled={cancelled} readOnly={busy}
      onChange={event => setDraft(previous => ({ ...previous, [kind]: event.target.value }))} />
    <div><small>{draft[kind].length}/{ROOM_NOTE_LENGTH}</small>
      <button type="submit" className={hud.primary} disabled={busy || cancelled || !draft[kind].trim() || (kind === 'wish' && draft.wish.trim() === myWish)}>{kind === 'guestbook' ? <Pin size={14} aria-hidden /> : <Send size={14} aria-hidden />}{action}</button></div>
    {notice?.kind === kind && <p className={styles.notice} data-bad={notice.bad || undefined} role={notice.bad ? 'alert' : 'status'}>{notice.text}</p>}
  </form>;
  const memberChip = (member: RoomMember) => <button key={member.id} type="button" className={styles.member} data-me={member.id === student.id || undefined}
    onClick={() => setCardOf(member)} title={t('See the student card', '학생증 보기')}>
    <b translate="no">{member.name}</b><ProfileFlag flag={member.flag} symbolOnly /></button>;
  const title = t('Classroom', '교실');

  return <UiCopy><main ref={classroom} className={'school-v2 ' + plaza.app} data-campus-plaza="" data-campus-class={sessionId} style={headroom ? { height: 'calc(100dvh - ' + headroom + 'px)' } : undefined}>
    <section ref={setCallStage} className={plaza.mapCard} aria-label={title + ' · ' + session.title}>
      {seatView ? <ClassRoom3D roomKey={sessionId} selfId={live.self?.id} teacher={teaching} locked={locked} seats={seatCount(room.members.length)} name={student.name} displayFlag={student.displayFlag} character={playerCharacter}
        speech={live.bubble?.text ?? ''} speechId={live.bubble?.id} peers={peers} onPose={live.publishPose}
        onPerson={pressPerson} actsSlot={actsSlot} actClass={world.back + ' ' + styles.slim + ' ' + styles.actButton} board={chalkboard?.body} onBoard={chalkboard || canWriteBoard ? openChalkboard : undefined} writeBoard={canWriteBoard}
        roomStyle={roomStyle} onRoomStyle={teaching ? chooseRoomStyle : undefined}
        noteColors={wallColors} onNotes={() => setNotesOpen(true)} onCompose={cancelled ? undefined : composeGuestbook}
        label={teaching ? t('Classroom seen from the back row. You stand by the board.', '뒷줄에서 본 교실. 선생님은 칠판 앞에 서 있어요.') : t('Classroom seen from the back row. Press a free desk to sit down.', '뒷줄에서 본 교실. 빈 책상을 눌러 앉으세요.')}>
      </ClassRoom3D> : <>
        <PlazaStage<RoomDoorId> controller={controller} map={scene} look={look} character={playerCharacter} characterPending={!playerCharacter} name={student.name} displayFlag={student.displayFlag} fitting={false}
          speech={live.bubble?.text ?? ''} speechId={live.bubble?.id} peers={peers} onPose={live.publishPose} onEntrance={onEntrance} onBlocked={onBlocked}
          label={plazaIsOpen || staff ? t('Classroom. Click the ground to walk. Walk to the door to leave.', '교실. 바닥을 눌러 이동하세요. 문으로 가면 밖으로 나가요.') : t('Classroom. Click the ground to walk. Walk to the door to return to your room.', '교실. 바닥을 눌러 이동하세요. 문으로 가면 기숙사로 돌아가요.')}>
          {chalkboard && <button type="button" className={styles.chalkboard} data-class-chalkboard="" data-long={chalkboard.body.length > 45 || undefined}
            onPointerDownCapture={event => event.stopPropagation()} onClick={() => setReadingChalkboard(true)} aria-haspopup="dialog"
            aria-label={chalkboardTitle + ' · ' + chalkboard.body}>
            <span translate="no" dir="auto" data-chalkboard-text="">{chalkboard.body}</span>
          </button>}
          <ClassroomWallNotes notes={studentNotes} colors={noteColors} page={wallPage} onPageChange={setWallPage}
            onCompose={cancelled ? undefined : composeGuestbook} onOpen={note => {
            setNotesOpen(true); setWallSelection(note.id);
          }} />
        </PlazaStage>
      </>}
      {/* In a call its strip of buttons stands where this hint is, and before one the button that opens it does. */}
      {!inCall && !(callOpen && (mine || teaching)) && <div className={plaza.walkHint}>{locked ? <Lock size={15} /> : seatView ? <Armchair size={15} /> : <Footprints size={15} />}{
        locked ? t('Class is on. Stay seated until your teacher ends it', '수업 중이에요. 선생님이 끝낼 때까지 자리에 앉아 있어요')
        : teaching ? (running ? t('Class is on. ' + here.size + ' of ' + room.members.length + ' students are here', '수업 중이에요. 학생 ' + room.members.length + '명 중 ' + here.size + '명이 있어요') : t('Start the class from the class check when everyone is ready', '준비되면 수업 체크에서 수업을 시작하세요'))
        : seatView && live.count <= 1 ? t('Press the floor to walk, or a free desk to sit down', '바닥을 누르면 걷고, 빈 책상을 누르면 앉아요') : live.count > 1 ? t(live.count + ' classmates are here now', '지금 교실에 ' + live.count + '명이 있어요') : t('Wait here for your classmates', '여기서 같은 반 친구를 기다려 보세요')}</div>}
      <div className={plaza.arrivalLive} aria-live="polite">{blocked && <span className={plaza.hint}>{t('You can’t walk there.', '그곳으로는 갈 수 없어요.')}</span>}</div>
    </section>

    {/* In a call the faces take the top left corner, and the teacher's own face is among them: the card becomes one line above them. */}
    {!staff && <ClassCard session={session} members={room.members.length} zone={zone} running={running} slim={inCall} />}
    <header className={plaza.top + (teaching ? ' ' + styles.teachTop : '')}>
      <div className={plaza.brandGroup} onClickCapture={event => { if (running) { event.preventDefault(); event.stopPropagation(); hold(); } }}><SchoolBrand href={staff?.exit ?? studentHome} />
        <span className={world.roomName}><MapPin size={15} aria-hidden /><h1><span>{title}</span> · <span translate="no">{session.title}</span></h1></span></div>
      <span className={world.spacer} />
      <span className={styles.acts} ref={setActsSlot} data-class-acts="" />
      {/* The teacher's class panel (attendance, the lesson) has a button of its own. */}
      {teaching && <button type="button" className={world.back + ' ' + styles.hereChip + ' ' + styles.slim} aria-expanded={open} data-class-panel="" onClick={() => setOpen(value => !value)}
        title={t('Class panel', '수업 패널')} aria-label={t('Class panel', '수업 패널')}><ClipboardCheck size={17} aria-hidden /><span>{t('Class', '수업')}</span></button>}
      {/* Who is in the classroom now: a count in the top row, beside the way out. Pressing it opens the list, a sheet of its own. */}
      <button type="button" className={world.back + ' ' + styles.hereChip} aria-haspopup="dialog" data-class-here="" onClick={() => setPeopleOpen(true)}
        title={t('In the classroom now', '지금 교실에 있는 사람')} aria-label={t('In the classroom now: ' + (live.peers.length + 1), '지금 교실에 있는 사람 ' + (live.peers.length + 1) + '명')}>
        <UsersRound size={17} aria-hidden /><b>{live.peers.length + 1}</b></button>
      <CampusMusic map="classroom" className={plaza.iconButton} />
      {running && <span className={styles.inClass} data-class-running="" role="status"><Lock size={15} aria-hidden />{t('In class', '수업 중')}
        {/* For the teacher: how much of the lesson's length is left, counted from when the class was started. */}
        {teaching && left !== null && <b data-class-left="" data-over={left < 0 || undefined} data-soon={left >= 0 && left <= 5 || undefined} aria-live="off">{left > 0 ? t(left + ' min left', left + '분 남음') : left === 0 ? t('ending now', '곧 종료') : t(-left + ' min over', -left + '분 초과')}</b>}</span>}
      {/* A student may step out to their own room between lessons; the room keeps the way back. */}
      {!teaching && !staff && <button type="button" className={world.back + ' ' + styles.myRoom + ' ' + styles.slim + (running ? ' ' + styles.held : '')} onClick={() => { if (running) hold(); else leaveAfterReview(() => router.push('/student/campus/room/mine?from=' + encodeURIComponent(sessionId))); }} data-class-myroom="" data-held={running || undefined}
        aria-label={t('Leave the classroom', '교실 나가기')}><DoorOpen size={17} aria-hidden /><span>{t('Leave classroom', '교실 나가기')}</span></button>}
      {/* With the plaza put away a student's way out is their room, and the button before this one already leads there. */}
      {held && <p className={styles.stayNote} role="alert" data-class-stay=""><Lock size={18} aria-hidden />{teaching ? t('You cannot leave during the class. End the class in the class panel first.', '수업 중에는 나갈 수 없어요. 수업 패널에서 수업을 끝낸 뒤 나가 주세요.') : t('You cannot leave during the class. The way out opens when the class ends.', '수업 중에는 나갈 수 없어요. 수업이 끝나면 나갈 수 있어요.')}</p>}
      {(!locked || staff) && (plazaIsOpen || teaching || staff) && <button type="button" className={world.back + ' ' + styles.exit + (running ? ' ' + styles.held : '')} onClick={leave} data-room-exit="" data-held={running || undefined} title={staff ? t('Leave classroom', '교실 나가기') : undefined}><DoorOpen size={17} aria-hidden /><span>{staff ? t('Leave classroom', '교실 나가기') : !plazaIsOpen ? t('To the dorm', '기숙사로') : t(exit.en, exit.ko)}</span></button>}
    </header>

    {/* Joining the video lesson is what the classroom is for: one large button, low in the middle of the room. */}
    {(mine || teaching) && <div className={styles.callDock} data-class-call-dock=""><LessonCall sessionId={sessionId} owner={student.id} name={student.name} role={teaching ? 'teacher' : 'student'} controlRef={callControl} title={session.title} open={callOpen} startsAt={startsAt} joinRef={joinCall} stage={callStage} onLive={onCallLive} onSolo={() => setOpen(false)} onEndLesson={teaching ? endLesson : undefined} classOver={classEnded} onTeacherLesson={setLessonOpened} className={styles.callCta} />
      {/* Said only once the teacher has opened the lesson: before that there is nothing to come into. */}
      {mine && !teaching && callOpen && !inCall && lessonOpened && <p className={styles.callNote} data-class-call-note="" data-running={running || undefined}>
        {t('You are marked present only when you join the video lesson.', '화상 수업에 들어와야 출석이 인정돼요.')}</p>}
    </div>}

    {teaching && <aside className={hud.panel + ' ' + styles.board} data-class-board="" data-open={open} data-call={inCall || undefined} aria-label={t('Class board', '우리 반 게시판')}>
      <div className={styles.boardHead}>
        {/* A student's corner of the room says one thing: who is in the classroom now. The teacher's keeps the lesson's controls. */}
        <button type="button" className={hud.panelHead} aria-expanded={open} data-class-here-head="" onClick={() => setOpen(false)}>
          <span><ClipboardCheck size={16} aria-hidden /><span translate="no">{session.title}</span></span><ChevronDown size={16} aria-hidden />
        </button>
        {!cancelled && <button type="button" className={styles.writeNote} data-board-compose="" onClick={composeGuestbook}
          title={t('Add a note', '교실 메모 붙이기')} aria-label={t('Add a note', '교실 메모 붙이기')}><SquarePen size={19} aria-hidden /></button>}
      </div>
      {open && <>
        {teaching && <div className={hud.tabs + ' ' + styles.tabs} role="tablist">{tabs.map(([key, label, Icon]) =>
          <button key={key} type="button" role="tab" aria-selected={tab === key} data-class-tab={key} onClick={() => setTab(key)}><Icon size={15} aria-hidden /><span>{label}</span>
            {key === 'partner' && room.partners === 'open' && partners.length > 0 && <i className={hud.dot} aria-hidden="true" />}</button>)}</div>}
        <div className={hud.list + ' ' + styles.body} role={teaching ? 'tabpanel' : undefined}>
          {tab === 'check' && teaching && <ClassCheck sessionId={sessionId} teacherId={student.id} running={running} canRun={meetingScheduled && phase !== 'ended'}
            busy={lessonClass.busy} onRun={lessonClass.change} here={here} muteAll={inCall ? () => callControl.current?.muteAll() : undefined} />}
          {tab === 'class' && teaching && <>
            <article className={hud.card} data-phase={canJoinMeeting ? phase : undefined}>
              <h4 translate="no">{session.title}</h4>
              <p>{formatLessonTime(session.scheduledAt, zone)} · {t(session.durationMinutes + ' min', session.durationMinutes + '분')}</p>
              <div className={hud.cardFoot}><span translate="no">{session.teacherName}</span>
                <b className={styles.when} data-phase={cancelled ? 'cancelled' : phase}>{cancelled ? t('Cancelled', '취소됨') : phase === 'ended' ? t('Finished', '수업 끝')
                  : phase === 'live' ? t('In class now', '지금 수업 중') : t('Starts in ' + timeLeft(startsAt - now, t), timeLeft(startsAt - now, t) + ' 후 시작')}</b></div>
            </article>
            {(chalkboard || canWriteBoard) && <button type="button" className={styles.chalkboardLink} onClick={openChalkboard} aria-haspopup="dialog">
              <Presentation size={17} aria-hidden />{canWriteBoard ? t('Write on the chalkboard', '칠판 쓰기') : t('Read the chalkboard', '선생님 칠판 읽기')}
            </button>}
            {!teaching && !wishes.some(note => note.author === student.id) && !cancelled && phase !== 'ended' && <button type="button" className={styles.nudge} onClick={() => setNotesOpen(true)}>
              <NotebookPen size={15} aria-hidden />{t('Tell your teacher what you want to learn', '배우고 싶은 것을 선생님께 알려 주세요')}</button>}
          </>}

          {tab === 'partner' && teaching && (room.partners === 'none' ? <div className={hud.state}><HeartHandshake size={26} aria-hidden />
              <p>{t('This is a one-to-one lesson, so your partner is your teacher.', '1:1 수업이라 짝꿍은 선생님이에요.')}</p></div>
            : room.partners === 'soon' ? <div className={styles.sealed} data-partner="sealed">
              <span className={styles.envelope} aria-hidden="true"><Lock size={20} /></span>
              <b>{t('Your partner is still a secret', '짝꿍은 아직 비밀이에요')}</b>
              <p>{t('The partner chart opens one day before class.', '짝꿍표는 수업 하루 전에 공개돼요.')}</p>
              <strong className={styles.countdown}>{t('Opens in ' + timeLeft(partnersAt - now, t), '공개까지 ' + timeLeft(partnersAt - now, t))}</strong>
              <small>{t('Students who love the same things about Korea are paired first. Fill in your student card!', '한국에서 좋아하는 것이 겹치는 친구끼리 먼저 짝이 돼요. 학생증을 채워 보세요!')}</small>
            </div>
            : <>
              {partners.length ? <section className={styles.match} data-partner="open">
                <p className={styles.eyebrow}><Heart size={14} aria-hidden />{partners.length > 1 ? t('Your partners', '오늘의 짝꿍들') : t('Your partner', '오늘의 짝꿍')}</p>
                {partners.map(partner => {
                  const shared = partner.interests.filter(key => mine?.interests.includes(key));
                  return <article key={partner.id} className={styles.partner}>
                    <button type="button" onClick={() => setCardOf(partner)}><b translate="no">{partner.name}</b><ProfileFlag flag={partner.flag} symbolOnly /></button>
                    {shared.length > 0 && <p>{t('You both love', '둘 다 좋아해요')}</p>}
                    <Interests keys={shared.length ? [...shared, ...partner.interests.filter(key => !shared.includes(key))] : partner.interests} shared={shared} />
                    {!partner.interests.length && <p>{t('Say hello and find out what they like.', '먼저 인사하고 무엇을 좋아하는지 물어보세요.')}</p>}
                  </article>;
                })}
                <button type="button" className={hud.primary + ' ' + styles.wide} disabled={!live.online} onClick={() => { live.say(PARTNER_HELLO); }}>
                  <Heart size={14} aria-hidden /><span lang="ko" translate="no">{PARTNER_HELLO}</span></button>
              </section> : <div className={hud.state}><HeartHandshake size={26} aria-hidden />
                <p>{t('You will get a partner as soon as another classmate joins.', '다른 친구가 들어오면 바로 짝꿍이 정해져요.')}</p></div>}
              {chart.length > 0 && <section className={styles.block}>
                <h3><HeartHandshake size={14} aria-hidden />{t('Partner chart', '짝꿍표')}</h3>
                <ol className={styles.chart}>{chart.map((group, index) => <li key={index} data-mine={group.some(member => member.id === student.id) || undefined}>
                  {group.map((member, at) => <span key={member.id}>{at > 0 && <Heart size={12} aria-hidden />}<b translate="no">{member.name}</b></span>)}</li>)}</ol>
              </section>}
            </>)}

        </div>
      </>}
    </aside>}

    <GateChat room={live} startOpen={false} member sound={sound} classroom teacher={teaching} onOpenChat={makeRoomForChat} />
    {readingChalkboard && <SheetDialog title={chalkboardTitle} onClose={() => setReadingChalkboard(false)}>
      {canWriteBoard ? <form className={styles.chalkboardDetail} data-class-chalkboard-write="" onSubmit={event => { event.preventDefault(); void saveBoard(boardDraft); }}>
        <textarea className={styles.chalkboardInput} value={boardDraft} maxLength={ROOM_NOTE_LENGTH} rows={5} autoFocus dir="auto" readOnly={boardBusy}
          aria-label={t('What to write on the board', '칠판에 쓸 내용')} placeholder={t('Today’s goal, a key sentence, homework…', '오늘의 목표, 핵심 문장, 숙제…')} onChange={event => setBoardDraft(event.target.value)} />
        <div className={styles.chalkboardActions}><small>{boardDraft.length}/{ROOM_NOTE_LENGTH}</small>
          {chalkboard && <button type="button" className={hud.ghost} disabled={boardBusy} onClick={() => void saveBoard('')}><Trash2 size={14} aria-hidden />{t('Wipe the board', '칠판 지우기')}</button>}
          <button type="submit" className={hud.primary} disabled={boardBusy || !boardDraft.trim() || boardDraft.trim() === (chalkboard?.body ?? '')}>{t('Write it on the board', '칠판에 쓰기')}</button></div>
        {boardNote && <p className={styles.notice} data-bad="" role="alert">{boardNote}</p>}
      </form> : <div className={styles.chalkboardDetail} data-class-chalkboard-detail="">
        {chalkboard ? <><p dir="auto" translate="no">{chalkboard.body}</p><span dir="auto" translate="no">{session.teacherName}</span></>
          : <p>{t('The chalkboard is empty.', '칠판이 비었어요.')}</p>}
      </div>}
    </SheetDialog>}
    {notesOpen && <SheetDialog title={t('Class notes', '교실 메모')} onClose={() => setNotesOpen(false)}>
      <div className={styles.notesSheet} data-class-notes-sheet="">
            {composer('guestbook', t('Class note', '교실 메모에 남길 말'), teaching ? t('What would you like to tell your students?', '학생들에게 남기고 싶은 말을 적어 보세요.') : t('What would you like to tell your class?', '친구들에게 남기고 싶은 말을 적어 보세요.'), t('Pin note', '교실 메모 붙이기'))}
            {guestbook.length > 0 && <ol className={noteBoardClass}>{[...guestbook].reverse().map(note =>
                <ClassroomNote key={note.id} note={note} color={noteColor(note, noteColors)} action={
                  note.author === student.id && <>
                    <button type="button" onClick={() => setPainting(painting === note.id ? null : note.id)} disabled={busy} aria-expanded={painting === note.id} aria-label={t('Change colour', '색 바꾸기')} title={t('Change colour', '색 바꾸기')} data-note-paint=""><Palette size={13} /></button>
                    <button type="button" onClick={() => void erase(note.id)} disabled={busy} aria-label={t('Delete', '삭제')}><Trash2 size={13} /></button>
                    {painting === note.id && swatches(note.color ?? null, next => void paint(note.id, next), t('Note colour', '메모 색'))}
                  </>
                } />
              )}</ol>}
            {/* What each student wants to learn is kept on the same board, under its own heading. */}
            <section className={styles.block} data-class-wishes="">
              <h3><NotebookPen size={14} aria-hidden />{teaching ? t('They want to learn', '학생들이 배우고 싶은 것') : t('What I want to learn', '배우고 싶은 것')}</h3>
            {!teaching && <>
              <p className={styles.tip}>{t('What do you want to get out of this lesson? Your teacher and classmates can read it.', '이 수업에서 무엇을 배우고 싶나요? 선생님과 같은 반 친구가 읽을 수 있어요.')}</p>
              {composer('wish', t('What I want to learn', '배우고 싶은 것'), t('For example: ordering at a café, talking about my favourite drama…', '예: 카페에서 주문하기, 좋아하는 드라마 이야기하기…'), myWish ? t('Update', '고치기') : t('Save', '저장'))}
            </>}
            {teaching && !wishes.length && <p className={styles.tip}>{t('No one has written yet.', '아직 남긴 학생이 없어요.')}</p>}
            {wishes.length > 0 && <ol className={noteBoardClass}>{wishes.map(note =>
              <ClassroomNote key={note.id} note={note} color={noteColor(note, noteColors)} />
            )}</ol>}
            </section>
      </div>
    </SheetDialog>}
    {cheer && <ClassEndCheer onDone={endCheer} />}
    {reviewThen && reviewDue.data && <LeaveReview target={reviewDue.data} studentId={student.id} onLeave={() => { const go = reviewThen; setReviewThen(null); go(); }} onClose={() => setReviewThen(null)} />}
    {peopleOpen && <SheetDialog title={t('In the classroom now', '지금 교실에 있는 사람')} onClose={() => setPeopleOpen(false)}>
      <div className={styles.notesSheet} data-class-here-list="">
        <section className={styles.block}>
          <h3><UsersRound size={14} aria-hidden />{t('Here now', '지금 있어요')} <small>{live.peers.length + 1}</small></h3>
          <div className={styles.members}>
            <span className={styles.member} data-me=""><b translate="no">{student.name}</b><ProfileFlag flag={student.displayFlag} symbolOnly /><small>{t('me', '나')}</small></span>
            {live.peers.map(peer => { const toTeacher = !teaching && !!session.teacherId && digests[session.teacherId] === peer.id;
              return <button key={peer.id} type="button" className={styles.member} data-here-person={toTeacher ? 'teacher' : ''} disabled={writing} onClick={() => pressPerson(peer.id)}
                title={toTeacher ? t('Send a message', '메시지 보내기') : t('See the student card', '학생증 보기')}>
                <b translate="no">{peer.name}</b><ProfileFlag flag={peer.displayFlag} symbolOnly />{toTeacher && <Send size={13} aria-hidden />}</button>; })}
          </div>
          <p className={styles.tip}>{live.peers.length === 0 ? t('No one else has come in yet.', '아직 다른 사람은 들어오지 않았어요.')
            : teaching ? t('Press a name to see the student card and send a message.', '이름을 누르면 학생증을 보고 메시지를 보낼 수 있어요.')
            : t('Press your teacher’s name to send a message, a classmate’s to see their student card.', '선생님 이름을 누르면 메시지를 보내고, 친구 이름을 누르면 학생증을 볼 수 있어요.')}</p>
        </section>
        {/* The teacher also sees who has booked but is not in the room yet. */}
        {teaching && room.members.some(member => member.id !== student.id && !here.has(member.id)) && <section className={styles.block} data-class-away="">
          <h3><UsersRound size={14} aria-hidden />{t('Not here yet', '아직 안 온 학생')} <small>{room.members.filter(member => member.id !== student.id && !here.has(member.id)).length}</small></h3>
          <div className={styles.members}>{room.members.filter(member => member.id !== student.id && !here.has(member.id)).map(member => <button key={member.id} type="button" className={styles.member}
            onClick={() => { setPeopleOpen(false); setCardOf(member); }} title={t('See the student card', '학생증 보기')}><b translate="no">{member.name}</b><ProfileFlag flag={member.flag} symbolOnly /></button>)}</div>
        </section>}
      </div>
    </SheetDialog>}
    {cardOf && <SheetDialog title="학생증" onClose={() => setCardOf(null)}>
      <StudentCardView studentId={cardOf.id} name={cardOf.name} flag={cardOf.flag} character={cardOf.id === student.id ? character : undefined} from={teaching ? sessionId : undefined} />
      {teaching && <button type="button" className={hud.primary} disabled={writing} data-card-message="" onClick={() => void message(student.id, cardOf.id)}><Send size={15} aria-hidden />{t('Send a message', '메시지 보내기')}</button>}</SheetDialog>}
    {leaving ? <div className={world.travel} role="status"><span><DoorOpen size={20} aria-hidden />{t('On the way…', '이동하는 중…')}</span></div> : <div className={world.arriving} aria-hidden="true" />}
    {/* The teacher's own menus, pressed from the bar along the bottom of a narrow window, open over the classroom: the room and its video stay as they are behind. */}
    <RoomPageLayer page={menuPage} onClose={() => setMenuPage(null)} closeLabel={t('Close and return to the classroom', '닫고 교실로 돌아가기')} />
  </main></UiCopy>;
}
