'use client';

import { useEffect, useLayoutEffect, useRef, useState, type MutableRefObject } from 'react';
import { createPortal } from 'react-dom';
import { FlaskConical, ScanFace, Minimize2, Video } from 'lucide-react';
import { useUiLanguage } from '@/lib/i18n/language';
import { SoloPicture, useSoloVideo } from '@/components/features/lesson/SoloRehearsal';
import { CallFull, callNotice, CLASS_STEPS, CLASS_VIEWS, ClassCallStack, screenTile, TeacherCallBar, TeacherCallDock, TeacherCallStage, type CallExtras, type ClassView } from '@/components/features/teacher/TeacherCall';
import { useCallBoard } from '@/components/features/teacher/useCallExtras';
import { useRoomCall } from '@/components/features/teacher/useRoomCall';
import css from './LessonCall.module.css';

/**
 * A lesson's video classroom: the teacher and the students booked into this session see and hear each other, share a
 * whiteboard and a screen. The button joins. Given a `stage`, the faces then stand down its left and right edges, up to
 * eight of them, and the room behind stays in use; a pressed face, a shared screen or "large view" fills the window.
 * Without a stage the classroom always fills the window until the person leaves.
 * Only the session's teacher and its confirmed students can join, from the day it is booked until half an hour after it ends (the database decides).
 */
/** The video lesson's own button wakes this long before the lesson starts. */
const OPENS_BEFORE = 10 * 60_000;

