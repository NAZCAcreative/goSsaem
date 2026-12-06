import type { CampusAnimal } from '@/lib/campus/campus-animals';
import { inPolygon, type Point } from '@/lib/campus/plaza-map';
import type { SceneMap } from '@/lib/campus/scene-map';

export type GroundAnimalState = 'idle' | 'walking' | 'reacting' | 'throwing' | 'chasing' | 'returning' | 'offering'
  | 'stalking' | 'swatting' | 'pouncing' | 'caught';
type Controls = { actor: HTMLButtonElement; offer: HTMLButtonElement; toy: HTMLElement; message: HTMLElement };
type PlayMap = Pick<SceneMap, 'nav' | 'entranceAt' | 'scenery'>;
export const offersPlay = (state: GroundAnimalState) => state === 'reacting' || state === 'offering' || state === 'caught';
const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
const between = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

function openGround(map: PlayMap, from: Point, to: Point) {
  if (!map.nav.clearSegment(from, to)) return false;
  const steps = Math.max(1, Math.ceil(distance(from, to) / 20));
  for (let i = 1; i <= steps; i++) {
    const p = between(from, to, i / steps);
    if (map.entranceAt(p) || map.scenery.some(prop => p.y < prop.depth && inPolygon(p, prop.outline))) return false;
  }
  return true;
}

