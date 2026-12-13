'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { DoorOpen, Footprints, MapPin, Menu, PanelBottomClose, PanelBottomOpen } from 'lucide-react';
import { CAMPUS_MENU } from '@/lib/campus/campus-menu';
import { lessonRoomHref } from '@/lib/campus/classroom';
import type { CharacterLook } from '@/lib/campus/character-look';
import { SchoolBrand, useSchoolLanguage } from '@/components/school/SchoolUI';
import { createCrowd } from '@/lib/campus/gate-crowd';
import { modelLook, type AvatarLook, type PlazaPose } from '@/lib/campus/plaza-avatar';
import { ROOM_INFO, roomDoorRoute, roomDoorStudentOnly, roomPlan, roomScene, type RoomDoorId, type RoomId } from '@/lib/campus/room-maps';
import type { SchoolStudent } from '@/lib/school-identity';
import { formatLessonTime } from '@/lib/time';
import { useTimeZone } from '@/lib/use-time-zone';
import { ClassroomEntry, LessonCallout, SheetDialog } from './CampusLessonCall';
import { useCampusLessons, type TimedLesson } from './CampusLessonPanel';
import { CampusMenuLayer, useMenuLayer } from './CampusMenuLayer';
import { CampusMinimap } from './CampusMinimap';
import { CampusMusic } from './CampusMusic';
import { useStudentCharacter } from './AvatarSettingsCard';
import { GateChat } from './GateChat';
import type { PlazaController } from './plaza-controller';
import { useGateRoom } from './useGateRoom';
import { usePlazaChatSound } from './usePlazaChatSound';
import { PlazaStage, type PlazaPeer } from './PlazaStage';
import plaza from './Plaza.module.css';
import hud from './CampusHud.module.css';
import world from './CampusWorld.module.css';

type Npc = { name: string; flag: string; look: AvatarLook };
const nabi: Npc = { name: 'Nabi', flag: 'school', look: modelLook('miso') }, bomi: Npc = { name: 'Bomi', flag: 'school', look: modelLook('bomi') };
/** The school's own character who greets you on a map. Outdoor lanes have none. */
const HOSTS: Partial<Record<RoomId, Npc>> = { cafe: nabi, library: bomi, classroom: nabi, club: nabi, garden: bomi };
const GUESTS: Npc[] = [
  { name: 'Mia', flag: 'US', look: modelLook('hana') },
  { name: 'Linh', flag: 'VN', look: modelLook('ken-picnic-v3') },
];

