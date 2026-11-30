'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { useUiLanguage } from '@/lib/i18n/language';

/* eslint-disable @next/next/no-img-element -- These WebP textures have a fixed world-space size and are packed for the renderer. */
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, type RefObject, type MutableRefObject } from 'react';
import { BLOSSOM, CAFE_TREE, ENTRANCES, FITTING_SPOT, SCENERY, SPAWN, WORLD, type EntranceId } from '@/lib/campus/plaza-map';
import { modelLook, type AvatarLook, type PlazaPose } from '@/lib/campus/plaza-avatar';
import { mountPlaza, pixelStride, type PlazaController } from './plaza-controller';
import { AvatarSprite, type SpriteHandle } from './PlazaAvatar';
import { ProfileFlag } from '@/components/shared/ProfileFlag';
import styles from './Plaza.module.css';

export type PlazaPeer = PlazaPose & { id: string; name: string; displayFlag: string; look: AvatarLook; speech: string; speechId?: string };
type Props = {
  controller: MutableRefObject<PlazaController | null>; look: AvatarLook; name: string; displayFlag: string; fitting: boolean; speech: string; speechId?: string;
  peers: PlazaPeer[]; onPose: (pose: PlazaPose) => void;
  onEntrance: (id: EntranceId | null) => void; onBlocked: () => void;
};

function Actor({ look, name, displayFlag, sample, speech, speechId, peer, anchorRef, spriteRef }: {
  look: AvatarLook; name: string; displayFlag?: string; sample?: boolean; speech: string; speechId?: string; peer?: PlazaPeer;
  anchorRef?: RefObject<HTMLDivElement>; spriteRef?: RefObject<SpriteHandle>;
}) {
  const foot = useRef(peer || (sample ? FITTING_SPOT : SPAWN)).current;
  return <UiCopy><div ref={anchorRef} className={styles.actor} data-plaza-player={sample || peer ? undefined : ''} data-plaza-sample={sample ? '' : undefined} data-plaza-peer={peer?.id} data-x={foot.x} data-y={foot.y}
    style={{ transform: 'translate(' + foot.x + 'px,' + foot.y + 'px)', zIndex: Math.round(foot.y * 10) }}>
    <i className={styles.footShadow} />
    <div className={styles.figure}>
      <AvatarSprite ref={spriteRef} className={styles.sprite} look={look} trackCrown animateIdle />
      <div className={styles.nameStack}>
        {speech && <span key={speechId ?? speech} className={styles.bubble} data-plaza-speech="" data-message-id={speechId} translate="no" dir="auto">{speech}</span>}
        <span className={sample ? styles.sampleTag : styles.nameTag} data-plaza-name-tag="">
          <ProfileFlag flag={displayFlag} symbolOnly /><span className={styles.nickname} translate="no">{name}</span>{sample && <small>검수용</small>}
        </span>
      </div>
    </div>
  </div></UiCopy>;
}

