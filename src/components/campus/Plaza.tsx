'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';
import { translateUi } from '@/lib/i18n/messages';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { flushSync } from 'react-dom';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Armchair, ScrollText, CalendarDays, ChevronLeft, ChevronRight, CircleHelp, Compass, Smile, Crosshair, DoorOpen, Footprints, Hand, Heart, Keyboard, LogOut, Map as MapIcon, MapPin, Menu, MessageCircle, Minus, Music2, PanelBottomClose, PanelBottomOpen, Plus, Shirt, SlidersHorizontal, Tags, Users, X } from 'lucide-react';
import type { SchoolStudent } from '@/lib/school-identity';
import { ENTRANCES, type EntranceId, type PlazaArrivalEntrance } from '@/lib/campus/plaza-map';
import { defaultLook, isMovingMotion, type AvatarLook, type PlazaPose } from '@/lib/campus/plaza-avatar';
import type { CharacterLook } from '@/lib/campus/character-look';
import { CAMPUS_MENU } from '@/lib/campus/campus-menu';
import { plazaEmotes, type PlazaEmote } from '@/lib/campus/plaza-emotes';
import { showToast } from '@/components/shared/Toast';
import { hasAttendedPaidLesson } from '@/lib/queries/campusLessons';
import { useAuthStore } from '@/stores/auth-store';
import { SchoolBrand, useSchoolLanguage } from '@/components/school/SchoolUI';
import { PlazaStage, StageCrowd } from './PlazaStage';
import { randomCrowd, type CrowdMember } from '@/lib/campus/gate-crowd';
import { usePeerCharacters, useStudentAvatar, useStudentCharacter } from './AvatarSettingsCard';
import { CampusMinimap } from './CampusMinimap';
import { PLAZA_SCENE } from '@/lib/campus/scene-map';
import world from './CampusWorld.module.css';
import { AvatarPortrait } from './PlazaAvatar';
import { ProfileFlag } from '@/components/shared/ProfileFlag';
import { CharacterMaker } from './CharacterMaker';
import { CharacterPortrait } from './CharacterView';
import { PlazaChat, PlazaRoster, statusText } from './PlazaChat';
import { CampusLessonPanel, useCampusLessons, type LessonTab, type TimedLesson } from './CampusLessonPanel';
import { ClassroomEntry, LessonCallout, SheetDialog } from './CampusLessonCall';
import { CampusMapList } from './CampusMapList';
import { PlazaBell } from './PlazaBell';
import { CampusMusic } from './CampusMusic';
import { QuestBoard, useDailyQuests, type Quest } from './CampusQuests';
import { usePlazaRoom } from './usePlazaRoom';
import { usePlazaChatSound } from './usePlazaChatSound';
import { useCampusKeyboardInset } from './useCampusKeyboardInset';
import { CampusMenuLayer, useMenuLayer } from './CampusMenuLayer';
import { StudentCardView } from './StudentCard';
import type { PlazaController } from './plaza-controller';
import styles from './Plaza.module.css';
import hud from './CampusHud.module.css';

const sheetTitles = { maps: '지도 목록', lessons: '수업 목록', people: '접속 학생 목록', avatar: '내 아바타', emotes: '한국어 표현', quests: '오늘의 퀘스트', card: '학생증', servers: '서버 선택', help: '산책하는 법', chat: '광장 채팅', quickChat: '광장 채팅', menu: '캠퍼스 메뉴', windows: '창 설정' } as const;
type Sheet = keyof typeof sheetTitles | null;
// On a wide screen these three live in the floating docks instead of a sheet.
const docked: Sheet[] = ['maps', 'lessons', 'chat'];
// How see-through and how big the floating windows are, so they never hide the map. Remembered on this device.
type WindowSize = 's' | 'm' | 'l';
type WindowPrefs = { alpha: number; size: WindowSize; autoFade: boolean };
const WINDOW_DEFAULTS: WindowPrefs = { alpha: 80, size: 'm', autoFade: true };
const WINDOW_KEY = 'gossaem-campus-windows';
function readWindowPrefs(): WindowPrefs {
  try {
    const saved = JSON.parse(localStorage.getItem(WINDOW_KEY) || '{}') as Partial<WindowPrefs>;
    const alpha = Number(saved.alpha);
    return {
      alpha: Number.isFinite(alpha) ? Math.min(100, Math.max(30, alpha)) : WINDOW_DEFAULTS.alpha,
      size: saved.size === 's' || saved.size === 'l' ? saved.size : 'm',
      autoFade: saved.autoFade !== false,
    };
  } catch { return WINDOW_DEFAULTS; }
}

