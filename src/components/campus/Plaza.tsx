'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Armchair, BookOpen, Check, ChevronRight, CircleHelp, Coffee, Compass, Crosshair, Flower2, Footprints, Hand, Heart, House, Keyboard, MapPin, MessageCircle, Minus, Music2, PanelLeft, Plus, Shirt, X } from 'lucide-react';
import type { SchoolStudent } from '@/lib/school-identity';
import { ENTRANCES, type EntranceId } from '@/lib/campus/plaza-map';
import { defaultLook, type AvatarLook, type PlazaPose } from '@/lib/campus/plaza-avatar';
import { SchoolBrand } from '@/components/school/SchoolUI';
import { SchoolSidebar } from '@/components/school/WorkspaceShell';
import { PlazaStage } from './PlazaStage';
import { AvatarEditor, AvatarPortrait } from './PlazaAvatar';
import { PlazaChat, PlazaRoster, statusText } from './PlazaChat';
import { usePlazaRoom } from './usePlazaRoom';
import { usePlazaChatSound } from './usePlazaChatSound';
import type { PlazaController } from './plaza-controller';
import styles from './Plaza.module.css';

const sheetTitles = { menu: '대시보드 메뉴', guide: '광장 안내', avatar: '내 아바타', help: '산책하는 법', chat: '광장 채팅' } as const;
type Sheet = keyof typeof sheetTitles | null;
const isNarrow = () => window.matchMedia('(max-width: 860px)').matches;
function watchSize(listener: () => void) {
  const screen = window.matchMedia('(max-width: 860px)');
  screen.addEventListener('change', listener);
  return () => screen.removeEventListener('change', listener);
}

function MapTool({ label, disabled, onActivate, children }: { label: string; disabled?: boolean; onActivate: () => void; children: ReactNode }) {
  const touch = useRef<{ id: number; x: number; y: number } | null>(null);
  const handled = useRef(false);
  return <button type="button" aria-label={label} disabled={disabled}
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
    }}>{children}</button>;
}

function SheetDialog({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => { dialog.close(); };
  }, []);
  return <dialog ref={ref} className={styles.dialog} data-sheet={title} aria-label={title}
    onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className={styles.dialogInner}>
      <div className={styles.dialogHead}><h2>{title}</h2><button className={styles.iconButton} onClick={onClose} aria-label="닫기 · Close"><X size={19} /></button></div>
      {children}
    </div>
  </dialog>;
}

