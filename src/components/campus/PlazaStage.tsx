'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { useUiLanguage } from '@/lib/i18n/language';

/* eslint-disable @next/next/no-img-element -- These WebP textures have a fixed world-space size and are packed for the renderer. */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject, type MutableRefObject } from 'react';
import { FITTING_SPOT, SPAWN, type EntranceId, type Point } from '@/lib/campus/plaza-map';
import { PLAZA_SCENE, type SceneDoor, type SceneMap } from '@/lib/campus/scene-map';
import { DoorOpen, Lock } from 'lucide-react';
import world from './CampusWorld.module.css';
import { isMovingMotion, modelLook, type AvatarLook, type PlazaPose } from '@/lib/campus/plaza-avatar';
import { mountPlaza, pixelStride, WALK_STRIDE, type PlazaController } from './plaza-controller';
import { AvatarSprite, CampusSprite, type SpriteHandle } from './PlazaAvatar';
import { ProfileFlag } from '@/components/shared/ProfileFlag';
import type { CharacterLook } from '@/lib/campus/character-look';
import { createCrowd, type CrowdMember } from '@/lib/campus/gate-crowd';
import { CharacterSprite } from './CharacterView';
import { CampusAnimalActor } from './CampusAnimalActor';
import { CampusBirds } from './CampusBirds';
import { animalsForMap } from '@/lib/campus/campus-animals';
import styles from './Plaza.module.css';

export type PlazaPeer = PlazaPose & { id: string; name: string; displayFlag: string; look: AvatarLook; speech: string; speechId?: string;
  /** The student's own code-built character, when they have made one. It replaces the earlier avatar. */
  character?: CharacterLook | null; characterPending?: boolean;
  /** Goes up each time they wave, bow or dance, so the same motion done again starts from its beginning. */
  acted?: number;
  /** A colleague in a teachers' room: the account id they gave. It is their own word, so it is checked before it is used. */
  member?: string };
type Props<Id extends string> = {
  controller: MutableRefObject<PlazaController | null>; look: AvatarLook; character?: CharacterLook | null; name: string; displayFlag: string; fitting: boolean; speech: string; speechId?: string;
  characterPending?: boolean;
  peers: PlazaPeer[]; onPose: (pose: PlazaPose) => void;
  onEntrance: (id: Id | null) => void; onBlocked: () => void;
  /** The map to walk on. Defaults to the campus plaza. */
  map?: SceneMap<Id>; label?: string;
  /** Doors drawn as closed: grey arrows and a lock on the name plate. */
  lockedDoors?: readonly Id[];
  /** Extra objects placed in map coordinates, such as a sign. */
  children?: ReactNode;
};

function Actor({ look, character, characterPending, name, displayFlag, sample, speech, speechId, peer, anchorRef, spriteRef, start = SPAWN }: {
  look: AvatarLook; character?: CharacterLook | null; name: string; displayFlag?: string; sample?: boolean; speech: string; speechId?: string; peer?: PlazaPeer;
  characterPending?: boolean;
  anchorRef?: RefObject<HTMLDivElement>; spriteRef?: RefObject<SpriteHandle>; start?: Point;
}) {
  const foot = useRef(peer || (sample ? FITTING_SPOT : start)).current;
  return <UiCopy><div ref={anchorRef} className={styles.actor} data-plaza-player={sample || peer ? undefined : ''} data-plaza-sample={sample ? '' : undefined} data-plaza-peer={peer?.id} data-x={foot.x} data-y={foot.y}
    style={{ transform: 'translate(' + foot.x + 'px,' + foot.y + 'px)', zIndex: Math.round(foot.y * 10) }}>
    {!characterPending && <i className={styles.footShadow} />}
    <div className={styles.figure}>
      {characterPending ? null : character && !sample ? <CharacterSprite ref={spriteRef} className={styles.sprite} look={character} trackCrown lead={!peer} />
        : peer?.id.startsWith('npc-') || sample ? <AvatarSprite ref={spriteRef} className={styles.sprite} look={look} trackCrown animateIdle />
        : <CampusSprite ref={spriteRef} className={styles.sprite} look={look} trackCrown animateIdle />}
      <div className={styles.nameStack}>
        {speech && <span key={speechId ?? speech} className={styles.bubble} data-plaza-speech="" data-message-id={speechId} translate="no" dir="auto">{speech}</span>}
        <span className={sample ? styles.sampleTag : styles.nameTag} data-plaza-name-tag="">
          <ProfileFlag flag={displayFlag} symbolOnly /><span className={styles.nickname} translate="no">{name}</span>{sample && <small>검수용</small>}
        </span>
      </div>
    </div>
  </div></UiCopy>;
}

