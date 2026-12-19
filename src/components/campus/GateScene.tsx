'use client';
import { PLAZA_OPEN } from '@/lib/campus/campus-menu';
import { UiCopy } from '@/lib/i18n/UiCopy';
import { CampusMusic } from './CampusMusic';
import { GateAwards } from '@/components/features/teacher/SsaemAwards';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, DoorOpen, Footprints, GraduationCap, LogIn, LogOut, Sparkles, UsersRound, X } from 'lucide-react';
import { SchoolBrand, SchoolLanguageSelect, useSchoolLanguage } from '@/components/school/SchoolUI';
import { gateLeaves, gateScene, type GateDoorId } from '@/lib/campus/gate-map';
import type { Season } from '@/lib/campus/season';
import { defaultLook } from '@/lib/campus/plaza-avatar';
import type { CharacterLook } from '@/lib/campus/character-look';
import type { PlazaController } from './plaza-controller';
import { PlazaStage, type PlazaPeer } from './PlazaStage';
import { GateAuth, type GateAuthMode } from './GateAuth';
import { GateDoors } from './GateDoors';
import { CampusMinimap } from './CampusMinimap';
import { GateChat } from './GateChat';
import { QuestBoard, type Quest } from './CampusQuests';
import { useGateRoom } from './useGateRoom';
import { usePlazaChatSound } from './usePlazaChatSound';
import { useStudentCharacter } from './AvatarSettingsCard';
import { CharacterPortrait } from './CharacterView';
import { ProfileFlag } from '@/components/shared/ProfileFlag';
import { useStudentMenu } from '@/components/shared/StudentMenu';
import type { SchoolStudent } from '@/lib/school-identity';
import { useAuthStore } from '@/stores/auth-store';
import plaza from './Plaza.module.css';
import hud from './CampusHud.module.css';
import styles from './Gate.module.css';

const guestLook = defaultLook();
/** Kept in the browser once a visitor has said hello at the gate, so the doors open for them the next time without asking again. */
const HELLO_KEY = 'gossaem-gate-hello';
const HELLO = '안녕하세요!';

