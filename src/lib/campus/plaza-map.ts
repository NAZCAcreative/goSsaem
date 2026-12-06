/** Fixed camera plate, measured in projected ground pixels. Every position is a foot contact. */
export type Point = { x: number; y: number };
export type EntranceId = keyof typeof ENTRANCES;
export type PlazaArrivalEntrance = Exclude<EntranceId, 'gate'>;
export type Oval = Point & { rx: number; ry: number };
export const WORLD = { width: 1536, height: 1024 };
export const SPAWN: Point = { x: 770, y: 800 };
export const FITTING_SPOT: Point = { x: 530, y: 805 };
export const FOUNTAIN: Oval = { x: 770, y: 462, rx: 147, ry: 62 };
export const FOUNTAIN_GREETING: Point = {x:770,y:560};

export const ENTRANCES = {
  cafe: { id: 'cafe', roomId: 'cafe', ko: '학생 카페', en: 'Student Café', x: 1210, y: 598, rx: 35, ry: 13, arrow: { x: 1090, y: 640 } },
  classroom: { id: 'classroom', roomId: 'classroom', ko: '본관', en: 'Main hall', x: 770, y: 305, rx: 60, ry: 14, arrow: { x: 770, y: 368 } },
  library: { id: 'library', roomId: 'library', ko: '도서관', en: 'Library', x: 250, y: 622, rx: 45, ry: 14, arrow: { x: 400, y: 660 } },
  // The two roads that run up past the main hall lead to the lanes. The club room and the festival yard are reached through the main hall.
  living: { id: 'living', roomId: 'living', ko: '생활 골목', en: 'Market lane', x: 1105, y: 125, rx: 50, ry: 10, arrow: { x: 1160, y: 240 } },
  learning: { id: 'learning', roomId: 'learning', ko: '배움 골목', en: 'Study lane', x: 447, y: 125, rx: 45, ry: 10, arrow: { x: 400, y: 240 } },
  // The way back out: the bottom edge of the courtyard leads to the school gate.
  gate: { id: 'gate', roomId: 'gate', ko: '교문', en: 'School gate', x: 770, y: 985, rx: 80, ry: 13, arrow: { x: 770, y: 905 } },
} as const;

export function isPlazaArrivalEntrance(value: unknown): value is PlazaArrivalEntrance {
  return typeof value === 'string' && value !== 'gate' && Object.hasOwn(ENTRANCES, value);
}

// Traced on public/campus/maps/plaza: the paved courtyard, the steps of the main hall and the two open doorways.
// Buildings, planters, café tables and the corner trees with their benches stay outside.
type Outline = [number, number][];
const floor: Outline = [
  [400,115], [495,115], [505,250], [530,310], [640,310], [650,292], [890,292], [900,310], [1030,310], [1045,250], [1050,115], [1160,115], [1175,150], [1275,235], [1170,330], [1150,420], [1150,560], [1170,585], [1250,585], [1300,650], [1516,660], [1516,820], [1380,820], [1380,1004], [160,1004], [160,820], [20,820], [20,650], [150,650], [190,625], [300,610], [340,595], [375,580], [380,330], [285,250], [275,225], [380,150],
];
export const footprints: Oval[] = [FOUNTAIN];
const solidBases: Outline[] = [];

export function inOval(point: Point, oval: Oval) {
  return ((point.x - oval.x) / oval.rx) ** 2 + ((point.y - oval.y) / oval.ry) ** 2 <= 1;
}

export function inPolygon({ x, y }: Point, outline: Outline) {
  let inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [ax, ay] = outline[i], [bx, by] = outline[j];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

export function walkable(point: Point) {
  return inPolygon(point, floor) && !footprints.some(shape => inOval(point, shape)) && !solidBases.some(base => inPolygon(point, base));
}

// Repaint only each object's silhouette above students walking on the far side of its footprint.
export const SCENERY: { id: string; depth: number; outline: Outline }[] = [
  { id: 'fountain', depth: FOUNTAIN.y, outline: [[625,462],[640,420],[690,395],[740,385],[750,360],[790,360],[800,385],[850,395],[900,420],[916,462],[900,500],[850,520],[770,527],[690,520],[640,500]] },
  { id: 'west-blossom', depth: 890, outline: [[0,645],[60,640],[150,660],[195,720],[185,790],[120,815],[60,800],[0,810]] },
  { id: 'east-blossom', depth: 890, outline: [[1536,640],[1470,640],[1380,660],[1345,720],[1360,790],[1420,810],[1480,790],[1536,800]] },
];

export function entranceAt(point: Point): EntranceId | null {
  for (const door of Object.values(ENTRANCES)) if (inOval(point, door)) return door.id;
  return null;
}