// Floor arrows that lead to a door, and the door's name plate. Decoration only: the stage handles the click.
function DoorGuide({ door, locked, name }: { door: SceneDoor; locked: boolean; name: string }) {
  const from = door.arrow;
  const length = from ? Math.hypot(door.x - from.x, door.y - from.y) : 0;
  const count = Math.max(2, Math.min(6, Math.round(length / 46)));
  const angle = from ? Math.atan2(door.y - from.y, door.x - from.x) * 180 / Math.PI : 0;
  return <>
    {from && Array.from({ length: count }, (_, index) => {
      const along = (index + .5) / count;
      return <i key={index} className={world.arrow} data-door-arrow={door.id} data-locked={locked || undefined} aria-hidden="true" style={{
        left: from.x + (door.x - from.x) * along, top: from.y + (door.y - from.y) * along,
        transform: 'translate(-50%,-50%) scaleY(.62) rotate(' + angle.toFixed(1) + 'deg)', animationDelay: index * .16 + 's' }} />;
    })}
    <span className={world.doorPlate} data-door-plate={door.id} data-locked={locked || undefined} aria-hidden="true" style={{ left: door.x, top: door.y }}>
      {locked ? <Lock size={13} /> : <DoorOpen size={13} />}{name}</span>
  </>;
}

/** Moves another person's figure smoothly between the positions that arrive. Returns the refs for its anchor and its sprite. */
export function useRemoteActor(peer: PlazaPeer, onMove: () => void) {
  const anchor = useRef<HTMLDivElement>(null), sprite = useRef<SpriteHandle>(null);
  const shown = useRef({ x: peer.x, y: peer.y });
  const strideCycles = useRef(0);
  const pixel=!peer.character && peer.look.model==='ken-picnic-v3';
  const clock = useRef({ received: 0, motion: peer.motion, motionSince: 0, acted: peer.acted });
  const { x, y, facing, motion, acted } = peer;
  useLayoutEffect(() => {
    const el = anchor.current!, start = { ...shown.current }, received = performance.now();
    const previous = clock.current;
    const travel = Math.hypot(start.x - x, start.y - y);
    const moving = isMovingMotion(motion);
    const maxInterval = moving && isMovingMotion(previous.motion) ? 500 : 180;
    const duration = previous.received && travel < 250 ? Math.min(maxInterval, Math.max(65, received - previous.received)) : 0;
    const motionSince = previous.motion === motion && previous.acted === acted && previous.motionSince ? previous.motionSince : received;
    clock.current = { received, motion, motionSince, acted };
    let raf = 0;
    function tick(now: number) {
      const t = duration ? Math.min(1, (now - received) / duration) : 1;
      const current = { x: start.x + (x - start.x) * t, y: start.y + (y - start.y) * t };
      // Word that they stopped comes at once, a few steps ahead of the figure: it walks those steps instead of sliding.
      const arriving = t < 1 && travel > 2 && motion === 'idle' && isMovingMotion(previous.motion);
      const shownMotion = arriving ? previous.motion : motion;
      if (moving || arriving) {
        const distance = Math.hypot(current.x - shown.current.x, (current.y - shown.current.y) / .82);
        strideCycles.current += distance / (pixel ? pixelStride(facing) : WALK_STRIDE);
      }
      shown.current = current;
      el.style.transform = 'translate3d(' + current.x + 'px,' + current.y + 'px,0)';
      el.style.zIndex = String(Math.round(current.y * 10));
      el.dataset.x = current.x.toFixed(2);
      el.dataset.y = current.y.toFixed(2);
      el.dataset.motion = shownMotion;
      el.dataset.facing = facing;
      sprite.current?.show(facing, shownMotion, moving || arriving ? strideCycles.current * 620 : now - motionSince);
      if (travel > .01 || (now === received && previous.motion !== motion)) onMove();
      if ((t < 1 && travel > .01) || motion === 'dance' || motion === 'bow' || motion === 'wave') raf = requestAnimationFrame(tick);
    }
    tick(received);
    return () => cancelAnimationFrame(raf);
  }, [x, y, facing, motion, acted, onMove, pixel, peer.characterPending, peer.character]);
  return { anchor, sprite };
}
function RemoteActor({ peer, onMove }: { peer: PlazaPeer; onMove: () => void }) {
  const { anchor, sprite } = useRemoteActor(peer, onMove);
  return <Actor look={peer.look} character={peer.character} characterPending={peer.characterPending} name={peer.name} displayFlag={peer.displayFlag} speech={peer.speech} speechId={peer.speechId} peer={peer} anchorRef={anchor} spriteRef={sprite} />;
}

