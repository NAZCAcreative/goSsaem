import { inPolygon, type EntranceId, type Point } from '@/lib/campus/plaza-map';
import { PLAZA_SCENE, type SceneMap } from '@/lib/campus/scene-map';
import type { Facing, Motion, PlazaPose } from '@/lib/campus/plaza-avatar';
import { headingAt } from '@/lib/campus/plaza-avatar';

type Action = Extract<Motion, 'wave' | 'bow' | 'dance'>;
const actionDuration: Record<Action, number> = { wave: 1700, bow: 1450, dance: 2600 };
type Nodes = { stage: HTMLElement; world: HTMLElement; player: HTMLElement; destination: HTMLElement };
const DIRECTIONS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1],
};
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const DOUBLE_TAP_MS = 320;
const DOUBLE_TAP_RADIUS = 16; // CSS pixels, independent of the map zoom.
const RUN_SPEED_MULTIPLIER = 1.8;
export const WALK_STRIDE = 64;

// Measured ground travel for two planted shoes from the 128 px exposures, in world units.
export function pixelStride(facing: Facing) {
  if (facing==='left' || facing==='right') return 80;
  if (facing==='front' || facing==='back') return 32;
  return 56;
}

/** The viewport has one transform. Picking reads its *displayed* rectangle, even during a camera pan. */

