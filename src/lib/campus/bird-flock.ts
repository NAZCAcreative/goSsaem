import type { Point } from './plaza-map';

export type FlockMember = { perch: Point; size: number; flapSeconds: number; flapOffset: number };
export type BirdPhase = 'perched' | 'gathering' | 'together' | 'solo';
export type BirdOuting = 'flock' | 'solo';
type Random = () => number;
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const mix = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const curve = (a: Point, b: Point, c: Point, t: number) => mix(mix(a, b, t), mix(b, c, t), t);

// Each bird habitat is a triangle of clear ground. A point or Bézier curve blended
// from its corners stays inside it, including the ground directly under a flying bird.
function inside(corners: readonly Point[], random: Random): Point {
  let u = random(), v = random();
  if (u + v > 1) { u = 1 - u; v = 1 - v; }
  const [a, b, c] = corners;
  return { x: a.x + u * (b.x - a.x) + v * (c.x - a.x), y: a.y + u * (b.y - a.y) + v * (c.y - a.y) };
}

function pickPerch(corners: readonly Point[], occupied: Point[], random: Random, previous?: Point, leaving?: Point, spacing = 83) {
  let best = corners[0], bestScore = -1;
  for (let attempt = 0; attempt < 45 + corners.length; attempt++) {
    const at = attempt < 45 ? inside(corners, random) : corners[attempt - 45];
    let score = Math.min(...occupied.map(other => distance(at, other) / spacing));
    if (previous) score = Math.min(score, Math.abs(at.x - previous.x) / 30, distance(at, previous) / 64);
    if (leaving) score = Math.min(score, distance(at, leaving) / 75);
    if (score >= 1) return at;
    if (score > bestScore) { bestScore = score; best = at; }
  }
  return best;
}

export function createBirdFlock(corners: readonly Point[], random: Random = Math.random): FlockMember[] {
  const count = 2 + Math.floor(random() * 3);
  const members: FlockMember[] = [];
  for (let i = 0; i < count; i++) {
    const perch = i === 0 ? corners[0] : pickPerch(corners, members.map(member => member.perch), random);
    members.push({ perch, size: i === 0 ? 56 : 45 + random() * 9,
      flapSeconds: .29 + random() * .1, flapOffset: -random() * .4 });
  }
  return members;
}

export function nextBirdOuting(recent: readonly BirdOuting[], random: Random = Math.random): BirdOuting {
  if (!recent.length) return 'flock';
  const last = recent[recent.length - 1];
  if (recent.length === 1 || last === recent[recent.length - 2]) return last === 'flock' ? 'solo' : 'flock';
  return random() < .52 ? 'flock' : 'solo';
}

export function planSoloFlights(corners: readonly Point[], perches: Point[], random: Random = Math.random) {
  const order = perches.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const landings: Point[] = [];
  return perches.map((from, i) => {
    const land = pickPerch(corners, landings, random, from);
    landings.push(land);
    return { kind: 'solo' as const, from, land, bend: inside(corners, random),
      delay: order[i] * 730 + random() * 320, duration: 1700 + distance(from, land) * 4 + random() * 600, height: 75 + random() * 48 };
  });
}

export function planBirdFlight(corners: readonly Point[], perches: Point[], random: Random = Math.random) {
  const first = Math.floor(random() * 3);
  const second = (first + 1 + Math.floor(random() * 2)) % 3;
  const a = corners[first], b = corners[second], c = corners[3 - first - second];
  const gather = mix(a, inside(corners, random), .12 + random() * .23);
  const cruise = mix(b, inside(corners, random), .1 + random() * .2);
  const bend = mix(mix(gather, cruise, .5), c, .18 + random() * .28);
  const width = .30 + random() * .1;
  // Every bird translates along the same arc in formation. The leader is up front
  // and the remaining offsets fan out behind it, before they peel off individually.
  const slots = [b, c, a, mix(a, c, .5)];
  const gatherMs = 1800 + random() * 550;
  const cruiseMs = 2350 + random() * 850;
  const altitude = 79 + random() * 24;
  const landings: Point[] = [];
  return perches.map((from, i) => {
    const slot = slots[i];
    const joinAt = mix(gather, slot, width), cruiseBend = mix(bend, slot, width), cruiseEnd = mix(cruise, slot, width);
    const peel = .79 + .21 * random();
    const leaveAt = curve(joinAt, cruiseBend, cruiseEnd, peel);
    const clearance = i === 1 ? Math.max(135, distance(b, c) * width + 45) : 83;
    const land = pickPerch(corners, landings, random, from, leaveAt, clearance);
    landings.push(land);
    return { kind: 'flock' as const, from, takeoffBend: mix(from, inside(corners, random), .55),
      joinAt, cruiseBend, cruiseEnd, leaveAt, peel,
      landingBend: mix(land, inside(corners, random), .65), land,
      delay: random() * 460, gatherMs, cruiseMs, soloMs: 1450 + random() * 1500,
      height: altitude + i * 3, bob: 5 + random() * 4 };
  });
}

type Track = ReturnType<typeof planBirdFlight>[number] | ReturnType<typeof planSoloFlights>[number];
type BirdPosition = { point: Point; height: number; phase: BirdPhase; finished: boolean };
export function birdPosition(track: Track, elapsed: number): BirdPosition {
  if (elapsed <= track.delay) return { point: track.from, height: 0, phase: 'perched', finished: false };
  if (track.kind === 'solo') {
    const t = (elapsed - track.delay) / track.duration;
    if (t >= 1) return { point: track.land, height: 0, phase: 'perched', finished: true };
    return { point: curve(track.from, track.bend, track.land, t), height: track.height * Math.sin(Math.PI * t), phase: 'solo', finished: false };
  }
  if (elapsed < track.gatherMs) {
    const t = (elapsed - track.delay) / (track.gatherMs - track.delay);
    return { point: curve(track.from, track.takeoffBend, track.joinAt, t),
      height: track.height * Math.sin(t * Math.PI / 2), phase: 'gathering', finished: false };
  }
  const cruiseTime = elapsed - track.gatherMs;
  if (cruiseTime < track.cruiseMs * track.peel) {
    const t = cruiseTime / track.cruiseMs;
    return { point: curve(track.joinAt, track.cruiseBend, track.cruiseEnd, t),
      height: track.height + track.bob * Math.sin(Math.PI * t), phase: 'together', finished: false };
  }
  const t = (cruiseTime - track.cruiseMs * track.peel) / track.soloMs;
  if (t >= 1) return { point: track.land, height: 0, phase: 'perched', finished: true };
  const leavingHeight = track.height + track.bob * Math.sin(Math.PI * track.peel);
  return { point: curve(track.leaveAt, track.landingBend, track.land, t),
    height: leavingHeight * Math.cos(t * Math.PI / 2), phase: 'solo', finished: false };
}