/**
 * What drifts through each map. `fall` comes down from the top (petals, leaves, snow); `float` hangs in the air
 * (dust in sunlight, lantern light, steam, glimmers over water). `wind` is how far a falling piece is carried sideways.
 */
type Mood = { fall?: 'petal' | 'leaf' | 'snow'; falling?: number; wind?: number; float?: 'dust' | 'lantern' | 'steam' | 'glimmer'; floating?: number };
const MOODS: Record<string, Mood> = {
  plaza: { fall: 'petal', falling: 16, wind: 1, float: 'glimmer', floating: 5 },
  garden: { fall: 'petal', falling: 8, wind: .6, float: 'glimmer', floating: 12 },
  hill: { fall: 'petal', falling: 18, wind: 2.2 },
  living: { fall: 'petal', falling: 8, wind: .8, float: 'lantern', floating: 8 },
  learning: { fall: 'petal', falling: 8, wind: .8, float: 'lantern', floating: 6 },
  festival: { fall: 'petal', falling: 10, wind: 1, float: 'lantern', floating: 14 },
  cafe: { float: 'steam', floating: 12 },
  library: { float: 'dust', floating: 16 },
  classroom: { float: 'dust', floating: 12 },
  hall: { float: 'dust', floating: 10 },
  club: { float: 'dust', floating: 8 },
};
const GATE_MOODS: Record<string, Mood> = {
  spring: { fall: 'petal', falling: 16, wind: 1 }, summer: { float: 'glimmer', floating: 16 },
  autumn: { fall: 'leaf', falling: 14, wind: 1.4 }, winter: { fall: 'snow', falling: 26, wind: .5 },
};
// The same piece always gets the same place and pace, so the server's page and the browser's agree.
const scatter = (index: number, salt: number) => { const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453; return value - Math.floor(value); };
/** Light and small things in the air over a map: decoration only, drawn over the students and under the menus. */
function Ambience({ map }: { map: Pick<SceneMap, 'id' | 'image'> }) {
  const mood = map.id === 'gate' ? GATE_MOODS[/(summer|autumn|winter)/.exec(map.image)?.[1] ?? 'spring'] : MOODS[map.id] ?? MOODS.hall;
  const pieces = (kind: string, count: number, slow: number) => Array.from({ length: count }, (_, index) => <i key={kind + index} data-piece={kind} style={{
    left: (scatter(index, 1) * 100).toFixed(1) + '%', top: (scatter(index, 2) * 100).toFixed(1) + '%',
    '--size': (.7 + scatter(index, 3) * .7).toFixed(2), '--drift': ((scatter(index, 4) - .3) * 26 * (mood.wind ?? 1)).toFixed(1) + 'cqw',
    animationDuration: (slow * (.75 + scatter(index, 5) * .7)).toFixed(1) + 's', animationDelay: (-scatter(index, 6) * slow).toFixed(1) + 's' } as CSSProperties} />);
  return <div className={styles.ambience} data-ambience={map.id} aria-hidden="true">
    {mood.fall && pieces(mood.fall, mood.falling ?? 12, mood.fall === 'snow' ? 13 : 11)}
    {mood.float && pieces(mood.float, mood.floating ?? 10, mood.float === 'steam' ? 9 : 7)}
  </div>;
}

const still = () => {};
/** Scripted passers-by who stroll around their own spots. Put it inside the stage; it redraws only itself. */
export function StageCrowd({ scene, cast }: { scene: Pick<SceneMap, 'walkable' | 'nav'>; cast: CrowdMember[] }) {
  const [poses, setPoses] = useState<PlazaPose[]>([]);
  useEffect(() => {
    const crowd = createCrowd(scene, cast.map(member => ({ spot: member.spot, eightWay: !!member.character || member.look.model === 'ken-picnic-v3' })));
    let last = performance.now();
    setPoses(crowd.step(0));
    const walk = window.setInterval(() => {
      const now = performance.now();
      if (!document.hidden) setPoses(crowd.step(Math.min(400, now - last)));
      last = now;
    }, 110);
    return () => window.clearInterval(walk);
  }, [scene, cast]);
  return <>{cast.map((member, index) => poses[index] && <RemoteActor key={member.id} onMove={still}
    peer={{ ...poses[index], id: member.id, name: member.name, displayFlag: member.flag, look: member.look, character: member.character, speech: '' }} />)}</>;
}

