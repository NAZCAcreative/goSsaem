'use client';
import { createPortal } from 'react-dom';

import Image from 'next/image';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Armchair, BookHeart, Paintbrush, PencilLine, Plus, Presentation } from 'lucide-react';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import { ProfileFlag } from '@/components/shared/ProfileFlag';
import type { CharacterLook } from '@/lib/campus/character-look';
import { loadCharacterKit } from '@/lib/campus/character-stage';
import { atTheBoard, mountClassroom3D, pointSpot, seatAt, seatPoint, spotPoint, TEACHER_POINT, type Classroom3D, type FloorSpot, type Place, type RoomPerson } from '@/lib/campus/classroom3d';
import { CLASSROOM_STYLES, CLASSROOM_STYLE_INFO, type ClassroomStyle } from '@/lib/campus/classroom-styles';
import type { PlazaPose } from '@/lib/campus/plaza-avatar';
import type { PlazaPeer } from './PlazaStage';
import styles from './ClassRoom3D.module.css';

const ME = 'me';
/** The look of a sign hung in the 3D room, for what the classroom puts there. */
export const classSignClass = styles.sign;
/** Where someone who has not sat down stands, in the walking view of the same room. */
const BY_THE_DOOR = { x: 765, y: 820 };

type Props = {
  /** Keeps the chosen desk for this lesson while the tab stays open. */
  roomKey: string; seats: number;
  name: string; displayFlag: string; character?: CharacterLook | null; speech: string; speechId?: string;
  peers: PlazaPeer[]; onPose: (pose: PlazaPose) => void;
  /** What the teacher wrote; the board is pressed to read it in full. */
  /** Where the stand-up and sit-down buttons are put (the room's top row), and how they look there. */
  actsSlot?: HTMLElement | null; actClass?: string;
  /** Someone else's name is pressed: their card, or a message to them. */
  onPerson?: (id: string) => void;
  board?: string; onBoard?: () => void; /** The teacher's board button writes instead of reads. */ writeBoard?: boolean;
  /** How the room is furnished, and what choosing another does: only the teacher is given that. */
  roomStyle?: ClassroomStyle; onRoomStyle?: (next: ClassroomStyle) => void;
  /** Colours of the class's notes, newest first, and what pressing the note board or its plus does. */
  noteColors: string[]; onNotes: () => void; onCompose?: () => void;
  label: string; children?: ReactNode;
  /** This person's id among the others in the room: when two claim one desk, the lower id keeps it. */ selfId?: string;
  /** The lesson's teacher: stands by the board, facing the class, and takes no desk. */ teacher?: boolean;
  /** The class is running: a student is given a desk and stays at it until the class ends. */ locked?: boolean;
};

/**
 * The classroom in 3D, seen from the back row. Pressing the floor walks there, pressing a free desk sits at it,
 * and everyone else in the lesson sees it. While the class runs, students stay at their desks.
 */