export function Plaza({ student, home, fitting }: { student: SchoolStudent; home: string; fitting: boolean }) {
  const controller = useRef<PlazaController | null>(null);
  const [nearby, setNearby] = useState<EntranceId | null>(null);
  const [visited, setVisited] = useState<EntranceId[]>([]);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [draft, setDraft] = useState<AvatarLook>(() => defaultLook(student.id));
  const [saving, setSaving] = useState(false), [saveError, setSaveError] = useState(false);
  const [zoom, setZoom] = useState(0);
  const [seated, setSeated] = useState(false);
  const [greeting, setGreeting] = useState('');
  const [blocked, setBlocked] = useState(false);
  const speechTimer = useRef<ReturnType<typeof setTimeout>>(), hintTimer = useRef<ReturnType<typeof setTimeout>>();
  const placeAt = useCallback((pose: PlazaPose) => { controller.current?.placeAt(pose); }, []);
  const sound = usePlazaChatSound();
  const room = usePlazaRoom(student.id, placeAt, sound.play);
  const { move } = room;
  const onPose = useCallback((pose: PlazaPose) => {
    move(pose);
    setSeated(pose.motion === 'sit');
  }, [move]);
  const baseline = useMemo(() => defaultLook(student.id), [student.id]);
  const equipped = room.members.find(member => member.id === student.id)?.look ?? baseline;
  const look = sheet === 'avatar' ? draft : equipped;
  const peers = useMemo(() => room.members.filter(member => member.id !== student.id)
    .map(member => ({ ...member, speech: room.bubbles[member.id]?.text ?? '', speechId: room.bubbles[member.id]?.id })), [room.members, room.bubbles, student.id]);
  const narrow = useSyncExternalStore(watchSize, isNarrow, () => false);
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
    if (value === 'avatar') { setDraft(equipped); setSaveError(false); }
    setSheet(value);
  }
  async function saveAppearance() {
    if (saving) return;
    setSaving(true); setSaveError(false);
    try { if (await room.equip(draft)) setSheet(null); else setSaveError(true); }
    finally { setSaving(false); }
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
          <span><b>{door.ko}</b><small>{door.en}</small></span>
          {visited.includes(door.id) ? <Check className={styles.visited} aria-label="방문함" size={17} /> : <ChevronRight size={17} />}
        </button>;
      })}</div>
    </section>;
  const roster = <PlazaRoster members={room.members} self={student.id} status={room.status} retry={room.retry} />;
  const chat = <PlazaChat self={student.id} messages={room.messages} status={room.status} send={room.send}
    soundEnabled={sound.enabled} onToggleSound={sound.toggle} />;

  return <div className={'school-v2 ' + styles.app} data-campus-plaza="">
    <header className={styles.top}>
      <div className={styles.brandGroup}><SchoolBrand />
        <button className={styles.menuButton} type="button" aria-haspopup="dialog" aria-expanded={sheet === 'menu'}
          onClick={() => openSheet('menu')}><PanelLeft size={17} />대시보드 메뉴</button>
      </div>
      <div className={styles.heading}><span className={styles.headingIcon}><Compass size={21} /></span><div><h1>Campus Plaza</h1><small>캠퍼스 광장</small></div>
        <span className={styles.liveStatus} data-connection={room.status} data-roster-count={room.members.length} aria-label={statusText[room.status] + ' · ' + room.members.length + '명'}><i />{statusText[room.status]}</span></div>
      <div className={styles.headerTools}>
        <button className={styles.avatarButton} onClick={() => openSheet('avatar')}><span className={styles.avatarThumb}><AvatarPortrait look={look} /></span><span>내 아바타</span></button>
        <button className={styles.iconButton} onClick={() => openSheet('help')} aria-label="조작 도움말 · Controls"><CircleHelp size={19} /></button>
        <Link href={home} prefetch={false} className={styles.iconButton} aria-label="학생 홈 · Return to student home" title="학생 홈 · Student home"><House size={19} /></Link>
      </div>
    </header>
    <main className={styles.layout}>
      <div className={styles.playColumn}>
        <section className={styles.mapCard} aria-label="광장 지도">
          <PlazaStage controller={controller} look={look} name={student.name} fitting={fitting} peers={peers} onPose={onPose}
            speech={room.bubbles[student.id]?.text || greeting} speechId={room.bubbles[student.id]?.id} onEntrance={onEntrance} onBlocked={onBlocked} />
          <div className={styles.playerCard}><span className={styles.cardPortrait}><AvatarPortrait look={look} /></span>
            <span><strong>{student.name}</strong><small>우리 학교 학생</small></span></div>
          <div className={styles.walkHint}><Footprints size={15} />바닥을 눌러 이동 <span>Tap to walk</span></div>
          <div className={styles.mapTitle}><Flower2 size={15} /> 봄 학기 <i /> CAMPUS PLAZA</div>
          <div className={styles.mapTools}>
            <MapTool label="축소 · Zoom out" disabled={zoom === 0} onActivate={() => changeZoom(-1)}><Minus size={17} /></MapTool>
            <MapTool label="확대 · Zoom in" disabled={zoom === 2} onActivate={() => changeZoom(1)}><Plus size={17} /></MapTool>
            <MapTool label="내 위치 · Center on me" onActivate={() => controller.current?.recenter()}><Crosshair size={18} /></MapTool>
          </div>
          <div className={styles.arrivalLive} aria-live="polite">
            {nearby && <div className={styles.arrival} data-nearby={nearby}><MapPin size={17} /><strong>{ENTRANCES[nearby].ko}</strong><span>{ENTRANCES[nearby].en}</span></div>}
            {blocked && !nearby && <span className={styles.hint}>잔디나 돌길을 눌러 주세요 · Tap the ground</span>}
          </div>
        </section>
        <div className={styles.actionBar}>
          <div className={styles.actionTitle}><span className={styles.kicker}>MY ACTIONS</span><strong>나의 동작</strong></div>
          <div className={styles.actionButtons}>
            <button className={styles.waveButton} data-motion-action="wave" onClick={() => perform('wave')}><Hand size={19} />손 흔들기</button>
            <button className={styles.actionButton} data-motion-action="bow" onClick={() => perform('bow')}><Heart size={18} />인사하기</button>
            <button className={styles.actionButton} data-motion-action="dance" onClick={() => perform('dance')}><Music2 size={19} />춤추기</button>
            <button type="button" className={styles.actionButton} data-motion-action="sit" aria-pressed={seated} title={seated ? 'Stand up' : 'Sit down'}
              onClick={toggleSit}><Armchair size={18} />{seated ? '일어서기' : '앉기'}</button>
            <button className={styles.actionButton + ' ' + styles.outfitShortcut} onClick={() => openSheet('avatar')}><Shirt size={19} />옷 미리보기</button>
            <button className={styles.mobileGuide} onClick={() => openSheet('guide')}><Compass size={19} />광장 안내</button>
            <button className={styles.mobileGuide} data-open-chat="" onClick={() => openSheet('chat')}><MessageCircle size={19} />채팅</button>
          </div>
          <div className={styles.controlsNote}><Keyboard size={17} /><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / 방향키</span></div>
        </div>
      </div>
      {!narrow && <aside className={styles.guide} aria-label="광장 안내">{roster}{guide}{chat}</aside>}
    </main>
    {sheet && (sheet !== 'chat' || narrow) && <SheetDialog title={sheetTitles[sheet]} onClose={() => { if (!saving) setSheet(null); }}>
      {sheet === 'menu' && <SchoolSidebar active="campus" />}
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
        <AvatarEditor draft={draft} onChange={setDraft} />
        <p className={styles.previewNote}>저장하면 친구들에게도 보여요. <small>Save to wear this look in the plaza.</small></p>
        {saveError && <p role="alert">저장하지 못했어요. 연결 후 다시 시도해 주세요.</p>}
        <div className={styles.wardrobeActions}>
          <button type="button" data-avatar-cancel="" disabled={saving} onClick={() => setSheet(null)}>취소</button>
          <button type="button" data-avatar-save="" disabled={saving || room.status !== 'online'} onClick={() => { void saveAppearance(); }}><Check size={16} />{saving ? '저장 중…' : '저장하고 입기'}</button>
        </div>
      </div>}
    </SheetDialog>}
  </div>;
}
