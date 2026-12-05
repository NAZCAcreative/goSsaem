'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';
import { translateUi } from '@/lib/i18n/messages';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Armchair, BellRing, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Compass, Copy, Crosshair, DoorOpen, ExternalLink, Footprints, Hand, Heart, Keyboard, LogOut, Map as MapIcon, MapPin, Menu, MessageCircle, Minus, Music2, PanelBottomClose, PanelBottomOpen, Plus, Shirt, SlidersHorizontal, Tags, Users, X } from 'lucide-react';
import type { SchoolStudent } from '@/lib/school-identity';
import { ENTRANCES, type EntranceId } from '@/lib/campus/plaza-map';
import { defaultLook, type AvatarLook, type PlazaPose } from '@/lib/campus/plaza-avatar';
import { CLASSROOM_LINK } from '@/lib/campus/classroom';
import { CAMPUS_MENU } from '@/lib/campus/campus-menu';
import { hasAttendedPaidLesson } from '@/lib/queries/campusLessons';
import { useAuthStore } from '@/stores/auth-store';
import { SchoolBrand, useSchoolLanguage } from '@/components/school/SchoolUI';
import { PlazaStage, StageCrowd } from './PlazaStage';
import { randomCrowd, type CrowdMember } from '@/lib/campus/gate-crowd';
import { usePeerCharacters, useStudentCharacter } from './AvatarSettingsCard';
import { CampusMinimap } from './CampusMinimap';
import { PLAZA_SCENE } from '@/lib/campus/scene-map';
import world from './CampusWorld.module.css';
import { AvatarPortrait } from './PlazaAvatar';
import { ProfileFlag } from '@/components/shared/ProfileFlag';
import { CharacterMaker } from './CharacterMaker';
import { PlazaChat, PlazaRoster, statusText } from './PlazaChat';
import { CampusLessonPanel, useCampusLessons, type LessonTab, type TimedLesson } from './CampusLessonPanel';
import { CampusMapList } from './CampusMapList';
import { PlazaBell } from './PlazaBell';
import { usePlazaRoom } from './usePlazaRoom';
import { usePlazaChatSound } from './usePlazaChatSound';
import type { PlazaController } from './plaza-controller';
import styles from './Plaza.module.css';
import hud from './CampusHud.module.css';

const sheetTitles = { maps: '지도 목록', lessons: '수업 목록', people: '접속 학생 목록', entry: '교실 입장', avatar: '내 아바타', help: '산책하는 법', chat: '광장 채팅', menu: '캠퍼스 메뉴', windows: '창 설정' } as const;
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

function SheetDialog({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => { dialog.close(); };
  }, []);
  return <UiCopy><dialog ref={ref} className={styles.dialog} data-sheet={title} aria-label={title}
    onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className={styles.dialogInner}>
      <div className={styles.dialogHead}><h2>{title}</h2><button className={styles.iconButton} onClick={onClose} aria-label="닫기 · Close"><X size={19} /></button></div>
      {children}
    </div>
  </dialog></UiCopy>;
}

/** Doors that lead to another map. The classroom has no map yet and is handled on its own. */
const ROOM_DOORS: Partial<Record<EntranceId, string>> = { cafe: '/student/campus/room/cafe', library: '/student/campus/room/library', classroom: '/student/campus/room/hall?from=plaza',
  living: '/student/campus/room/living?from=plaza', learning: '/student/campus/room/learning?from=plaza' };