export function mountPlaza<Id extends string = EntranceId>(nodes: Nodes, showFrame: (facing: Facing, motion: Motion, time: number) => void,
  onEntrance: (id: Id | null) => void, onBlocked: () => void, onPose: (pose: PlazaPose) => void, onCamera: () => void,
  usesPixelKen: () => boolean = () => false, map: SceneMap<Id> = PLAZA_SCENE as unknown as SceneMap<Id>) {
  const { stage, world, player, destination } = nodes;
  const { world: WORLD, spawn: SPAWN, entrances: ENTRANCES, scenery: SCENERY, greeting: FOUNTAIN_GREETING, walkable, entranceAt } = map;
  const { clearSegment, routeTo } = map.nav;
  let position: Point = { ...SPAWN };
  let facing: Facing = 'front', action: Action = 'wave', actionStarted = -Infinity;
  let seated = false;
  /** Where the student stood before sitting on furniture, which is not floor. They stand up there again. */
  let perch: Point | null = null;
  /** The seat being walked onto; they sit down on reaching it. */
  let sitting: Facing | null = null;
  function leaveSeat() { if (perch) { position = perch; perch = null; } }
  let waveOnArrival=false;
  let lastPose: PlazaPose | undefined, lastPublished = -Infinity;
  let path: Point[] = [], nearby: Id | null = null;
  const keys = new Set<string>();
  let lastDirectionTap: { code: string; at: number } | null = null;
  let runningKey: string | null = null;
  let runningPath = false;
  type MapTap = { x: number; y: number; at: number; quick: boolean; pointerType: string; target: Point; door: Id | null };
  let lastMapTap: MapTap | null = null, pendingMouseTap: MapTap | null = null;
  let width = 0, height = 0, scale = 1, zoom = 1;
  let left = 0, top = 0, following = true;
  let drag: { pointer: number; x: number; y: number; started: number; left: number; top: number; moved: boolean; door?: Id } | null = null;
  const abort = new AbortController();
  const signal = abort.signal;
  let raf = 0, previousTime = 0, walkingTime = 0, strideDistance = 0, pixelCycles = 0;
  function followLeft() {
    const nearStart = clamp(1 - Math.hypot(position.x - SPAWN.x, position.y - SPAWN.y) / 300, 0, 1);
    const focus = position.x - (width < 600 ? 88 * nearStart : 0);
    return clamp(width / 2 - focus * scale, Math.min(0, width - WORLD.width * scale), 0);
  }
  function followTop() {
    return clamp(height * (map.followHeight ?? .68) - position.y * scale, Math.min(0, height - WORLD.height * scale), 0);
  }
  function camera(blend = 1) {
    const minLeft = Math.min(0, width - WORLD.width * scale);
    const minTop = Math.min(0, height - WORLD.height * scale);
    if (following) {
      const targetLeft = followLeft();
      const targetTop = followTop();
      left += (targetLeft - left) * blend;
      top += (targetTop - top) * blend;
    }
    left = clamp(left, minLeft, 0);
    top = clamp(top, minTop, 0);
    world.style.transform = 'translate3d(' + left.toFixed(2) + 'px,' + top.toFixed(2) + 'px,0) scale(' + scale + ')';
    onCamera();
  }

  function resize() {
    lastMapTap = null;
    width = stage.clientWidth; height = stage.clientHeight;
    // The map always covers the whole stage, so no empty band shows under it; on a tall phone the camera follows the character.
    const cover = Math.max(width / WORLD.width, height / WORLD.height);
    scale = cover * Math.max(1, zoom);
    world.style.setProperty('--speech-width', Math.max(0, width - 14) / scale + 'px');
    if (scale > 0) world.style.setProperty('--animal-hit-size', 44 / scale + 'px');
    camera();
  }

  function render(moving: boolean, now: number) {
    player.style.transform = 'translate3d(' + position.x.toFixed(2) + 'px,' + position.y.toFixed(2) + 'px,0)';
    player.style.zIndex = String(Math.round(position.y * 10));
    player.dataset.x = position.x.toFixed(2);
    player.dataset.y = position.y.toFixed(2);
    const performing = now - actionStarted < actionDuration[action] && !moving;
    const motion: Motion = moving ? (runningKey || runningPath ? 'run' : 'walk') : seated ? 'sit' : performing ? action : 'idle';
    player.dataset.motion = motion;
    player.dataset.facing = facing;
    showFrame(facing, motion, performing ? now - actionStarted : walkingTime);
    const moved = lastPose?.x !== position.x || lastPose?.y !== position.y;
    if (lastPose?.facing !== facing || lastPose?.motion !== motion || (moved && now - lastPublished >= 72)) {
      lastPose = { ...position, facing, motion };
      lastPublished = now;
      onPose(lastPose);
    }
    const next = entranceAt(position);
    if (next !== nearby) { nearby = next; onEntrance(next); }
  }

  function resetInput() {
    keys.clear();
    runningKey = null;
    lastDirectionTap = null;
    lastMapTap = null;
    pendingMouseTap = null;
  }
  function stopPath() {
    path = [];
    sitting = null;
    runningPath = false;
    waveOnArrival=false;
    destination.hidden = true;
  }
  function walkTo(target: Point, run = false) {
    waveOnArrival=false;
    const route = routeTo(perch ?? position, target);
    if (!route) { onBlocked(); return false; }
    // Getting up, they step off the seat to where they stood before, then walk on.
    path = perch ? [perch, ...route] : route;
    perch = null;
    sitting = null;
    resetInput();
    runningPath = run;
    seated = false;
    actionStarted = -Infinity;
    following = true;
    destination.style.left = target.x + 'px';
    destination.style.top = target.y + 'px';
    destination.hidden = false;
    return true;
  }
  function perform(nextAction: Action) {
    stopPath();
    resetInput();
    leaveSeat();
    seated = false;
    action = nextAction;
    actionStarted = performance.now();
    render(false, actionStarted);
    // Others in a shared room see the motion start, also when it is the same one again.
    window.dispatchEvent(new CustomEvent('campus-perform', { detail: nextAction }));
  }
  function wave() { perform('wave'); }
  function toggleSit() {
    // Next to a cushion, sitting down means sitting on it.
    const seat = seated || perch ? undefined : map.seats?.find(spot => Math.hypot(spot.x - position.x, (spot.y - position.y) / .82) < 90);
    if (seat) { sitAt(seat, seat.facing); return; }
    stopPath();
    resetInput();
    actionStarted = -Infinity;
    leaveSeat();
    seated = !seated;
    render(false, performance.now());
  }
  /** Sit on a cushion or a bench, which the walking floor does not cover. */
  function sitAt(seat: Point, toward: Facing) {
    stopPath();
    resetInput();
    actionStarted = -Infinity;
    seated = false;
    perch ??= position;
    // The last step goes onto the seat itself, at walking pace, and only then do they sit.
    path = [{ x: seat.x, y: seat.y }];
    sitting = toward;
    following = true;
  }
  function placeAt(point: Point & Partial<Pick<PlazaPose, 'motion' | 'facing'>>) {
    if (!walkable(point)) return;
    resetInput(); stopPath();
    perch = null;
    position = { x: point.x, y: point.y };
    seated = point.motion === 'sit';
    facing = point.facing ?? 'front';
    actionStarted = -Infinity;
    lastPublished = -Infinity;
    following = true;
    render(false, performance.now());
    camera();
  }
  function navigate(dt: number) {
    const before = position;
    const budget = dt * (usesPixelKen() ? .16 : .24) * (runningKey || runningPath ? RUN_SPEED_MULTIPLIER : 1);
    if (keys.size) {
      let dx = 0, dy = 0;
      for (const code of keys) { dx += DIRECTIONS[code][0]; dy += DIRECTIONS[code][1]; }
      const length = Math.hypot(dx, dy);
      if (length) {
        dx *= budget / length; dy *= budget * 0.82 / length;
        const target = { x: position.x + dx, y: position.y + dy };
        if (clearSegment(position, target)) position = target;
        else if (dx && clearSegment(position, { x: target.x, y: position.y })) position = { x: target.x, y: position.y };
        else if (dy && clearSegment(position, { x: position.x, y: target.y })) position = { x: position.x, y: target.y };
      }
    } else {
      const last=path.length===1 ? path[0] : null;
      const approach=last ? Math.hypot(last.x-position.x,(last.y-position.y)/.82) : Infinity;
      let remaining = Math.min(budget, approach*(1-Math.exp(-dt/60))+.035*dt);
      while (path.length && remaining > 0) {
        const target = path[0], dx = target.x - position.x, dy = target.y - position.y;
        const distance = Math.hypot(dx, dy / 0.82);
        if (distance <= remaining) { position = target; path.shift(); remaining -= distance; }
        else {
          position = { x: position.x + dx * remaining / distance, y: position.y + dy * remaining / distance };
          remaining = 0;
        }
      }
      if (!path.length) destination.hidden = true;
    }
    const dx = position.x - before.x, dy = position.y - before.y;
    if (Math.abs(dx) + Math.abs(dy) < 0.01) return false;
    const distance=Math.hypot(dx,dy/.82);
    facing = headingAt(Math.atan2(dx, dy) * 180 / Math.PI);
    if (usesPixelKen()) {
      pixelCycles+=distance/pixelStride(facing);
      walkingTime=pixelCycles*620;
      return true;
    }
    strideDistance+=distance;
    const remaining=path.length===1 ? Math.hypot(path[0].x-position.x,(path[0].y-position.y)/.82) : Infinity;
    // Shorten the last swing to a planted step. Animation distance comes from the
    // accepted movement, including collision slides and the slower approach.
    const phase=strideDistance/WALK_STRIDE;
    const planted=Math.round(phase*2)/2;
    const blend=keys.size ? 1 : path.length ? Math.min(1,remaining/(WALK_STRIDE*.25)) : 0;
    walkingTime=(planted+(phase-planted)*blend)*620;
    return true;
  }

  function frame(now: number) {
    const dt = Math.min(55, now - (previousTime || now));
    previousTime = now;
    const moving = (keys.size > 0 || path.length > 0) && navigate(dt);
    if (moving && !stage.hasAttribute('data-explored')) stage.dataset.explored = '';
    if (moving || player.dataset.motion !== (seated ? 'sit' : 'idle') || now - actionStarted < actionDuration[action]) render(moving, now);
    if (sitting && !path.length) { facing = sitting; sitting = null; seated = true; render(false, now); }
    if (waveOnArrival && !moving && !path.length) perform('wave');
    if (following && (moving || Math.abs(left - followLeft()) > 0.03 ||
      Math.abs(top - followTop()) > 0.03)) camera(1 - Math.exp(-dt / 85));
    raf = requestAnimationFrame(frame);
  }

  function moveOnTap(tap: MapTap, event: MouseEvent) {
    const previous = lastMapTap;
    lastMapTap = null;
    const plain = !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;
    const doubleTap = plain && previous !== null && previous.pointerType === tap.pointerType
      && (event.detail === 2 || (tap.quick && previous.quick && tap.at - previous.at <= DOUBLE_TAP_MS
        && Math.hypot(tap.x - previous.x, tap.y - previous.y) <= DOUBLE_TAP_RADIUS));
    // Following the player can slide the map under the pointer between the two taps.
    const { target, door } = doubleTap ? previous : tap;
    if (!door && SCENERY.some(object => inPolygon(target, object.outline))) onBlocked();
    else if (walkTo(door ? ENTRANCES[door] : target, doubleTap) && plain && !doubleTap) lastMapTap = tap;
  }
  stage.addEventListener('pointerdown', event => {
    lastDirectionTap = null;
    pendingMouseTap = null;
    if (event.target instanceof Element && event.target.closest('[data-campus-animal], [data-animal-play], [data-animal-toy], [data-campus-person]')) {
      lastMapTap = null;
      return;
    }
    if (!event.isPrimary || event.button !== 0) {
      lastMapTap = null;
      if (!event.isPrimary) drag = null;
      return;
    }
    const door = (event.target as HTMLElement).closest<HTMLElement>('[data-entrance]')?.dataset.entrance as Id | undefined;
    drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY, started: event.timeStamp, left, top, moved: false, door };
    stage.setPointerCapture(event.pointerId);
    stage.focus({ preventScroll: true });
  }, { signal });
  stage.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.pointer) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 7) return;
    drag.moved = true;
    lastMapTap = null;
    following = false;
    left = drag.left + dx; top = drag.top + dy;
    camera();
  }, { signal });
  stage.addEventListener('pointerup', event => {
    if (!drag || event.pointerId !== drag.pointer) return;
    if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 7) {
      const rect = world.getBoundingClientRect();
      const target = { x: (event.clientX - rect.left) * WORLD.width / rect.width, y: (event.clientY - rect.top) * WORLD.height / rect.height };
      const tap: MapTap = { x: event.clientX, y: event.clientY, at: event.timeStamp, quick: event.timeStamp - drag.started <= DOUBLE_TAP_MS,
        pointerType: event.pointerType, target, door: drag.door ?? entranceAt(target) };
      // Mouse click carries the system double-click count; touch can act immediately on release.
      if (event.pointerType === 'mouse') pendingMouseTap = tap;
      else moveOnTap(tap, event);
    } else {
      lastMapTap = null;
    }
    drag = null;
  }, { signal });
  stage.addEventListener('click', event => {
    const tap = pendingMouseTap;
    pendingMouseTap = null;
    if (tap && event.detail > 0) moveOnTap(tap, event);
  }, { signal });
  // A double press gets a seated figure up, as C does.
  stage.addEventListener('dblclick', () => { if (seated) toggleSit(); }, { signal });
  stage.addEventListener('focusin', event => {
    const animal = event.target;
    if (!(animal instanceof HTMLElement) || !animal.matches(':is([data-campus-animal], [data-animal-toy]):focus-visible')) return;
    following = false;
    left = width / 2 - animal.offsetLeft * scale;
    top = height / 2 - (animal.offsetTop - animal.offsetHeight / 2) * scale;
    camera();
  }, { signal });
  function cancelPointer(event: PointerEvent) {
    // Normal pointerup releases capture too. Preserve the completed tap in that case.
    if (drag?.pointer !== event.pointerId) return;
    drag = null;
    lastMapTap = null;
  }
  stage.addEventListener('pointercancel', cancelPointer, { signal });
  stage.addEventListener('lostpointercapture', cancelPointer, { signal });

  window.addEventListener('keydown', event => {
    const target = event.target, ownDialog = stage.closest('dialog, [role="dialog"]');
    lastMapTap = null;
    if (!DIRECTIONS[event.code] || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) lastDirectionTap = null;
    if (!(target instanceof HTMLElement) || (target !== document.body && !target.closest('[data-campus-plaza]'))) return;
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.metaKey || event.ctrlKey || event.altKey || target.isContentEditable ||
      target.closest('input, textarea, select, [role="textbox"]') || (target.closest('dialog, [role="dialog"]') ?? ownDialog) !== ownDialog) return;
    // A map shown inside a dialog is played there; any dialog opened over the map takes the keys.
    // A closed slide-over panel stays in the page, hidden from everyone.
    const dialogs = Array.from(document.querySelectorAll('dialog[open], [role="dialog"][aria-modal="true"]:not([hidden])'))
      .filter(dialog => !dialog.closest('[aria-hidden="true"]'));
    if (dialogs.length && dialogs[dialogs.length - 1] !== ownDialog) return;
    // Enter opens the chat, C sits down or stands up, Space hops. A focused button keeps its own Enter and Space.
    const onControl = !!target.closest('button, a, summary, [role="button"], [role="link"]');
    if (event.key === 'Enter' && !event.shiftKey && !onControl) {
      event.preventDefault();
      if (!event.repeat) {
        stopPath();
        resetInput();
        window.dispatchEvent(new CustomEvent('campus-chat'));
      }
      return;
    }
    if (event.code === 'KeyC') { event.preventDefault(); if (!event.repeat) toggleSit(); return; }
    if (event.code === 'Space' && !onControl) {
      event.preventDefault();
      const figure = stage.querySelector<HTMLElement>('[data-plaza-player]');
      if (!event.repeat && figure && !seated && !figure.hasAttribute('data-jump')) {
        figure.setAttribute('data-jump', '');
        window.setTimeout(() => figure.removeAttribute('data-jump'), 600);
        window.dispatchEvent(new CustomEvent('campus-jump'));
      }
      return;
    }
    // 1, 2 and 3 ask for a wave, a bow and a dance. The map's own screen decides what goes with the motion.
    const emote = ({ Digit1: 'wave', Digit2: 'bow', Digit3: 'dance', Numpad1: 'wave', Numpad2: 'bow', Numpad3: 'dance' } as Record<string, Action>)[event.code];
    if (emote && !event.shiftKey && !onControl) {
      event.preventDefault();
      if (!event.repeat) window.dispatchEvent(new CustomEvent('campus-action', { detail: emote }));
      return;
    }
    if (!DIRECTIONS[event.code] || (map.arrowsOnly && !event.code.startsWith('Arrow'))) return;
    event.preventDefault();
    if (event.repeat || keys.has(event.code)) return;
    if (lastDirectionTap?.code === event.code && event.timeStamp - lastDirectionTap.at <= DOUBLE_TAP_MS) {
      runningKey = event.code;
      lastDirectionTap = null;
    } else {
      lastDirectionTap = event.shiftKey ? null : { code: event.code, at: event.timeStamp };
    }
    stopPath(); keys.add(event.code); following = true; actionStarted = -Infinity;
    leaveSeat();
    seated = false;
  }, { signal });
  window.addEventListener('keyup', event => {
    keys.delete(event.code);
    if (runningKey === event.code) runningKey = null;
  }, { signal });
  function releaseControls() {
    resetInput();
    runningPath = false;
    drag = null;
    previousTime = 0;
  }
  window.addEventListener('blur', releaseControls, { signal });
  document.addEventListener('visibilitychange', releaseControls, { signal });
  document.addEventListener('focusin', event => {
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select, dialog, [role="dialog"]'))) resetInput();
  }, { signal });
  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  resize();
  render(false, 0);
  raf = requestAnimationFrame(frame);
  return {
    walkTo, wave, perform, toggleSit, sitAt, placeAt,
    greetAtFountain() {
      walkTo(FOUNTAIN_GREETING);
      waveOnArrival=path.length>0 || Math.hypot(position.x-FOUNTAIN_GREETING.x,position.y-FOUNTAIN_GREETING.y)<1;
    },
    recenter() { lastMapTap = null; following = true; camera(); stage.focus({ preventScroll: true }); },
    setZoom(value: number) { zoom = value; following = true; resize(); },
    suspend() { resetInput(); stopPath(); drag = null; },
    destroy() { abort.abort(); observer.disconnect(); cancelAnimationFrame(raf); },
  };
}
export type PlazaController = ReturnType<typeof mountPlaza<string>>;