/** A campus map shared by its students and the school's characters. */
export function RoomScene({ room, student, look, initialCharacter, full = false, from }: {
  room: RoomId; student: SchoolStudent; look: AvatarLook; initialCharacter?: CharacterLook | null; full?: boolean; from?: string;
}) {
  const { t } = useSchoolLanguage();
  const router = useRouter();
  const zone = useTimeZone();
  const controller = useRef<PlazaController | null>(null);
  const { data: character } = useStudentCharacter(student.id, initialCharacter);
  const scene = roomScene(room, from), plan = roomPlan(room), info = ROOM_INFO[room];
  const live = useGateRoom(scene, { key: student.id, name: student.name, flag: student.displayFlag, look: character ?? null, avatar: look }, 'campus-room-' + room);
  const sound = usePlazaChatSound(), playSound = sound.play, heard = useRef('');
  useEffect(() => {
    const last = live.lines.at(-1);
    if (!last || last.id === heard.current) return;
    heard.current = last.id;
    playSound(!last.own);
  }, [live.lines, playSound]);
  const [poses, setPoses] = useState<PlazaPose[]>(() => plan.spots.map(spot => ({ ...spot, facing: 'front' as const, motion: 'idle' as const })));
  const [speaking, setSpeaking] = useState(false);
  const [leaving, setLeaving] = useState(false);
  // A booked lesson calls the student from any map, not only the plaza.
  const mine = useCampusLessons(student.id);
  const [choosingClassroom, setChoosingClassroom] = useState(false);
  const classroomOpen = full || mine.lessons.length > 0;
  const [dismissed, setDismissed] = useState(''), [entry, setEntry] = useState<TimedLesson | null>(null);
  const calling = mine.ready && mine.ready.enrollmentId !== dismissed ? mine.ready : null;
  const [hint, setHint] = useState<'blocked' | 'soon' | 'student' | null>(null);
  const hintTimer = useRef<number | undefined>(undefined);
  const lockedDoors = useMemo(() => Object.keys(plan.doors).filter(door =>
    !plan.doors[door].to || (!classroomOpen && !mine.loading && roomDoorStudentOnly(room, door))), [plan, room, classroomOpen, mine.loading]);

  useEffect(() => {
    const crowd = createCrowd(scene, plan.spots.map((spot, index) => ({ spot, eightWay: GUESTS[index].look.model === 'ken-picnic-v3' })));
    let last = performance.now();
    const walk = window.setInterval(() => {
      const now = performance.now();
      if (!document.hidden) setPoses(crowd.step(Math.min(400, now - last)));
      last = now;
    }, 110);
    const talk = window.setInterval(() => setSpeaking(value => !value), 3600);
    return () => { window.clearInterval(walk); window.clearInterval(talk); window.clearTimeout(hintTimer.current); };
  }, [scene, plan]);

  const peers = useMemo<PlazaPeer[]>(() => {
    const host = HOSTS[room], spot = plan.host;
    // Without a host, the first passer-by says the phrase.
    const guests: PlazaPeer[] = plan.spots.map((_, index) => ({ ...poses[index], id: 'npc-' + index, name: GUESTS[index].name, displayFlag: GUESTS[index].flag, look: GUESTS[index].look,
      speech: !host && index === 0 && speaking ? info.phrase[0] : '', speechId: 'guest-line' }));
    if (host && spot) guests.unshift({ id: 'npc-host', x: spot.x, y: spot.y, facing: 'front', motion: speaking ? 'wave' : 'idle', name: host.name, displayFlag: host.flag, look: host.look, speech: speaking ? info.phrase[0] : '', speechId: 'host-line' });
    return guests.concat(live.peers);
  }, [room, plan, poses, speaking, info, live.peers]);

  const showHint = useCallback((kind: 'blocked' | 'soon' | 'student') => {
    setHint(kind);
    window.clearTimeout(hintTimer.current);
    hintTimer.current = window.setTimeout(() => setHint(null), kind === 'blocked' ? 1800 : 3600);
  }, []);
  // Stepping on a doorway walks you through it; a door that has not opened yet says so.
  const onEntrance = useCallback((door: RoomDoorId | null) => {
    if (!door) return;
    let route = roomDoorRoute(room, door);
    if (!route) return showHint('soon');
    if (roomDoorStudentOnly(room, door)) {
      if (mine.lessons.length > 1) {
        controller.current?.suspend();
        setChoosingClassroom(true);
        return;
      }
      if (mine.lessons.length === 1) route = lessonRoomHref(mine.lessons[0].sessionId);
      else if (!full && !mine.loading && !mine.failed) return showHint('student');
    }
    controller.current?.suspend();
    setLeaving(true);
    window.setTimeout(() => router.push(route), 420);
  }, [router, room, full, mine.lessons, mine.loading, mine.failed, showHint]);
  const onBlocked = useCallback(() => showHint('blocked'), [showHint]);
  const title = t(info.en, info.ko), exit = scene.entrances.exit;
  // Keep the bottom of the screen clear where a door is: the minimap and the phrase card take the free corners.
  const taken = new Set(Object.values(plan.doors).filter(door => door.y > 640).map(door => door.x < 512 ? 'left' : door.x > 1024 ? 'right' : 'centre'));
  const minimapLeft = taken.has('right');
  const phraseSide = (['centre', 'left', 'right'] as const).find(side => !taken.has(side) && side !== (minimapLeft ? 'left' : 'right'));

  // The same fold switch and campus menu as the plaza, so every map is played the same way.
  const [folded, setFolded] = useState(false), [menuOpen, setMenuOpen] = useState(false);
  // A school menu opens in a layer over this map, as it does on the plaza.
  const menuLayer = useMenuLayer();
  useEffect(() => { try { setFolded(localStorage.getItem('gossaem-campus-hud') === 'folded'); } catch {} }, []);
  function toggleFold() {
    setFolded(value => { try { localStorage.setItem('gossaem-campus-hud', value ? 'open' : 'folded'); } catch {} return !value; });
  }
  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: Event) => { if (event instanceof KeyboardEvent ? event.key === 'Escape' : !(event.target as Element).closest('[data-room-menu], [data-open-menu]')) setMenuOpen(false); };
    window.addEventListener('pointerdown', close); window.addEventListener('keydown', close);
    return () => { window.removeEventListener('pointerdown', close); window.removeEventListener('keydown', close); };
  }, [menuOpen]);
  return <UiCopy><main className={'school-v2 ' + plaza.app} data-campus-plaza="" data-campus-room={room} data-room-hud={folded ? 'folded' : 'open'}>
    <section className={plaza.mapCard} aria-label={title}>
      <PlazaStage<RoomDoorId> controller={controller} map={scene} look={look} character={character} characterPending={character === undefined} name={student.name} displayFlag={student.displayFlag} fitting={false}
        speech={live.bubble?.text ?? ''} speechId={live.bubble?.id} peers={peers} onPose={live.publishPose} onEntrance={onEntrance} onBlocked={onBlocked} lockedDoors={lockedDoors}
        label={t(info.en + '. Click the ground to walk. Follow the arrows to a door to go through it.', info.ko + '. 바닥을 눌러 이동하세요. 화살표를 따라 문으로 가면 그곳으로 이동해요.')} />
      <div className={plaza.walkHint}><Footprints size={15} />{t('Follow the arrows to a door', '화살표를 따라 문으로 가 보세요')}</div>
      <div className={plaza.arrivalLive} aria-live="polite">
        {hint === 'blocked' && <span className={plaza.hint}>{t('You can’t walk there.', '그곳으로는 갈 수 없어요.')}</span>}
        {hint === 'soon' && <span className={plaza.hint} data-soon-hint="">{t('This place is not open yet.', '이곳은 아직 준비 중이에요.')}</span>}
        {hint === 'student' && <span className={plaza.hint} data-locked-hint="">{t('Book a lesson to visit its classroom.', '수업을 신청하면 그 수업의 교실에 들어갈 수 있어요.')}</span>}
      </div>
    </section>
    <header className={plaza.top}>
      <div className={plaza.brandGroup}><SchoolBrand href="/student/campus/plaza" />
        <span className={world.roomName}><MapPin size={15} aria-hidden /><h1>{title}</h1></span></div>
      <span className={world.spacer} />
      <CampusMusic map={room} className={plaza.iconButton} />
      <button type="button" className={plaza.iconButton} onClick={toggleFold} aria-pressed={folded} data-fold-hud=""
        aria-label={folded ? t('Show menus', '메뉴 펼치기') : t('Fold menus', '메뉴 접기')} title={folded ? t('Show menus', '메뉴 펼치기') : t('Fold menus', '메뉴 접기')}>{folded ? <PanelBottomOpen size={19} /> : <PanelBottomClose size={19} />}</button>
      <button type="button" className={plaza.iconButton} onClick={() => setMenuOpen(value => !value)} aria-expanded={menuOpen} data-open-menu="" aria-label={t('Campus menu', '캠퍼스 메뉴')} title={t('Campus menu', '캠퍼스 메뉴')}><Menu size={19} /></button>
      <button type="button" className={world.back} onClick={() => controller.current?.walkTo(exit)} data-room-exit=""><DoorOpen size={17} aria-hidden />{t(exit.en, exit.ko)}</button>
    </header>
    {calling && <LessonCallout lesson={calling} onEnter={() => { controller.current?.suspend(); setEntry(calling); }} onDismiss={() => setDismissed(calling.enrollmentId)} />}
    {entry && <SheetDialog centered title={t('Join lesson', '수업 참여')} onClose={() => setEntry(null)}><ClassroomEntry lesson={entry} onClose={() => setEntry(null)} /></SheetDialog>}
    {choosingClassroom && <SheetDialog title={t('Choose a classroom', '들어갈 수업 교실')} onClose={() => setChoosingClassroom(false)}>
      <div className={hud.list}>{mine.lessons.length ? mine.lessons.map(lesson =>
        <Link key={lesson.sessionId} href={lessonRoomHref(lesson.sessionId)} prefetch={false} className={hud.card}>
          <strong translate="no">{lesson.title}</strong><small>{formatLessonTime(lesson.scheduledAt, zone)}</small>
        </Link>) : <p>{t('You have no booked lessons yet.', '아직 예약한 수업이 없어요.')}</p>}</div>
    </SheetDialog>}
    {menuOpen && <nav className={hud.panel + ' ' + world.roomMenu} data-room-menu="" aria-label={t('Campus menu', '캠퍼스 메뉴')}>
      {CAMPUS_MENU.map(item => <Link key={item.key} prefetch={false} {...menuLayer.link(item.href, () => { controller.current?.suspend(); setMenuOpen(false); })}>{t(item.en, item.ko)}</Link>)}
    </nav>}
    <CampusMenuLayer layer={menuLayer} />
    <div className={world.roomChatDock}>
      <GateChat room={live} roomTitle={title} startOpen={false} member sound={sound} />
      <CampusMinimap map={scene} controller={controller} title={title} here={room === 'classroom' ? 'hall' : room} full={full} lockedDoors={lockedDoors} left={minimapLeft} />
      {phraseSide && <aside className={hud.panel + ' ' + world.phrase} data-side={phraseSide} aria-label={t('Phrase for this place', '이곳의 표현')}>
        <small>{t('Try saying this here', '여기서 이렇게 말해 보세요')}</small>
        <b lang="ko" translate="no">{info.phrase[0]}</b><span>{info.phrase[1]}</span>
      </aside>}
    </div>
    {leaving ? <div className={world.travel} role="status"><span><DoorOpen size={20} aria-hidden />{t('On the way…', '이동하는 중…')}</span></div> : <div className={world.arriving} aria-hidden="true" />}
  </main></UiCopy>;
}
