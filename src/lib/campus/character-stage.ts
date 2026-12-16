import { loadAvatarBuilds, shownBody } from './avatar-builds';
import type { CharacterLook } from './character-look';
import { isMovingMotion, plazaFacings, type Facing, type Motion } from './plaza-avatar';

import type { CharacterObject, ModelLook } from './character3d/clay3d';

/** Browser-only: draws the code-built character. The 3D module loads on first use, so pages that never show one stay light. */
type Kit = typeof import('./character3d/clay3d');
let loading: Promise<Kit> | undefined;
// Which builds are open is asked along with it, so every character drawn afterwards has the right one.
export const loadCharacterKit = () => (loading ??= Promise.all([import('./character3d/clay3d'), loadAvatarBuilds()]).then(([kit]) => kit));

export type PortraitView = 'full' | 'bust' | 'face' | 'bag' | 'build' | 'hair';
export type CharacterView = PortraitView | 'map';

export function bagPreviewYaw(bag: CharacterLook['bag']) {
  return bag === 'crossbag' ? -.48 : Math.PI - .18;
}

export function modelLook(kit: Kit, look: CharacterLook): ModelLook {
  const c = kit.CHOICES;
  return { skin: c.skin[look.skin], hair: look.hair, hairColor: c.hairColor[look.hairColor], outfit: look.outfit, palette: c.palette[look.palette],
    eyes: look.eyes, eyeColor: c.eyeColor[look.eyeColor], brows: look.brows, face: look.face, gender: look.gender,
    body: shownBody(look.body) === 'idol' ? 'idol' : undefined, hat: look.hat, glasses: look.glasses, bag: look.bag, effect: look.effect };
}

/** Where the camera looks, how much it shows and from how high. `map` is one fixed frame for every character, so sizes compare on the campus. */
function framing(tall: boolean, head: number, view: CharacterView, crown = head + 1) {
  if (view === 'map') return { y: 1.92, half: 1.98, pitch: 22 };
  if (view === 'build') return { y: 1.72, half: 1.9, pitch: 7 };
  if (view === 'hair') {
    const chin = head - (tall ? .72 : .90), top = crown + .15;
    return { y: (top + chin) / 2, half: (top - chin) / 2 + .07, pitch: 6 };
  }
  if (view === 'bag') return { y: head - 1.16, half: .85, pitch: 8 };
  if (view === 'face') return { y: head - .02, half: tall ? .6 : .78, pitch: 4 };
  if (view === 'bust') return { y: head + .12, half: tall ? .98 : 1.2, pitch: 6 };
  // Fit the hat as well as the body. A little space above the crown accommodates a wave.
  return { y: crown / 2, half: crown * .58 + .05, pitch: 7 };
}

export type CharacterStage = {
  /** Replaces the character on the stage and aims the camera for it. */
  show(look: CharacterLook, view: CharacterView): CharacterObject;
  /** Sets the picture size in CSS pixels. */
  resize(width: number, height: number): void;
  render(): void;
  dispose(): void;
  /** For a stage that draws many characters in turn: builds one without showing it, draws it alone, and lets it go. */
  make(look: CharacterLook): CharacterObject & { userData: { tall?: boolean } };
  draw(character: CharacterObject, view: CharacterView): void;
  free(character: CharacterObject): void;
};