export function ClassRoom3D({ roomKey, seats, name, displayFlag, character, speech, speechId, peers, onPose, onPerson, actsSlot, actClass, board, onBoard, writeBoard, roomStyle = 'seodang', onRoomStyle, noteColors, onNotes, onCompose, label, children, selfId, teacher, locked }: Props) {
  const { t } = useSchoolLanguage();
  const canvas = useRef<HTMLCanvasElement>(null), stage = useRef<HTMLDivElement>(null), room = useRef<Classroom3D>();
  const nodes = useRef(new Map<string, { place: Place; el: HTMLElement }>());
  const anchor = useCallback((key: string, place: Place) => (el: HTMLElement | null) => {
    if (el) nodes.current.set(key, { place, el }); else nodes.current.delete(key);
  }, []);
  const saved = 'gossaem-class-seat-' + roomKey;
  const [seat, setSeat] = useState<number | null>(null);
  useEffect(() => {
    const before = Number(window.sessionStorage.getItem(saved) ?? NaN);
    if (Number.isInteger(before) && before >= 0 && before < seats) setSeat(before);
  }, [saved, seats]);

  // Who sits where. A desk two people claim goes to the one with the lower id, on every screen alike; the other stands.
  const seated = useMemo(() => {
    const taken = new Map<number, string>();
    for (const peer of [...peers].sort((a, b) => a.id < b.id ? -1 : 1)) {
      const at = peer.motion === 'sit' ? seatAt(peer, seats) : null;
      if (at !== null && !taken.has(at)) taken.set(at, peer.id);
    }
    return taken;
  }, [peers, seats]);
  const rival = seat === null ? undefined : seated.get(seat);
  const mySeat = teacher || seat === null || (rival !== undefined && !(selfId && selfId < rival)) ? null : seat;
  // Where this person has walked to. Without one a student waits at the back and the teacher stands at the board.
  const [spot, setSpot] = useState<FloorSpot | null>(null);
  const mySpot = mySeat === null && !(locked && !teacher) ? spot : null;
  const people = useMemo<RoomPerson[]>(() => [{ id: ME, look: character ?? null, seat: mySeat, front: teacher && !mySpot, spot: mySpot },
    ...peers.map(peer => {
      const at = peer.motion === 'sit' ? seatAt(peer, seats) : null;
      return { id: peer.id, look: peer.character ?? null, seat: at !== null && at !== mySeat && seated.get(at) === peer.id ? at : null, motion: peer.motion,
        front: peer.motion !== 'sit' && atTheBoard(peer),
        spot: peer.motion === 'sit' || atTheBoard(peer) || (peer.x === BY_THE_DOOR.x && peer.y === BY_THE_DOOR.y) ? null : pointSpot(peer) };
    })], [character, mySeat, mySpot, peers, seats, seated, teacher]);

  // Tell the others. Seen from the walking view, a seat is a place on that floor.
  const tell = useRef(onPose);
  tell.current = onPose;
  useEffect(() => {
    tell.current(mySeat !== null ? { ...seatPoint(mySeat), facing: 'back', motion: 'sit' }
      : mySpot ? { ...spotPoint(mySpot), facing: 'back', motion: 'idle' }
      : teacher ? { ...TEACHER_POINT, facing: 'front', motion: 'idle' } : { ...BY_THE_DOOR, facing: 'back', motion: 'idle' });
  }, [mySeat, mySpot, teacher]);
  function sit(next: number | null) {
    setSeat(next); if (next !== null) setSpot(null);
    if (next === null) window.sessionStorage.removeItem(saved); else window.sessionStorage.setItem(saved, String(next));
  }

  // The room is built once for a screen shape: a phone seats two across, a wide screen four.
  const [narrow, setNarrow] = useState<boolean>();
  useEffect(() => {
    const el = stage.current!, watch = new ResizeObserver(() => { setNarrow(el.clientWidth < 720); room.current?.resize(); });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const latest = useRef({ people, board, noteColors });
  latest.current = { people, board, noteColors };
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (narrow === undefined) return;
    let gone = false;
    void loadCharacterKit().then(kit => {
      if (gone) return;
      const made = room.current = mountClassroom3D(kit, canvas.current!, seats, roomStyle);
      made.onFrame = spot => {
        for (const { place, el } of nodes.current.values()) { const at = spot(place); el.style.transform = 'translate(' + at.x.toFixed(1) + 'px,' + at.y.toFixed(1) + 'px)'; }
      };
      made.setPeople(latest.current.people); made.setBoard(latest.current.board ?? ''); made.setNotes(latest.current.noteColors);
      setReady(true);
    });
    return () => { gone = true; room.current?.dispose(); room.current = undefined; setReady(false); };
  }, [narrow, seats, roomStyle]);
  const [decorating, setDecorating] = useState(false);
  useEffect(() => { room.current?.setPeople(people); }, [people, ready]);
  useEffect(() => { room.current?.setBoard(board ?? ''); }, [board, ready]);
  const noteKey = noteColors.join(',');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `noteKey` stands for the colours.
  useEffect(() => { room.current?.setNotes(noteColors); }, [noteKey, ready]);

  const freeSeats = Array.from({ length: seats }, (_, index) => index).filter(index => index !== mySeat && !seated.has(index));
  // While the class runs, a student without a desk is given a free one. A random one, so two arriving together rarely pick the same.
  const freeKey = freeSeats.join(',');
  useEffect(() => {
    if (!locked || teacher || mySeat !== null || !freeKey) return;
    const open = freeKey.split(',').map(Number);
    // A moment first, so the others already seated are known.
    const wait = window.setTimeout(() => sit(open[Math.floor(Math.random() * open.length)]), 900);
    return () => window.clearTimeout(wait);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `sit` only stores the choice.
  }, [locked, teacher, mySeat, freeKey]);
  // Walking: a press on the floor, or the arrow keys. Someone seated stands up first; while the class runs a student stays seated.
  const free = teacher || !locked;
  function walk(to: FloorSpot) {
    if (!free) return;
    // One press on the floor never gets a seated figure up: a stray click would take the teacher from their place in
    // the middle of a lesson. Standing up is asked for: C, a double press, or the button.
    if (mySeat !== null || (teacher && !mySpot)) return;
    setSpot(to);
  }
  // C or a double press gets a seated figure up where it is: a student from their desk (not while the class runs), the
  // teacher from the cushion at the board. C seats the teacher again.
  const standUp = useRef<(again?: boolean) => void>(() => {});
  standUp.current = (again?: boolean) => {
    if (!free) return;
    const here = room.current?.where(ME) ?? null;
    if (mySeat !== null) { sit(null); if (here) setSpot(here); }
    else if (teacher && !mySpot) { if (here) setSpot(here); }
    else if (teacher && again) setSpot(null);
  };
  // Held keys steer: the figure walks for as long as a key is down, in the direction of the keys together.
  const canSteer = useRef(false);
  canSteer.current = free && mySeat === null;
  useEffect(() => {
    const keys: Record<string, [number, number]> = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1], a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1] };
    const held = new Set<string>();
    const steer = () => { let x = 0, z = 0; for (const key of held) { x += keys[key][0]; z += keys[key][1]; } room.current?.steer(ME, x, z); };
    // Where the figure stands now becomes its spot, so the others see it and it stays there when the keys are let go.
    const settle = () => { const at = room.current?.where(ME); if (at) setSpot(at); };
    const down = (event: KeyboardEvent) => {
      const key = (event.key ?? '').toLowerCase(), target = event.target as HTMLElement | null;
      if (event.code === 'KeyC' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && !target?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"], dialog')) { standUp.current(true); return; }
      if (!keys[key] || event.ctrlKey || event.metaKey || event.altKey || target?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return;
      event.preventDefault();
      if (!canSteer.current || held.has(key)) return;
      if (!held.size) settle();
      held.add(key); steer();
    };
    const up = (event: KeyboardEvent) => { if (held.delete((event.key ?? '').toLowerCase())) { steer(); settle(); } };
    const drop = () => { if (held.size) { held.clear(); steer(); settle(); } };
    const tell = window.setInterval(() => { if (held.size) settle(); }, 400);
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', drop);
    return () => { window.clearInterval(tell); window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', drop); room.current?.steer(ME, 0, 0); };
  }, []);
  return <div ref={stage} className={styles.stage} data-walk={free || undefined} data-room-style={roomStyle} data-class-3d="" data-ready={ready || undefined} data-seated={mySeat !== null || undefined}>
    <canvas ref={canvas} role="img" aria-label={label} onDoubleClick={() => standUp.current()} onPointerDown={event => { const to = room.current?.floor(event.clientX, event.clientY); if (to) walk(to); }} />
    <div className={styles.layer}>
      {ready && <>
        {onBoard && <button type="button" ref={anchor('board', { kind: 'board' })} className={styles.boardButton} data-class-chalkboard="" data-write={writeBoard || undefined} onClick={onBoard} aria-haspopup="dialog"
          aria-label={t('Teacher’s chalkboard', '선생님 칠판') + (board ? ' · ' + board : '')}>
          {writeBoard ? <PencilLine size={15} aria-hidden /> : <Presentation size={15} aria-hidden />}{writeBoard ? t('Write', '칠판 쓰기') : t('Read', '읽기')}<span hidden data-chalkboard-text="">{board}</span></button>}
        <span ref={anchor('notes', { kind: 'notes' })} className={styles.notes}>
          <button type="button" onClick={onNotes} data-class-notes=""><BookHeart size={15} aria-hidden />{t('Class notes', '교실 메모')}{noteColors.length > 0 && <b>{noteColors.length}</b>}</button>
          {onCompose && <button type="button" onClick={onCompose} data-wall-compose="" aria-label={t('Add a note', '교실 메모 붙이기')} title={t('Add a note', '교실 메모 붙이기')}><Plus size={17} aria-hidden /></button>}
        </span>
        {!teacher && !locked && freeSeats.map(index => <button key={index} type="button" ref={anchor('s' + index, { kind: 'seat', seat: index })} className={styles.seat} data-class-seat={index}
          onClick={() => sit(index)} aria-label={t('Sit at desk ' + (index + 1), (index + 1) + '번 책상에 앉기')}>
          <Armchair size={15} aria-hidden /><span>{mySeat === null ? t('Sit', '앉기') : t('Move', '옮기기')}</span></button>)}
        {people.map(person => {
          const peer = peers.find(other => other.id === person.id), mine = person.id === ME, said = mine ? speech : peer?.speech;
          return <span key={person.id} ref={anchor('p' + person.id, { kind: 'person', id: person.id })} className={styles.person} data-me={mine || undefined} data-class-person={mine ? 'me' : person.id}
            data-sitting={person.seat !== null || undefined}>
            {said && <span key={(mine ? speechId : peer?.speechId) ?? said} className={styles.bubble} translate="no" dir="auto">{said}</span>}
            {!mine && onPerson ? <button type="button" className={styles.tag} data-class-person-name="" onClick={() => onPerson(person.id)}><ProfileFlag flag={peer?.displayFlag} symbolOnly /><span translate="no">{peer?.name}</span></button>
              : <span className={styles.tag}><ProfileFlag flag={mine ? displayFlag : peer?.displayFlag} symbolOnly /><span translate="no">{mine ? name : peer?.name}</span></span>}
          </span>;
        })}
      </>}
    </div>
    {/* Sitting down sits in the room's top row (standing up is the C key or a double press on the room), beside the way out: nothing in the room covers them there. */}
    {actsSlot && createPortal(<>
      {teacher && mySpot && <button type="button" className={actClass} onClick={() => setSpot(null)} data-class-to-board="" title={t('Sit down', '자리에 앉기')}><Armchair size={17} aria-hidden /><span>{t('Sit down', '자리에 앉기')}</span></button>}
    </>, actsSlot)}
    {children && <div className={styles.signs}>{children}</div>}
    <div className={styles.tools}>
      {onRoomStyle && <>
        <button type="button" className={styles.decor} onClick={() => setDecorating(open => !open)} aria-expanded={decorating} data-class-decor=""><Paintbrush size={17} aria-hidden />{t('Change room style', '교실 스타일 변경')}</button>
        {decorating && <div className={styles.styles} role="group" aria-label={t('Classroom style', '교실 스타일')}>
          {CLASSROOM_STYLES.map(key => { const info = CLASSROOM_STYLE_INFO[key]; return <button key={key} type="button" aria-pressed={roomStyle === key} data-room-style-choice={key}
            onClick={() => { if (key !== roomStyle) onRoomStyle(key); setDecorating(false); }}>
            <Image className={styles.thumb} src={'/img/classrooms/' + key + '.jpg'} alt="" width={96} height={72} />
            <b>{t(info.en, info.ko)}</b><small>{t(info.aboutEn, info.aboutKo)}</small></button>; })}
        </div>}
      </>}
    </div>
  </div>;
}