export function LessonCall({ sessionId, owner, name, role, title, open, startsAt, className, joinRef, stage, onLive, onSolo, controlRef }: {
  sessionId: string; owner: string; name: string; role: 'teacher' | 'student'; title: string;
  /** Whether the lesson can be joined now. Someone already inside stays inside when this turns false. */ open: boolean; className?: string;
  /** When the lesson starts, in milliseconds: the lesson's own button wakes ten minutes before. Until then there is a test button beside it. */ startsAt?: number;
  /** Lets something else on the page, such as a sign in the classroom, join the call. */ joinRef?: MutableRefObject<(() => void) | null>;
  /** The room the faces stand beside. Null while that room is not in the page yet. */ stage?: HTMLElement | null;
  /** Told when the person enters or leaves the call. */ onLive?: (on: boolean) => void;
  /** Told when the teacher starts their own video before the lesson, so the room can make place for it. */ onSolo?: () => void;
  /** While the teacher is in the call: what they can do to the whole class. */ controlRef?: MutableRefObject<{ muteAll: () => void } | null>;
}) {
  const { t } = useUiLanguage();
  const call = useRoomCall('lesson-call-' + sessionId, name, owner, undefined, role);
  // Too early for the lesson itself: checked again every few seconds so the button wakes by itself.
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => { if (startsAt === undefined) return; const timer = window.setInterval(() => setClock(Date.now()), 10_000); return () => window.clearInterval(timer); }, [startsAt]);
  const early = startsAt !== undefined && Number.isFinite(startsAt) && clock < startsAt - OPENS_BEFORE;
  /** The teacher alone with their own camera and microphone; nothing is sent to anyone. */
  const [solo, setSolo] = useState(false);
  const soloVideo = useSoloVideo(solo && call.phase !== 'on');
  // Showing the own video to the students opens the video classroom with the camera and microphone as they were.
  const carry = useRef<{ mic: boolean; cam: boolean } | null>(null), joined = call.phase === 'on', { mic: micOn, cam: camOn, toggle: flipDevice } = call;
  const showToClass = () => { carry.current = { mic: soloVideo.mic, cam: soloVideo.cam }; setSolo(false); void call.join(); };
  useEffect(() => {
    if (!joined || !carry.current) return;
    const want = carry.current; carry.current = null;
    if (want.mic && !micOn) flipDevice('mic');
    if (want.cam && !camOn) flipDevice('cam');
  }, [joined, micOn, camOn, flipDevice]);
  const board = useCallBoard(call);
  const joinCall = call.join;
  useEffect(() => {
    if (!joinRef) return;
    joinRef.current = open && !early ? () => { void joinCall(); } : null;
    return () => { joinRef.current = null; };
  }, [joinRef, joinCall, open, early]);
  // The teacher can switch every student's microphone off at once. Each student can switch their own back on.
  const { tell, hear, toggle } = call, latest = useRef(call);
  latest.current = call;
  const inCall = call.phase === 'on';
  useEffect(() => {
    if (!inCall || role === 'teacher') return;
    return hear('hush', (_data, from) => {
      const now = latest.current;
      if (now.mic && now.parties.find(party => party.id === from)?.teacher) toggle('mic');
    });
  }, [inCall, role, hear, toggle]);
  useEffect(() => {
    if (!controlRef) return;
    controlRef.current = inCall && role === 'teacher' ? { muteAll: () => tell('hush', {}) } : null;
    return () => { controlRef.current = null; };
  }, [controlRef, inCall, role, tell]);
  // The teacher decides how the class sees them (beside the room, large, or in close-up) and whether students may open
  // each other's faces large. It is told to everyone, and again whenever someone joins.
  const [rule, setRule] = useState<{ view: ClassView; lock: boolean; sizes: Record<string, number> }>({ view: 'room', lock: true, sizes: {} });
  const others = call.parties.length;
  useEffect(() => { if (inCall && role === 'teacher') tell('class', rule); }, [inCall, role, tell, rule, others]);
  useEffect(() => {
    if (!inCall) { setRule({ view: 'room', lock: true, sizes: {} }); return; }
    if (role === 'teacher') return;
    return hear('class', (data, from) => {
      if (!latest.current.parties.find(party => party.id === from)?.teacher) return;
      const { view, lock, sizes } = (data && typeof data === 'object' ? data : {}) as { view?: unknown; lock?: unknown; sizes?: unknown };
      const read = CLASS_VIEWS.find(item => item === view);
      if (read) setRule({ view: read, lock: lock !== false, sizes: Object.fromEntries(Object.entries(sizes && typeof sizes === 'object' ? sizes : {}).filter(([key, step]) => key.length <= 60 && Number.isInteger(step) && (step as number) >= 0 && (step as number) < CLASS_STEPS.length).slice(0, 12)) as Record<string, number> });
    });
  }, [inCall, role, hear]);
  const student = role === 'student', focus = student && (rule.view === 'teacher' || rule.view === 'close') ? rule.view : undefined, locked = student && rule.lock;
  const beside = stage !== undefined;
  const [boardOn, setBoardOn] = useState(false), [picked, setPicked] = useState<string>(), [wide, setWide] = useState(false);
  const on = call.phase === 'on', called = board.called, shared = call.parties.find(party => party.screen)?.id, sharing = shared && screenTile(shared);
  // A narrow screen has no room for the whiteboard between the faces: there it fills the window.
  const narrow = useRef(false);
  useEffect(() => {
    const query = window.matchMedia('(max-width: 760px)'), read = () => { narrow.current = query.matches; };
    read(); query.addEventListener('change', read);
    return () => query.removeEventListener('change', read);
  }, []);
  // When the teacher opens the board it opens for everyone; a screen someone starts sharing takes its place, large.
  useEffect(() => { if (called) { setBoardOn(true); setWide(narrow.current); } }, [called]);
  useEffect(() => { if (sharing) { setBoardOn(false); setPicked(undefined); setWide(true); } }, [sharing]);
  useEffect(() => { if (!on) { setBoardOn(false); setPicked(undefined); setWide(false); } }, [on]);
  // The teacher asked to be seen large: every student's screen turns to the teacher, and back to the room afterwards.
  const focused = useRef(false);
  useEffect(() => {
    if (focus) { focused.current = true; setBoardOn(false); setPicked(undefined); setWide(true); }
    else if (focused.current) { focused.current = false; setWide(false); }
  }, [focus]);
  // Locked, a classmate's face that was open large closes.
  const pickedStudent = !!picked && !picked.endsWith(':screen') && !call.parties.find(party => party.id === picked)?.teacher;
  useEffect(() => { if (locked && pickedStudent) setPicked(undefined); }, [locked, pickedStudent]);
  const live = useRef(onLive);
  live.current = onLive;
  useEffect(() => { live.current?.(on); }, [on]);
  const showAll = board.open;
  const extras: CallExtras = { board, boardOn, showBoard(shown) { setBoardOn(shown); if (shown) { setWide(narrow.current); showAll(); } },
    teach: role === 'teacher' ? { ...rule, setView: view => setRule(now => ({ ...now, view })), setLock: lock => setRule(now => ({ ...now, lock })), setSize: (key, step) => setRule(now => ({ ...now, sizes: { ...now.sizes, [key]: step } })) } : undefined };
  const widen = (id?: string) => { if (!narrow.current) setBoardOn(false); setPicked(id); setWide(true); };
  const full = on && (!beside || wide);
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => element.close();
  }, [full]);
  // The own picture carries the same name the classmates see, not a bare "Me".
  const me = name.trim() || t('Me', '나');
  const problem = callNotice(call, t);
  return <>
    {open && !on && <button type="button" className={className} onClick={() => { setSolo(false); void call.join(); }} disabled={call.phase === 'joining' || early} data-lesson-call="" data-early={early || undefined}
      title={early ? t('Opens 10 minutes before the lesson', '수업 10분 전에 열려요') : role === 'teacher' ? t('Open video classroom', '화상 수업 열기') : t('Join video lesson', '화상 수업 입장')}>
      <Video size={17} aria-hidden /><span>{call.phase === 'joining' ? t('Joining…', '들어가는 중…') : role === 'teacher' ? t('Open video classroom', '화상 수업 열기') : t('Join video lesson', '화상 수업 입장')}{early && <small> · {t('opens 10 min before', '10분 전에 열려요')}</small>}</span></button>}
    {!on && (early || (role === 'teacher' && !!stage)) && <span className={css.before} data-lesson-before="">
      {/* For now, while the service is being checked before it opens: the same video classroom, entered ahead of time. */}
      {open && early && <button type="button" onClick={() => { setSolo(false); void call.join(); }} disabled={call.phase === 'joining'} data-lesson-call-test="">
        <FlaskConical size={16} aria-hidden />{role === 'teacher' ? t('Open test lesson', '테스트 수업 열기') : t('Join test lesson', '테스트 수업 입장')}</button>}
      {role === 'teacher' && !!stage && !solo && <button type="button" onClick={() => { setSolo(true); onSolo?.(); }} data-lesson-solo="">
        <ScanFace size={16} aria-hidden />{t('Start video', '화상 시작')}</button>}
    </span>}
    {solo && !on && stage && createPortal(<div className={css.beside}><SoloPicture solo={soloVideo} name={me} onEnd={() => setSolo(false)} onShow={open ? showToClass : undefined} /></div>, stage)}
    {problem && <p className={css.problem} role="alert">{problem}</p>}
    {call.notice === 'full' && call.phase === 'off' && createPortal(<div className={css.fullCard}><CallFull call={call} /></div>, document.body)}
    {on && !full && stage && createPortal(<div className={css.beside} data-lesson-faces="">
      {rule.view === 'side' ? <TeacherCallDock call={call} me={me} extras={extras} onPick={widen} balanced locked={locked} />
        : <ClassCallStack call={call} me={me} extras={extras} onPick={widen} locked={locked} teaching={role === 'teacher'} sizes={rule.sizes} />}
      <div className={css.strip}><TeacherCallBar call={call} extras={extras} onWiden={() => widen()} /></div>
    </div>, stage)}
    {full && <dialog ref={dialog} className={css.room} aria-label={t('Video classroom', '화상 교실')} data-class-focus={focus} onCancel={event => { event.preventDefault(); if (beside && !focus) setWide(false); }}>
      <div className={css.head}><Video size={18} aria-hidden /><h2><span translate="no">{title}</span> · {t('Video classroom', '화상 교실')}</h2>
        {focus && <span className={css.focusNote} role="status">{t('Your teacher turned everyone’s screen to the teacher.', '선생님이 모두의 화면을 선생님 크게 보기로 바꿨어요.')}</span>}
        {beside && !focus && <button type="button" className={css.shrink} onClick={() => setWide(false)}><Minimize2 size={16} aria-hidden />{t('Back to the classroom', '교실로 돌아가기')}</button>}</div>
      {/* The teacher is the large face unless a screen is shared or another face was pressed. */}
      <TeacherCallStage call={call} me={me} extras={extras} featured={picked ?? sharing ?? call.parties.find(party => party.teacher)?.id} onPick={setPicked} locked={locked} focus={focus && !picked && !sharing ? focus : undefined} />
    </dialog>}
  </>;
}