/** A stage for one character on a transparent background, lit like the campus. `ground` adds a soft shadow under the feet. */
export function createCharacterStage(kit: Kit, canvas: HTMLCanvasElement, ground = false): CharacterStage {
  const { THREE } = kit;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: !ground });
  renderer.setPixelRatio(ground ? Math.min(2, window.devicePixelRatio || 1) : 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 100);
  scene.add(new THREE.HemisphereLight(0xfff3e4, 0xc2a090, 1.05));
  const key = new THREE.DirectionalLight(0xfff1dc, 2.0); key.position.set(-3.5, 16, 7); scene.add(key);
  const fill = new THREE.DirectionalLight(0xdfe9ff, .5); fill.position.set(6, 3, 5); scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffe2c4, .8); rim.position.set(2, 5, -8); scene.add(rim);
  // The character always shades itself: a fringe, a hat brim and a chin throw their shadow on the skin below.
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 8; key.shadow.bias = -.0006; key.shadow.normalBias = .03;
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 6, bottom: -4 });
  if (ground) {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ opacity: .16 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  }
  let character: CharacterObject | undefined, frame = { y: 1.6, half: 1.95, pitch: 12 }, size = { width: 1, height: 1 };
  const crowns = new WeakMap<CharacterObject, number>();
  function frameFor(actor: CharacterObject, tall: boolean, view: CharacterView) {
    if ((view === 'full' || view === 'hair') && !crowns.has(actor)) crowns.set(actor, new THREE.Box3().setFromObject(actor, true).max.y);
    return framing(tall, actor.userData.head, view, crowns.get(actor));
  }
  // Materials are shared between characters, so only a character's own shapes are released.
  const release = () => { if (character) { scene.remove(character); character.traverse(part => { if (part.isMesh) part.geometry?.dispose(); }); character = undefined; } };
  function aim() {
    const halfH = frame.half, halfW = halfH * size.width / Math.max(1, size.height), pitch = frame.pitch * Math.PI / 180;
    Object.assign(camera, { left: -halfW, right: halfW, top: halfH, bottom: -halfH }); camera.updateProjectionMatrix();
    camera.position.set(0, frame.y + Math.sin(pitch) * 30, Math.cos(pitch) * 30); camera.lookAt(0, frame.y, 0);
  }
  return {
    show(look, view) {
      release();
      character = kit.makeCharacter(modelLook(kit, look));
      scene.add(character); frame = frameFor(character, shownBody(look.body) === 'idol', view); aim();
      return character;
    },
    resize(width, height) { size = { width, height }; renderer.setSize(width, height, false); aim(); },
    render: () => renderer.render(scene, camera),
    dispose() { release(); renderer.dispose(); },
    make(look) { const made = kit.makeCharacter(modelLook(kit, look)); (made.userData as { tall?: boolean }).tall = shownBody(look.body) === 'idol'; return made; },
    draw(made, view) {
      release();
      const next = frameFor(made, Boolean((made.userData as { tall?: boolean }).tall), view);
      if (next.y !== frame.y || next.half !== frame.half || next.pitch !== frame.pitch) { frame = next; aim(); }
      scene.add(made); renderer.render(scene, camera); scene.remove(made);
    },
    free(made) { made.traverse(part => { if (part.isMesh) part.geometry?.dispose(); }); },
  };
}

// ---- still pictures: one hidden stage draws them all, one at a time, so a list of students costs no extra WebGL contexts
let board: Promise<{ canvas: HTMLCanvasElement; stage: CharacterStage }> | undefined;
let line: Promise<unknown> = Promise.resolve();
function onBoard<T>(work: (canvas: HTMLCanvasElement, stage: CharacterStage) => T | Promise<T>): Promise<T> {
  board ??= loadCharacterKit().then(kit => { const canvas = document.createElement('canvas'); return { canvas, stage: createCharacterStage(kit, canvas) }; });
  const turn = line.then(() => board!).then(({ canvas, stage }) => work(canvas, stage));
  line = turn.catch(() => {});
  return turn;
}
/** Runs the motion up to `time` in small steps, the way it would have played, so the joints are where they would be. */
function settle(character: CharacterObject, motion: string, time: number, lead = .3) {
  for (let t = Math.max(0, time - lead); t < time; t += .02) character.userData.pose(motion, t);
  character.userData.pose(motion, time);
}