export function Plaza({ student, hosted, home, fitting, wardrobe = false, greet = false, arrive }: { student: SchoolStudent; hosted: boolean; home: string; fitting: boolean; wardrobe?: boolean; greet?:boolean; arrive?: EntranceId }) {
  const router = useRouter();
  const [travel, setTravel] = useState<EntranceId | null>(null);
  const app = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  const controller = useRef<PlazaController | null>(null);
  const [nearby, setNearby] = useState<EntranceId | null>(null);
  const [visited, setVisited] = useState<EntranceId[]>([]);
  const [sheet, setSheet] = useState<Sheet>(wardrobe ? 'avatar' : null);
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
      if (narrow) { setSheet('chat'); return; }
      setChatOpen(true); setTucked(previous => previous.left ? { ...previous, left: false } : previous);
      window.setTimeout(() => app.current?.querySelector<HTMLInputElement>('[data-chat-input]')?.focus(), 60);
    };
    window.addEventListener('campus-chat', onChat);
    return () => window.removeEventListener('campus-chat', onChat);
  }, [narrow]);
  function toggleHud() {
    setHudFolded(value => { try { localStorage.setItem('gossaem-campus-hud', value ? 'open' : 'folded'); } catch {} return !value; });
  }
  const [seated, setSeated] = useState(false);
  const [greeting, setGreeting] = useState('');
  const [blocked, setBlocked] = useState(false);
  const [lockedHint, setLockedHint] = useState(false);
  const [mapsOpen, setMapsOpen] = useState(true);
  const [chatOpen, setChatOpen] = useState(true);
  const [lessonTab, setLessonTab] = useState<LessonTab>('mine');
  const [fullStudent, setFullStudent] = useState(false);
  const [entry, setEntry] = useState<TimedLesson | null>(null);
  const [copied, setCopied] = useState(false);
  const [dismissed, setDismissed] = useState('');
  const [leaving, setLeaving] = useState(false);
  const speechTimer = useRef<ReturnType<typeof setTimeout>>(), hintTimer = useRef<ReturnType<typeof setTimeout>>();
  const placeAt = useCallback((pose: PlazaPose) => { controller.current?.placeAt(pose); }, []);
  const sound = usePlazaChatSound();
  const room = usePlazaRoom(student.id, placeAt, sound.play, hosted);
  const mine = useCampusLessons(student.id);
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
    root?.toggleAttribute('data-walking', pose.motion === 'walk');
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
  const look = (sheet === 'avatar' ? privateLook : undefined) ?? savedLook ?? baseline;
  // A student who has made a character is drawn as it.
  const { data: character } = useStudentCharacter(student.id);
  const peerIds = useMemo(() => room.members.filter(member => member.id !== student.id).map(member => member.id), [room.members, student.id]);
  const characters = usePeerCharacters(peerIds);
  const peers = useMemo(() => room.members.filter(member => member.id !== student.id)
    .map(member => ({ ...member, character: characters?.[member.id], speech: room.bubbles[member.id]?.text ?? '', speechId: room.bubbles[member.id]?.id })), [room.members, room.bubbles, student.id, characters]);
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
  const fullStudentRef = useRef(fullStudent);
  useEffect(() => { fullStudentRef.current = fullStudent; }, [fullStudent]);
  const onClassroomDoor = useRef(() => {});
  const onEntrance = useCallback((door: EntranceId | null) => {
    setNearby(door);
    if (!door) return;
    setVisited(previous => previous.includes(door) ? previous : [...previous, door]);
    // Stepping on a doorway walks you through it, like a portal.
    const destination = ROOM_DOORS[door];
    if (destination) {
      controller.current?.suspend();
      setTravel(door);
      window.setTimeout(() => router.push(destination), 420);
    } else if (door === 'classroom') onClassroomDoor.current();
  }, [router]);
  // Coming back out of a room, you stand just outside the door you used.
  const arrived = useRef(false);
  useEffect(() => {
    const spot = arrive && ENTRANCES[arrive].arrow;
    if (!spot || arrived.current || room.status !== 'online' || !controller.current) return;
    arrived.current = true;
    controller.current.placeAt({ ...spot, facing: 'front', motion: 'idle' });
  }, [arrive, room.status]);
  const showHint = useCallback((kind: 'blocked' | 'locked') => {
    setBlocked(kind === 'blocked');
    setLockedHint(kind === 'locked');
    clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => { setBlocked(false); setLockedHint(false); }, kind === 'locked' ? 4200 : 2100);
  }, []);
  const onBlocked = useCallback(() => showHint('blocked'), [showHint]);
  useEffect(() => { onClassroomDoor.current = () => showHint('locked'); }, [showHint]);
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
    setEntry(lesson);
    setCopied(false);
    openSheet('entry');
  }
  async function copyLink() {
    try { await navigator.clipboard.writeText(CLASSROOM_LINK); setCopied(true); } catch { setCopied(false); }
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
    clearTimeout(speechTimer.current);
    setGreeting(motion === 'wave' ? '안녕하세요!' : '');
    if (motion === 'wave') speechTimer.current = setTimeout(() => setGreeting(''), 1700);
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
  const maps = <CampusMapList fullStudent={fullStudent} visited={visited} onWalk={walkTo} onLockedClassroom={showOpenLessons} />;
  const lessons = <CampusLessonPanel tab={lessonTab} onTab={setLessonTab} mine={mine} onEnter={enter} />;
  const roster = <PlazaRoster members={room.members} self={student.id} status={room.status} retry={room.retry} />;
  const chat = <PlazaChat self={student.id} members={room.members} messages={room.messages} status={room.status} send={room.send}
    soundEnabled={sound.enabled} onToggleSound={sound.toggle} />;

  return <UiCopy><div ref={app} className={'school-v2 ' + styles.app} data-campus-plaza="" data-names={showNames ? 'shown' : 'hidden'} data-hud={hudFolded ? 'folded' : 'open'}
    data-tuck-left={tucked.left || undefined} data-tuck-right={tucked.right || undefined} data-window-size={windows.size} data-autofade={windows.autoFade || undefined} data-glass={windows.alpha < 100 || undefined} style={{ '--hud-alpha': windows.alpha / 100 } as CSSProperties}>
    <section className={styles.mapCard} aria-label="광장 지도">
      <PlazaStage controller={controller} look={look} character={character} name={name} displayFlag={displayFlag} fitting={fitting} peers={peers} onPose={onPose}
        speech={room.bubbles[student.id]?.text || greeting} speechId={room.bubbles[student.id]?.id} onEntrance={onEntrance} onBlocked={onBlocked} lockedDoors={lockedDoors}>
        <StageCrowd scene={PLAZA_SCENE} cast={crowd} />
      </PlazaStage>
      <CampusMinimap map={PLAZA_SCENE} controller={controller} lockedDoors={lockedDoors} raised title={t('Campus Plaza', '캠퍼스 광장')} here="plaza" full={fullStudent} />
      <div className={styles.walkHint}><Footprints size={15} />{t('Tap to walk', '바닥을 눌러 이동')}</div>
      <div className={styles.mapTools}>
        <MapTool label="축소 · Zoom out" disabled={zoom === 0} onActivate={() => changeZoom(-1)}><Minus size={17} /></MapTool>
        <MapTool label="확대 · Zoom in" disabled={zoom === 2} onActivate={() => changeZoom(1)}><Plus size={17} /></MapTool>
        <MapTool label="내 위치 · Center on me" onActivate={() => controller.current?.recenter()}><Crosshair size={18} /></MapTool>
        <MapTool label={showNames ? '이름표 숨기기' : '이름표 보이기'} onActivate={() => setShowNames(value => !value)}><Tags size={17} /></MapTool>
      </div>
      <div className={styles.arrivalLive} aria-live="polite">
        {nearby && !lockedHint && <div className={styles.arrival} data-nearby={nearby}><MapPin size={17} /><strong>{t(ENTRANCES[nearby].en, ENTRANCES[nearby].ko)}</strong></div>}
        {lockedHint && <span className={styles.hint} data-locked-hint="">{t('Take a paid lesson to become a full student and open the classroom.', '유료 수업을 들으면 정식 학생이 되어 교실이 열려요.')}</span>}
        {blocked && !lockedHint && !nearby && <span className={styles.hint}>잔디나 돌길을 눌러 주세요 · Tap the ground</span>}
      </div>
    </section>

    <header className={styles.top}>
      <div className={styles.brandGroup}><SchoolBrand href="/student/campus/plaza" />
        <span className={styles.heading}><Compass size={17} aria-hidden /><h1>{t('Campus Plaza', '캠퍼스 광장')}</h1></span>
        <span className={styles.liveStatus} data-connection={room.status} data-roster-count={room.members.length} aria-label={connectionLabel + ' · ' + memberCount}><i />{connectionLabel}</span></div>
      <nav className={styles.menuBar} aria-label={t('School menu', '학교 메뉴')}>{menu.map(([href, label]) => <Link key={href} href={href} prefetch={false}>{label}</Link>)}</nav>
      <div className={styles.headerTools}>
        <button className={styles.avatarButton} onClick={() => openSheet('avatar')} aria-label={t('My avatar', '내 아바타')}>
          <span className={styles.avatarThumb}><AvatarPortrait look={look} /></span>
          <span className={styles.who}><strong><span translate="no">{name}</span><ProfileFlag flag={displayFlag} /></strong><small data-student-tier={fullStudent ? 'full' : 'prospective'}>{tier}</small></span></button>
        <button type="button" className={styles.iconButton + ' ' + styles.hudToggle} onClick={toggleHud} aria-pressed={hudFolded} data-fold-hud=""
          aria-label={hudFolded ? t('Show menus', '메뉴 펼치기') : t('Fold menus', '메뉴 접기')} title={hudFolded ? t('Show menus', '메뉴 펼치기') : t('Fold menus', '메뉴 접기')}>{hudFolded ? <PanelBottomOpen size={19} /> : <PanelBottomClose size={19} />}</button>
        <PlazaBell className={styles.iconButton} />
        <button type="button" className={styles.iconButton} onClick={() => openSheet('windows')} data-open-windows="" aria-label={t('Window settings', '창 설정')} title={t('Window settings', '창 설정')}><SlidersHorizontal size={18} /></button>
        <button className={styles.iconButton} onClick={() => openSheet('help')} aria-label="조작 도움말 · Controls"><CircleHelp size={19} /></button>
        <button type="button" className={styles.iconButton + ' ' + styles.homeLink} onClick={() => openSheet('menu')} data-open-menu="" aria-label={t('Campus menu', '캠퍼스 메뉴')}><Menu size={19} /></button>
        <button className={styles.logoutButton} onClick={() => void signOut()} disabled={leaving} aria-label={t('Sign out', '로그아웃')}><LogOut size={17} aria-hidden /><span>{t('Sign out', '로그아웃')}</span></button>
      </div>
    </header>

    {calling && <div className={styles.calloutLayer}><div className={hud.callout} role="status" data-lesson-callout="">
      <BellRing size={20} aria-hidden />
      <span><b translate="no">{calling.title}</b><small>{calling.phase === 'live' ? t('Your lesson is in progress.', '수업이 진행 중이에요.') : t('Your lesson is about to start.', '곧 수업이 시작돼요.')}</small></span>
      <button type="button" className={hud.primary} onClick={() => enter(calling)}><DoorOpen size={15} aria-hidden />{t('Enter', '입장하기')}</button>
      <button type="button" className={styles.calloutClose} onClick={() => setDismissed(calling.enrollmentId)} aria-label={t('Dismiss', '알림 닫기')}><X size={16} /></button>
    </div></div>}

    {!narrow && <aside className={styles.leftDock} data-dock="left" aria-label={t('Maps and chat', '지도와 대화')}>
      <div className={hud.panel + ' ' + styles.mapsPanel} data-open={mapsOpen}>
        <button type="button" className={hud.panelHead} aria-expanded={mapsOpen} onClick={() => setMapsOpen(value => !value)}>
          <span><MapIcon size={16} aria-hidden />{t('Map list', '지도 목록')}</span><ChevronDown size={16} aria-hidden /></button>
        {mapsOpen && <div className={hud.panelBody}>{maps}</div>}
      </div>
      <div className={hud.panel + ' ' + styles.chatPanel} data-open={chatOpen}>
        <div className={styles.chatBar}>
          <button type="button" className={styles.peopleChip} onClick={() => openSheet('people')} aria-label={t('Students online', '접속 학생 보기')}>
            <i data-online={room.status === 'online'} /><Users size={14} aria-hidden />{memberCount}</button>
          <button type="button" className={hud.panelHead} aria-expanded={chatOpen} onClick={() => setChatOpen(value => !value)}>
            <span><MessageCircle size={16} aria-hidden />{t('Plaza chat', '광장 대화')}</span><ChevronDown size={16} aria-hidden /></button>
        </div>
        {chatOpen && <div className={hud.panelBody}><PlazaChat self={student.id} members={room.members} messages={room.messages} status={room.status} send={room.send}
          soundEnabled={sound.enabled} onToggleSound={sound.toggle} compact /></div>}
      </div>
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
        <button type="button" className={styles.actionButton} data-motion-action="sit" aria-pressed={seated} title={seated ? 'Stand up' : 'Sit down'}
          onClick={toggleSit}><Armchair size={18} />{seated ? '일어서기' : '앉기'}</button>
        <button className={styles.actionButton + ' ' + styles.outfitShortcut} onClick={() => openSheet('avatar')}><Shirt size={19} />아바타 꾸미기</button>
      </div>
      <div className={styles.controlsNote}><Keyboard size={17} /><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / 방향키<kbd>Enter</kbd>{t('Chat', '채팅')}<kbd>C</kbd>{t('Sit', '앉기')}<kbd>Space</kbd>{t('Jump', '점프')}</span></div>
    </div>

    {narrow && <div className={styles.mobileDock}>
      <button type="button" data-open-maps="" onClick={() => openSheet('maps')}><MapIcon size={20} aria-hidden />{t('Maps', '지도')}</button>
      <button type="button" data-open-lessons="" onClick={() => openSheet('lessons')}><CalendarDays size={20} aria-hidden />{t('Lessons', '수업')}
        {mine.ready && <i className={hud.dot} aria-label={t('Lesson starting', '수업 시작 알림')} />}</button>
      <button type="button" data-open-chat="" onClick={() => openSheet('chat')}><MessageCircle size={20} aria-hidden />{t('Chat', '채팅')}</button>
    </div>}

    {sheet && (!docked.includes(sheet) || narrow) && <SheetDialog title={sheetTitles[sheet]} onClose={() => { if (!saving) setSheet(null); }}>
      {sheet === 'maps' && <div className={styles.sheetPanel}>{maps}</div>}
      {sheet === 'lessons' && <div className={styles.sheetPanel}>{lessons}</div>}
      {sheet === 'menu' && <nav className={styles.menuSheet} aria-label={t('Campus menu', '캠퍼스 메뉴')}>{menu.map(([href, label]) => <Link key={href} href={href} prefetch={false}>{label}</Link>)}</nav>}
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
      {sheet === 'people' && roster}
      {sheet === 'chat' && <div className={styles.chatSheet}>{roster}{chat}</div>}
      {sheet === 'entry' && entry && <div className={hud.entry} data-classroom-entry="">
        <p><b translate="no">{entry.title}</b>{entry.teacherName && <> · <span translate="no">{entry.teacherName}</span></>}</p>
        <p>{t('Open the classroom link below to join your lesson. This is a temporary shared classroom.', '아래 교실 링크를 열어 수업에 참여하세요. 지금은 임시 공용 교실로 연결돼요.')}</p>
        <a className={hud.entryLink} href={CLASSROOM_LINK} target="_blank" rel="noopener noreferrer" translate="no">{CLASSROOM_LINK}</a>
        <div className={hud.entryActions}>
          <a className={hud.primary} href={CLASSROOM_LINK} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} aria-hidden />{t('Open classroom', '교실 열기')}</a>
          <button type="button" className={hud.ghost} onClick={() => void copyLink()}><Copy size={15} aria-hidden />{copied ? t('Copied', '복사했어요') : t('Copy link', '링크 복사')}</button>
        </div>
      </div>}
      {sheet === 'help' && <div className={styles.instructions}>
        <p><Footprints /><span><b>바닥을 한 번 누르세요</b><small>Click or tap the lawn. Your student walks around obstacles.</small></span></p>
        <p><Keyboard /><span><b>WASD · 방향키</b><small>Walk with the keys. Enter opens the chat, C sits down, Space jumps.</small></span></p>
        <p><Armchair /><span><b>앉아서 이야기해 보세요</b><small>Choose Sit to sit down. Tap the ground or use a movement key to get up and walk.</small></span></p>
        <p><Compass /><span><b>지도를 드래그해 둘러보세요</b><small>Drag to look around. Use the crosshair to find yourself again.</small></span></p>
        <p><MapPin /><span><b>두 건물의 문턱까지 걸어보세요</b><small>Visit each doorstep to see its Korean name.</small></span></p>
        <p><MessageCircle /><span><b>광장에서 한국어로 인사하세요</b><small>Type a message or choose a greeting. Everyone in this plaza can see it.</small></span></p>
      </div>}
      {sheet === 'avatar' && <div className={styles.wardrobe}>
        <CharacterMaker student={student} onBusy={setSaving} onClose={() => setSheet(null)} />
      </div>}
    </SheetDialog>}
    {travel ? <div className={world.travel} role="status" data-travel={travel}><span><DoorOpen size={20} aria-hidden />{t('Entering ' + ENTRANCES[travel].en + '…', ENTRANCES[travel].ko + '(으)로 들어가는 중…')}</span></div>
      : arrive && <div className={world.arriving} aria-hidden="true" />}
  </div></UiCopy>;
}
