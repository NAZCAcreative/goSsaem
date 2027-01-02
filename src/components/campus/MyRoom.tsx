'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Armchair, ArrowUp, BookOpen, Mail, Check, ChevronRight, Home, LogOut, Move, Presentation, RotateCw, Maximize2, Minimize2, Shirt, ZoomIn, ZoomOut, Sprout, Undo2, UserRound, X } from 'lucide-react';
import { SchoolBrand, useSchoolLanguage } from '@/components/school/SchoolUI';
import { useStudentMenu } from '@/components/shared/StudentMenu';
import { MY_PAGES, studentHomeFor } from '@/lib/campus/campus-menu';
import { usePlazaOpen } from '@/lib/sitePlaces';
import { UiCopy } from '@/lib/i18n/UiCopy';
import { useAuthStore } from '@/stores/auth-store';
import { genderCharacterLook, type CharacterLook } from '@/lib/campus/character-look';
import { useStudentWelcome } from '@/lib/campus/student-welcome';
import { loadCharacterKit } from '@/lib/campus/character-stage';
import { loadMyRoom, loadRoomLayout, PLANT_STAGES, plantStage, saveRoomLayout, type RoomFrame } from '@/lib/campus/my-room';
import { mountMyRoom3D, ROOM_THINGS, RUG_SIZES, RUG_USUAL, type MyRoom3D, type RoomPlace, type RoomThing } from '@/lib/campus/myroom3d';
import type { SchoolStudent } from '@/lib/school-identity';
import { formatLessonTime } from '@/lib/time';
import { useTimeZone } from '@/lib/use-time-zone';
import { lettersKey, loadLetters, loadRoomOf, roomOfKey } from '@/lib/campus/room-visit';
import { useStudentCharacter } from './AvatarSettingsCard';
import { RoomBoard, RoomDoor, RoomLetters } from './RoomDoor';
import { SheetDialog } from './CampusLessonCall';
import { useCampusLessons } from './CampusLessonPanel';
import { RoomGuide } from './RoomGuide';
import { CampusMusic } from './CampusMusic';
import { ROOM_PAGE_KEYS, RoomPageLayer, useRoomPage } from './RoomPages';
import { BlockedFriends } from './BlockedFriends';
import { PlantGrew, PlantSheet } from './RoomPlant';
import { CharacterMaker } from './CharacterMaker';
import plaza from './Plaza.module.css';
import hud from './CampusHud.module.css';
import world from './CampusWorld.module.css';
import styles from './MyRoom.module.css';

type Open = { kind: 'shelf' } | { kind: 'plant' } | { kind: 'nail' } | { kind: 'mine' } | { kind: 'avatar' } | { kind: 'letters' } | { kind: 'frame'; frame: RoomFrame };
/** What this student has already looked at in their room, so only something new asks for the eye. */
type Seen = { frames: string[]; books: number; /** The stage the plant had when its owner last saw it. */ plant?: number };

/**
 * A student's own room. Nothing here is arranged by hand: attending lessons puts books on the shelf and grows the
 * plant, and a teacher's line of praise is framed on the wall once its lesson is over. One thing at a time is new.
 */
