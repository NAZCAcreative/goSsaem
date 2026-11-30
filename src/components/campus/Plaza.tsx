'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';
import { translateUi } from '@/lib/i18n/messages';

import Link from 'next/link';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Armchair, BookOpen, Check, ChevronRight, CircleHelp, Coffee, Compass, Crosshair, Flower2, Footprints, Hand, Heart, House, Keyboard, MapPin, MessageCircle, Minus, Music2, Plus, Shirt, Tags, X } from 'lucide-react';
import type { SchoolStudent } from '@/lib/school-identity';
import { ENTRANCES, type EntranceId } from '@/lib/campus/plaza-map';
import { defaultLook, type AvatarLook, type PlazaPose } from '@/lib/campus/plaza-avatar';
import { SchoolBrand, useSchoolLanguage } from '@/components/school/SchoolUI';
import { PlazaStage } from './PlazaStage';
import { AvatarPortrait } from './PlazaAvatar';
import { ProfileFlag } from '@/components/shared/ProfileFlag';
import { OwnedWardrobe } from './OwnedWardrobe';
import { PlazaChat, PlazaRoster, statusText } from './PlazaChat';
import { usePlazaRoom } from './usePlazaRoom';
import { usePlazaChatSound } from './usePlazaChatSound';
import type { PlazaController } from './plaza-controller';
import styles from './Plaza.module.css';

const sheetTitles = { guide: '광장 안내', avatar: '내 아바타', help: '산책하는 법', chat: '광장 채팅' } as const;
type Sheet = keyof typeof sheetTitles | null;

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

