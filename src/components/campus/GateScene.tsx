'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';
import { CampusMusic } from './CampusMusic';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, DoorOpen, Footprints, GraduationCap, LogIn, LogOut, Sparkles, UsersRound, X } from 'lucide-react';
import { SchoolBrand, SchoolLanguageSelect, useSchoolLanguage } from '@/components/school/SchoolUI';
import { createCrowd } from '@/lib/campus/gate-crowd';
import { gateScene, gateSpots, type GateDoorId } from '@/lib/campus/gate-map';
import type { Season } from '@/lib/campus/season';
import { defaultLook, modelLook, type AvatarLook, type PlazaPose } from '@/lib/campus/plaza-avatar';
import type { CharacterLook } from '@/lib/campus/character-look';
import type { PlazaController } from './plaza-controller';
import { PlazaStage, type PlazaPeer } from './PlazaStage';
import { GateAuth, type GateAuthMode } from './GateAuth';
import { CampusMinimap } from './CampusMinimap';
import { GateChat } from './GateChat';
import { QuestBoard, type Quest } from './CampusQuests';
import { useGateRoom } from './useGateRoom';
import { usePlazaChatSound } from './usePlazaChatSound';
import { CampusMenuLayer, useMenuLayer } from './CampusMenuLayer';
import { useStudentCharacter } from './AvatarSettingsCard';
import { CharacterPortrait } from './CharacterView';
import { ProfileFlag } from '@/components/shared/ProfileFlag';
import { CAMPUS_MENU } from '@/lib/campus/campus-menu';
import type { SchoolStudent } from '@/lib/school-identity';
import { useAuthStore } from '@/stores/auth-store';
import plaza from './Plaza.module.css';
import hud from './CampusHud.module.css';
import styles from './Gate.module.css';

const jacket: AvatarLook = { ...defaultLook(), top: 'jacket', hat: 'none', hairColor: 'ink', skin: 'honey', accessory: 'glasses' };
const VISITORS: { id: string; name: string; flag: string; look: AvatarLook }[] = [
  { id: 'npc-mia', name: 'Mia', flag: 'US', look: modelLook('hana') },
  { id: 'npc-yuki', name: 'Yuki', flag: 'JP', look: { ...modelLook('hana'), hairColor: 'ink', top: 'sailor', hat: 'none' } },
  { id: 'npc-lucas', name: 'Lucas', flag: 'BR', look: jacket },
  { id: 'npc-linh', name: 'Linh', flag: 'VN', look: modelLook('ken-picnic-v3') },
  { id: 'npc-sofia', name: 'Sofia', flag: 'FR', look: { ...modelLook('hana'), hairColor: 'auburn', top: 'mint', hat: 'none', skin: 'umber' } },
  { id: 'npc-nabi', name: 'Nabi', flag: 'school', look: modelLook('miso') },
];
const guestLook = defaultLook();
const TICK = 110;