export function MyRoom({ student, initialCharacter, classroom }: { student: SchoolStudent; initialCharacter?: CharacterLook | null; /** The lesson whose classroom the student came from, if any. */ classroom?: string }) {
  const { t } = useSchoolLanguage();
  const zone = useTimeZone(), menu = useStudentMenu(true), [page, setPage] = useRoomPage();
  const plazaIsOpen = usePlazaOpen(), studentHome = studentHomeFor(plazaIsOpen);
  // The classrooms the student can go to: one for each booked lesson that has not ended. The one they came from stays reachable even after it has.
  const booked = useCampusLessons(student.id), rooms = booked.lessons, [roomsOpen, setRoomsOpen] = useState(false);
  const goTo = rooms.length === 1 ? rooms[0].sessionId : rooms.length ? undefined : classroom;
  // Messages first: it is the page most often opened in a hurry.
  // One's own pages (record, info, avatar, coupons, settings) follow, so whichever is pressed is there already.
  const warm = useMemo(() => [...['chat', 'lessons', 'find'].flatMap(key => menu.filter(item => item.key === key).map(item => ({ href: item.href, title: item.label }))),
    ...MY_PAGES.map(item => ({ href: item.href, title: t(item.en, item.ko) }))], [menu, t]), closePage = useCallback(() => setPage(null), [setPage]);
  const logout = useAuthStore(state => state.logout), [leaving, setLeaving] = useState(false);
  async function signOut() {
    if (leaving) return;
    setLeaving(true);
    // Cached pages of the signed-in student are dropped by loading the entrance afresh.
    try { await logout(); window.location.replace('/student'); } catch { setLeaving(false); }
  }
  const { data: saved } = useStudentCharacter(student.id, initialCharacter);
  // The room and, until a character is made, the figure in it follow what the student said they are.
  const welcome = useStudentWelcome(student.id), owner = welcome.data?.gender ?? null;
  const character = saved ?? (owner ? genderCharacterLook(owner) : saved);
  const query = useQuery({ queryKey: ['my-room', student.id], queryFn: loadMyRoom, staleTime: 30_000 });
  const data = query.data;
  // Where the student put their things. Until it is known the room is not built, so nothing jumps into place.
  const queries = useQueryClient(), layoutKey = useMemo(() => ['my-room-layout', student.id], [student.id]);
  const placed = useQuery({ queryKey: layoutKey, queryFn: loadRoomLayout, staleTime: Infinity, retry: 1 });
  const layout = placed.data;
  // The plate by the door: who came by today, and the rooms to ride on to.
  // Letters from teachers wait in the letter box on the porch.
  const letters = useQuery({ queryKey: lettersKey(student.id), queryFn: loadLetters, staleTime: 30_000, retry: 1 });
  const door = useQuery({ queryKey: roomOfKey(student.id), queryFn: () => loadRoomOf(student.id), staleTime: 60_000, retry: 1 });

  const seenKey = 'gossaem-myroom-seen-' + student.id;
  const [seen, setSeen] = useState<Seen | null>(null);
  useEffect(() => {
    try { const kept = JSON.parse(window.localStorage.getItem(seenKey) ?? 'null') as Partial<Seen> | null; setSeen({ frames: kept?.frames ?? [], books: kept?.books ?? 0, ...(typeof kept?.plant === 'number' ? { plant: kept.plant } : {}) }); }
    catch { setSeen({ frames: [], books: 0 }); }
  }, [seenKey]);
  const remember = useCallback((change: (before: Seen) => Seen) => setSeen(before => {
    const next = change(before ?? { frames: [], books: 0 });
    try { window.localStorage.setItem(seenKey, JSON.stringify(next)); } catch {}
    return next;
  }), [seenKey]);

  const canvas = useRef<HTMLCanvasElement>(null), stage = useRef<HTMLDivElement>(null), room = useRef<MyRoom3D>();
  const nodes = useRef(new Map<string, { place: RoomPlace; el: HTMLElement }>());
  const anchor = useCallback((key: string, place: RoomPlace) => (el: HTMLElement | null) => {
    if (el) nodes.current.set(key, { place, el }); else nodes.current.delete(key);
  }, []);
  const things = useMemo(() => ({
    look: character ?? null,
    books: [...(data?.lessons ?? [])].reverse().map(lesson => lesson.teacherName),
    plant: plantStage(data?.attended ?? 0),
    frames: (data?.frames ?? []).map(frame => frame.body),
  }), [character, data]);
  const latest = useRef(things);
  latest.current = things;

  // The room is built once for a screen shape: a phone has three places on the wall, a wide screen five.
  const [narrow, setNarrow] = useState<boolean>();
  useEffect(() => {
    const el = stage.current!, watch = new ResizeObserver(() => { setNarrow(el.clientWidth < 720); room.current?.resize(); });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const [shown, setShown] = useState(0), [seated, setSeated] = useState<number | null>(null);
  useEffect(() => {
    if (narrow === undefined || welcome.isPending || placed.isPending) return;
    let gone = false;
    void loadCharacterKit().then(kit => {
      if (gone) return;
      const made = room.current = mountMyRoom3D(kit, canvas.current!, owner);
      // The labels follow their things in the room, but never sit under the profile, the news ribbon, a picture on the wall or one another.
      made.onFrame = spot => {
        const box = stage.current, set: { el: HTMLElement; x: number; y: number; w: number; h: number }[] = [];
        for (const { place, el } of nodes.current.values()) {
          const at = spot(place);
          // Only the labels step aside: seats, pictures, the mailbox and the student stay on their things.
          if (el.classList.contains(styles.chip)) set.push({ el, x: at.x, y: at.y, w: el.offsetWidth, h: el.offsetHeight });
          else el.style.transform = 'translate(' + at.x.toFixed(1) + 'px,' + at.y.toFixed(1) + 'px)';
        }
        // Read after the pictures have been put in their places, so a label steps away from where a picture now is.
        const edge = box?.getBoundingClientRect() ?? { left: 0, top: 0 };
        const walls = box ? Array.from(box.querySelectorAll('[data-room-door] > *, .' + styles.frame), part => part.getBoundingClientRect()).filter(part => part.width > 0 && part.height > 0) : [];
        set.sort((a, b) => a.y - b.y);
        const gap = 8;
        for (const [index, chip] of set.entries()) {
          // A label hangs above its point: it spans from y - h to y, centred on x.
          for (let turn = 0; turn < 4; turn++) {
            let pushed = false;
            for (const wall of walls) {
              const left = wall.left - edge.left - gap, right = wall.right - edge.left + gap, top = wall.top - edge.top - gap, bottom = wall.bottom - edge.top + gap;
              if (chip.x + chip.w / 2 > left && chip.x - chip.w / 2 < right && chip.y > top && chip.y - chip.h < bottom) { chip.y = bottom + chip.h; pushed = true; }
            }
            for (const above of set.slice(0, index)) {
              if (Math.abs(chip.x - above.x) < (chip.w + above.w) / 2 + gap && chip.y - chip.h < above.y + gap && chip.y > above.y - above.h - gap) { chip.y = above.y + gap + chip.h; pushed = true; }
            }
            if (!pushed) break;
          }
          chip.el.style.transform = 'translate(' + chip.x.toFixed(1) + 'px,' + chip.y.toFixed(1) + 'px)';
        }
      };
      made.onSeat = setSeated;
      made.set(latest.current); made.arrange(arranged.current ?? {});
      setShown(made.shown);
    });
    return () => { gone = true; room.current?.dispose(); room.current = undefined; setShown(0); setSeated(null); };
  }, [narrow, owner, welcome.isPending, placed.isPending]);
  useEffect(() => { room.current?.set(things); }, [things, shown]);
  const arranged = useRef(layout);
  arranged.current = layout;
  useEffect(() => { room.current?.arrange(layout ?? {}); }, [layout, shown]);

  // Arranging: a thing is dragged across the floor, or chosen and moved with the arrow keys, and turned. Nothing is kept until it is saved.
  const [arranging, setArranging] = useState(false), [picked, setPicked] = useState<RoomThing | null>(null), [keeping, setKeeping] = useState<'idle' | 'saving' | 'failed'>('idle');
  const pick = (id: RoomThing | null) => { setPicked(id); room.current?.choose(id); };
  // The rug alone can be made larger or smaller, a step at a time.
  const [rugSize, setRugSize] = useState(RUG_USUAL);
  const sizeRug = (step: number) => { const now = room.current?.rugSize(step); if (now !== undefined) { setRugSize(now); room.current?.choose('rug'); } };
  const readRug = () => setRugSize(room.current?.rugSize(0) ?? RUG_USUAL);
  function stopArranging() { room.current?.drop(); room.current?.arrange(arranged.current ?? {}); pick(null); setArranging(false); setKeeping('idle'); }
  async function keepLayout() {
    const next = room.current?.layout();
    if (!next || keeping === 'saving') return;
    setKeeping('saving');
    if (!await saveRoomLayout(next)) { setKeeping('failed'); return; }
    queries.setQueryData(layoutKey, next); arranged.current = next;
    pick(null); setArranging(false); setKeeping('idle');
  }
  useEffect(() => {
    if (!arranging || !picked) return;
    const KEYS: Record<string, [number, number]> = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
    const press = (event: KeyboardEvent) => {
      const step = KEYS[(event.key ?? '').toLowerCase()];
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if ((event.key ?? '').toLowerCase() === 'r') { room.current?.turn(picked); return; }
      if (!step) return;
      event.preventDefault(); room.current?.nudge(picked, step[0], step[1]);
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, [arranging, picked]);
  // The squares of the floor show while things are being moved.
  useEffect(() => { room.current?.grid(arranging); }, [arranging, shown]);
  // A phone shows the whole room first; a press brings it close, following the walker. Arranging always uses the whole room.
  const [whole, setWhole] = useState(true), [closer, setCloser] = useState(false);
  useEffect(() => { setCloser(room.current?.overview(whole || arranging) ?? false); }, [whole, arranging, shown, narrow]);
  const thingName: Record<RoomThing, string> = { bed: t('Bed', '침대'), lamp: t('Bedside chest', '협탁'), desk: t('Desk', '책상'), table: t('Tea table and friends’ seats', '찻상과 친구 자리'), rug: t('Rug', '러그'), cushion: t('Cushion', '방석'), plant: t('Plant', '화분') };

  const [open, setOpen] = useState<Open | null>(null);
  // Arrow keys and WASD walk the owner, as on the campus maps.
  useEffect(() => {
    if (open || arranging) return;
    const held = new Set<string>(), KEYS: Record<string, [number, number]> = { arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0], arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1] };
    const steer = () => { let x = 0, z = 0; for (const key of held) { x += KEYS[key][0]; z += KEYS[key][1]; } room.current?.steer(Math.sign(x), Math.sign(z)); };
    const press = (event: KeyboardEvent) => {
      const key = (event.key ?? '').toLowerCase();
      // C sits down or gets up; 1, 2 and 3 wave, bow and dance, as on the plaza.
      const quick = event.type === 'keydown' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && !(event.target as Element).closest?.('input, textarea, select, [contenteditable], dialog');
      const gesture = ({ Digit1: 'wave', Digit2: 'bow', Digit3: 'dance', Numpad1: 'wave', Numpad2: 'bow', Numpad3: 'dance' } as const)[event.code as 'Digit1'];
      if (quick && event.code === 'KeyC') { room.current?.sitDown(); return; }
      if (quick && gesture) { room.current?.act(gesture); return; }
      if (!KEYS[key] || event.ctrlKey || event.metaKey || event.altKey || (event.target as Element).closest?.('input, textarea, select, [contenteditable]')) return;
      if (event.type === 'keydown') { held.add(key); if (key.startsWith('arrow')) event.preventDefault(); } else held.delete(key);
      steer();
    };
    const drop = () => { held.clear(); steer(); };
    window.addEventListener('keydown', press); window.addEventListener('keyup', press); window.addEventListener('blur', drop);
    return () => { drop(); window.removeEventListener('keydown', press); window.removeEventListener('keyup', press); window.removeEventListener('blur', drop); };
  }, [open, arranging]);
  const frames = (data?.frames ?? []).slice(0, shown), attended = data?.attended ?? 0;
  // Only the newest thing not yet looked at glows: a frame first, otherwise the shelf.
  const newFrame = seen && frames.find(frame => !seen.frames.includes(frame.sessionId))?.sessionId;
  const newBook = Boolean(seen && !newFrame && attended > seen.books);
  function look(next: Open) {
    setOpen(next);
    if (next.kind === 'frame') remember(before => before.frames.includes(next.frame.sessionId) ? before : { ...before, frames: [...before.frames, next.frame.sessionId].slice(-60) });
    if (next.kind === 'shelf') remember(before => ({ ...before, books: attended }));
  }
  const stageNow = plantStage(attended);
  // A plant that grew since it was last seen is shown growing, once: how it was beside how it is. A plant seen for the
  // first time is only noted, so nobody is told theirs grew when it did not.
  const [grew, setGrew] = useState<{ from: number; to: number } | null>(null), plantSeen = seen?.plant, plantKnown = !!seen && !!data;
  useEffect(() => {
    if (!plantKnown) return;
    if (plantSeen !== undefined && stageNow > plantSeen) setGrew({ from: plantSeen, to: stageNow });
    if (plantSeen !== stageNow) remember(before => ({ ...before, plant: stageNow }));
  }, [plantKnown, plantSeen, stageNow, remember]);
  const title = t('My Dorm', '기숙사'), when = (at: string) => formatLessonTime(at, zone);

  return <UiCopy><main className={'school-v2 ' + plaza.app} data-campus-plaza="" data-campus-myroom="">
    <section className={plaza.mapCard} aria-label={title}>
      <div ref={stage} className={styles.stage} data-my-room="" data-ready={shown > 0 || undefined}>
        <canvas ref={canvas} role="img" data-arranging={arranging || undefined} onDoubleClick={() => { if (!arranging) room.current?.standUp(); }}
          onPointerDown={event => {
            if (!arranging) { room.current?.walkTo(event.nativeEvent.offsetX, event.nativeEvent.offsetY); return; }
            const id = room.current?.grab(event.nativeEvent.offsetX, event.nativeEvent.offsetY) ?? null;
            setPicked(id); if (id) event.currentTarget.setPointerCapture(event.pointerId); else room.current?.choose(null);
          }}
          onPointerMove={event => {
            if (arranging) { event.currentTarget.style.cursor = ''; if (event.buttons) room.current?.drag(event.nativeEvent.offsetX, event.nativeEvent.offsetY); return; }
            // A cushion that can be sat on shows a hand.
            const on = room.current?.cushionAt(event.nativeEvent.offsetX, event.nativeEvent.offsetY) ?? null;
            event.currentTarget.style.cursor = on !== null && on !== seated ? 'pointer' : '';
          }}
          onPointerUp={() => room.current?.drop()} onPointerCancel={() => room.current?.drop()}
          aria-label={t('Your room: a shelf of books, a plant and frames on the wall. Press the floor or use the arrow keys to walk.', '기숙사: 침대와 책상, 책장과 화분, 벽에 걸린 액자가 있어요. 바닥을 누르거나 방향키로 걸어 다녀요.')} />
        <div className={styles.layer}>
          {shown > 0 && arranging && ROOM_THINGS.map(id => <button key={id} type="button" ref={anchor('t' + id, { kind: 'thing', id })} className={styles.chip} data-room-thing={id} aria-pressed={picked === id}
            onClick={() => pick(picked === id ? null : id)}>{thingName[id]}</button>)}
          {shown > 0 && !arranging && Array.from({ length: room.current?.cushions ?? 0 }, (_, index) => seated === index ? null
            : <button key={index} type="button" ref={anchor('s' + index, { kind: 'seat', index })} className={styles.seat} data-room-seat={index} onClick={() => room.current?.sit(index)}
              aria-label={index < (room.current?.seats ?? 4) ? t('Sit on friends’ cushion ' + (index + 1), '친구 방석 ' + (index + 1) + '에 앉기') : t('Sit on my cushion', '내 방석에 앉기')} />)}
          {shown > 0 && !arranging && seated !== null && <button type="button" ref={anchor('rise', { kind: 'me' })} className={styles.chip + ' ' + styles.rise} data-room-rise="" onClick={() => room.current?.rise()}>
            <ArrowUp size={15} aria-hidden />{t('Get up', '일어나기')}</button>}
          
          {shown > 0 && data && !arranging && <>
            <button type="button" ref={anchor('shelf', { kind: 'shelf' })} className={styles.chip} data-new={newBook || undefined} data-room-shelf="" onClick={() => look({ kind: 'shelf' })} aria-haspopup="dialog">
              <BookOpen size={15} aria-hidden />{t(attended + (attended === 1 ? ' book' : ' books'), '책 ' + attended + '권')}</button>
            <button type="button" ref={anchor('plant', { kind: 'plant' })} className={styles.chip} data-new={grew ? '' : undefined} data-room-plant={stageNow} onClick={() => look({ kind: 'plant' })} aria-haspopup="dialog">
              <Sprout size={15} aria-hidden />{t('Plant', '화분')} {stageNow}/{PLANT_STAGES}</button>
            {frames.map((frame, index) => <button key={frame.sessionId} type="button" ref={anchor('f' + index, { kind: 'frame', index })} className={styles.frame} data-new={frame.sessionId === newFrame || undefined}
              data-room-frame={index} onClick={() => look({ kind: 'frame', frame })} aria-haspopup="dialog" aria-label={t('Frame from ' + frame.teacherName + ': ' + frame.body, frame.teacherName + ' 쌤의 액자: ' + frame.body)} />)}
            <button type="button" ref={anchor('nail', { kind: 'nail' })} className={styles.frame} data-room-nail="" onClick={() => look({ kind: 'nail' })} aria-haspopup="dialog"
              aria-label={t('The place for the next frame', '다음 액자가 걸릴 자리')} />
            <button type="button" ref={anchor('me', { kind: 'me' })} className={styles.me} data-room-me="" onClick={() => room.current?.wave()} aria-label={t('Wave', '인사하기')} />
            {/* The letter box itself is what is pressed; a small flag over it says how many letters wait unopened. */}
            <button type="button" ref={anchor('mail', { kind: 'mailbox' })} className={styles.mailHit} data-room-mail="" data-new={(letters.data?.unread ?? 0) > 0 || undefined} onClick={() => setOpen({ kind: 'letters' })} aria-haspopup="dialog"
              aria-label={t('Letter box', '편지함') + ((letters.data?.unread ?? 0) > 0 ? ' · ' + t(letters.data!.unread + ' new', '새 편지 ' + letters.data!.unread + '통') : '')}>
              <span><Mail size={14} aria-hidden />{t('Letters', '편지함')}{(letters.data?.unread ?? 0) > 0 && <b>{letters.data!.unread}</b>}</span></button>
          </>}
        </div>
        {door.data && !arranging && <RoomDoor visit={door.data} look={character ?? null} />}
        {!arranging && <RoomBoard roomId={student.id} mine ownerName={student.name} />}
      </div>
      {arranging ? <div className={styles.arrange} role="group" aria-label={t('Arrange the room', '방 배치 바꾸기')} data-room-arrange="">
        <p role={keeping === 'failed' ? 'alert' : 'status'} data-failed={keeping === 'failed' || undefined}>{keeping === 'failed' ? t('That could not be saved. Please try again.', '저장하지 못했어요. 다시 시도해 주세요.')
          : picked ? t('Chosen: ' + thingName[picked] + '. Drag it or use the arrow keys; R turns it.', '고른 물건: ' + thingName[picked] + ' · 끌거나 방향키로 옮기고, R 키로 돌려요.') : t('Drag a thing to where you want it. It sets down on the squares.', '옮길 물건을 끌어서 놓아요. 칸에 딱 맞게 놓여요.')}</p>
        {picked === 'rug' && <>
          <button type="button" className={hud.ghost} disabled={rugSize <= 0} onClick={() => sizeRug(-1)} data-room-rug-smaller=""><ZoomOut size={16} aria-hidden />{t('Smaller', '작게')}</button>
          <button type="button" className={hud.ghost} disabled={rugSize >= RUG_SIZES.length - 1} onClick={() => sizeRug(1)} data-room-rug-larger=""><ZoomIn size={16} aria-hidden />{t('Larger', '크게')}</button>
        </>}
        <button type="button" className={hud.ghost} disabled={!picked} onClick={() => picked && room.current?.turn(picked)} data-room-turn=""><RotateCw size={16} aria-hidden />{t('Turn', '돌리기')}</button>
        <button type="button" className={hud.ghost} onClick={() => { room.current?.arrange({}); pick(null); readRug(); }} data-room-reset=""><Undo2 size={16} aria-hidden />{t('As it was', '처음 배치로')}</button>
        <button type="button" className={hud.ghost} onClick={stopArranging} data-room-cancel=""><X size={16} aria-hidden />{t('Cancel', '취소')}</button>
        <button type="button" className={hud.primary} disabled={keeping === 'saving'} onClick={() => void keepLayout()} data-room-keep=""><Check size={16} aria-hidden />{keeping === 'saving' ? t('Saving…', '저장 중…') : t('Save', '저장')}</button>
      </div> : null}
      {query.isError && <div className={plaza.arrivalLive} role="alert"><span className={plaza.hint + ' ' + styles.retry}>{t('Your room could not be loaded.', '방을 불러오지 못했어요.')}
        <button type="button" className={hud.ghost} onClick={() => void query.refetch()}>{t('Try again', '다시 시도')}</button></span></div>}
    </section>
    <header className={plaza.top}>
      <div className={plaza.brandGroup}>{/* With the plaza put away the room is itself the student's home, so the logo leads out to the school gate instead of back here. */}
        <SchoolBrand href={plazaIsOpen ? studentHome : '/student?from=plaza'} />
        {/* The menu beside the logo already says "My room": the page's own name is kept for screen readers only. */}
        <h1 className={styles.heard}>{title}</h1></div>
      <nav className={plaza.menuBar + ' ' + styles.menu} aria-label={t('Student menu', '학생 메뉴')}>{menu.filter(item => item.key !== 'me').map(item => <Link key={item.key} href={item.href} prefetch={false} aria-current={item.active ? 'page' : undefined}
        onClick={(ROOM_PAGE_KEYS as readonly string[]).includes(item.key) ? event => { if (event.metaKey || event.ctrlKey || event.shiftKey) return; event.preventDefault(); setPage({ href: item.href, title: item.label }); } : undefined}>{item.label}</Link>)}</nav>
      <span className={styles.gap} />
      <CampusMusic map="dorm" className={plaza.iconButton} />
      {!arranging && <RoomGuide mine closer={closer} classroom={rooms.length > 0 || Boolean(classroom)} className={styles.tool} caption={t('Guide', '안내')} />}
      {closer && !arranging && <button type="button" className={world.back + ' ' + styles.tool} onClick={() => setWhole(now => !now)} aria-pressed={whole} data-room-whole="" data-cap={whole ? t('Near', '가까이') : t('All', '전체')} aria-label={whole ? t('Closer view', '가까이 보기') : t('Whole room', '방 전체 보기')}>{whole ? <Maximize2 size={17} aria-hidden /> : <Minimize2 size={17} aria-hidden />}<span>{whole ? t('Closer', '가까이') : t('Whole room', '전체 보기')}</span></button>}
      {/* Each lesson has a classroom of its own: with several, the student chooses which one to go to. */}
      {rooms.length > 1 && !arranging ? <button type="button" className={world.back + ' ' + styles.tool} data-room-classroom="list" data-cap={t('Class', '교실로')} aria-haspopup="dialog" onClick={() => setRoomsOpen(true)} aria-label={t('Choose a classroom', '교실 고르기')}><Presentation size={17} aria-hidden /><span>{t('Classrooms', '교실 고르기')}</span></button>
        : goTo && !arranging && <Link href={'/student/campus/class/' + goTo} prefetch={false} className={world.back + ' ' + styles.tool} data-room-classroom="" data-cap={t('Class', '교실로')} aria-label={t('Go to the classroom', '교실로 가기')}><Presentation size={17} aria-hidden /><span>{t('To the classroom', '교실로 가기')}</span></Link>}
      {!arranging && <button type="button" className={world.back + ' ' + styles.tool} onClick={() => { readRug(); setArranging(true); }} disabled={!shown} data-room-arrange-open="" data-cap={t('Move', '배치')} aria-label={t('Arrange', '배치 바꾸기')}><Move size={17} aria-hidden /><span>{t('Arrange', '배치 바꾸기')}</span></button>}
      <button type="button" className={world.back + ' ' + styles.tool} onClick={() => setOpen({ kind: 'avatar' })} data-room-avatar="" data-cap={t('Dress', '꾸미기')} aria-haspopup="dialog" aria-label={t('Dress up', '아바타 꾸미기')}><Shirt size={17} aria-hidden /><span>{t('Dress up', '아바타 꾸미기')}</span></button>
      <button type="button" className={world.back + ' ' + styles.tool} onClick={() => setOpen({ kind: 'mine' })} data-room-mine="" data-cap={t('Me', '내 정보')} aria-haspopup="dialog" aria-label={t('My things', '내 정보·기록')}><UserRound size={17} aria-hidden /><span>{t('My things', '내 정보·기록')}</span></button>
    </header>

    {open?.kind === 'frame' && <SheetDialog centered title={t('A line from your teacher', '쌤이 남긴 한 줄')} onClose={() => setOpen(null)}>
      <figure className={styles.paper}>
        <blockquote lang="ko" translate="no" dir="auto">{open.frame.body}</blockquote>
        <figcaption><b translate="no">{t(open.frame.teacherName, open.frame.teacherName + ' 쌤')}</b>
          <span><span translate="no">{open.frame.title}</span> · {when(open.frame.at)}</span></figcaption>
      </figure>
    </SheetDialog>}
    {roomsOpen && <SheetDialog title={t('Which classroom?', '어느 교실로 갈까요?')} onClose={() => setRoomsOpen(false)}>
      {/* Each lesson as a ticket: its day on a stub, how soon it is in words, and the door to walk through. */}
      <ul className={styles.tickets} data-room-classrooms="">{rooms.map((lesson, index) => {
        const at = new Date(lesson.scheduledAt), locale = t('en-US', 'ko-KR'), part = (options: Intl.DateTimeFormatOptions) => at.toLocaleDateString(locale, { timeZone: zone, ...options });
        const dayKey = (date: Date) => date.toLocaleDateString('en-CA', { timeZone: zone }), days = Math.round((Date.parse(dayKey(at)) - Date.parse(dayKey(new Date()))) / 86_400_000);
        const live = lesson.phase === 'live', here = lesson.sessionId === classroom;
        const soon = live ? t('In class now', '지금 수업 중') : days <= 0 ? t('Today', '오늘') : days === 1 ? t('Tomorrow', '내일') : t('In ' + days + ' days', days + '일 뒤');
        return <li key={lesson.sessionId} className={styles.ticket} data-live={live || undefined} data-near={(!live && days <= 1) || undefined} data-here={here || undefined} style={{ animationDelay: index * 60 + 'ms' }}>
          <div className={styles.stub} aria-hidden><span>{part({ month: 'short' })}</span><b>{part({ day: 'numeric' }).replace(/[^0-9]/g, '')}</b><span>{part({ weekday: 'short' })}</span></div>
          <div className={styles.ticketBody}>
            <p className={styles.ticketTags}><span className={styles.soon}>{live && <i aria-hidden />}{soon}</span>{index === 0 && !live && <span className={styles.next}>{t('Next lesson', '다음 수업')}</span>}{here && <span className={styles.next}>{t('You came from here', '방금 있던 교실')}</span>}</p>
            <h4 translate="no">{lesson.title}</h4>
            <p className={styles.ticketMeta}><span translate="no">{t(lesson.teacherName, lesson.teacherName + ' 쌤')}</span><span>{when(lesson.scheduledAt)}</span></p>
          </div>
          <Link href={'/student/campus/class/' + lesson.sessionId} prefetch={false} className={styles.door} data-room-classroom-go={lesson.sessionId} onClick={() => setRoomsOpen(false)} aria-label={t('Go to the classroom of ' + lesson.title, lesson.title + ' 교실 가기')}>
            <Presentation size={20} aria-hidden /><span>{live ? t('Enter', '입장') : t('Go', '교실 가기')}</span></Link>
        </li>; })}</ul>
    </SheetDialog>}
    {open?.kind === 'shelf' && <SheetDialog title={t('Lessons on your shelf', '책장에 꽂힌 수업')} onClose={() => setOpen(null)}>
      {data?.lessons.length ? <div className={hud.list + ' ' + styles.list}>{data.lessons.map(lesson => <article key={lesson.sessionId} className={hud.card}>
        <h4 translate="no">{lesson.title}</h4><p><span translate="no">{lesson.teacherName}</span> · {when(lesson.at)}</p></article>)}
        {attended > data.lessons.length && <p className={styles.note}>{t('Older lessons are kept in your learning record.', '더 오래된 수업은 학습 기록에 남아 있어요.')}</p>}</div>
        : <div className={styles.empty}><p>{t('Every lesson you attend puts one book here.', '수업을 한 번 들을 때마다 책이 한 권씩 꽂혀요.')}</p>
          <Link href="/student/search" prefetch={false} className={hud.primary}>{t('Find a class', '수업 찾기')}</Link></div>}
    </SheetDialog>}
    <RoomPageLayer page={page} onClose={closePage} warm={warm} />
    {grew && !open && <PlantGrew from={grew.from} to={grew.to} onClose={() => setGrew(null)} onLook={() => { setGrew(null); look({ kind: 'plant' }); }} />}
    {open?.kind === 'plant' && <PlantSheet attended={attended} mine onClose={() => setOpen(null)} />}
    {open?.kind === 'nail' && <SheetDialog centered title={t('A place for the next frame', '다음 액자가 걸릴 자리')} onClose={() => setOpen(null)}>
      <div className={styles.empty}><p>{t('When a lesson ends, your teacher’s line for you is framed here.', '수업이 끝나면 쌤이 남긴 한 줄이 여기에 액자로 걸려요.')}</p>
        <Link href="/student/bookings" prefetch={false} className={hud.primary}>{t('My lessons', '내 수업 보기')}</Link></div>
    </SheetDialog>}
    {open?.kind === 'mine' && <SheetDialog title={t('My things', '내 정보·기록')} onClose={() => setOpen(null)}>
      <nav className={styles.mine} aria-label={t('My things', '내 정보·기록')}>{MY_PAGES.map(page => <Link key={page.href} href={page.href} prefetch={false}
        // The page opens over the room, with a button to close it, so the way back is always there.
        onClick={event => { if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; event.preventDefault(); setOpen(null); setPage({ href: page.href, title: t(page.en, page.ko) }); }}>{t(page.en, page.ko)}<ChevronRight size={16} aria-hidden /></Link>)}</nav>
      <BlockedFriends />
      {/* Signing out sits at the foot of one's own things, apart from the pages above it. */}
      <button type="button" className={styles.signOut} onClick={() => void signOut()} disabled={leaving} data-room-sign-out=""><LogOut size={18} aria-hidden />{leaving ? t('Signing out…', '로그아웃하는 중…') : t('Sign out', '로그아웃')}</button>
    </SheetDialog>}
    {open?.kind === 'letters' && <RoomLetters studentId={student.id} onClose={() => setOpen(null)} />}
    {open?.kind === 'avatar' && <SheetDialog title={t('Dress up your avatar', '아바타 꾸미기')} onClose={() => setOpen(null)}>
      <div className={plaza.wardrobe}><CharacterMaker student={student} onClose={() => setOpen(null)} /></div>
    </SheetDialog>}
    <div className={world.arriving} aria-hidden="true" />
  </main></UiCopy>;
}