function MapTool({ label, disabled, onActivate, children }: { label: string; disabled?: boolean; onActivate: () => void; children: ReactNode }) {
  const touch = useRef<{ id: number; x: number; y: number } | null>(null);
  const handled = useRef(false);
  return <UiCopy><button type="button" aria-label={label} disabled={disabled}
    onPointerDown={event => {
      handled.current = false;
      touch.current = event.isPrimary && event.pointerType === 'touch'
        ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
    }}
    onPointerCancel={() => { touch.current = null; }}
    onPointerUp={event => {
      const start = touch.current;
      if (!start || start.id !== event.pointerId) return;
      touch.current = null;
      // Chrome can suppress the compatibility click just after a map drag.
      handled.current = true;
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < 8) onActivate();
    }}
    onClick={event => {
      if (!handled.current || event.detail === 0) onActivate();
      handled.current = false;
    }}>{children}</button></UiCopy>;
}

/** The plaza's classroom door leads into the main hall. */
const ROOM_DOORS: Partial<Record<EntranceId, string>> = { cafe: '/student/campus/room/cafe', library: '/student/campus/room/library', classroom: '/student/campus/room/hall?from=plaza',
  living: '/student/campus/room/living?from=plaza', learning: '/student/campus/room/learning?from=plaza', gate: '/student' };

