'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MutableRefObject } from 'react';
import { createPortal } from 'react-dom';
import { Eye, FlaskConical, LayoutGrid, ScanFace, Minimize2, PhoneOff, Video } from 'lucide-react';
import { useUiLanguage } from '@/lib/i18n/language';
import { CallFull, callNotice, CLASS_STEPS, CLASS_VIEWS, ClassCallStack, screenTile, TeacherCallBar, TeacherCallDock, TeacherCallStage, type CallExtras, type ClassView } from '@/components/features/teacher/TeacherCall';
import { useCallBoard } from '@/components/features/teacher/useCallExtras';
import { useRoomCall } from '@/components/features/teacher/useRoomCall';
import { createClient } from '@/lib/supabase/client';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { VideoSetup } from './VideoSetup';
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

export function LessonCall({ sessionId, owner, name, role, title, open, startsAt, className, joinRef, stage, onLive, onSolo, onEndLesson, onTeacherLesson, controlRef, classOver }: {
  /** The class itself was ended (in the class panel): the teacher's video ends with it, and so the students'. */ classOver?: boolean;
  sessionId: string; owner: string; name: string; role: 'teacher' | 'student'; title: string;
  /** Whether the lesson can be joined now. Someone already inside stays inside when this turns false. */ open: boolean; className?: string;
  /** When the lesson starts, in milliseconds: the lesson's own button wakes ten minutes before. Until then there is a test button beside it. */ startsAt?: number;
  /** Lets something else on the page, such as a sign in the classroom, join the call. */ joinRef?: MutableRefObject<(() => void) | null>;
  /** The room the faces stand beside. Null while that room is not in the page yet. */ stage?: HTMLElement | null;
  /** Told when the person enters or leaves the call. */ onLive?: (on: boolean) => void;
  /** Told when the teacher starts their own video before the lesson, so the room can make place for it. */ onSolo?: () => void;
  /** Told when the teacher presses "end lesson" under their picture. */ onEndLesson?: () => void;
  /** A student's page is told whether the teacher has opened the lesson. */ onTeacherLesson?: (on: boolean) => void;
  /** While the teacher is in the call: what they can do to the whole class. */ controlRef?: MutableRefObject<{ muteAll: () => void } | null>;
}) {
  const { t } = useUiLanguage();
  const call = useRoomCall('lesson-call-' + sessionId, name, owner, undefined, role);
  // Too early for the lesson itself: checked again every few seconds so the button wakes by itself.
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => { if (startsAt === undefined) return; const timer = window.setInterval(() => setClock(Date.now()), 10_000); return () => window.clearInterval(timer); }, [startsAt]);
  const early = startsAt !== undefined && Number.isFinite(startsAt) && clock < startsAt - OPENS_BEFORE;
  // "Start video": the teacher's camera goes on at once, in the video classroom itself, so whoever of the booked
  // students comes in sees them. Nothing else starts with it: the class is started and ended in the class panel.
  const carry = useRef<{ mic: boolean; cam: boolean } | null>(null), joined = call.phase === 'on', { mic: micOn, cam: camOn, toggle: flipDevice } = call;
  // How the teacher came in: by opening the lesson, or by only starting their video. The red button under the picture is named after it.
  const [opened, setOpened] = useState(false);
  // A student's page: whether the teacher has opened the lesson (and not only started their video).
  const [teacherOpened, setTeacherOpened] = useState(false);
  const sayVideo = useCallback((on: boolean) => { const line = sign.current; if (on) setQuiet(false); if (role === 'teacher' && line?.state === 'joined') void line.send({ type: 'broadcast', event: 'video', payload: { on } }); }, [role]); // eslint-disable-line react-hooks/exhaustive-deps -- `sign` is a ref
  // Pressed, it first opens the teacher's own preview, where they choose how they are seen; the video starts from there.
  const [prep, setPrep] = useState(false);
  const startVideo = (want: { mic: boolean; cam: boolean }) => { setPrep(false); sayVideo(true); setOpened(false); carry.current = want; onSolo?.(); void call.join(); };
  // Coming to see someone whose camera is on: into the same video, own camera and microphone off.
  const watch = () => { setOpened(false); carry.current = null; onSolo?.(); void call.join(); };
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
    joinRef.current = open && !early ? () => { sayVideo(true); setOpened(true); void joinCall(); } : null;
    return () => { joinRef.current = null; };
  }, [joinRef, joinCall, open, early, sayVideo]);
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
  const talkRef = useRef(true);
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
  useEffect(() => { if (called && !talkRef.current) { setBoardOn(true); setWide(narrow.current); } }, [called]);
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
  // The video by itself is not the lesson: until the teacher has opened the lesson, people in it only see and talk to
  // each other, and the lesson's tools stay away. They come the moment the lesson is opened.
  const talkOnly = role === 'teacher' ? !opened : !teacherOpened;
  talkRef.current = talkOnly;
  useEffect(() => { if (talkOnly) { setBoardOn(false); setWide(false); } }, [talkOnly]);
  const extras: CallExtras = { talkOnly, board, boardOn: boardOn && !talkOnly, showBoard(shown) { setBoardOn(shown); if (shown) { setWide(narrow.current); showAll(); } },
    teach: role === 'teacher' && opened ? { ...rule, setView: view => setRule(now => ({ ...now, view })), setLock: lock => setRule(now => ({ ...now, lock })), setSize: (key, step) => setRule(now => ({ ...now, sizes: { ...now.sizes, [key]: step } })) } : undefined };
  const widen = (id?: string) => { if (!narrow.current) setBoardOn(false); setPicked(id || undefined); setWide(true); };
  const full = on && (!beside || wide);
  const dialog = useRef<HTMLDialogElement>(null);
  // The teacher's video is not something a student joins: the moment the teacher starts it, it shows on the screen of
  // every booked student who is in the classroom. The teacher's page says "my video is on" on a line of its own, and a
  // student's page that hears it brings the video up by itself, camera and microphone off.
  const [teacherOn, setTeacherOn] = useState(false), sign = useRef<RealtimeChannel | null>(null), shown = useRef(false), myKey = useRef('');
  useEffect(() => {
    const supabase = createClient();
    const mine = myKey.current = role + '-' + Math.random().toString(36).slice(2);
    const line = sign.current = supabase.channel('lesson-video-' + sessionId, { config: { presence: { key: mine } } });
    const read = () => {
      const all = Object.entries(line.presenceState());
      const teachers = all.filter(([key]) => key.startsWith('teacher-')).flatMap(([, metas]) => metas as { lesson?: unknown; brought?: unknown }[]);
      // A teacher who was only brought in by a student's video has not started theirs: it does not pull the other students in.
      // Just told "my video is off": the list of who is here may still name the teacher for a moment, and the
      // student's own leaving makes it arrive again. It is read once more when that moment has passed.
      const wait = offUntil.current - Date.now();
      if (wait > 0) { window.clearTimeout(again); again = window.setTimeout(read, wait + 50); setTeacherOn(false); }
      else if (role === 'student') setTeacherOn(teachers.some(meta => meta.brought !== true));
      else setTeacherOn(all.some(([key, metas]) => key.startsWith('student-') && metas.length > 0));
      setTeacherOpened(teachers.some(meta => meta.lesson === true));
      // Whose camera is on in the video, other than this person's: someone in the classroom can then come and see them.
      setShowing(Array.from(new Set(all.filter(([key]) => key !== mine).flatMap(([, metas]) => metas as { cam?: unknown; name?: unknown }[]).filter(meta => meta.cam === true).map(meta => typeof meta.name === 'string' ? meta.name.slice(0, 40) : ''))));
    };
    let again = 0;
    line.on('presence', { event: 'sync' }, read);
    // Said outright as well, for speed: "my video starts" the moment the teacher presses, and "my video is off" the
    // moment they end it, so the students' screens open and close together with the teacher's.
    // The same from a student, for a teacher whose video came up because that student was in it: it closes with theirs.
    line.on('broadcast', { event: 'student' }, ({ payload }) => {
      if (role !== 'teacher') return;
      if (payload?.on === true) { offUntil.current = 0; setTeacherOn(true); return; }
      const others = Object.entries(line.presenceState()).filter(([key, metas]) => key.startsWith('student-') && key !== payload?.key && metas.length > 0).length;
      if (others === 0) { offUntil.current = Date.now() + 4000; closeNow.current(); }
    });
    line.on('broadcast', { event: 'video' }, ({ payload }) => {
      if (role !== 'student') return;
      if (payload?.on === true) { offUntil.current = 0; setTeacherOn(true); } else if (payload?.on === false) { offUntil.current = Date.now() + 4000; closeNow.current(); }
    });
    line.subscribe(status => { if (status === 'SUBSCRIBED' && videoOn.current) void line.track(role === 'teacher' ? { on: true, lesson: lessonOpen.current, brought: broughtIn.current, ...shownAs.current } : { on: true, ...shownAs.current }); });
    return () => { window.clearTimeout(again); sign.current = null; void supabase.removeChannel(line); };
  }, [sessionId, role]);
  const [quiet, setQuiet] = useState(false), broughtIn = useRef(false), offUntil = useRef(0);
  const [showing, setShowing] = useState<string[]>([]), shownAs = useRef({ cam: false, name: '' });
  const videoOn = useRef(false), wasOn = useRef(false), closeNow = useRef(() => {}), lessonOpen = useRef(false);
  useEffect(() => {
    videoOn.current = joined; lessonOpen.current = opened; broughtIn.current = quiet; shownAs.current = { cam: joined && camOn, name: name.trim() };
    const line = sign.current;
    if (!line || line.state !== 'joined') return;
    // A student in the video says so too: the teacher's screen then shows them without the teacher pressing anything.
    if (role !== 'teacher') {
      if (joined) { void line.track({ on: true, ...shownAs.current }); if (!wasOn.current) void line.send({ type: 'broadcast', event: 'student', payload: { on: true, key: myKey.current } }); }
      else { void line.untrack(); if (wasOn.current) void line.send({ type: 'broadcast', event: 'student', payload: { on: false, key: myKey.current } }); }
      wasOn.current = joined; return;
    }
    if (joined) void line.track({ on: true, lesson: opened, brought: quiet, ...shownAs.current }); else { void line.untrack(); if (wasOn.current) void line.send({ type: 'broadcast', event: 'video', payload: { on: false } }); }
    wasOn.current = joined;
  }, [joined, role, opened, quiet, camOn, name]);
  // A teacher brought in by a student starts their own video the moment they turn the camera on: the others then see it.
  useEffect(() => { if (role === 'teacher' && joined && quiet && camOn) { setQuiet(false); sayVideo(true); } }, [role, joined, quiet, camOn, sayVideo]);
  const everOn = useRef(false);
  useEffect(() => { if (joined) everOn.current = true; else if (call.phase === 'off' && everOn.current) { everOn.current = false; setQuiet(false); } }, [joined, call.phase]);
  // A student's room is told whether the teacher has opened the lesson (and not only started their video).
  useEffect(() => { if (role === 'student') onTeacherLesson?.(teacherOpened); }, [role, teacherOpened, onTeacherLesson]);
  // Nobody is brought into the video by someone else: the teacher opens the lesson, which wakes the students' button, and each student presses it.
  const { phase } = call;
  // A video that came up by itself goes away by itself when the teacher ends theirs. A few seconds are allowed, so a
  // teacher whose line dropped for a moment does not close it for everyone.
  const brought = useRef(false), { leave: putAway } = call;
  useEffect(() => { if (phase === 'off') brought.current = false; }, [phase]);
  // The teacher ending the video ends it for every student at once, however they came in; the teacher's own closes with the last student only when a student had brought it up.
  // A student is told so in words: the teacher ended it, the lesson is over, and the video closes with it.
  const [over, setOver] = useState(false), wasOpened = useRef(false), wasOver = useRef(!!classOver), [seen, setSeen] = useState(false);
  useEffect(() => { if (classOver && !wasOver.current && role === 'teacher' && phase === 'on') putAway(); wasOver.current = !!classOver; }, [classOver, role, phase, putAway]);
  useEffect(() => { if (teacherOpened) { wasOpened.current = true; setOver(false); } }, [teacherOpened]);
  useEffect(() => { if (!over) return; const timer = window.setTimeout(() => setOver(false), 6000); return () => window.clearTimeout(timer); }, [over]);
  closeNow.current = () => {
    setTeacherOn(false);
    // A lesson the teacher had opened ends for every student. A video that was only someone's own (started before or
    // outside the lesson) is that person's to end: the teacher switching theirs off leaves it on.
    const lesson = wasOpened.current;
    if (role === 'student' && lesson) { wasOpened.current = false; setSeen(phase !== 'off'); setOver(true); }
    if (role === 'student' ? lesson && phase !== 'off' : brought.current && broughtIn.current) putAway();
  };
  useEffect(() => {
    if ((role === 'teacher' && !quiet) || teacherOn || phase !== 'on' || !brought.current) return;
    const timer = window.setTimeout(() => { if (brought.current) putAway(); }, 6000);
    return () => window.clearTimeout(timer);
  }, [role, teacherOn, phase, putAway, quiet]);
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => element.close();
  }, [full]);
  // The own picture carries the same name the classmates see, not a bare "Me".
  const me = name.trim() || t('Me', '나');
  const problem = callNotice(call, t);
  // A student comes in only once the teacher has opened the lesson, and then at any time: the hour is the teacher's to keep.
  const waiting = role === 'student' && !teacherOpened, tooEarly = role === 'teacher' && early;
  return <>
    {open && !on && <button type="button" className={className} onClick={() => { sayVideo(true); setOpened(true); void call.join(); }} disabled={call.phase === 'joining' || tooEarly || waiting} data-lesson-call="" data-early={tooEarly || undefined} data-waiting={waiting || undefined}
      title={waiting ? t('You can come in once your teacher opens the lesson', '선생님이 수업을 열면 들어갈 수 있어요') : tooEarly ? t('Opens 10 minutes before the lesson', '수업 10분 전에 열려요') : role === 'teacher' ? t('Open video classroom', '화상 수업 열기') : t('Enter lesson', '수업 들어가기')}>
      <Video size={17} aria-hidden /><span>{call.phase === 'joining' ? t('Joining…', '들어가는 중…') : role === 'teacher' ? t('Open video classroom', '화상 수업 열기') : t('Enter lesson', '수업 들어가기')}{waiting ? <small> · {t('when your teacher opens it', '선생님이 열면 들어가요')}</small> : tooEarly && <small> · {t('opens 10 min before', '10분 전에 열려요')}</small>}</span></button>}
    {!on && (role === 'teacher' ? early || !!stage : open) && <span className={css.before} data-lesson-before="">
      {/* For now, while the service is being checked before it opens: the same video classroom, entered ahead of time. */}
      {open && early && role === 'teacher' && <button type="button" onClick={() => { sayVideo(true); setOpened(true); void call.join(); }} disabled={call.phase === 'joining'} data-lesson-call-test="">
        <FlaskConical size={16} aria-hidden />{role === 'teacher' ? t('Open test lesson', '테스트 수업 열기') : t('Join test lesson', '테스트 수업 입장')}</button>}
      {/* At any time, lesson started or not, for the teacher and for a booked student: the own camera on, for whoever of the class is here to see. */}
      {open && <button type="button" onClick={() => setPrep(true)} disabled={call.phase === 'joining'} data-lesson-solo="" aria-haspopup="dialog"
        title={role === 'teacher' ? t('Check your camera and choose how you look, then start. Booked students who come in see you', '카메라를 확인하고 보이는 모습을 고른 뒤 시작해요. 들어온 예약 학생에게 보여요') : t('Check your camera and choose how you look, then start. Your teacher and classmates here can see you, even before the lesson starts', '카메라를 확인하고 보이는 모습을 고른 뒤 시작해요. 수업 시작 전에도 교실에 있는 선생님과 친구에게 보여줄 수 있어요')}>
        <ScanFace size={16} aria-hidden />{t('Start video', '화상 시작')}</button>}
      {/* Someone else's camera is on: one press shows them, without switching the own camera on. */}
      {open && showing.length > 0 && <button type="button" onClick={watch} disabled={call.phase === 'joining'} data-lesson-watch="" aria-pressed="true"
        title={t('Come and see them. Your own camera and microphone stay off until you switch them on', '들어가서 볼 수 있어요. 내 카메라와 마이크는 직접 켜기 전까지 꺼져 있어요')}>
        <Eye size={16} aria-hidden /><span translate="no">{showing.filter(Boolean).slice(0, 2).join(', ')}</span>{showing.filter(Boolean).length ? ' · ' : ''}{t('Watch video', '화상 보기')}{showing.length > 2 ? ' +' + (showing.length - 2) : ''}</button>}
    </span>}
    {prep && !on && <VideoSetup owner={owner} name={me} onStart={startVideo} onClose={() => setPrep(false)} />}
    {problem && <p className={css.problem} role="alert">{problem}</p>}
    {over && createPortal(<p className={css.over} role="alert" data-lesson-over=""><PhoneOff size={18} aria-hidden /><span><b>{t('The lesson has ended.', '수업이 종료되었습니다.')}</b>{seen ? t('Your teacher ended the lesson, so the video was closed.', '선생님이 수업을 끝내서 화상을 닫았어요.') : t('Your teacher ended the lesson.', '선생님이 수업을 끝냈어요.')}</span></p>, document.body)}
    {call.notice === 'full' && call.phase === 'off' && createPortal(<div className={css.fullCard}><CallFull call={call} /></div>, document.body)}
    {on && !full && stage && createPortal(<div className={css.beside} data-lesson-faces="">
      {rule.view === 'side' ? <TeacherCallDock call={call} me={me} extras={extras} onPick={widen} balanced locked={locked} />
        : <ClassCallStack call={call} me={me} extras={extras} onPick={widen} locked={locked} teaching={role === 'teacher'} sizes={rule.sizes} opened={opened} onEndLesson={onEndLesson} />}
      <div className={css.strip}><TeacherCallBar call={call} extras={extras} onWiden={() => widen()} bare={rule.view !== 'side'} /></div>
    </div>, stage)}
    {full && <dialog ref={dialog} className={css.room} aria-label={t('Video classroom', '화상 교실')} data-class-focus={focus} onCancel={event => { event.preventDefault(); if (beside && !focus) setWide(false); }}>
      <div className={css.head}><Video size={18} aria-hidden /><h2><span translate="no">{title}</span> · {t('Video classroom', '화상 교실')}</h2>
        {focus && <span className={css.focusNote} role="status">{t('Your teacher turned everyone’s screen to the teacher.', '선생님이 모두의 화면을 선생님 크게 보기로 바꿨어요.')}</span>}
        {role === 'teacher' && picked && !sharing && <button type="button" className={css.shrink} onClick={() => setPicked(undefined)} data-call-all=""><LayoutGrid size={16} aria-hidden />{t('See everyone', '모두 보기')}</button>}
        {beside && !focus && <button type="button" className={css.shrink} onClick={() => setWide(false)}><Minimize2 size={16} aria-hidden />{t('Back to the classroom', '교실로 돌아가기')}</button>}</div>
      {/* The teacher is the large face unless a screen is shared or another face was pressed. */}
      <TeacherCallStage call={call} me={me} extras={extras} featured={picked ?? sharing ?? call.parties.find(party => party.teacher)?.id} onPick={setPicked} locked={locked} focus={focus && !picked && !sharing ? focus : undefined} gallery={role === 'teacher'} />
    </dialog>}
  </>;
}
