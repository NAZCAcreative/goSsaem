/** Fixed camera plate, measured in projected ground pixels. Every position is a foot contact. */
export type Point = { x: number; y: number };
export type EntranceId = 'cafe' | 'classroom';
export type Oval = Point & { rx: number; ry: number };
export const WORLD = { width: 1536, height: 1024 };
export const SPAWN: Point = { x: 842, y: 826 };
export const FITTING_SPOT: Point = { x: 600, y: 833 };
export const FOUNTAIN: Oval = { x: 666, y: 666, rx: 120, ry: 61 };
export const FOUNTAIN_GREETING: Point = {x:755,y:814};
export const BLOSSOM = { x: 310, y: 611, width: 323, height: 291, rx: 35, ry: 19 };
export const CAFE_TREE = { x: 996, y: 748, width: 241, height: 219, rx: 24, ry: 14 };

export const ENTRANCES = {
  cafe: { id: 'cafe', roomId: 'cafe', ko: '학생 카페', en: 'Student Café', x: 1234, y: 653, rx: 35, ry: 15 },
  classroom: { id: 'classroom', roomId: 'classroom', ko: '한국어 교실', en: 'Korean Classroom', x: 705, y: 455, rx: 41, ry: 16 },
} as const;

// Boundary follows building plinths, plantings and the front edge of the diorama.
type Outline = [number, number][];
const floor: Outline = [
  [23,627], [104,576], [79,548], [63,403], [150,380], [262,312], [292,234],
  [267,152], [339,122], [422,102], [535,96], [566,32], [862,30], [986,107],
  [1063,181], [1220,215], [1281,230], [1455,298], [1512,333], [1513,764],
  [1411,810], [1310,867], [1238,922], [1083,969], [1046,1005], [421,1007],
  [394,959], [343,948], [322,921], [208,897], [153,897], [110,866], [111,836], [26,734],
];
export const footprints: Oval[] = [FOUNTAIN, BLOSSOM, CAFE_TREE,
  { x: 1140, y: 632, rx: 33, ry: 22 }, { x: 1301, y: 691, rx: 33, ry: 21 },
  { x: 1397, y: 243, rx: 63, ry: 27 }, { x: 1048, y: 186, rx: 33, ry: 18 },
];
const solidBases: Outline[] = [
  [[550,383],[678,296],[769,291],[893,270],[1197,334],[1225,363],[1210,408],[1102,499],[1043,503],[1018,497],[917,473],[810,453],[790,448],[756,444],[649,429],[560,424]],
  [[1131,565],[1265,480],[1480,497],[1536,537],[1536,623],[1410,719],[1337,704],[1285,681],[1277,659],[1198,632],[1149,623]],
  [[49,498],[167,431],[205,463],[217,498],[117,552],[72,540]],
];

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
  { id: 'classroom-wall', depth: 419, outline: [[554,413],[575,370],[579,108],[568,92],[568,68],[591,62],[662,16],[666,0],[688,0],[707,26],[788,48],[803,44],[813,61],[805,83],[797,89],[796,125],[810,130],[818,114],[836,106],[838,131],[1156,211],[1169,194],[1185,191],[1190,212],[1180,225],[1227,252],[1232,266],[1211,274],[1208,356],[1128,445],[1090,493],[1053,486],[1014,493],[928,471],[918,456],[910,462],[818,450],[801,450],[775,475],[646,444],[620,437]] },
  { id: 'cafe-wall', depth: 619, outline: [[1100,480],[1116,472],[1137,472],[1130,452],[1120,441],[1126,422],[1146,412],[1263,324],[1270,308],[1286,298],[1300,315],[1428,363],[1475,375],[1481,396],[1536,409],[1536,616],[1461,680],[1403,708],[1352,692],[1269,653],[1205,632],[1162,632],[1142,607],[1147,533],[1105,543]] },
  { id: 'garden-bench', depth: 497, outline: [[54,452],[147,411],[160,416],[171,445],[191,444],[204,457],[197,475],[202,490],[205,498],[197,500],[189,483],[125,518],[123,546],[114,549],[107,523],[82,515],[82,532],[71,533],[70,509],[57,481]] },
];

export function entranceAt(point: Point): EntranceId | null {
  for (const door of Object.values(ENTRANCES)) if (inOval(point, door)) return door.id;
  return null;
}
