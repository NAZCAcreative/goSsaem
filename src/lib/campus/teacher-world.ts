import { inOval, inPolygon, type Oval, type Point } from './plaza-map';
import { createNavigation } from './plaza-navigation';
import type { SceneMap } from './scene-map';
import { headingAt, type Facing } from './plaza-avatar';

/** Every teacher room is traced on a 1536×1024 plate, like the student campus maps. */
export const TEACHER_WORLD = { width: 1536, height: 1024 };
type Outline = [number, number][];
export type TeacherPlaceId = 'maru' | 'meeting' | 'staffroom' | 'counsel' | 'garden';
/** Something you walk up to: a door to another room (`to`), or an object that opens a teacher screen (`href`). */
export type TeacherLink = {
  id: string; name: string;
  /** Left, top, right and bottom of the painted door or object. */
  box: [number, number, number, number];
  /** Where you stand to use it. */
  at: Point;
} & ({ to: TeacherPlaceId; href?: undefined } | { href: string; to?: undefined });
export type TeacherPlace = {
  id: TeacherPlaceId; name: string;
  floor: Outline;
  /** Cushions to sit on: each group faces `toward`, the table or the middle of the room. */
  seats?: { toward: Point; spots: [number, number][] }[];
  /** Furniture you walk around. */
  ovals?: Oval[]; boxes?: Outline[];
  spawn: Point; links: TeacherLink[];
  /** The MVP board painted over the wall: its left, top, right and bottom, and where you stand to read it. */
  board?: { box: [number, number, number, number]; at: Point };
  /** Teachers in this room can talk face to face (camera and microphone): how many at once, 2 for a one-to-one room. */
  call?: number;
  /** The teacher screen this room stands for. */
  href?: string; action?: string;
  /** Shown instead of the action while the room has nothing to open yet. */
  note?: string;
};

const backToMaru = { id: 'exit', name: '쌤마루로', to: 'maru' } as const;
const southDoor = { ...backToMaru, box: [575, 880, 965, 1000], at: { x: 765, y: 950 } } satisfies TeacherLink;

/** Ssaem-maru is the hall in the middle: every other room opens off it and leads back to it. */
export const teacherPlaces: TeacherPlace[] = [
  {
    id: 'maru', name: '쌤마루',
    floor: [[210,490],[1330,490],[1460,590],[1530,700],[1530,870],[990,870],[930,985],[570,985],[510,870],[10,870],[10,700],[75,590]],
    ovals: [{ x: 760, y: 610, rx: 88, ry: 42 }, { x: 370, y: 650, rx: 115, ry: 105 }, { x: 1160, y: 650, rx: 115, ry: 105 }],
    seats: [
      { toward: { x: 760, y: 615 }, spots: [[668,592],[850,589],[672,666],[852,672]] },
      { toward: { x: 765, y: 650 }, spots: [[385,584],[345,629],[340,684],[1140,584],[1183,629],[1180,684]] },
    ],
    board: { box: [592,240,946,452], at: { x: 765, y: 505 } },
    spawn: { x: 750, y: 800 },
    links: [
      { id: 'counsel', name: '상담실', to: 'counsel', box: [70,290,190,585], at: { x: 175, y: 565 } },
      { id: 'meeting', name: '회의실', to: 'meeting', box: [395,265,585,470], at: { x: 490, y: 500 } },
      { id: 'staffroom', name: '교무실', to: 'staffroom', box: [950,265,1145,470], at: { x: 1048, y: 500 } },
      { id: 'garden', name: '옥상 정원', to: 'garden', box: [1352,290,1465,585], at: { x: 1370, y: 565 } },
    ],
  },
  {
    id: 'meeting', name: '회의실',
    floor: [[240,460],[1300,460],[1500,680],[1530,870],[1030,870],[965,985],[575,985],[505,870],[10,870],[10,690]],
    // Only the table is in the way: the rug and its cushions are floor.
    ovals: [{ x: 767, y: 545, rx: 160, ry: 62 }, { x: 1345, y: 490, rx: 65, ry: 45 }],
    boxes: [[[40,440],[270,440],[270,660],[40,660]]],
    seats: [{ toward: { x: 767, y: 540 }, spots: [[618,470],[915,465],[540,535],[995,535],[578,613],[957,613],[767,653]] }],
    spawn: { x: 765, y: 800 }, links: [southDoor],
    call: 8,
  },
  {
    id: 'staffroom', name: '교무실',
    floor: [[240,420],[1290,420],[1530,665],[1530,870],[1030,870],[965,985],[575,985],[505,870],[10,870],[10,665]],
    boxes: [[[320,420],[590,420],[575,825],[160,825]], [[955,420],[1225,420],[1375,825],[1000,825]]],
    spawn: { x: 765, y: 800 },
    links: [
      southDoor,
      { id: 'timetable', name: '수업 시간표', href: '/teacher/lessons', box: [615,185,920,355], at: { x: 765, y: 450 } },
      { id: 'materials', name: '자료 나눔', href: '/teacher/world/staffroom', box: [965,200,1185,415], at: { x: 930, y: 440 } },
      { id: 'desk', name: '내 책상', href: '/teacher/tasks', box: [170,610,560,760], at: { x: 610, y: 740 } },
    ],
    href: '/teacher/world/staffroom', action: '자료 나눔 열기',
  },
  {
    id: 'counsel', name: '상담실',
    floor: [[245,495],[1300,495],[1490,735],[1530,870],[10,870],[10,705]],
    // Only the tea table is in the way: the rug and the two floor chairs are floor.
    ovals: [{ x: 765, y: 645, rx: 135, ry: 62 }, { x: 90, y: 745, rx: 70, ry: 50 }],
    seats: [
      { toward: { x: 765, y: 650 }, spots: [[568,690],[962,690]] },
      { toward: { x: 200, y: 620 }, spots: [[322,658]] },
    ],
    boxes: [[[105,525],[305,525],[305,720],[105,720]]],
    spawn: { x: 1320, y: 690 },
    links: [
      { ...backToMaru, box: [1345,205,1500,720], at: { x: 1385, y: 670 } },
      { id: 'students', name: '학생 상담', href: '/teacher/students', box: [630,480,900,700], at: { x: 765, y: 760 } },
      { id: 'reviews', name: '후기 편지함', href: '/teacher/profile/reviews', box: [1010,375,1105,490], at: { x: 1055, y: 515 } },
    ],
    href: '/teacher/students', action: '학생 보기', call: 2,
  },
  {
    id: 'garden', name: '옥상 정원',
    floor: [[265,505],[1090,505],[1100,565],[1385,565],[1455,645],[1530,760],[1530,890],[10,890],[10,665],[150,645],[250,605]],
    ovals: [{ x: 1410, y: 630, rx: 80, ry: 55 }, { x: 75, y: 690, rx: 85, ry: 55 }, { x: 180, y: 800, rx: 65, ry: 45 }, { x: 1450, y: 800, rx: 85, ry: 55 }],
    // The tree's box reaches back to the railing: nobody stands behind the crown, which is painted on the plate.
    boxes: [[[630,505],[885,505],[885,725],[630,725]], [[995,595],[1390,595],[1390,715],[995,715]]],
    spawn: { x: 300, y: 660 },
    links: [
      { ...backToMaru, box: [105,325,240,615], at: { x: 245, y: 645 } },
      { id: 'tree', name: '성장 나무', href: '/teacher/growth', box: [640,375,885,725], at: { x: 755, y: 760 } },
    ],
    href: '/teacher/growth', action: '성장 기록 보기',
  },
];