// Speech stays in its actor's depth layer. Lift intersecting rectangles starting with
// the student nearest the camera so two simultaneous lines remain legible.
function arrangeSpeech(world: HTMLElement) {
  const elements = world.querySelectorAll<HTMLElement>('[data-plaza-speech]');
  if (!elements.length || !world.style.transform) return;
  // A composited rectangle can lag the final touchmove. Use the camera transform
  // just written by the controller and each student's ground coordinate for X.
  const camera = new DOMMatrixReadOnly(world.style.transform);
  const scale = camera.a, stageWidth = world.parentElement!.clientWidth / scale, pad = 7 / scale;
  const labels = Array.from(elements, element => {
    const rect = element.getBoundingClientRect(), rise = Number(element.dataset.rise || 0);
    const actor = element.closest<HTMLElement>('[data-plaza-player], [data-plaza-peer], [data-plaza-sample]')!;
    const center = Number(actor.dataset.x) + camera.e / scale;
    const width = element.offsetWidth, left = center - width / 2, right = left + width;
    const shift = center >= 0 && center <= stageWidth ? Math.max(pad - left, Math.min(0, stageWidth - pad - right)) : 0;
    return { element, shift, left: left + shift, right: right + shift, top: rect.top / scale + rise, bottom: rect.bottom / scale + rise };
  }).sort((a,b) => b.bottom - a.bottom || a.left - b.left);
  const occupied: { left: number; right: number; top: number; bottom: number }[] = [];
  for (const label of labels) {
    let rise = 0;
    for (const other of occupied) {
      if (label.left < other.right + 5 && label.right > other.left - 5 &&
        label.top - rise < other.bottom + 6 && label.bottom - rise > other.top - 6) {
        rise = Math.ceil(label.bottom - other.top + 6);
      }
    }
    label.element.dataset.rise = String(rise);
    label.element.style.setProperty('--speech-shift', label.shift + 'px');
    label.element.style.translate = label.shift + 'px ' + -rise + 'px';
    occupied.push({ ...label, top: label.top - rise, bottom: label.bottom - rise });
    occupied.sort((a,b) => b.bottom - a.bottom);
  }
}