function RemoteActor({ peer, onMove }: { peer: PlazaPeer; onMove: () => void }) {
  const anchor = useRef<HTMLDivElement>(null), sprite = useRef<SpriteHandle>(null);
  const shown = useRef({ x: peer.x, y: peer.y });
  const pixelPhase=useRef(0);
  const pixel=peer.look.model==='ken-picnic-v3';
  const clock = useRef({ received: 0, motion: peer.motion, motionSince: 0 });
  const { x, y, facing, motion } = peer;
  useLayoutEffect(() => {
    const el = anchor.current!, start = { ...shown.current }, received = performance.now();
    const previous = clock.current;
    const travel = Math.hypot(start.x - x, start.y - y);
    const maxInterval = previous.motion === 'walk' && motion === 'walk' ? 500 : 180;
    const duration = previous.received && travel < 250 ? Math.min(maxInterval, Math.max(65, received - previous.received)) : 0;
    const motionSince = previous.motion === motion && previous.motionSince ? previous.motionSince : received;
    clock.current = { received, motion, motionSince };
    let raf = 0;
    function tick(now: number) {
      const t = duration ? Math.min(1, (now - received) / duration) : 1;
      const current = { x: start.x + (x - start.x) * t, y: start.y + (y - start.y) * t };
      if (pixel && motion==='walk') pixelPhase.current+=Math.hypot(current.x-shown.current.x,(current.y-shown.current.y)/.82)/pixelStride(facing);
      shown.current = current;
      el.style.transform = 'translate3d(' + current.x + 'px,' + current.y + 'px,0)';
      el.style.zIndex = String(Math.round(current.y * 10));
      el.dataset.x = current.x.toFixed(2);
      el.dataset.y = current.y.toFixed(2);
      el.dataset.motion = motion;
      el.dataset.facing = facing;
      sprite.current?.show(facing, motion, pixel && motion==='walk' ? pixelPhase.current*620 : now - motionSince);
      if (travel > .01 || (now === received && previous.motion !== motion)) onMove();
      if ((t < 1 && travel > .01) || motion === 'walk' || motion === 'dance' || motion === 'bow' || motion === 'wave') raf = requestAnimationFrame(tick);
    }
    tick(received);
    return () => cancelAnimationFrame(raf);
  }, [x, y, facing, motion, onMove,pixel]);
  return <Actor look={peer.look} name={peer.name} displayFlag={peer.displayFlag} speech={peer.speech} speechId={peer.speechId} peer={peer} anchorRef={anchor} spriteRef={sprite} />;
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

export function PlazaStage({ controller, look, name, displayFlag, speech, speechId, fitting, peers, onPose, onEntrance, onBlocked }: Props) {
  const { t } = useUiLanguage();
  const stage = useRef<HTMLDivElement>(null), world = useRef<HTMLDivElement>(null);
  const player = useRef<HTMLDivElement>(null), sprite = useRef<SpriteHandle>(null), destination = useRef<HTMLSpanElement>(null);
  const events = useRef({ onPose, onEntrance, onBlocked });
  const currentModel=useRef(look.model);
  useLayoutEffect(()=>{ currentModel.current=look.model; },[look.model]);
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
  useEffect(() => {
    const scene = mountPlaza({ stage: stage.current!, world: world.current!, player: player.current!, destination: destination.current! },
      (facing, motion, time) => { sprite.current?.show(facing, motion, time); queueSpeech(); },
      id => events.current.onEntrance(id), () => events.current.onBlocked(), pose => events.current.onPose(pose), queueSpeech,
      ()=>currentModel.current==='ken-picnic-v3');
    controller.current = scene;
    return () => { controller.current = null; scene.destroy(); };
  }, [controller, queueSpeech]);

  return <UiCopy><div ref={stage} className={styles.stage} data-plaza-stage="" tabIndex={0} role="region"
    aria-label="Campus Plaza · 바닥을 눌러 이동 · Click to walk, drag to look around, or use arrow keys">
    <div ref={world} className={styles.world} data-plaza-world="" style={{ width: WORLD.width, height: WORLD.height }}>
      <img className={styles.ground} src="/campus/plaza/courtyard.webp" alt="" draggable={false} fetchPriority="high" />
      {[BLOSSOM, CAFE_TREE].map((tree, i) => <Fragment key={tree.x}>
        <i className={styles.treeShadow} style={{ left: tree.x, top: tree.y, width: tree.width * .73, height: tree.height * .26 }} />
        <img data-depth={i === 0 ? 'blossom' : 'cafe-blossom'} className={styles.blossom} src="/campus/plaza/cherry.webp" alt="" draggable={false}
          style={{ left: tree.x - tree.width / 2, top: tree.y - tree.height, width: tree.width, height: tree.height, zIndex: tree.y * 10, scale: i ? '-1 1' : undefined }} />
      </Fragment>)}
      {SCENERY.map(object => <div key={object.id} className={styles.scenery} aria-hidden="true"
        style={{ zIndex: object.depth * 10, clipPath: 'polygon(' + object.outline.map(([x,y]) => x + 'px ' + y + 'px').join(',') + ')' }} />)}
      <img className={styles.fountainFront} src="/campus/plaza/fountain.webp" data-depth="fountain" alt="" draggable={false} />
      {Object.values(ENTRANCES).map(door => <button type="button" key={door.id} data-entrance={door.id} className={styles.threshold}
        style={{ left: door.x, top: door.y }} aria-label={t('Walk to ' + door.en, door.ko + ' · Walk to ' + door.en)}
        onClick={event => { if (event.detail === 0) controller.current?.walkTo(door); }} />)}
      <span ref={destination} hidden className={styles.destination} aria-hidden="true" />
      {peers.map(peer => <RemoteActor key={peer.id} peer={peer} onMove={queueSpeech} />)}
      {fitting && <Actor look={modelLook(look.model === 'hana' ? 'ken' : 'hana')} name={look.model === 'hana' ? 'Ken' : 'Hana'} sample speech="같이 카페에 갈까요?" />}
      <Actor anchorRef={player} spriteRef={sprite} look={look} name={name} displayFlag={displayFlag} speech={speech || (fitting ? '안녕하세요!' : '')} speechId={speechId} />
    </div>
  </div></UiCopy>;
}