export function Plaza({ student, hosted, home, fitting, wardrobe = false, greet = false }: { student: SchoolStudent; hosted: boolean; home: string; fitting: boolean; wardrobe?: boolean; greet?:boolean }) {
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
  const [seated, setSeated] = useState(false);
  const [greeting, setGreeting] = useState('');
  const [blocked, setBlocked] = useState(false);
  const speechTimer = useRef<ReturnType<typeof setTimeout>>(), hintTimer = useRef<ReturnType<typeof setTimeout>>();
  const placeAt = useCallback((pose: PlazaPose) => { controller.current?.placeAt(pose); }, []);
  const sound = usePlazaChatSound();
  const room = usePlazaRoom(student.id, placeAt, sound.play, hosted);
  const greeted=useRef(false);
  useEffect(()=>{
    if(greet && !wardrobe && !greeted.current && room.status==='online' && controller.current) {
      greeted.current=true;
      controller.current.greetAtFountain();
    }
  },[greet,wardrobe,room.status]);
  const { move } = room;
  const onPose = useCallback((pose: PlazaPose) => {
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
  const peers = useMemo(() => room.members.filter(member => member.id !== student.id)
    .map(member => ({ ...member, speech: room.bubbles[member.id]?.text ?? '', speechId: room.bubbles[member.id]?.id })), [room.members, room.bubbles, student.id]);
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
    if (door) setVisited(previous => previous.includes(door) ? previous : [...previous, door]);
  }, []);
  const onBlocked = useCallback(() => {
    setBlocked(true);
    clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => setBlocked(false), 2100);
  }, []);
  useEffect(() => () => { clearTimeout(speechTimer.current); clearTimeout(hintTimer.current); }, []);
  function openSheet(value: Sheet) {
    controller.current?.suspend();
    setPrivateLook(undefined);
    setSheet(value);
  }
  function walkTo(id: EntranceId) { setSheet(null); controller.current?.walkTo(ENTRANCES[id]); }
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
  const guide = <section className={styles.guideSection}>
      <div className={styles.sectionHead}><h3>둘러볼 장소</h3><span>{visited.length} / 2</span></div>
      <p className={styles.meta}>Choose a door to walk there.</p>
      <div className={styles.placeList}>{Object.values(ENTRANCES).map(door => {
        const Icon = door.id === 'cafe' ? Coffee : BookOpen;
        return <button key={door.id} type="button" className={styles.place} onClick={() => walkTo(door.id)}>
          <span aria-hidden className={door.id === 'cafe' ? styles.cafeThumb : styles.classThumb}><Icon size={16} /></span>
          <span><b>{t(door.en, door.ko)}</b></span>
          {visited.includes(door.id) ? <Check className={styles.visited} aria-label="방문함" size={17} /> : <ChevronRight size={17} />}
        </button>;
      })}</div>
    </section>;
  const roster = <PlazaRoster members={room.members} self={student.id} status={room.status} retry={room.retry} />;
  const chat = <PlazaChat self={student.id} members={room.members} messages={room.messages} status={room.status} send={room.send}
    soundEnabled={sound.enabled} onToggleSound={sound.toggle} />;

  return <UiCopy><div ref={app} className={'school-v2 ' + styles.app} data-campus-plaza="" data-names={showNames ? 'shown' : 'hidden'}>
    <header className={styles.top}>
      <div className={styles.brandGroup}><SchoolBrand /></div>
      <div className={styles.heading}><span className={styles.headingIcon}><Compass size={21} /></span><div><h1>{t('Campus Plaza', '캠퍼스 광장')}</h1></div>
        <span className={styles.liveStatus} data-connection={room.status} data-roster-count={room.members.length} aria-label={connectionLabel + ' · ' + memberCount}><i />{connectionLabel}</span></div>
      <div className={styles.headerTools}>
        <button className={styles.avatarButton} onClick={() => openSheet('avatar')}><span className={styles.avatarThumb}><AvatarPortrait look={look} /></span><span>내 아바타</span></button>
        <button className={styles.iconButton} onClick={() => openSheet('help')} aria-label="조작 도움말 · Controls"><CircleHelp size={19} /></button>
        <Link href={home} prefetch={false} className={styles.iconButton} aria-label={t('Return to student home', '학생 홈으로 돌아가기')} title={t('Student home', '학생 홈')}><House size={19} /></Link>
      </div>
    </header>
    <main className={styles.layout}>
      <div className={styles.playColumn}>
        <section className={styles.mapCard} aria-label="광장 지도">
          <PlazaStage controller={controller} look={look} name={name} displayFlag={displayFlag} fitting={fitting} peers={peers} onPose={onPose}
            speech={room.bubbles[student.id]?.text || greeting} speechId={room.bubbles[student.id]?.id} onEntrance={onEntrance} onBlocked={onBlocked} />
          <div className={styles.playerCard}><span className={styles.cardPortrait}><AvatarPortrait look={look} /></span>
            <span><strong><span translate="no">{name}</span><ProfileFlag flag={displayFlag} /></strong><small>우리 학교 학생</small></span></div>
          <div className={styles.walkHint}><Footprints size={15} />{t('Tap to walk', '바닥을 눌러 이동')}</div>
          <div className={styles.mapTitle}><Flower2 size={15} /> 봄 학기 <i /> CAMPUS PLAZA</div>
          <div className={styles.mapTools}>
            <MapTool label="축소 · Zoom out" disabled={zoom === 0} onActivate={() => changeZoom(-1)}><Minus size={17} /></MapTool>
            <MapTool label="확대 · Zoom in" disabled={zoom === 2} onActivate={() => changeZoom(1)}><Plus size={17} /></MapTool>
            <MapTool label="내 위치 · Center on me" onActivate={() => controller.current?.recenter()}><Crosshair size={18} /></MapTool>
            <MapTool label={showNames ? '이름표 숨기기' : '이름표 보이기'} onActivate={() => setShowNames(value => !value)}><Tags size={17} /></MapTool>
          </div>
          <div className={styles.arrivalLive} aria-live="polite">
            {nearby && <div className={styles.arrival} data-nearby={nearby}><MapPin size={17} /><strong>{t(ENTRANCES[nearby].en, ENTRANCES[nearby].ko)}</strong></div>}
            {blocked && !nearby && <span className={styles.hint}>잔디나 돌길을 눌러 주세요 · Tap the ground</span>}
          </div>
        </section>
        <div className={styles.actionBar}>
          <div className={styles.actionTitle}><span className={styles.kicker}>MY ACTIONS</span><strong>나의 동작</strong></div>
          <div className={styles.actionButtons}>
            <button className={styles.waveButton} data-motion-action="wave" aria-label="인사하기 · 손 흔들기" title="손 흔들어 인사하기" onClick={() => perform('wave')}><Hand size={19} />손 흔들기</button>
            <button className={styles.actionButton} data-motion-action="bow" onClick={() => perform('bow')}><Heart size={18} />목례하기</button>
            <button className={styles.actionButton} data-motion-action="dance" onClick={() => perform('dance')}><Music2 size={19} />춤추기</button>
            <button type="button" className={styles.actionButton} data-motion-action="sit" aria-pressed={seated} title={seated ? 'Stand up' : 'Sit down'}
              onClick={toggleSit}><Armchair size={18} />{seated ? '일어서기' : '앉기'}</button>
            <button className={styles.actionButton + ' ' + styles.outfitShortcut} onClick={() => openSheet('avatar')}><Shirt size={19} />아바타 꾸미기</button>
            <button className={styles.mobileGuide} onClick={() => openSheet('guide')}><Compass size={19} />광장 안내</button>
            <button className={styles.mobileGuide} data-open-chat="" onClick={() => openSheet('chat')}><MessageCircle size={19} />채팅</button>
          </div>
          <div className={styles.controlsNote}><Keyboard size={17} /><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / 방향키</span></div>
        </div>
      </div>
      {!narrow && <aside className={styles.guide} aria-label="광장 안내">{roster}{guide}{chat}</aside>}
    </main>
    {sheet && (sheet !== 'chat' || narrow) && <SheetDialog title={sheetTitles[sheet]} onClose={() => { if (!saving) setSheet(null); }}>
      {sheet === 'guide' && guide}
      {sheet === 'chat' && <div className={styles.chatSheet}>{roster}{chat}</div>}
      {sheet === 'help' && <div className={styles.instructions}>
        <p><Footprints /><span><b>바닥을 한 번 누르세요</b><small>Click or tap the lawn. Your student walks around obstacles.</small></span></p>
        <p><Keyboard /><span><b>WASD · 방향키</b><small>Focus the map and walk with the keys. Press Space to wave.</small></span></p>
        <p><Armchair /><span><b>앉아서 이야기해 보세요</b><small>Choose Sit to sit down. Tap the ground or use a movement key to get up and walk.</small></span></p>
        <p><Compass /><span><b>지도를 드래그해 둘러보세요</b><small>Drag to look around. Use the crosshair to find yourself again.</small></span></p>
        <p><MapPin /><span><b>두 건물의 문턱까지 걸어보세요</b><small>Visit each doorstep to see its Korean name.</small></span></p>
        <p><MessageCircle /><span><b>광장에서 한국어로 인사하세요</b><small>Type a message or choose a greeting. Everyone in this plaza can see it.</small></span></p>
      </div>}
      {sheet === 'avatar' && <div className={styles.wardrobe}>
        <OwnedWardrobe owner={student.id} onBusy={setSaving} onPreview={setPrivateLook} online={room.status === 'online'} onClose={() => setSheet(null)} />
      </div>}
    </SheetDialog>}
  </div></UiCopy>;
}