const pause = () => new Promise(resolve => setTimeout(resolve, 0));
const pictures = new Map<string, Promise<string>>(), wanted = new Map<string, number>();
/**
 * A still picture of the character as an image URL. Pass a signal when the picture may stop being needed
 * (a list of choices that changes): one that nobody is waiting for any more is not drawn.
 */
export function characterPicture(look: CharacterLook, view: PortraitView, signal?: AbortSignal): Promise<string> {
  const id = view + JSON.stringify(look);
  let picture = pictures.get(id);
  wanted.set(id, (wanted.get(id) ?? 0) + 1);
  signal?.addEventListener('abort', () => wanted.set(id, (wanted.get(id) ?? 1) - 1), { once: true });
  if (!picture) {
    picture = onBoard(async (canvas, stage) => {
      if ((wanted.get(id) ?? 0) <= 0) throw new Error('No longer wanted.');
      await pause();                           // a long list of pictures must not freeze the page
      const [width, height] = view === 'full' || view === 'build' ? [240, 300] : [224, 224];
      const character = stage.show(look, view);
      if (view === 'bag') character.rotation.y = bagPreviewYaw(look.bag);
      if (view === 'hair') character.rotation.y = look.hair === 'teacherChignon' ? -1.15 : look.hair === 'bun' ? -.88 : -.40;
      stage.resize(width, height);
      character.userData.lookAt = { x: 0, y: 0 };
      settle(character, 'idle', .8, .8);      // stopping before one second keeps the eyes open
      stage.render();
      return canvas.toDataURL('image/webp', .92);
    });
    picture.catch(() => pictures.delete(id)).finally(() => { if ((wanted.get(id) ?? 0) <= 0) wanted.delete(id); });
    pictures.set(id, picture);
    if (pictures.size > 600) pictures.delete(pictures.keys().next().value!);   // the oldest one goes
  }
  return picture;
}