/** `student` is set when someone signed in is standing outside: they keep their name, character and the whole school menu. */
export function GateScene({ next, season, auth: initialAuth = null, authProblem, student = null, initialCharacter }: {
  next: string; season: Season; auth?: GateAuthMode | null; /** Why an earlier try at logging in did not work, as the code in the address. */ authProblem?: string; student?: SchoolStudent | null; initialCharacter?: CharacterLook | null;
}) {
  const { t } = useSchoolLanguage();
  const scene = gateScene(season);
  const controller = useRef<PlazaController | null>(null);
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
  const menu = useStudentMenu(Boolean(student));
  const logout = useAuthStore(state => state.logout);
  const [leaving, setLeaving] = useState(false);
  async function signOut() {
    if (leaving) return;
    setLeaving(true);
    try { await logout(); window.location.replace('/student'); } catch { setLeaving(false); }
  }
  const [reached, setReached] = useState(false), [greeted, setGreeted] = useState(false), [formSeen, setFormSeen] = useState(initialAuth === 'signup');
  // Starts as a phone: the panels open once the screen is known to be wide, so nothing covers a small map first.
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const media = window.matchMedia('(min-width: 861px)');
    const resize = () => setWide(media.matches);
    resize();
    media.addEventListener('change', resize);
    return () => media.removeEventListener('change', resize);
  }, []);
  useEffect(() => { if (room.lines.some(line => line.own)) setGreeted(true); }, [room.lines]);
  useEffect(() => { if (auth === 'signup') setFormSeen(true); }, [auth]);

  // Only real visitors stand outside the gate.
  const peers: PlazaPeer[] = room.peers;

  const onEntrance = useCallback((id: GateDoorId | null) => { setAtGate(!!id); if (id) { setClosed(false); setReached(true); } }, []);
  const onBlocked = useCallback(() => { setBlocked(true); window.setTimeout(() => setBlocked(false), 1800); }, []);
  // The doors stay shut until the visitor says hello in Korean. A student, or a visitor who said it before, only has to walk up.
  const [knowsHello, setKnowsHello] = useState(false), [opened, setOpened] = useState(false), [helloBubble, setHelloBubble] = useState(false);
  useEffect(() => { try { setKnowsHello(window.localStorage.getItem(HELLO_KEY) === '1'); } catch { /* private mode: ask each time */ } }, []);
  useEffect(() => { if (atGate && (student || knowsHello)) setOpened(true); }, [atGate, student, knowsHello]);
  const helloTimers = useRef<number[]>([]);
  useEffect(() => () => helloTimers.current.forEach(timer => window.clearTimeout(timer)), []);
  function sayHello() {
    controller.current?.perform('bow');
    // Everyone at the gate hears it; alone or offline, the bubble still shows over their own head.
    if (!room.say(HELLO)) { setHelloBubble(true); helloTimers.current.push(window.setTimeout(() => setHelloBubble(false), 4000)); }
    setGreeted(true);
    try { window.localStorage.setItem(HELLO_KEY, '1'); } catch { /* nothing to remember it in */ }
    // The doors answer once the bow is under way.
    helloTimers.current.push(window.setTimeout(() => setOpened(true), 700));
  }
  const showCard = atGate && !closed && !auth;
  // A first-time visitor reads what the school is before anything else.
  const intro = !student && !auth;
  const closeGateCard = useCallback(() => setClosed(true), []);
  const walkToGate = () => { setClosed(false); controller.current?.walkTo(scene.entrances.gate); };
  const quests: Quest[] = [
    { id: 'walk', label: t('Walk up to the gate', '교문까지 걸어가기'), done: reached, go: { label: t('Go', '가기'), run: walkToGate } },
    { id: 'hello', label: t('Say hello to a visitor', '방문객에게 인사 건네기'), done: greeted },
    { id: 'form', label: t('Open the enrolment form', '입학 신청서 열어보기'), done: formSeen, go: { label: t('Open', '열기'), run: () => setAuth('signup') } },
  ];

  return <UiCopy><main className={'school-v2 ' + plaza.app + ' ' + styles.gate} data-campus-plaza="" data-campus-gate="" data-season={season} data-intro={intro || undefined}>
    <section className={plaza.mapCard} aria-label={t('School gate', '학교 교문')}>
      <PlazaStage<GateDoorId> controller={controller} map={scene} look={guestLook} character={playerCharacter} characterPending={!playerCharacter} name={room.self?.name ?? student?.name ?? t('Visitor', '방문객')} displayFlag={student?.displayFlag ?? ''} fitting={false}
        speech={room.bubble?.text ?? (helloBubble ? HELLO : '')} speechId={room.bubble?.id} peers={peers} onPose={room.publishPose} onEntrance={onEntrance} onBlocked={onBlocked}
        label={t('School gate. Click the ground to walk, or use the arrow keys. Walk to the gate to enrol.', '학교 교문. 바닥을 누르거나 방향키로 이동하세요. 교문으로 가면 입학할 수 있어요.')}>
        <span className={styles.plaque} aria-hidden="true" translate="no">GO SSAEM <i>고쌤 학교</i></span>
        <GateDoors image={scene.image} leaves={gateLeaves(season)} open={opened} />
      </PlazaStage>
      <CampusMinimap map={scene} controller={controller} title={t('School gate', '학교 교문')} here="gate" guest={!student} onEnrol={() => setAuth('signup')} />
      <div className={plaza.walkHint + ' ' + styles.hint}><Footprints size={15} />{student ? t('Walk through the gate to the plaza', '교문을 지나 광장으로 들어가요') : t('Follow the arrows to the gate', '화살표를 따라 교문으로 가 보세요')}</div>
    </section>

    <header className={plaza.top}>
      <div className={plaza.brandGroup}><SchoolBrand href="/student" />
        <GateAwards />
      </div>
      {student ? <>
        <nav className={plaza.menuBar + ' ' + styles.menu} aria-label={t('School menu', '학교 메뉴')}>{menu.map(item => <Link key={item.key} href={item.href} prefetch={false}>{item.label}</Link>)}</nav>
        <div className={plaza.headerTools}>
          <Link href="/student/profile" className={plaza.avatarButton} data-gate-student="" aria-label={t('My info', '내 정보')}>
            <span className={plaza.avatarThumb}>{playerCharacter && <CharacterPortrait look={playerCharacter} view="face" />}</span>
            <span className={plaza.who}><strong><span translate="no">{student.name}</span><ProfileFlag flag={student.displayFlag} /></strong><small>{t('Outside the gate', '교문 앞')}</small></span></Link>
          <CampusMusic map="gate" className={plaza.iconButton} />
          {/* With the plaza put away there is no plaza to enter: the menu's dorm entry is the way in. */}
          {PLAZA_OPEN && <Link href={next} className={styles.join} data-gate-enter=""><DoorOpen size={17} aria-hidden />{t('Enter the plaza', '광장으로 들어가기')}</Link>}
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

    {intro && <section className={hud.panel + ' ' + styles.intro} aria-label={t('About GO SSAEM', '고쌤 학교 소개')} data-gate-intro="">
      <p><strong>{t('Live Korean classes with real teachers', '한국어 쌤과 함께하는 실시간 수업')}</strong>
        <small>{t('Group and 1:1 lessons · Enrolling is free', '그룹·1:1 수업 · 입학은 무료예요')}</small></p>
      <Link href="/student/search" prefetch={false} className={hud.primary}><BookOpen size={16} aria-hidden />{t('Find classes', '수업 찾기')}</Link>
    </section>}

    <div className={styles.live} role="status" aria-live="polite">
      {blocked && <p className={styles.toast}>{t('You can’t walk there.', '그곳으로는 갈 수 없어요.')}</p>}
    </div>

    {showCard ? <section className={hud.panel + ' ' + styles.card} aria-labelledby="gate-card-title" data-gate-card="">
      <button type="button" className={styles.close} onClick={() => setClosed(true)} aria-label={t('Close', '닫기')}><X size={17} /></button>
      <p className={styles.eyebrow}><Sparkles size={14} aria-hidden />{!opened ? t('You reached the gate', '교문에 도착했어요') : student ? t('The gate is open', '교문이 열렸어요') : t('The gate opened · You just spoke Korean', '문이 열렸어요 · 방금 한국어로 말했어요')}</p>
      {student ? <>
        <h1 id="gate-card-title">{t('Welcome back, ' + student.name, student.name + ' 님, 어서 오세요')}</h1>
        <p className={styles.back}>{t('The gate is open for you. Step in whenever you like.', '교문은 열려 있어요. 언제든 들어오세요.')}</p>
        <div className={styles.actions}>
          <Link href={next} className={hud.primary}><DoorOpen size={17} aria-hidden />{PLAZA_OPEN ? t('Enter the plaza', '광장으로 들어가기') : t('Go to the dorm', '기숙사로 들어가기')}</Link>
        </div>
      </> : !opened ? <>
        <h1 id="gate-card-title">{t('Say hello in Korean and the gate opens', '한국어로 인사하면 문이 열려요')}</h1>
        <p className={styles.hello}><b lang="ko" translate="no">안녕하세요</b><span translate="no">an-nyeong-ha-se-yo</span><span>{t('Hello', '만나서 건네는 첫인사')}</span></p>
        <div className={styles.actions}>
          <button type="button" className={hud.primary} onClick={sayHello} data-gate-hello=""><DoorOpen size={17} aria-hidden />{t('Say “안녕하세요”', '“안녕하세요” 인사하기')}</button>
          <button type="button" className={hud.ghost} onClick={() => setAuth('login')}><LogIn size={16} aria-hidden />{t('I’m already a student', '이미 학생이에요')}</button>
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
      {student ? menu.map((item, index) => <Link key={item.key} href={item.href} prefetch={false} className={styles.dup + (index > 2 ? ' ' + styles.optional : index > 1 ? ' ' + styles.wide : '')}>{item.label}</Link>) : <>
        <Link href="/student/teachers"><UsersRound size={16} aria-hidden />{t('Find teachers', '쌤 찾기')}</Link>
        <Link href="/guide" className={styles.optional}>{t('School guide', '이용 안내')}</Link>
      </>}
    </nav>}
    {!auth && !student && <QuestBoard className={styles.quests} title={t('First-day quests', '첫 등교 퀘스트')} quests={quests} startOpen={wide}
      reward={t('All set — enrol to step into the plaza!', '준비 끝! 입학하면 광장으로 들어갈 수 있어요.')} />}
    {!auth && <div hidden={showCard && !wide}>
      <GateChat room={room} startOpen={wide} member={!!student} sound={sound}
        onOpenChat={showCard && !wide ? closeGateCard : undefined} />
    </div>}

    {auth && <GateAuth mode={auth} next={next} onMode={setAuth} onClose={closeAuth} problem={authProblem} />}
  </main></UiCopy>;
}