function walkable(place: TeacherPlace, point: Point) {
  return inPolygon(point, place.floor) && !place.ovals?.some(oval => inOval(point, oval)) && !place.boxes?.some(box => inPolygon(point, box));
}

export type TeacherSeat = Point & { id: string; /** The nearest floor, where you step off and on. */ at: Point; facing: Facing };
const seating = new Map<TeacherPlaceId, TeacherSeat[]>();
export function teacherSeats(place: TeacherPlace): TeacherSeat[] {
  let seats = seating.get(place.id);
  if (seats) return seats;
  seats = (place.seats ?? []).flatMap(group => group.spots.map(([x, y]) => {
    // A cushion on the floor is walked onto; one on a bench is stepped up to from the nearest floor.
    let at: Point = place.spawn;
    search: for (let reach = 0; reach < 400; reach += 10) {
      for (let turn = 0; turn < 16; turn++) {
        const spot = { x: x + reach * Math.sin(turn * Math.PI / 8), y: y + reach * .82 * Math.cos(turn * Math.PI / 8) };
        if (walkable(place, spot)) { at = spot; break search; }
      }
    }
    return { id: 'seat-' + x + '-' + y, x, y, at, facing: headingAt(Math.atan2(group.toward.x - x, group.toward.y - y) * 180 / Math.PI) };
  }));
  seating.set(place.id, seats);
  return seats;
}

/** The room as a map for the campus walking engine, so a teacher moves exactly as a student does. */
export function teacherScene(place: TeacherPlace, spawn: Point): SceneMap {
  const open = (point: Point) => walkable(place, point);
  const nav = createNavigation(TEACHER_WORLD, open);
  return {
    id: 'teacher-' + place.id, image: '/img/teacher/world-' + place.id + '.webp', world: TEACHER_WORLD, spawn, greeting: spawn,
    entrances: Object.fromEntries([
      ...place.links.map(link => [link.id, { id: link.id, ...link.at, ko: link.name, en: link.name }]),
      ...teacherSeats(place).map(seat => [seat.id, { id: seat.id, ...seat.at, ko: '방석', en: 'Cushion' }]),
      ...(place.board ? [['mvp', { id: 'mvp', ...place.board.at, ko: 'MVP 선생님', en: 'MVP teachers' }]] : []),
    ]),
    scenery: [], walkable: open, arrowsOnly: true, seats: teacherSeats(place),
    // Walking up to a door to another room goes through it. Objects that open a teacher page are pressed instead.
    entranceAt: point => place.links.find(link => link.to && Math.hypot(link.at.x - point.x, link.at.y - point.y) < 30)?.id ?? null,
    nav: {
      clearSegment: nav.clearSegment,
      // A tap on furniture or a wall walks towards it and stops at the last free spot.
      routeTo(from, to) {
        let goal = to;
        for (let back = 0.04; back < 1 && !open(goal); back += 0.04) {
          goal = { x: to.x + (from.x - to.x) * back, y: to.y + (from.y - to.y) * back };
        }
        return nav.routeTo(from, goal);
      },
    },
  };
}
