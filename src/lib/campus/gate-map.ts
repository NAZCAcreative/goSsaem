import { inOval, inPolygon, type Oval, type Point } from './plaza-map';
import { createNavigation } from './plaza-navigation';
import type { SceneMap } from './scene-map';
import { paintedSeason, type Season } from './season';

/** The school gate: where visitors wait before they enrol. Traced on the 1536×1024 plate. */
export type GateDoorId = 'gate';
const WORLD = { width: 1536, height: 1024 };
type Door = Oval & { id: GateDoorId; ko: string; en: string; arrow: Point };
/** One door leaf as painted on the plate: its outline, and the vertical line it swings on. */
export type GateLeaf = { outline: [number, number][]; hinge: number };
type Layout = { door: Door; floor: [number, number][]; spots: Point[]; leaves: [GateLeaf, GateLeaf] };

// Summer, autumn and winter share one composition: the gate seen from the left, the wall running up to the right.
// Forecourt paving plus the stone steps up to the doors; benches, planters, lanterns and the two corner bushes stay outside.
const angled: Layout = {
  door: { id: 'gate', ko: '교문', en: 'School gate', x: 760, y: 556, rx: 110, ry: 24, arrow: { x: 860, y: 760 } },
  floor: [
    [20,745], [128,728], [132,695], [305,692], [314,648], [540,648], [548,690], [625,567], [885,492], [950,500],
    [1015,566], [1042,512], [1045,472], [1375,388], [1470,378], [1516,362], [1516,850], [1400,1004], [200,1004], [20,880],
  ],
  spots: [{ x: 300, y: 790 }, { x: 520, y: 880 }, { x: 1120, y: 650 }, { x: 1330, y: 520 }, { x: 1280, y: 820 }, { x: 180, y: 840 }],
  leaves: [
    { hinge: 604, outline: [[604,372], [746,341], [746,506], [604,530]] },
    { hinge: 877, outline: [[746,341], [877,312], [877,455], [746,503]] },
  ],
};
// Spring is painted from straight ahead, under the cherry trees: the steps in the middle, the wall across the top,
// and a bush in each bottom corner.
const front: Layout = {
  door: { id: 'gate', ko: '교문', en: 'School gate', x: 763, y: 548, rx: 150, ry: 15, arrow: { x: 763, y: 790 } },
  floor: [
    [17,618], [119,589], [495,589], [512,533], [1024,533], [1041,589], [1519,589], [1519,862], [1323,887], [1323,1004], [196,1004], [196,879], [17,862],
  ],
  spots: [{ x: 300, y: 780 }, { x: 520, y: 900 }, { x: 1150, y: 700 }, { x: 1330, y: 660 }, { x: 1280, y: 830 }, { x: 250, y: 690 }],
  // The name board hangs over the top of the doors, so each leaf is cut around it.
  leaves: [
    { hinge: 580, outline: [[580,320], [622,320], [622,334], [762,334], [762,520], [580,520]] },
    { hinge: 942, outline: [[762,334], [915,334], [915,320], [942,320], [942,520], [762,520]] },
  ],
};
const layoutOf = (season: Season) => season === 'spring' ? front : angled;
export const GATE_SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];
const navs = new Map<Layout, { walkable: (point: Point) => boolean; nav: ReturnType<typeof createNavigation> }>();
const scenes = new Map<Season, SceneMap<GateDoorId>>();

export function gateScene(season: Season): SceneMap<GateDoorId> {
  const painted = paintedSeason(season, GATE_SEASONS);
  let scene = scenes.get(painted);
  if (!scene) {
    const layout = layoutOf(painted);
    let ground = navs.get(layout);
    if (!ground) {
      const walkable = (point: Point) => inPolygon(point, layout.floor);
      navs.set(layout, ground = { walkable, nav: createNavigation(WORLD, walkable) });
    }
    scenes.set(painted, scene = {
      id: 'gate', image: '/campus/maps/gate/' + (painted === 'spring' ? 'spring-front' : painted) + '.webp', world: WORLD,
      spawn: { x: 900, y: 850 }, greeting: { x: 850, y: 700 },
      entrances: { gate: layout.door }, scenery: [],
      walkable: ground.walkable, entranceAt: point => inOval(point, layout.door) ? 'gate' : null, nav: ground.nav,
    });
  }
  return scene;
}

/** The two door leaves of the gate as painted for this season, left then right. */
export const gateLeaves = (season: Season): [GateLeaf, GateLeaf] => layoutOf(paintedSeason(season, GATE_SEASONS)).leaves;
/** Where the waiting visitors stand; each one strolls around their own spot. */
export const gateSpots = (season: Season): Point[] => layoutOf(paintedSeason(season, GATE_SEASONS)).spots;
export const GATE_SPOTS: Point[] = angled.spots;
