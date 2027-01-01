'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowUp, DoorOpen, Home, Maximize2, Minimize2, Sprout } from 'lucide-react';
import { SchoolBrand, useSchoolLanguage } from '@/components/school/SchoolUI';
import { ProfileFlag } from '@/components/shared/ProfileFlag';
import { UiCopy } from '@/lib/i18n/UiCopy';
import { genderCharacterLook, plainCharacterLook, type CharacterLook } from '@/lib/campus/character-look';
import { useStudentWelcome } from '@/lib/campus/student-welcome';
import { loadCharacterKit } from '@/lib/campus/character-stage';
import { PLANT_STAGES, plantStage } from '@/lib/campus/my-room';
import { mountMyRoom3D, type MyRoom3D, type RoomPlace } from '@/lib/campus/myroom3d';
import { loadRoomOf, roomOfKey } from '@/lib/campus/room-visit';
import type { SchoolStudent } from '@/lib/school-identity';
import { useStudentCharacter } from './AvatarSettingsCard';
import { RoomBoard, RoomDoor } from './RoomDoor';
import { RoomGuide } from './RoomGuide';
import { PlantSheet } from './RoomPlant';
import { studentHomeFor } from '@/lib/campus/campus-menu';
import { usePlazaOpen } from '@/lib/sitePlaces';
import plaza from './Plaza.module.css';
import hud from './CampusHud.module.css';
import world from './CampusWorld.module.css';
import styles from './MyRoom.module.css';

const MINE = '/student/campus/room/mine';

/**
 * Another student's room, visited. The owner sits on their own cushion; the visitor walks about, may sit on a
 * friends' cushion, reads the plate by the door and rides on to other rooms. Nothing in the room can be changed.
 */