export function Plaza({ student, initialCharacter, initialLook, hosted, home, fitting, wardrobe = false, greet = false, arrive }: {
  student: SchoolStudent; initialCharacter?: CharacterLook | null; initialLook?: AvatarLook;
  hosted: boolean; home: string; fitting: boolean; wardrobe?: boolean; greet?: boolean; arrive?: PlazaArrivalEntrance;
}) {
  const router = useRouter();
  const scene = useMemo(() => arrive ? { ...PLAZA_SCENE, spawn: ENTRANCES[arrive].arrow } : PLAZA_SCENE, [arrive]);
  const [travel, setTravel] = useState<EntranceId | null>(null);
  const app = useRef<HTMLDivElement>(null);
  const dockChatInput = useRef<HTMLInputElement>(null);
  const sheetChatInput = useRef<HTMLInputElement>(null);
  const [leftView, setLeftView] = useState<'chat' | 'maps'>('chat');
  const [narrow, setNarrow] = useState(false);
  const controller = useRef<PlazaController | null>(null);
  const [nearby, setNearby] = useState<EntranceId | null>(null);
  const [visited, setVisited] = useState<EntranceId[]>([]);
  const [sheet, setSheet] = useState<Sheet>(wardrobe ? 'avatar' : null);
  useCampusKeyboardInset(app, narrow && (sheet === 'quickChat' || sheet === 'chat'));
  const [saving, setSaving] = useState(false);
  const [privateLook, setPrivateLook] = useState<AvatarLook>();
  const { lang, t } = useSchoolLanguage();
  const [zoom, setZoom] = useState(0);
  const [showNames, setShowNames] = useState(true);
  // Menus can be folded away on any screen; the choice is remembered on this device.
  const [hudFolded, setHudFolded] = useState(false);
  useEffect(() => { try { setHudFolded(localStorage.getItem('gossaem-campus-hud') === 'folded'); } catch {} }, []);
  const [windows, setWindows] = useState<WindowPrefs>(WINDOW_DEFAULTS);
  useEffect(() => { setWindows(readWindowPrefs()); }, []);
  function changeWindows(change: Partial<WindowPrefs>) {
    setWindows(previous => {
      const next = { ...previous, ...change };
      try { localStorage.setItem(WINDOW_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  }
  const [tucked, setTucked] = useState({ left: false, right: false });
  useEffect(() => { try { setTucked(previous => ({ ...previous, ...JSON.parse(localStorage.getItem('gossaem-campus-sides') || '{}') })); } catch {} }, []);
  function toggleSide(side: 'left' | 'right') {
    setTucked(previous => {
      const next = { ...previous, [side]: !previous[side] };
      try { localStorage.setItem('gossaem-campus-sides', JSON.stringify(next)); } catch {}
      return next;
    });
  }
  // Enter on the map jumps into the chat box; Escape or an empty Enter there goes back to walking.
  useEffect(() => {
    const onChat = () => {
      const useSheet = narrow || hudFolded || tucked.left || app.current?.hasAttribute('data-near-left');
      flushSync(() => {
        if (useSheet) setSheet('quickChat');
        else setLeftView('chat');
      });
      (useSheet ? sheetChatInput : dockChatInput).current?.focus({ preventScroll: true });
    };
    window.addEventListener('campus-chat', onChat);
    return () => window.removeEventListener('campus-chat', onChat);
  }, [narrow, hudFolded, tucked.left]);
  function returnFromChat() {
    if (sheet === 'quickChat' || sheet === 'chat') flushSync(() => setSheet(null));
    app.current?.querySelector<HTMLElement>('[data-plaza-stage]')?.focus({ preventScroll: true });
  }
  // Links that do not fit the menu bar are left out whole, and the menu button appears so they can still be reached.
  const menuBar = useRef<HTMLElement>(null);
  const [menuClipped, setMenuClipped] = useState(false);
  useEffect(() => {
    const bar = menuBar.current;
    if (!bar) return;
    const check = () => { const links = [...bar.children] as HTMLElement[]; setMenuClipped(links.some(link => link.offsetTop > links[0].offsetTop)); };
    check();
    const watch = new ResizeObserver(check);
    watch.observe(bar);
    return () => watch.disconnect();
  }, [lang, hudFolded, narrow]);
  function toggleHud() {
    setHudFolded(value => { try { localStorage.setItem('gossaem-campus-hud', value ? 'open' : 'folded'); } catch {} return !value; });
  }
  const [seated, setSeated] = useState(false);
  const [greeting, setGreeting] = useState('');
  const [blocked, setBlocked] = useState(false);
  const [lockedHint, setLockedHint] = useState(false);
  const [lessonTab, setLessonTab] = useState<LessonTab>('mine');
  const [fullStudent, setFullStudent] = useState(false);
  const [entry, setEntry] = useState<TimedLesson | null>(null);
  const [dismissed, setDismissed] = useState('');
  const [leaving, setLeaving] = useState(false);
  const speechTimer = useRef<ReturnType<typeof setTimeout>>(), hintTimer = useRef<ReturnType<typeof setTimeout>>();
  const placeAt = useCallback((pose: PlazaPose) => { controller.current?.placeAt(pose); }, []);
  const sound = usePlazaChatSound();
  const menuLayer = useMenuLayer();
  const [cardOf, setCardOf] = useState<{ id: string; name: string; flag: string } | null>(null);
  const room = usePlazaRoom(student.id, placeAt, sound.play, hosted, arrive);
  const serverRefused = room.refused;
  useEffect(() => { if (serverRefused) showToast(t('That server just filled up. You were seated where there is room.', '그 서버가 방금 가득 찼어요. 자리가 있는 서버로 들어왔어요.')); }, [serverRefused, t]);
  const mine = useCampusLessons(student.id);
  const classroomOpen = fullStudent || mine.lessons.length > 0;
  // Three small things to try each day. They are ticked on this device and start again tomorrow.
  const daily = useDailyQuests(student.id);
  const questsDone = useRef(daily.done);
  useEffect(() => { questsDone.current = daily.done; }, [daily.done]);
  const completeQuest = daily.complete;
  const finishQuest = useCallback((id: 'hello' | 'visit' | 'classes') => {
    if (questsDone.current.includes(id)) return;
    questsDone.current = [...questsDone.current, id];
    completeQuest(id);
    showToast(t('Quest complete!', '퀘스트 완료!'));
  }, [completeQuest, t]);
  const logout = useAuthStore(state => state.logout);
  const greeted=useRef(false);
  useEffect(()=>{
    if(greet && !wardrobe && !greeted.current && room.status==='online' && controller.current) {
      greeted.current=true;
      controller.current.greetAtFountain();
    }
  },[greet,wardrobe,room.status]);
  useEffect(() => {
    let active = true;
    // A failed check leaves the visitor as a prospective student; nothing is unlocked on this value alone.
    hasAttendedPaidLesson(student.id).then(value => { if (active) setFullStudent(value); }).catch(() => {});
    return () => { active = false; };
  }, [student.id]);
  const { move } = room;
  const onPose = useCallback((pose: PlazaPose) => {
    // While you walk, the windows fade further so the path ahead stays visible.
    const root = app.current;
    root?.toggleAttribute('data-walking', isMovingMotion(pose.motion));
    // A side window steps aside when you walk under or beside it, so the doors at the edges are never covered.
    const me = root?.querySelector('[data-plaza-player]')?.getBoundingClientRect();
    if (root && me) {
      const frame = root.getBoundingClientRect(), x = me.left + me.width / 2 - frame.left, y = me.bottom - frame.top;
      for (const side of ['left', 'right'] as const) {
        const dock = root.querySelector<HTMLElement>('[data-dock=' + side + ']');
        const was = root.hasAttribute('data-near-' + side), reach = was ? 190 : 140;
        const near = !!dock && y > dock.offsetTop - 40 && y < dock.offsetTop + dock.offsetHeight + reach
          && (side === 'left' ? x < dock.offsetLeft + dock.offsetWidth + reach : x > dock.offsetLeft - reach);
        if (near !== was) root.toggleAttribute('data-near-' + side, near);
      }
    }
    move(pose);
    setSeated(pose.motion === 'sit');
  }, [move]);
  const baseline = useMemo(defaultLook, []);
  const selfMember = room.members.find(member => member.id === student.id);
  const savedLook = selfMember?.look;
  const connectionLabel = translateUi(statusText[room.status], lang);
  const memberCount = t(room.members.length + ' online', room.members.length + '명');
  const name = selfMember?.name ?? student.name;
  const displayFlag = selfMember?.displayFlag ?? student.displayFlag;
  const { data: character } = useStudentCharacter(student.id, initialCharacter);
  const { data: recoveredLook } = useStudentAvatar(character === null && !initialLook && !savedLook ? student.id : undefined);
  const equippedLook = (sheet === 'avatar' ? privateLook : undefined) ?? savedLook ?? initialLook ?? recoveredLook;
  const look = equippedLook ?? baseline;
  const characterPending = character === undefined || (character === null && !equippedLook);
  const peerIds = useMemo(() => room.members.filter(member => member.id !== student.id).map(member => member.id), [room.members, student.id]);
  const characters = usePeerCharacters(peerIds);
  const peers = useMemo(() => room.members.filter(member => member.id !== student.id)
    .map(member => ({ ...member, character: characters[member.id], characterPending: characters[member.id] === undefined,
      speech: room.bubbles[member.id]?.text ?? '', speechId: room.bubbles[member.id]?.id })), [room.members, room.bubbles, student.id, characters]);
  // Passers-by keep the plaza lively: new looks and new spots on every visit. Chosen after loading, as they are random.
  const [crowd, setCrowd] = useState<CrowdMember[]>([]);
  useEffect(() => { setCrowd(randomCrowd(PLAZA_SCENE, 6, 1)); }, []);
  useLayoutEffect(() => {
    const element = app.current!;
    const resize = () => setNarrow(element.clientWidth <= 860);
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const onEntrance = useCallback((door: EntranceId | null) => {
    setNearby(door);
    if (!door) return;
    setVisited(previous => previous.includes(door) ? previous : [...previous, door]);
    // Stepping on a doorway walks you through it, like a portal.
    const destination = ROOM_DOORS[door];
    if (destination) {
      finishQuest('visit');
      controller.current?.suspend();
      setTravel(door);
      window.setTimeout(() => router.push(destination), 420);
    }
  }, [router, finishQuest]);
  const showHint = useCallback((kind: 'blocked' | 'locked') => {
    setBlocked(kind === 'blocked');
    setLockedHint(kind === 'locked');
    clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => { setBlocked(false); setLockedHint(false); }, kind === 'locked' ? 4200 : 2100);
  }, []);
  const onBlocked = useCallback(() => showHint('blocked'), [showHint]);
  const lockedDoors = useMemo<EntranceId[]>(() => [], []);
  useEffect(() => () => { clearTimeout(speechTimer.current); clearTimeout(hintTimer.current); }, []);
  function openSheet(value: Sheet) {
    controller.current?.suspend();
    setPrivateLook(undefined);
    setSheet(value);
  }
  function walkTo(id: EntranceId) { setSheet(null); controller.current?.walkTo(ENTRANCES[id]); }
  function showOpenLessons() {
    setLessonTab('open');
    showHint('locked');
    if (narrow) openSheet('lessons');
  }
  function enter(lesson: TimedLesson) {
    controller.current?.suspend();
    setEntry(lesson);
  }
  async function signOut() {
    if (leaving) return;
    setLeaving(true);
    try {
      await logout();
      // Discard cached authenticated routes after the session has been cleared.
      window.location.replace('/student');
    } catch { setLeaving(false); }
  }
  function perform(motion: 'wave' | 'bow' | 'dance') {
    controller.current?.perform(motion);
    if (motion === 'wave') finishQuest('hello');
    clearTimeout(speechTimer.current);
    setGreeting(motion === 'wave' ? '안녕하세요!' : '');
    if (motion === 'wave') speechTimer.current = setTimeout(() => setGreeting(''), 1700);
  }
  // A Korean expression: the character moves, the words show above it at once and go to everyone in the plaza,
  // and a note tells the student how it sounds and when it is used.
  function express(emote: PlazaEmote) {
    setSheet(null);
    if (emote.motion) controller.current?.perform(emote.motion);
    clearTimeout(speechTimer.current);
    setGreeting(emote.text);
    speechTimer.current = setTimeout(() => setGreeting(''), 2400);
    void room.send(emote.text).catch(() => false);
    finishQuest('hello');
    showToast(emote.text + ' · ' + emote.say + ' · ' + translateUi(emote.use, lang));
  }
  function toggleSit() {
    clearTimeout(speechTimer.current);
    setGreeting('');
    controller.current?.toggleSit();
  }
  function changeZoom(step: number) {
    const next = Math.min(2, Math.max(0, zoom + step));
    setZoom(next);
    controller.current?.setZoom([1, 1.23, 1.48][next]);
  }
  const tier = fullStudent ? t('Full student', '정식 학생') : t('Prospective student', '예비 학생');
  const calling = mine.ready && mine.ready.enrollmentId !== dismissed ? mine.ready : null;
  const menu: [string, string][] = CAMPUS_MENU.map(item => [item.href, t(item.en, item.ko)]);
  const sendChat = async (text: string) => { const sent = await room.send(text); if (sent) finishQuest('hello'); return sent; };
  const browseLessons = (tab: LessonTab) => { setLessonTab(tab); if (tab === 'open') finishQuest('classes'); };
  const quests: Quest[] = [
    { id: 'hello', label: t('Greet someone in the plaza', '광장에서 인사하기'), done: daily.done.includes('hello'), go: { label: t('Wave', '인사'), run: () => { setSheet(null); perform('wave'); } } },
    { id: 'visit', label: t('Step into another map', '다른 맵에 들어가 보기'), done: daily.done.includes('visit') },
    { id: 'classes', label: t('Look through the open classes', '열린 수업 둘러보기'), done: daily.done.includes('classes'),
      go: { label: t('Look', '보기'), run: () => { browseLessons('open'); if (narrow) openSheet('lessons'); else setSheet(null); } } },
  ];
  const questCount = quests.filter(quest => quest.done).length;
  const maps = <CampusMapList classroomOpen={classroomOpen} visited={visited} onWalk={walkTo} onLockedClassroom={showOpenLessons} />;
  const lessons = <CampusLessonPanel tab={lessonTab} onTab={browseLessons} mine={mine} onEnter={enter} />;
  const roster = <PlazaRoster members={room.members} self={student.id} status={room.status} retry={room.retry}
    onPick={member => { setCardOf({ id: member.id, name: member.name, flag: member.displayFlag }); setSheet('card'); }} />;
  const chatProps = { self: student.id, members: room.members, messages: room.messages, status: room.status,
    send: sendChat, soundEnabled: sound.enabled, onToggleSound: sound.toggle, onReturnToMap: returnFromChat };

  return <UiCopy><div ref={app} className={'school-v2 ' + styles.app} data-campus-plaza="" data-names={showNames ? 'shown' : 'hidden'} data-hud={hudFolded ? 'folded' : 'open'} data-menu={menuClipped ? 'clipped' : undefined}
    data-tuck-left={tucked.left || undefined} data-tuck-right={tucked.right || undefined} data-window-size={windows.size} data-autofade={windows.autoFade || undefined} data-glass={windows.alpha < 100 || undefined} style={{ '--hud-alpha': windows.alpha / 100 } as CSSProperties}>
    <section className={styles.mapCard} aria-label="광장 지도">
      <PlazaStage controller={controller} map={scene} look={look} character={character} characterPending={characterPending} name={name} displayFlag={displayFlag} fitting={fitting} peers={peers} onPose={onPose}
        speech={room.bubbles[student.id]?.text || greeting} speechId={room.bubbles[student.id]?.id} onEntrance={onEntrance} onBlocked={onBlocked} lockedDoors={lockedDoors}>
        <StageCrowd scene={PLAZA_SCENE} cast={crowd} />
      </PlazaStage>
      <CampusMinimap map={scene} controller={controller} lockedDoors={lockedDoors} raised title={t('Campus Plaza', '캠퍼스 광장')} here="plaza" full={classroomOpen} />
      <div className={styles.walkHint}><Footprints size={15} />{t('Tap to walk · Double-tap to run', '바닥을 한 번 누르면 걷기 · 두 번 누르면 달리기')}</div>
      <div className={styles.mapTools}>
        <MapTool label="축소 · Zoom out" disabled={zoom === 0} onActivate={() => changeZoom(-1)}><Minus size={17} /></MapTool>
        <MapTool label="확대 · Zoom in" disabled={zoom === 2} onActivate={() => changeZoom(1)}><Plus size={17} /></MapTool>
        <MapTool label="내 위치 · Center on me" onActivate={() => controller.current?.recenter()}><Crosshair size={18} /></MapTool>
        <MapTool label={showNames ? '이름표 숨기기' : '이름표 보이기'} onActivate={() => setShowNames(value => !value)}><Tags size={17} /></MapTool>
      </div>
      <div className={styles.arrivalLive} aria-live="polite">
        {nearby && !lockedHint && <div className={styles.arrival} data-nearby={nearby}><MapPin size={17} /><strong>{t(ENTRANCES[nearby].en, ENTRANCES[nearby].ko)}</strong></div>}
        {lockedHint && <span className={styles.hint} data-locked-hint="">{t('Book a lesson to enter the classroom.', '수업을 신청하면 교실에 들어갈 수 있어요.')}</span>}
        {blocked && !lockedHint && !nearby && <span className={styles.hint}>잔디나 돌길을 눌러 주세요 · Tap the ground</span>}
      </div>
    </section>

    <header className={styles.top}>
      <div className={styles.brandGroup}><SchoolBrand href="/student/campus/plaza" />
        <span className={styles.heading}><Compass size={17} aria-hidden /><h1>{t('Campus Plaza', '캠퍼스 광장')}</h1></span>
        <span className={styles.liveStatus} data-connection={room.status} data-roster-count={room.members.length} aria-label={connectionLabel + ' · ' + memberCount}><i />{connectionLabel}</span>
        {room.server && <button type="button" className={styles.serverChip} onClick={() => openSheet('servers')} data-open-servers="" title={t('Choose a server', '서버 선택')}>
          {t('Server ' + room.server.id, room.server.id + '서버')}<small>{room.members.length}/{room.server.capacity}</small></button>}</div>
      <button type="button" className={styles.iconButton + ' ' + styles.hudToggle} onClick={toggleHud} aria-pressed={hudFolded} data-fold-hud=""
        aria-label={hudFolded ? t('Show menus', '메뉴 펼치기') : t('Fold menus', '메뉴 접기')} title={hudFolded ? t('Show menus', '메뉴 펼치기') : t('Fold menus', '메뉴 접기')}>
        {hudFolded ? <PanelBottomOpen size={19} aria-hidden /> : <PanelBottomClose size={19} aria-hidden />}<span>{hudFolded ? t('Show menus', '메뉴 펼치기') : t('Fold menus', '메뉴 접기')}</span></button>
      <nav ref={menuBar} className={styles.menuBar} aria-label={t('School menu', '학교 메뉴')}>{menu.map(([href, label]) => <Link key={href} prefetch={false} {...menuLayer.link(href)}>{label}</Link>)}</nav>
      <div className={styles.headerTools}>
        <button className={styles.avatarButton} onClick={() => openSheet('avatar')} aria-label={t('My avatar', '내 아바타')}>
          <span className={styles.avatarThumb}>{characterPending ? null : character ? <CharacterPortrait look={character} view="face" /> : <AvatarPortrait look={look} />}</span>
          <span className={styles.who}><strong><span translate="no">{name}</span><ProfileFlag flag={displayFlag} /></strong><small data-student-tier={fullStudent ? 'full' : 'prospective'}>{tier}</small></span></button>
        {!narrow && <button type="button" className={styles.iconButton + ' ' + styles.questButton} onClick={() => openSheet('quests')} data-open-quests="" data-complete={questCount === quests.length || undefined}
          aria-label={t('Today’s quests', '오늘의 퀘스트') + ' ' + questCount + '/' + quests.length} title={t('Today’s quests', '오늘의 퀘스트')}><ScrollText size={18} aria-hidden /><b>{questCount}/{quests.length}</b></button>}
        <PlazaBell className={styles.iconButton} />
        {!narrow && <CampusMusic map="plaza" className={styles.iconButton} />}
        <button type="button" className={styles.iconButton} onClick={() => openSheet('windows')} data-open-windows="" aria-label={t('Window settings', '창 설정')} title={t('Window settings', '창 설정')}><SlidersHorizontal size={18} /></button>
        <button className={styles.iconButton} onClick={() => openSheet('help')} aria-label="조작 도움말 · Controls"><CircleHelp size={19} /></button>
        <button type="button" className={styles.iconButton + ' ' + styles.homeLink} onClick={() => openSheet('menu')} data-open-menu="" aria-label={t('Campus menu', '캠퍼스 메뉴')}><Menu size={19} /></button>
        <button className={styles.logoutButton} onClick={() => void signOut()} disabled={leaving} aria-label={t('Sign out', '로그아웃')}><LogOut size={17} aria-hidden /><span>{t('Sign out', '로그아웃')}</span></button>
      </div>
    </header>

    {calling && <LessonCallout lesson={calling} onEnter={() => enter(calling)} onDismiss={() => setDismissed(calling.enrollmentId)} />}

    {!narrow && <aside className={styles.leftDock + ' ' + hud.panel} data-dock="left" aria-label={t('Maps and chat', '지도와 대화')}>
      <div className={styles.dockSwitch} role="group" aria-label={t('Panel view', '패널 보기')}>
        <button type="button" data-open-chat="" aria-pressed={leftView === 'chat'} aria-controls="plaza-dock-chat" onClick={() => setLeftView('chat')}>
          <MessageCircle size={16} aria-hidden />{t('Chat', '채팅')}</button>
        <button type="button" data-open-maps="" aria-pressed={leftView === 'maps'} aria-controls="plaza-dock-maps" onClick={() => setLeftView('maps')}>
          <MapIcon size={16} aria-hidden />{t('Map list', '지도 목록')}</button>
      </div>
      <div id="plaza-dock-chat" className={hud.panelBody} hidden={leftView !== 'chat'}>
        <PlazaChat {...chatProps} inputRef={dockChatInput} compact>
          <button type="button" className={styles.peopleChip} onClick={() => openSheet('people')} aria-label={t('Students online', '접속 학생 보기')}>
            <i data-online={room.status === 'online'} /><Users size={14} aria-hidden />{memberCount}</button>
        </PlazaChat>
      </div>
      <div id="plaza-dock-maps" className={hud.panelBody} hidden={leftView !== 'maps'}>{maps}</div>
    </aside>}
    {!narrow && <aside className={styles.rightDock + ' ' + hud.panel} data-dock="right" aria-label={t('Lessons', '수업')}>{lessons}</aside>}

    {!narrow && (['left', 'right'] as const).map(side => <button type="button" key={side} className={styles.sideTab} data-side={side} data-side-tab={side} aria-pressed={tucked[side]} onClick={() => toggleSide(side)}
      aria-label={tucked[side] ? t('Show the side window', '옆 창 펼치기') : t('Hide the side window', '옆 창 숨기기')} title={tucked[side] ? t('Show the side window', '옆 창 펼치기') : t('Hide the side window', '옆 창 숨기기')}>
      {(side === 'left') === tucked[side] ? <ChevronRight size={16} aria-hidden /> : <ChevronLeft size={16} aria-hidden />}
      <span>{side === 'left' ? t('Maps · Chat', '지도 · 채팅') : t('Lessons', '수업 목록')}</span>
      <small>{tucked[side] ? t('Open', '펼치기') : t('Fold', '접기')}</small></button>)}

    <div className={styles.actionBar}>
      <div className={styles.actionButtons}>
        <button className={styles.waveButton} data-motion-action="wave" aria-label="인사하기 · 손 흔들기" title="손 흔들어 인사하기" onClick={() => perform('wave')}><Hand size={19} />손 흔들기</button>
        <button className={styles.actionButton} data-motion-action="bow" onClick={() => perform('bow')}><Heart size={18} />목례하기</button>
        <button className={styles.actionButton} data-motion-action="dance" onClick={() => perform('dance')}><Music2 size={19} />춤추기</button>
        <button type="button" className={styles.actionButton} data-open-emotes="" aria-label="한국어 표현 고르기" onClick={() => openSheet('emotes')}><Smile size={19} />표현</button>
        <button type="button" className={styles.actionButton} data-motion-action="sit" aria-pressed={seated} title={seated ? 'Stand up' : 'Sit down'}
          onClick={toggleSit}><Armchair size={18} />{seated ? '일어서기' : '앉기'}</button>
        <button className={styles.actionButton + ' ' + styles.outfitShortcut} onClick={() => openSheet('avatar')}><Shirt size={19} />아바타 꾸미기</button>
      </div>
      <div className={styles.controlsNote}><Keyboard size={17} /><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / 방향키<kbd>Enter</kbd>{t('Chat', '채팅')}<kbd>C</kbd>{t('Sit', '앉기')}<kbd>Space</kbd>{t('Jump', '점프')}</span></div>
    </div>

    {narrow && !hudFolded && <CampusMusic map="plaza" className={styles.iconButton} floating />}
    {narrow && <div className={styles.mobileDock}>
      <button type="button" data-open-maps="" onClick={() => openSheet('maps')}><MapIcon size={20} aria-hidden />{t('Maps', '지도')}</button>
      <button type="button" data-open-lessons="" onClick={() => openSheet('lessons')}><CalendarDays size={20} aria-hidden />{t('Lessons', '수업')}
        {mine.ready && <i className={hud.dot} aria-label={t('Lesson starting', '수업 시작 알림')} />}</button>
      <button type="button" data-open-chat="" onClick={() => openSheet('chat')}><MessageCircle size={20} aria-hidden />{t('Chat', '채팅')}</button>
      <button type="button" data-open-quests="" onClick={() => openSheet('quests')}><ScrollText size={20} aria-hidden />{t('Quests', '퀘스트')} {questCount}/{quests.length}</button>
    </div>}

    <CampusMenuLayer layer={menuLayer} />
    {sheet && (!docked.includes(sheet) || narrow) && <SheetDialog title={sheetTitles[sheet]} onClose={() => { if (!saving) setSheet(null); }}>
      {sheet === 'maps' && <div className={styles.sheetPanel}>{maps}</div>}
      {sheet === 'lessons' && <div className={styles.sheetPanel}>{lessons}</div>}
      {sheet === 'menu' && <nav className={styles.menuSheet} aria-label={t('Campus menu', '캠퍼스 메뉴')}>{menu.map(([href, label]) => <Link key={href} prefetch={false} {...menuLayer.link(href, () => setSheet(null))}>{label}</Link>)}
        <Link href="/student" prefetch={false} data-to-gate="">{t('Step out to the school gate', '교문 밖으로 나가기')}</Link></nav>}
      {sheet === 'windows' && <div className={styles.windowPrefs} data-window-prefs="">
        <label htmlFor="window-alpha">{t('Window opacity', '창 투명도')}<output>{windows.alpha}%</output></label>
        <input id="window-alpha" type="range" min={30} max={100} step={5} value={windows.alpha} onChange={event => changeWindows({ alpha: Number(event.target.value) })} />
        <small>{t('Lower it to see the map through the windows. A window turns solid while you point at it or type in it.', '낮출수록 창 너머로 지도가 보여요. 창에 마우스를 올리거나 입력하는 동안에는 선명해져요.')}</small>
        <p id="window-size-label">{t('Window size', '창 크기')}</p>
        <div className={styles.sizeChoices} role="group" aria-labelledby="window-size-label">
          {([['s', t('Small', '작게')], ['m', t('Medium', '보통')], ['l', t('Large', '크게')]] as [WindowSize, string][]).map(([size, label]) =>
            <button type="button" key={size} aria-pressed={windows.size === size} onClick={() => changeWindows({ size })}>{label}</button>)}
        </div>
        <label className={styles.checkRow}><input type="checkbox" checked={windows.autoFade} onChange={event => changeWindows({ autoFade: event.target.checked })} />
          <span>{t('Fade the windows while I walk', '걸을 때 창을 더 흐리게')}</span></label>
        <button type="button" className={hud.ghost} onClick={() => changeWindows(WINDOW_DEFAULTS)}>{t('Reset', '기본값으로')}</button>
      </div>}
      {sheet === 'quests' && <QuestBoard title={t('Today’s quests', '오늘의 퀘스트')} quests={quests} collapsible={false} className={styles.questSheet}
        reward={t('Nice work today! New quests arrive tomorrow.', '오늘도 잘했어요! 내일 새 퀘스트가 열려요.')} />}
      {sheet === 'servers' && room.server && <ul className={styles.serverList} data-server-list="">{room.server.list
        .filter(row => row.id <= Math.max(room.server!.id, ...room.server!.list.filter(other => other.count > 0).map(other => other.id)) + 1).map(row => {
          const here = row.id === room.server!.id, full = row.count >= room.server!.capacity;
          return <li key={row.id} data-here={here || undefined}>
            <b>{t('Server ' + row.id, row.id + '서버')}</b>
            <span className={styles.serverMeter} aria-hidden="true"><i style={{ width: Math.min(100, row.count / room.server!.capacity * 100) + '%' }} /></span>
            <small>{row.count}/{room.server!.capacity}</small>
            <button type="button" className={hud.primary} disabled={here || full} onClick={() => { setSheet(null); room.switchServer(row.id); }}>
              {here ? t('Here', '현재') : full ? t('Full', '가득 참') : t('Move', '이동')}</button>
          </li>;
        })}</ul>}
      {sheet === 'people' && roster}
      {sheet === 'card' && cardOf && <StudentCardView studentId={cardOf.id} name={cardOf.name} flag={cardOf.flag}
        character={cardOf.id === student.id ? character : characters?.[cardOf.id]} />}
      {(sheet === 'chat' || sheet === 'quickChat') && <div className={styles.chatSheet}>
        {sheet === 'chat' && roster}
        <PlazaChat {...chatProps} inputRef={sheetChatInput} compact={sheet === 'quickChat'} />
      </div>}
      {sheet === 'emotes' && <div className={styles.emotes}>
        <p>누르면 캐릭터가 광장에서 이 말을 해요.</p>
        <div>{plazaEmotes.map(emote => <button key={emote.text} type="button" data-emote={emote.say} onClick={() => express(emote)}>
          <b lang="ko" translate="no">{emote.text}</b><i lang="ko-Latn">{emote.say}</i><small>{emote.use}</small></button>)}</div>
      </div>}
      {sheet === 'help' && <div className={styles.instructions}>
        <p><Footprints /><span><b>{t('Move on the map', '바닥을 눌러 이동')}</b><small>{t('Click or tap once to walk. Double-click or double-tap a spot to run there.', '바닥을 한 번 누르면 걸어가고, 같은 곳을 빠르게 두 번 누르면 뛰어가요.')}</small></span></p>
        <p><Keyboard /><span><b>{t('WASD or arrow keys', 'WASD · 방향키')}</b><small>{t('Press the same movement key twice and hold the second press to run. Enter opens chat, C sits down, and Space jumps.', '같은 이동 키를 두 번 누르고 두 번째에 누른 채 있으면 달려요. Enter는 채팅, C는 앉기, Space는 점프예요.')}</small></span></p>
        <p><Armchair /><span><b>앉아서 이야기해 보세요</b><small>Choose Sit to sit down. Tap the ground or use a movement key to get up and walk.</small></span></p>
        <p><Compass /><span><b>지도를 드래그해 둘러보세요</b><small>Drag to look around. Use the crosshair to find yourself again.</small></span></p>
        <p><MapPin /><span><b>두 건물의 문턱까지 걸어보세요</b><small>Visit each doorstep to see its Korean name.</small></span></p>
        <p><MessageCircle /><span><b>광장에서 한국어로 인사하세요</b><small>Type a message or choose a greeting. Everyone in this plaza can see it.</small></span></p>
      </div>}
      {sheet === 'avatar' && <div className={styles.wardrobe}>
        <CharacterMaker student={student} onBusy={setSaving} onClose={() => setSheet(null)} />
      </div>}
    </SheetDialog>}
    {entry && <SheetDialog centered title={t('Join lesson', '수업 참여')} onClose={() => setEntry(null)}>
      <ClassroomEntry lesson={entry} onClose={() => setEntry(null)} />
    </SheetDialog>}
    {travel ? <div className={world.travel} role="status" data-travel={travel}><span><DoorOpen size={20} aria-hidden />{t('Entering ' + ENTRANCES[travel].en + '…', ENTRANCES[travel].ko + '(으)로 들어가는 중…')}</span></div>
      : arrive && <div className={world.arriving} aria-hidden="true" />}
  </div></UiCopy>;
}