// ---- on the campus maps every character is the living 3D figure, as in the maker: one hidden stage draws each of them
// into its own small canvas, so they can stand in front of and behind the map's scenery like any other picture.
const CELL = { width: 134, height: 167.5 }, TURN = Math.PI / 4;
type Live = {
  paper: CanvasRenderingContext2D; character?: CharacterObject; look: CharacterLook; seen: boolean; first: boolean; lead: boolean;
  yaw: number; heading: number; motion: Motion; clock: number; since: number; last: number; drawn: boolean; ready?: (crown: number) => void;
};
export type LiveCharacter = {
  /** Where it faces and what it is doing. The turn and the change of motion are eased. */
  set(facing: Facing, motion: Motion): void;
  dispose(): void;
};
let live: { stage: CharacterStage; canvas: HTMLCanvasElement; ratio: number } | undefined, starting: Promise<void> | undefined, loop = 0, cursor = 0, lastTick = 0, pace = 16;
const cast: Live[] = [];
/** Counts for measuring speed while developing: frames of the loop and figures drawn. */
export const liveStats = { frames: 0, draws: 0, builds: 0, paused: false };
if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production') (window as unknown as { __campusLive?: typeof liveStats }).__campusLive = liveStats;
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function drawLive(actor: Live, now: number) {
  const { stage, canvas } = live!;
  if (!actor.character) { actor.character = stage.make(actor.look); actor.yaw = actor.heading; actor.last = now; }
  const still = calm(), dt = Math.min(.25, (now - actor.last) / 1000);
  actor.last = now; actor.clock += dt;
  // turn the short way round, quickly at first and settling
  const gap = Math.atan2(Math.sin(actor.heading - actor.yaw), Math.cos(actor.heading - actor.yaw));
  actor.yaw = still ? actor.heading : actor.yaw + gap * (1 - Math.exp(-dt * 11));
  actor.character.rotation.y = actor.yaw;
  // standing and walking run on one clock so breathing and steps never jump; a gesture starts from its beginning
  const looped = actor.motion === 'idle' || isMovingMotion(actor.motion);
  actor.character.userData.pose(still && isMovingMotion(actor.motion) ? 'idle' : actor.motion, still ? .65 : looped ? actor.clock : actor.clock - actor.since);
  stage.draw(actor.character, 'map');
  actor.paper.clearRect(0, 0, canvas.width, canvas.height);
  actor.paper.drawImage(canvas, 0, 0);
  actor.drawn = true;
  if (actor.first) {
    actor.first = false;
    // the top of the head or hat, for placing the name tag
    const width = canvas.width, pixels = actor.paper.getImageData(0, 0, width, canvas.height).data;
    let crown = 0;
    scan: for (let y = 0; y < canvas.height; y += 2) for (let x = 0; x < width; x += 2) if (pixels[(y * width + x) * 4 + 3] > 40) { crown = y / canvas.height; break scan; }
    actor.ready?.(crown);
  }
}
function tick(now: number) {
  loop = cast.length ? requestAnimationFrame(tick) : 0;
  if (!live || document.hidden || !cast.length || liveStats.paused) return;
  // The player's own figure is drawn every frame. The others take turns: someone walking is redrawn about 30 times
  // a second and someone standing about 15, and when the device is falling behind they get less time still,
  // so a slow phone shows passers-by a little less smoothly and never slows the player's walking.
  pace += (Math.min(100, now - (lastTick || now)) - pace) * .1; lastTick = now;
  const started = performance.now(), allowance = pace > 30 ? 1.5 : pace > 21 ? 4 : 8;
  for (const actor of cast) if (actor.lead && (actor.seen || !actor.drawn)) { drawLive(actor, now); liveStats.draws++; }
  liveStats.frames++;
  let built = false;
  for (let done = 0; done < cast.length; done++) {
    const actor = cast[(cursor + done) % cast.length];
    if (actor.lead || (!actor.seen && actor.drawn)) continue;
    if (actor.drawn && now - actor.last < (actor.motion === 'idle' || actor.motion === 'sit' ? 62 : 30)) continue;
    if (!actor.character) { if (built) continue; built = true; liveStats.builds++; }        // building a figure is the costly part: one per frame
    drawLive(actor, now); liveStats.draws++;
    if (performance.now() - started > allowance) { cursor = (cursor + done + 1) % cast.length; return; }
  }
  cursor = 0;
}

/** Puts a living character into a 2D canvas on the map. `ready` reports where the top of the figure is (0–1 down the canvas). */
export function liveCharacter(look: CharacterLook, target: HTMLCanvasElement, ready?: (crown: number) => void, lead = false): LiveCharacter {
  const actor: Live = { paper: target.getContext('2d')!, look, seen: true, first: true, lead, yaw: 0, heading: 0, motion: 'idle', clock: Math.random() * 6, since: 0, last: 0, drawn: false, ready };
  let gone = false;
  const watch = new IntersectionObserver(entries => { actor.seen = entries[entries.length - 1].isIntersecting; }, { rootMargin: '80px' });
  watch.observe(target);
  starting ??= loadCharacterKit().then(kit => {
    const canvas = document.createElement('canvas'), ratio = Math.min(2, window.devicePixelRatio || 1);
    const stage = createCharacterStage(kit, canvas, true);
    stage.resize(CELL.width, CELL.height);
    live = { stage, canvas, ratio };
  });
  void starting.then(() => {
    if (gone) return;
    target.width = live!.canvas.width; target.height = live!.canvas.height;
    cast.push(actor);
    if (!loop) loop = requestAnimationFrame(tick);
  }).catch(() => {});
  return {
    set(facing, motion) {
      actor.heading = plazaFacings.indexOf(facing) * TURN;
      if (motion !== actor.motion) { actor.motion = motion; actor.since = actor.clock; }
    },
    dispose() {
      gone = true; watch.disconnect();
      const index = cast.indexOf(actor);
      if (index >= 0) cast.splice(index, 1);
      if (actor.character) live?.stage.free(actor.character);
    },
  };
}