/** `student` is set when someone signed in is standing outside: they keep their name, character and the whole school menu. */
export function GateScene({ next, season, auth: initialAuth = null, student = null, initialCharacter }: {
  next: string; season: Season; auth?: GateAuthMode | null; student?: SchoolStudent | null; initialCharacter?: CharacterLook | null;
}) {
  const { t } = useSchoolLanguage();
  const scene = gateScene(season), spots = useMemo(() => gateSpots(season), [season]);
  const controller = useRef<PlazaController | null>(null);
  const [poses, setPoses] = useState<PlazaPose[]>(() => spots.map(spot => ({ ...spot, facing: 'front' as const, motion: 'idle' as const })));
  const [talk, setTalk] = useState<{ who: number; line: number; id: number } | null>(null);
  const [atGate, setAtGate] = useState(false);
  const [closed, setClosed] = useState(false);
  const [blocked, setBlocked] = useState(false);
  // Logging in and enrolling happen in a layer over the map, never on another page.
  const [auth, setAuth] = useState<GateAuthMode | null>(initialAuth);
  const closeAuth = useCallback(() => setAuth(null), []);
  // Other visitors standing here right now: they see each other walk and can talk.
  const { data: character } = useStudentCharacter(student?.id, initialCharacter);
  const room = useGateRoom(scene, student ? { name: student.name, look: character, flag: student.displayFlag, key: student.id } : undefined);
  const playerCharacter = character ?? room.self?.look;
  const sound = usePlazaChatSound(), playSound = sound.play, heard = useRef('');
  useEffect(() => {
    const last = room.lines[room.lines.length - 1];
    if (!last || last.id === heard.current) return;
    heard.current = last.id;
    playSound(!last.own);
  }, [room.lines, playSound]);
  const menuLayer = useMenuLayer();
  const logout = useAuthStore(state => state.logout);
  const [leaving, setLeaving] = useState(false);
  async function signOut() {
    if (leaving) return;
    setLeaving(true);
    try { await logout(); window.location.replace('/student'); } catch { setLeaving(false); }
  }
  const [reached, setReached] = useState(false), [greeted, setGreeted] = useState(false), [formSeen, setFormSeen] = useState(initialAuth === 'signup');
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const media = window.matchMedia('(min-width: 861px)');
    const resize = () => setWide(media.matches);
    resize();
    media.addEventListener('change', resize);
    return () => media.removeEventListener('change', resize);
  }, []);
  useEffect(() => { if (room.lines.some(line => line.own)) setGreeted(true); }, [room.lines]);
  useEffect(() => { if (auth === 'signup') setFormSeen(true); }, [auth]);

  // What the people waiting outside say. Shown in the reader's language so a first-time visitor can follow.
  const lines = useMemo(() => [
    t('I can’t wait for my first class!', '첫 수업이 정말 기대돼요!'),
    t('Annyeonghaseyo! Are you new here too?', '안녕하세요! 처음 오셨어요?'),
    t('I heard the plaza inside is beautiful.', '안쪽 광장이 정말 예쁘대요.'),
    t('I can hang out in the classroom as soon as I book a lesson!', '수업을 신청하면 바로 교실에서 놀 수 있대요!'),
    t('The cherry blossoms are out!', '벚꽃이 활짝 폈어요!'),
    t('Knock on the gate to enrol.', '교문을 두드리면 입학할 수 있어요.'),
  ], [t]);

  useEffect(() => {
    const crowd = createCrowd(scene, spots.map((spot, index) => ({ spot, eightWay: VISITORS[index].look.model === 'ken-picnic-v3' })));
    let last = performance.now();
    const walk = window.setInterval(() => {
      const now = performance.now();
      if (!document.hidden) setPoses(crowd.step(Math.min(400, now - last)));
      last = now;
    }, TICK);
    let turn = 0;
    const chat = window.setInterval(() => {
      turn++;
      setTalk(turn % 2 ? { who: Math.floor(Math.random() * VISITORS.length), line: Math.floor(Math.random() * 6), id: turn } : null);
    }, 3200);
    return () => { window.clearInterval(walk); window.clearInterval(chat); };
  }, [scene, spots]);

  const peers: PlazaPeer[] = [...VISITORS.map((visitor, index) => ({
    ...poses[index], id: visitor.id, name: visitor.name, displayFlag: visitor.flag, look: visitor.look,
    speech: talk?.who === index ? lines[talk.line] : '', speechId: talk?.who === index ? 'npc-line-' + talk.id : undefined,
  })), ...room.peers];

  const onEntrance = useCallback((id: GateDoorId | null) => { setAtGate(!!id); if (id) { setClosed(false); setReached(true); } }, []);
  const onBlocked = useCallback(() => { setBlocked(true); window.setTimeout(() => setBlocked(false), 1800); }, []);
  const showCard = atGate && !closed && !auth;
  const closeGateCard = useCallback(() => setClosed(true), []);
  const walkToGate = () => { setClosed(false); controller.current?.walkTo(scene.entrances.gate); };
  const quests: Quest[] = [
    { id: 'walk', label: t('Walk up to the gate', '교문까지 걸어가기'), done: reached, go: { label: t('Go', '가기'), run: walkToGate } },
    { id: 'hello', label: t('Say hello to a visitor', '방문객에게 인사 건네기'), done: greeted },
    { id: 'form', label: t('Open the enrolment form', '입학 신청서 열어보기'), done: formSeen, go: { label: t('Open', '열기'), run: () => setAuth('signup') } },
  ];

  return <UiCopy><main className={'school-v2 ' + plaza.app + ' ' + styles.gate} data-campus-plaza="" data-campus-gate="" data-season={season}>
    <section className={plaza.mapCard} aria-label={t('School gate', '학교 교문')}>
      <PlazaStage<GateDoorId> controller={controller} map={scene} look={guestLook} character={playerCharacter} characterPending={!playerCharacter} name={room.self?.name ?? student?.name ?? t('Visitor', '방문객')} displayFlag={student?.displayFlag ?? ''} fitting={false}
        speech={room.bubble?.text ?? ''} speechId={room.bubble?.id} peers={peers} onPose={room.publishPose} onEntrance={onEntrance} onBlocked={onBlocked}
        label={t('School gate. Click the ground to walk, or use the arrow keys. Walk to the gate to enrol.', '학교 교문. 바닥을 누르거나 방향키로 이동하세요. 교문으로 가면 입학할 수 있어요.')}>
        <span className={styles.plaque} aria-hidden="true" translate="no">GO SSAEM <i>고쌤 학교</i></span>
      </PlazaStage>
      <CampusMinimap map={scene} controller={controller} title={t('School gate', '학교 교문')} here="gate" guest={!student} onEnrol={() => setAuth('signup')} />
      <div className={plaza.walkHint + ' ' + styles.hint}><Footprints size={15} />{student ? t('Walk through the gate to the plaza', '교문을 지나 광장으로 들어가요') : t('Follow the arrows to the gate', '화살표를 따라 교문으로 가 보세요')}</div>
    </section>

    <header className={plaza.top}>
      <div className={plaza.brandGroup}><SchoolBrand href="/student" />
        <span className={styles.where}><UsersRound size={14} aria-hidden />{t('Outside the gate', '교문 앞')}</span>
      </div>
      {student ? <>
        <nav className={plaza.menuBar + ' ' + styles.menu} aria-label={t('School menu', '학교 메뉴')}>{CAMPUS_MENU.map(item => <Link key={item.href} prefetch={false} {...menuLayer.link(item.href)}>{t(item.en, item.ko)}</Link>)}</nav>
        <div className={plaza.headerTools}>
          <Link href="/student/profile" className={plaza.avatarButton} data-gate-student="" aria-label={t('My info', '내 정보')}>
            <span className={plaza.avatarThumb}>{playerCharacter && <CharacterPortrait look={playerCharacter} view="face" />}</span>
            <span className={plaza.who}><strong><span translate="no">{student.name}</span><ProfileFlag flag={student.displayFlag} /></strong><small>{t('Outside the gate', '교문 앞')}</small></span></Link>
          <CampusMusic map="gate" className={plaza.iconButton} />
          <Link href={next} className={styles.join} data-gate-enter=""><DoorOpen size={17} aria-hidden />{t('Enter the plaza', '광장으로 들어가기')}</Link>
          <button type="button" className={plaza.logoutButton} onClick={() => void signOut()} disabled={leaving} aria-label={t('Sign out', '로그아웃')}><LogOut size={17} aria-hidden /><span>{t('Sign out', '로그아웃')}</span></button>
        </div>
      </> : <>
        <span className={styles.spacer} />
        <CampusMusic map="gate" className={plaza.iconButton} />
        <div className={plaza.brandGroup + ' ' + styles.language}><SchoolLanguageSelect /></div>
        <button type="button" className={styles.login} onClick={() => setAuth('login')} data-gate-login=""><LogIn size={16} aria-hidden />{t('Log in', '로그인')}</button>
        <button type="button" className={styles.join} onClick={() => setAuth('signup')} data-gate-join=""><GraduationCap size={17} aria-hidden />{t('Enrol', '입학하기')}</button>
      </>}
    </header>

    <div className={styles.live} role="status" aria-live="polite">
      {blocked && <p className={styles.toast}>{t('You can’t walk there.', '그곳으로는 갈 수 없어요.')}</p>}
    </div>

    {showCard ? <section className={hud.panel + ' ' + styles.card} aria-labelledby="gate-card-title" data-gate-card="">
      <button type="button" className={styles.close} onClick={() => setClosed(true)} aria-label={t('Close', '닫기')}><X size={17} /></button>
      <p className={styles.eyebrow}><Sparkles size={14} aria-hidden />{t('You reached the gate', '교문에 도착했어요')}</p>
      {student ? <>
        <h1 id="gate-card-title">{t('Welcome back, ' + student.name, student.name + ' 님, 어서 오세요')}</h1>
        <p className={styles.back}>{t('The gate is open for you. Step in whenever you like.', '교문은 열려 있어요. 언제든 들어오세요.')}</p>
        <div className={styles.actions}>
          <Link href={next} className={hud.primary}><DoorOpen size={17} aria-hidden />{t('Enter the plaza', '광장으로 들어가기')}</Link>
        </div>
      </> : <>
        <h1 id="gate-card-title">{t('Step inside GO SSAEM', '고쌤 학교로 들어가 볼까요?')}</h1>
        <ol className={styles.steps}>
          <li data-now=""><b>{t('Visitor', '방문객')}</b><span>{t('Look around outside the gate', '교문 앞을 둘러봐요')}</span></li>
          <li><b>{t('Pre-student', '예비 학생')}</b><span>{t('Enrol free and enter the campus plaza', '무료로 입학하면 캠퍼스 광장에 들어가요')}</span></li>
          <li><b>{t('Student', '정식 학생')}</b><span>{t('Take a paid class to unlock student rewards', '유료 수업을 들으면 정식 학생 혜택이 열려요')}</span></li>
        </ol>
        <div className={styles.actions}>
          <button type="button" className={hud.primary} onClick={() => setAuth('signup')}><GraduationCap size={17} aria-hidden />{t('Enrol for free', '무료로 입학하기')}</button>
          <button type="button" className={hud.ghost} onClick={() => setAuth('login')}><LogIn size={16} aria-hidden />{t('I’m already a student', '이미 학생이에요')}</button>
        </div>
      </>}
    </section> : <nav className={plaza.actionBar + ' ' + styles.bar} aria-label={t('At the gate', '교문 앞 메뉴')}>
      <button type="button" className={styles.go} onClick={walkToGate} data-walk-gate="">
        <DoorOpen size={18} aria-hidden />{t('Walk to the gate', '교문으로 가기')}</button>
      {student ? CAMPUS_MENU.map((item, index) => <Link key={item.href} prefetch={false} {...menuLayer.link(item.href)} className={styles.dup + (index > 2 ? ' ' + styles.optional : index > 1 ? ' ' + styles.wide : '')}>{t(item.en, item.ko)}</Link>) : <>
        <Link prefetch={false} {...menuLayer.link('/student/search')}><BookOpen size={16} aria-hidden />{t('Browse classes', '수업 둘러보기')}</Link>
        <Link href="/student/teachers" className={styles.wide}><UsersRound size={16} aria-hidden />{t('Meet teachers', '선생님 보기')}</Link>
        <Link href="/guide" className={styles.optional}>{t('School guide', '이용 안내')}</Link>
      </>}
    </nav>}
    {!auth && !student && <QuestBoard className={styles.quests} title={t('First-day quests', '첫 등교 퀘스트')} quests={quests} startOpen={wide}
      reward={t('All set — enrol to step into the plaza!', '준비 끝! 입학하면 광장으로 들어갈 수 있어요.')} />}
    {!auth && <div hidden={showCard && !wide}>
      <GateChat room={room} startOpen member={!!student} sound={sound}
        onOpenChat={showCard && !wide ? closeGateCard : undefined} />
    </div>}
    <CampusMenuLayer layer={menuLayer} guest={!student} />
    {auth && <GateAuth mode={auth} next={next} onMode={setAuth} onClose={closeAuth} />}
  </main></UiCopy>;
}