export function PlazaStage<Id extends string = EntranceId>({ controller, look, character, characterPending, name, displayFlag, speech, speechId, fitting, peers, onPose, onEntrance, onBlocked,
  map = PLAZA_SCENE as unknown as SceneMap<Id>, label, lockedDoors, children }: Props<Id>) {
  const { t } = useUiLanguage();
  const stage = useRef<HTMLDivElement>(null), world = useRef<HTMLDivElement>(null);
  const movementHelpId = useId();
  const player = useRef<HTMLDivElement>(null), sprite = useRef<SpriteHandle>(null), destination = useRef<HTMLSpanElement>(null);
  const playerFrame = useRef<Parameters<SpriteHandle['show']>>(['front', 'idle', 0]);
  const events = useRef({ onPose, onEntrance, onBlocked });
  // The map is shown first; the students are drawn after it and come in softly.
  const ground = useRef<HTMLImageElement>(null);
  const [painted, setPainted] = useState('');
  useLayoutEffect(() => { if (ground.current?.complete) setPainted(map.image); }, [map.image]);
  const pixelKen=useRef(false);
  useLayoutEffect(()=>{ pixelKen.current=!character && look.model==='ken-picnic-v3'; },[look.model, character]);
  const speechWork = useRef({ visible: false, raf: 0 });
  const queueSpeech = useCallback(() => {
    const work = speechWork.current;
    if (work.visible && !work.raf) work.raf = requestAnimationFrame(() => {
      work.raf = 0;
      if (world.current) arrangeSpeech(world.current);
    });
  }, []);
  const peerSpeech = JSON.stringify(peers.filter(peer => peer.speech).map(({ id, speechId: message, speech: line }) => [id, message ?? line]));
  useLayoutEffect(() => {
    const scene = world.current!;
    speechWork.current.visible = !!scene.querySelector('[data-plaza-speech]');
    arrangeSpeech(scene);
  }, [speech, speechId, fitting, peerSpeech]);
  useEffect(() => {
    const work = speechWork.current;
    return () => { cancelAnimationFrame(work.raf); work.raf = 0; };
  }, []);
  useLayoutEffect(() => { events.current = { onPose, onEntrance, onBlocked }; }, [onPose, onEntrance, onBlocked]);
  useLayoutEffect(() => {
    const scene = mountPlaza<Id>({ stage: stage.current!, world: world.current!, player: player.current!, destination: destination.current! },
      (...frame) => { playerFrame.current = frame; sprite.current?.show(...frame); queueSpeech(); },
      id => events.current.onEntrance(id), () => events.current.onBlocked(), pose => events.current.onPose(pose), queueSpeech,
      () => pixelKen.current, map);
    controller.current = scene;
    return () => { controller.current = null; scene.destroy(); };
  }, [controller, queueSpeech, map]);
  // The player can turn or sit before their avatar finishes loading.
  useLayoutEffect(() => { sprite.current?.show(...playerFrame.current); }, [characterPending, character, look.model]);

  return <UiCopy><div ref={stage} className={styles.stage} data-plaza-stage="" tabIndex={0} role="region" style={{ backgroundImage: 'linear-gradient(#1d3327d9, #1d3327d9), url(' + map.image + ')' }}
    aria-label={label ?? 'Campus Plaza · 바닥을 눌러 이동 · Click to walk, drag to look around, or use arrow keys'}
    aria-describedby={movementHelpId}>
    <span id={movementHelpId} className="sr-only">{t('Double-click or double-tap the ground to run. With the arrow keys or WASD, press the same key twice and hold the second press.', '바닥을 빠르게 두 번 누르면 그곳까지 뛰어가요. 방향키나 WASD로 달리려면 같은 키를 빠르게 두 번 누르세요. 두 번째는 길게 누르세요.')}</span>
    <div ref={world} className={styles.world} data-plaza-world="" data-map={map.id} data-map-ready={painted === map.image ? '' : undefined} style={{ width: map.world.width, height: map.world.height }}>
      <img ref={ground} className={styles.ground} src={map.image} alt="" draggable={false} fetchPriority="high" onLoad={() => setPainted(map.image)} onError={() => setPainted(map.image)} />
      {map.scenery.map(object => <div key={object.id} className={styles.scenery} data-depth={object.id} aria-hidden="true"
        style={{ zIndex: object.depth * 10, backgroundImage: 'url(' + map.image + ')', clipPath: 'polygon(' + object.outline.map(([x,y]) => x + 'px ' + y + 'px').join(',') + ')' }} />)}
      {children}
      {Object.values<SceneMap<Id>['entrances'][Id]>(map.entrances).map(door => <DoorGuide key={door.id} door={door} locked={!!lockedDoors?.includes(door.id)} name={t(door.en, door.ko)} />)}
      {Object.values<SceneMap<Id>['entrances'][Id]>(map.entrances).map(door => <button type="button" key={door.id} data-entrance={door.id} className={styles.threshold}
        style={{ left: door.x, top: door.y }} aria-label={t('Walk to ' + door.en, door.ko + ' · Walk to ' + door.en)}
        onClick={event => { if (event.detail === 0) controller.current?.walkTo(door); }} />)}
      <span ref={destination} hidden className={styles.destination} aria-hidden="true" />
      {animalsForMap(map.id).map(animal => animal.species === 'bird'
        ? <CampusBirds key={animal.id} animal={animal} />
        : <CampusAnimalActor key={animal.id} animal={animal} map={map} />)}
      {peers.map(peer => <RemoteActor key={peer.id} peer={peer} onMove={queueSpeech} />)}
      {fitting && <Actor look={modelLook(look.model === 'hana' ? 'ken' : 'hana')} name={look.model === 'hana' ? 'Ken' : 'Hana'} sample speech="같이 카페에 갈까요?" />}
      <Actor anchorRef={player} spriteRef={sprite} start={map.spawn} look={look} character={character} characterPending={characterPending} name={name} displayFlag={displayFlag} speech={speech || (fitting ? '안녕하세요!' : '')} speechId={speechId} />
    </div>
    <Ambience map={map} />
  </div></UiCopy>;
}