export function FriendRoom({ student, ownerId, initialCharacter, teacher }: { student: SchoolStudent; ownerId: string; initialCharacter?: CharacterLook | null;
  /** The visitor is a teacher: they come in their own costume, read the guestbook without writing in it, and go back to where they came from. */ teacher?: { look: CharacterLook; back: string } }) {
  const { t } = useSchoolLanguage();
  const studentHome = studentHomeFor(usePlazaOpen());
  const visit = useQuery({ queryKey: roomOfKey(ownerId), queryFn: () => loadRoomOf(ownerId), staleTime: 60_000, retry: 1 });
  const room = visit.data;
  // The visitor comes as themselves; the owner, without a character of their own, as the room's plain figure.
  const { data: saved } = useStudentCharacter(student.id, initialCharacter), welcome = useStudentWelcome(student.id);
  const plain = useMemo(() => plainCharacterLook(), []);
  const me = teacher?.look ?? saved ?? (welcome.data?.gender ? genderCharacterLook(welcome.data.gender) : plain);
  const home = teacher?.back ?? MINE, homeWord = teacher ? t('Back', '돌아가기') : t('Back to the dorm', '기숙사로');
  const hostLook = useMemo(() => room ? room.look ?? (room.gender ? genderCharacterLook(room.gender) : plainCharacterLook()) : null, [room]);
  const things = useMemo(() => ({
    look: me, books: Array.from({ length: room?.attended ?? 0 }, (_, index) => 'lesson ' + index % 7),
    plant: plantStage(room?.attended ?? 0), frames: Array.from({ length: room?.frames ?? 0 }, () => ''),
  }), [me, room]);
  const latest = useRef({ things, hostLook, layout: room?.layout });
  latest.current = { things, hostLook, layout: room?.layout };

  const canvas = useRef<HTMLCanvasElement>(null), stage = useRef<HTMLDivElement>(null), scene = useRef<MyRoom3D>();
  const nodes = useRef(new Map<string, { place: RoomPlace; el: HTMLElement }>());
  const anchor = useCallback((key: string, place: RoomPlace) => (el: HTMLElement | null) => {
    if (el) nodes.current.set(key, { place, el }); else nodes.current.delete(key);
  }, []);
  const [narrow, setNarrow] = useState<boolean>();
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const watch = new ResizeObserver(() => { setNarrow(el.clientWidth < 720); scene.current?.resize(); });
    watch.observe(el);
    return () => watch.disconnect();
  }, [Boolean(room)]); // eslint-disable-line react-hooks/exhaustive-deps -- the stage is drawn once the room is known
  const [shown, setShown] = useState(false), [seated, setSeated] = useState<number | null>(null);
  const gender = room?.gender ?? null, known = Boolean(room);
  useEffect(() => {
    if (narrow === undefined || !known) return;
    let gone = false;
    void loadCharacterKit().then(kit => {
      if (gone || !canvas.current) return;
      const made = scene.current = mountMyRoom3D(kit, canvas.current, gender);
      made.onFrame = spot => {
        for (const { place, el } of nodes.current.values()) { const at = spot(place); el.style.transform = 'translate(' + at.x.toFixed(1) + 'px,' + at.y.toFixed(1) + 'px)'; }
      };
      made.onSeat = setSeated;
      made.arrange(latest.current.layout ?? {}); made.set(latest.current.things); made.host(latest.current.hostLook);
      setShown(true);
    });
    return () => { gone = true; scene.current?.dispose(); scene.current = undefined; setShown(false); setSeated(null); };
  }, [narrow, gender, known]);
  useEffect(() => { scene.current?.set(things); scene.current?.host(hostLook); }, [things, hostLook, shown]);
  // A phone shows the whole room first; a press brings it close, following the walker.
  const [whole, setWhole] = useState(true), [closer, setCloser] = useState(false), [plant, setPlant] = useState(false);
  useEffect(() => { setCloser(scene.current?.overview(whole) ?? false); }, [whole, shown, narrow]);
  // Walking with the keys, as in one's own room.
  useEffect(() => {
    const held = new Set<string>(), KEYS: Record<string, [number, number]> = { arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0], arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1] };
    const steer = () => { let x = 0, z = 0; for (const key of held) { x += KEYS[key][0]; z += KEYS[key][1]; } scene.current?.steer(Math.sign(x), Math.sign(z)); };
    const press = (event: KeyboardEvent) => {
      const key = (event.key ?? '').toLowerCase();
      // C sits down or gets up; 1, 2 and 3 wave, bow and dance, as on the plaza.
      const quick = event.type === 'keydown' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && !(event.target as Element).closest?.('input, textarea, select, [contenteditable], dialog');
      const gesture = ({ Digit1: 'wave', Digit2: 'bow', Digit3: 'dance', Numpad1: 'wave', Numpad2: 'bow', Numpad3: 'dance' } as const)[event.code as 'Digit1'];
      if (quick && event.code === 'KeyC') { scene.current?.sitDown(); return; }
      if (quick && gesture) { scene.current?.act(gesture); return; }
      if (!KEYS[key] || event.ctrlKey || event.metaKey || event.altKey || (event.target as Element).closest?.('input, textarea, select, [contenteditable], dialog')) return;
      if (event.type === 'keydown') { held.add(key); if (key.startsWith('arrow')) event.preventDefault(); } else held.delete(key);
      steer();
    };
    const drop = () => { held.clear(); steer(); };
    window.addEventListener('keydown', press); window.addEventListener('keyup', press); window.addEventListener('blur', drop);
    return () => { drop(); window.removeEventListener('keydown', press); window.removeEventListener('keyup', press); window.removeEventListener('blur', drop); };
  }, []);

  const title = room ? t(room.owner.name + '’s room', room.owner.name + '님의 방') : teacher ? t('A student’s room', '학생의 방') : t('A friend’s room', '친구의 방');
  return <UiCopy><main className={'school-v2 ' + plaza.app} data-campus-plaza="" data-campus-friendroom={ownerId}>
    <section className={plaza.mapCard} aria-label={title}>
      {room ? <div ref={stage} className={styles.stage} data-my-room="" data-ready={shown || undefined}>
        <canvas ref={canvas} role="img" onDoubleClick={() => scene.current?.standUp()}
          onPointerDown={event => scene.current?.walkTo(event.nativeEvent.offsetX, event.nativeEvent.offsetY)}
          onPointerMove={event => { const on = scene.current?.cushionAt(event.nativeEvent.offsetX, event.nativeEvent.offsetY) ?? null; event.currentTarget.style.cursor = on !== null && on !== seated ? 'pointer' : ''; }}
          aria-label={t(room.owner.name + '’s room. ' + room.owner.name + ' sits by the tea table. Press the floor or use the arrow keys to walk, and a cushion to sit down.',
            room.owner.name + '님의 방이에요. 방 주인이 찻상 앞에 앉아 있어요. 바닥을 누르거나 방향키로 걷고, 방석을 누르면 앉아요.')} />
        <div className={styles.layer}>
          {shown && Array.from({ length: scene.current?.seats ?? 0 }, (_, index) => seated === index ? null
            : <button key={index} type="button" ref={anchor('s' + index, { kind: 'seat', index })} className={styles.seat} data-room-seat={index} onClick={() => scene.current?.sit(index)}
              aria-label={t('Sit on cushion ' + (index + 1), '방석 ' + (index + 1) + '에 앉기')} />)}
          {shown && <button type="button" ref={anchor('plant', { kind: 'plant' })} className={styles.chip} data-room-plant={plantStage(room.attended)} onClick={() => setPlant(true)} aria-haspopup="dialog">
            <Sprout size={15} aria-hidden />{t('Plant', '화분')} {plantStage(room.attended)}/{PLANT_STAGES}</button>}
          {shown && <span ref={anchor('host', { kind: 'host' })} className={styles.seats} data-room-host=""><ProfileFlag flag={room.owner.flag} symbolOnly /><span translate="no">{room.owner.name}</span></span>}
          {shown && seated !== null && <button type="button" ref={anchor('rise', { kind: 'me' })} className={styles.chip + ' ' + styles.rise} data-room-rise="" onClick={() => scene.current?.rise()}>
            <ArrowUp size={15} aria-hidden />{t('Get up', '일어나기')}</button>}
          {shown && seated === null && <button type="button" ref={anchor('me', { kind: 'me' })} className={styles.me} data-room-me="" onClick={() => scene.current?.wave()} aria-label={t('Wave', '인사하기')} />}
        </div>
        <RoomDoor visit={room} look={hostLook} />
        <RoomBoard roomId={ownerId} mine={false} ownerName={room.owner.name} readOnly={!!teacher} />
      </div> : <div className={styles.stage} data-room-closed={visit.isPending ? undefined : ''}>
        <div className={hud.panel + ' ' + styles.closed} role={visit.isPending ? 'status' : 'alert'}>
          {visit.isPending ? <p>{t('Knocking on the door…', '문을 두드리는 중…')}</p> : <>
            <h2><DoorOpen size={20} aria-hidden />{visit.isError ? t('The room could not be opened.', '방을 열지 못했어요.') : t('This room is closed.', '이 방은 닫혀 있어요.')}</h2>
            <p>{visit.isError ? t('Please try again in a moment.', '잠시 후 다시 시도해 주세요.') : t('Its owner has not shared their student card, so the room cannot be visited yet. The guestbook below can still be read.', '방 주인이 학생증을 공개하지 않아 아직 놀러 갈 수 없어요. 방명록은 아래에서 볼 수 있어요.')}</p>
            <div>{visit.isError && <button type="button" className={hud.ghost} onClick={() => void visit.refetch()}>{t('Try again', '다시 시도')}</button>}
              <Link href={home} prefetch={false} className={hud.primary} data-room-closed-back="">{teacher ? <DoorOpen size={16} aria-hidden /> : <Home size={16} aria-hidden />}{homeWord}</Link></div>
          </>}
        </div>
        {!visit.isPending && !visit.isError && <RoomBoard roomId={ownerId} mine={false} readOnly />}
      </div>}
    </section>

    {plant && room && <PlantSheet attended={room.attended} mine={false} ownerName={room.owner.name} onClose={() => setPlant(false)} />}
    <header className={plaza.top}>
      <div className={plaza.brandGroup}><SchoolBrand href={teacher?.back ?? studentHome} />
        <span className={world.roomName}><Home size={15} aria-hidden /><h1 translate={room ? 'no' : undefined}>{title}</h1></span></div>
      <span className={styles.gap} />
      {room && <RoomGuide mine={false} closer={closer} className={styles.tool} />}
      {closer && <button type="button" className={world.back + ' ' + styles.tool} onClick={() => setWhole(now => !now)} aria-pressed={whole} data-room-whole="" aria-label={whole ? t('Closer view', '가까이 보기') : t('Whole room', '방 전체 보기')}>{whole ? <Maximize2 size={17} aria-hidden /> : <Minimize2 size={17} aria-hidden />}<span>{whole ? t('Closer', '가까이') : t('Whole room', '전체 보기')}</span></button>}
      <Link href={home} prefetch={false} className={world.back + ' ' + styles.tool} data-room-home="" aria-label={homeWord}>{teacher ? <DoorOpen size={17} aria-hidden /> : <Home size={17} aria-hidden />}<span>{teacher ? t('Back', '돌아가기') : t('Dorm', '기숙사로')}</span></Link>
    </header>
    <div className={world.arriving} aria-hidden="true" />
  </main></UiCopy>;
}
