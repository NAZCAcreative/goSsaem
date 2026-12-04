import { inOval, inPolygon, type Oval, type Point } from './plaza-map';
import { createNavigation } from './plaza-navigation';
import type { SceneMap } from './scene-map';
import { paintedSeason, type Season } from './season';

/** The school gate: where visitors wait before they enrol. Traced on the 1536×1024 plate. */
export type GateDoorId = 'gate';
const WORLD = { width: 1536, height: 1024 };
const DOOR: Oval & { id: GateDoorId; ko: string; en: string; arrow: Point } = { id: 'gate', ko: '교문', en: 'School gate', x: 760, y: 556, rx: 110, ry: 24, arrow: { x: 860, y: 760 } };
/** Every season is painted on the same composition, so one walking area serves them all. */
export const GATE_SEASONS: readonly Season[] = ['summer', 'autumn', 'winter'];

// Forecourt paving plus the stone steps up to the doors. The wall runs up to the right;
// benches, planters, lanterns and the two corner bushes stay outside.
const floor: [number, number][] = [
  [20,745], [128,728], [132,695], [305,692], [314,648], [540,648], [548,690], [625,567], [885,492], [950,500],
  [1015,566], [1042,512], [1045,472], [1375,388], [1470,378], [1516,362], [1516,850], [1400,1004], [200,1004], [20,880],
];
const walkable = (point: Point) => inPolygon(point, floor);
const nav = createNavigation(WORLD, walkable);
const scenes = new Map<Season, SceneMap<GateDoorId>>();

export function gateScene(season: Season): SceneMap<GateDoorId> {
  const painted = paintedSeason(season, GATE_SEASONS);
  let scene = scenes.get(painted);
  if (!scene) scenes.set(painted, scene = {
    id: 'gate', image: '/campus/maps/gate/' + painted + '.webp', world: WORLD,
    spawn: { x: 900, y: 850 }, greeting: { x: 850, y: 700 },
    entrances: { gate: DOOR }, scenery: [],
    walkable, entranceAt: point => inOval(point, DOOR) ? 'gate' : null, nav,
  });
  return scene;
}

/** Where the waiting visitors stand; each one strolls around their own spot. */
export const GATE_SPOTS: Point[] = [
  { x: 300, y: 790 }, { x: 520, y: 880 }, { x: 1120, y: 650 }, { x: 1330, y: 520 }, { x: 1280, y: 820 }, { x: 180, y: 840 },
];