export function mountAnimalPlay(animal: CampusAnimal, map: PlayMap, { actor, offer, toy, message }: Controls,
  show: (state: GroundAnimalState, focus?: 'animal' | 'toy') => void) {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const mouse = window.matchMedia('(hover: hover)');
  const world = actor.closest<HTMLElement>('[data-plaza-world]')!;
  const stage = world.parentElement!;
  const dog = animal.species === 'dog';
  const abort = new AbortController(), options = { signal: abort.signal };
  let state: GroundAnimalState = 'idle', nextStop = 1;
  let point = animal.stops[0], home = point, goal = point;
  let timer = 0, frame = 0, swats = 0;
  let drag: { id: number; x: number; y: number; moved: boolean } | undefined;

  function set(next: GroundAnimalState, focus?: 'animal' | 'toy') {
    state = next;
    show(next, focus);
  }
  function cancel() { window.clearTimeout(timer); cancelAnimationFrame(frame); }
  function place(at: Point) {
    point = at;
    actor.style.left = message.style.left = at.x + 'px';
    actor.style.top = message.style.top = at.y + 'px';
    actor.style.zIndex = String(Math.round(at.y * 10));
  }
  function face(at: Point) { actor.dataset.facing = at.x < point.x ? 'left' : 'right'; }
  function placeToy(at: Point, height: number) {
    toy.style.left = at.x + 'px';
    toy.style.top = (at.y - height) + 'px';
    toy.style.zIndex = String(Math.round((at.y + height) * 10) + 1);
  }
  function animate(duration: number, draw: (t: number) => void, done: () => void) {
    cancel();
    if (calm.matches) {
      draw(1);
      timer = window.setTimeout(done, 280);
      return;
    }
    const start = performance.now();
    function step(now: number) {
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      draw(t);
      if (t < 1) frame = requestAnimationFrame(step);
      else done();
    }
    frame = requestAnimationFrame(step);
  }
  function move(to: Point, duration: number, done: () => void) {
    const from = point;
    face(to);
    animate(duration, t => place(between(from, to, t * t * (3 - 2 * t))), done);
  }
  function rest() {
    cancel();
    drag = undefined;
    set('idle');
    if (!document.hidden && !calm.matches) timer = window.setTimeout(patrol, 10000 + Math.random() * 14000);
  }
  function patrol() {
    if (actor.matches(':focus-visible') || (mouse.matches && actor.matches(':hover'))) { rest(); return; }
    const target = animal.stops[nextStop];
    const route = map.nav.routeTo(point, target) ?? [];
    if (!route.length) { nextStop = (nextStop + 1) % animal.stops.length; rest(); return; }
    set('walking');
    function walkLeg(i: number) {
      const stop = route[i];
      move(stop, Math.max(250, 1000 * distance(point, stop) / (dog ? 52 : 38)), () => {
        if (i + 1 < route.length) walkLeg(i + 1);
        else { nextStop = (nextStop + 1) % animal.stops.length; rest(); }
      });
    }
    walkLeg(0);
  }
  function settle() {
    if ((state === 'stalking' && document.activeElement === toy) || (offersPlay(state) && document.activeElement === offer)) {
      timer = window.setTimeout(settle, 2000);
      return;
    }
    if (distance(point, home) < 1) { rest(); return; }
    set('walking');
    move(home, Math.max(450, distance(point, home) * 10), rest);
  }
  function greetingSound() {
    window.dispatchEvent(new CustomEvent('campus-animal-greeting', { detail: animal.species }));
  }
  function studentPosition(): Point | null {
    const player = world.querySelector<HTMLElement>('[data-plaza-player]');
    return player ? { x: Number(player.dataset.x), y: Number(player.dataset.y) } : null;
  }
  function greet() {
    if (state === 'stalking') { tease(); return; }
    if (state !== 'idle' && state !== 'walking' && !offersPlay(state)) return;
    cancel();
    if (state === 'idle' || state === 'walking') home = point;
    const player = studentPosition();
    if (player) face(player);
    set('reacting');
    greetingSound();
    timer = window.setTimeout(settle, 7500);
  }
  function withinView(at: Point) {
    const board = world.getBoundingClientRect(), view = stage.getBoundingClientRect();
    const scale = board.width / world.offsetWidth;
    const x = board.left + at.x * scale, y = board.top + (at.y - 38) * scale;
    return x > view.left + 26 && x < view.right - 26 && y > view.top + 26 && y < view.bottom - 26
      && stage.contains(document.elementFromPoint(x, y));
  }
  function chooseGoal() {
    const radius = dog ? 145 + Math.random() * 32 : 74 + Math.random() * 22;
    const angle = Math.random() * Math.PI * 2;
    for (let i = 0; i < 12; i++) {
      const heading = angle + i * Math.PI / 6;
      const target = { x: point.x + Math.cos(heading) * radius, y: point.y + Math.sin(heading) * radius * .56 };
      if (withinView(target) && openGround(map, point, target) && openGround(map, home, target)) return target;
    }
    return animal.stops.filter(at => withinView(at) && openGround(map, point, at) && openGround(map, home, at))
      .sort((a, b) => distance(point, b) - distance(point, a))[0] ?? point;
  }
  function finish(next: 'offering' | 'caught') {
    set(next, document.activeElement === toy ? 'animal' : undefined);
    greetingSound();
    timer = window.setTimeout(settle, 7000);
  }
  function fetchBall(keyboard: boolean) {
    const from = point, to = goal;
    const player = studentPosition();
    const thrower = player && distance(from, player) < 320 && withinView(player) ? player : null;
    const hand = thrower ? { x: thrower.x + (to.x < thrower.x ? -15 : 15), y: thrower.y } : from;
    const releaseHeight = thrower ? 55 : 38;
    face(to);
    set('throwing', keyboard ? 'animal' : undefined);
    placeToy(hand, releaseHeight);
    animate(590, t => placeToy(between(hand, to, t), releaseHeight * (1 - t) + 8 * t + 65 * Math.sin(Math.PI * t)), () => {
      set('chasing');
      move(to, Math.max(580, distance(from, to) * 5.3), () => {
        // Meet the student beside their feet if they are still nearby and the way is clear.
        let meeting = from;
        const holder = studentPosition();
        if (holder && distance(from, holder) < 240) {
          const near = { x: holder.x + (to.x < holder.x ? -62 : 62), y: holder.y + 7 };
          if (withinView(near) && openGround(map, to, near) && openGround(map, home, near)) meeting = near;
        }
        set('returning');
        move(meeting, Math.max(680, distance(meeting, to) * 6.8), () => {
          if (holder) face(holder);
          finish('offering');
        });
      });
    });
  }
  function play(event: MouseEvent) {
    if (!offersPlay(state)) return;
    cancel();
    goal = chooseGoal();
    if (dog) { fetchBall(event.detail === 0); return; }
    swats = 0;
    face(goal);
    placeToy(goal, 40);
    set('stalking', event.detail === 0 ? 'toy' : undefined);
    timer = window.setTimeout(settle, 30000);
  }
  function tease() {
    if (state !== 'stalking') return;
    cancel();
    swats++;
    set(swats === 1 ? 'swatting' : 'pouncing');
    move(goal, swats === 1 ? 480 : 620, () => {
      if (swats === 2) { finish('caught'); return; }
      goal = distance(point, home) > 40 && withinView(home) ? home : chooseGoal();
      face(goal);
      placeToy(goal, 48);
      set('stalking');
      timer = window.setTimeout(settle, 30000);
    });
  }
  function dragFeather(event: PointerEvent) {
    if (!drag || drag.id !== event.pointerId || state !== 'stalking') return;
    drag.moved ||= Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 6;
    if (!drag.moved) return;
    const board = world.getBoundingClientRect(), scale = board.width / world.offsetWidth;
    const desired = { x: (event.clientX - board.left) / scale, y: (event.clientY - board.top) / scale + 40 };
    const to = between(home, desired, Math.min(1, 135 / Math.max(1, distance(home, desired))));
    if (openGround(map, point, to) && openGround(map, home, to)) {
      goal = to; face(goal); placeToy(goal, 40);
    }
  }
  function reset() {
    // A game can be interrupted between patrol stops. Return to its safe starting point.
    if (state !== 'idle' && state !== 'walking') place(home);
    rest();
  }
  actor.addEventListener('click', greet, options);
  offer.addEventListener('click', play, options);
  toy.addEventListener('click', tease, options);
  toy.addEventListener('pointerdown', event => {
    if (state !== 'stalking' || !event.isPrimary || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    toy.setPointerCapture(event.pointerId);
  }, options);
  toy.addEventListener('pointermove', dragFeather, options);
  toy.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    if (drag.moved) tease();
    drag = undefined;
  }, options);
  toy.addEventListener('pointercancel', () => { drag = undefined; }, options);
  function close(event: KeyboardEvent) {
    if (event.key !== 'Escape' || state === 'idle' || state === 'walking') return;
    reset(); actor.focus({ preventScroll: true }); event.stopPropagation();
  }
  for (const control of [actor, offer, toy]) control.addEventListener('keydown', close, options);
  calm.addEventListener('change', reset, options);
  document.addEventListener('visibilitychange', reset, options);
  place(point);
  rest();
  return () => { cancel(); abort.abort(); };
}
