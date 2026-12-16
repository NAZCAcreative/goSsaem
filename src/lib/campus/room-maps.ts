import { inOval, inPolygon, type Oval, type Point } from './plaza-map';
import { createNavigation } from './plaza-navigation';
import type { SceneMap } from './scene-map';

/**
 * Every campus map other than the gate and the plaza: rooms and outdoor areas you walk into through a door.
 * Traced on 1536×1024 plates. Each map's way in is painted on the side you arrive from:
 * east of the plaza the door is on the left, west of it on the right, north of it at the bottom.
 */
export const ROOM_IDS = ['cafe', 'library', 'hall', 'classroom', 'club', 'living', 'garden', 'learning', 'hill', 'festival'] as const;
export type RoomId = (typeof ROOM_IDS)[number];
/** 'exit' is the way back towards the plaza; other ids are further doors on that map. */
export type RoomDoorId = string;
const WORLD = { width: 1536, height: 1024 };
type Outline = [number, number][];
/** `to` is where the door leads; a door without it has not opened yet. */
export type RoomDoor = Oval & { arrow: Point; ko: string; en: string; to?: 'plaza' | RoomId };
type RoomPlan = {
  floor: Outline;
  /** Things standing on the floor that you walk around, such as benches. */
  blocks?: Outline[];
  doors: { exit: RoomDoor & { to: 'plaza' | RoomId } } & Record<string, RoomDoor>;
  spawn: Point; greeting: Point;
  scenery: SceneMap['scenery']; spots: Point[];
  /** Where the map's host stands, such as the barista in front of the counter. */
  host?: Point;
  /** Coming from that map, you start at this door instead of the usual spot. */
  arrivals?: Partial<Record<RoomId, string>>;
};
const toPlaza = { ko: '광장으로', en: 'To the plaza', to: 'plaza' } as const;
const toHall = { ko: '본관으로', en: 'To the main hall', to: 'hall' } as const;
/** The classroom door's sign while the plaza is closed: it leads back to the student's own room. */
export const TO_MY_ROOM = { ko: '기숙사로', en: 'To the dorm' } as const;

const plans: Record<RoomId, RoomPlan> = {
  cafe: {
    floor: [[430,400],[1070,400],[1160,380],[1200,430],[1215,560],[1300,615],[1350,630],[1355,780],[1420,830],[1516,840],[1516,1004],[30,1004],[30,800],[150,790],[170,610],[330,600],[430,560]],
    doors: { exit: { x: 90, y: 890, rx: 55, ry: 55, arrow: { x: 330, y: 880 }, ...toPlaza } },
    spawn: { x: 300, y: 880 }, greeting: { x: 880, y: 560 },
    scenery: [], spots: [{ x: 640, y: 760 }, { x: 1080, y: 820 }], host: { x: 770, y: 430 },
  },
  library: {
    floor: [[460,310],[1050,310],[1070,410],[1320,410],[1335,490],[1420,560],[1440,670],[1430,685],[1050,685],[1050,890],[480,890],[480,685],[70,680],[110,570],[215,560],[215,385],[235,350],[450,350]],
    doors: { exit: { x: 1385, y: 590, rx: 50, ry: 40, arrow: { x: 1220, y: 590 }, ...toPlaza } },
    spawn: { x: 1250, y: 600 }, greeting: { x: 760, y: 480 },
    scenery: [], spots: [{ x: 700, y: 560 }, { x: 400, y: 600 }], host: { x: 620, y: 340 },
  },
  // Inside the main hall's big door: the classrooms, the club room and the back door to the festival yard.
  hall: {
    floor: [[300,360],[580,330],[680,330],[680,305],[860,305],[860,330],[1220,335],[1330,480],[1335,600],[1440,620],[1490,735],[1030,740],[1030,945],[510,945],[510,740],[60,735],[140,600],[250,420]],
    doors: {
      exit: { x: 765, y: 925, rx: 130, ry: 18, arrow: { x: 765, y: 790 }, ...toPlaza },
      festival: { x: 770, y: 312, rx: 80, ry: 10, arrow: { x: 770, y: 420 }, ko: '행사 마당', en: 'Festival yard', to: 'festival' },
      classroom: { x: 245, y: 450, rx: 28, ry: 22, arrow: { x: 380, y: 470 }, ko: '교실', en: 'Classroom', to: 'classroom' },
      classroom2: { x: 120, y: 680, rx: 30, ry: 24, arrow: { x: 260, y: 680 }, ko: '교실 2', en: 'Classroom 2' },
      club: { x: 1320, y: 520, rx: 26, ry: 24, arrow: { x: 1190, y: 520 }, ko: '동아리방', en: 'Club room', to: 'club' },
    },
    spawn: { x: 765, y: 820 }, greeting: { x: 765, y: 560 },
    scenery: [], spots: [{ x: 620, y: 560 }, { x: 940, y: 640 }], arrivals: { classroom: 'classroom', club: 'club', festival: 'festival' },
  },
  classroom: {
    floor: [[470,330],[620,330],[620,365],[925,365],[925,330],[1075,330],[1090,420],[1118,510],[1150,610],[1190,735],[1030,740],[1030,945],[510,945],[510,740],[375,735],[400,610],[425,510],[450,420]],
    doors: { exit: { x: 765, y: 925, rx: 130, ry: 18, arrow: { x: 765, y: 790 }, ...toHall } },
    spawn: { x: 765, y: 820 }, greeting: { x: 765, y: 480 },
    scenery: [], spots: [{ x: 560, y: 560 }, { x: 960, y: 640 }], host: { x: 765, y: 390 },
  },
  club: {
    floor: [[330,340],[500,340],[500,375],[1035,375],[1035,340],[1170,340],[1165,410],[1195,455],[1235,500],[1270,555],[1310,610],[1340,680],[1440,690],[1480,735],[1030,740],[1030,945],[510,945],[510,740],[60,735],[110,640],[290,360]],
    doors: { exit: { x: 765, y: 925, rx: 130, ry: 18, arrow: { x: 765, y: 790 }, ...toHall } },
    spawn: { x: 765, y: 820 }, greeting: { x: 765, y: 520 },
    scenery: [], spots: [{ x: 450, y: 560 }, { x: 980, y: 620 }], host: { x: 765, y: 410 },
  },
  living: {
    floor: [[450,200],[610,200],[650,255],[700,310],[850,275],[900,280],[900,305],[720,330],[760,480],[820,590],[885,585],[890,620],[835,625],[860,800],[870,900],[935,905],[935,950],[880,955],[885,1004],[320,1004],[300,880],[250,810],[20,800],[20,710],[290,650],[335,560],[365,300]],
    doors: {
      exit: { x: 40, y: 755, rx: 30, ry: 45, arrow: { x: 230, y: 740 }, ...toPlaza },
      garden: { x: 527, y: 205, rx: 60, ry: 14, arrow: { x: 520, y: 330 }, ko: '달빛 정원', en: 'Moon garden', to: 'garden' },
      market: { x: 880, y: 292, rx: 22, ry: 14, arrow: { x: 760, y: 320 }, ko: '장터', en: 'Market' },
      dorm: { x: 872, y: 603, rx: 20, ry: 16, arrow: { x: 790, y: 610 }, ko: '기숙사', en: 'Dormitory' },
      lounge: { x: 915, y: 928, rx: 22, ry: 20, arrow: { x: 830, y: 930 }, ko: '라운지', en: 'Lounge' },
    },
    spawn: { x: 230, y: 740 }, greeting: { x: 520, y: 600 },
    scenery: [], spots: [{ x: 500, y: 450 }, { x: 620, y: 760 }], arrivals: { garden: 'garden' },
  },
  garden: {
    floor: [[560,300],[880,300],[880,470],[940,530],[1010,570],[1250,590],[1260,620],[1100,640],[1090,730],[970,730],[950,650],[840,620],[830,1004],[690,1004],[670,620],[560,650],[520,725],[470,725],[460,560],[250,540],[240,430],[330,410],[450,410],[560,400]],
    doors: { exit: { x: 760, y: 975, rx: 70, ry: 25, arrow: { x: 760, y: 600 }, ko: '생활 골목으로', en: 'To Market lane', to: 'living' } },
    spawn: { x: 700, y: 540 }, greeting: { x: 650, y: 480 },
    // The moon gate's roof is drawn over anyone walking under it.
    scenery: [{ id: 'moon-gate', depth: 940, outline: [[530,720],[560,680],[640,640],[740,622],[850,640],[940,690],[960,740],[870,790],[860,760],[800,722],[740,712],[680,722],[630,760],[615,800]] }],
    spots: [{ x: 700, y: 340 }, { x: 1100, y: 610 }], host: { x: 500, y: 450 },
  },
  learning: {
    floor: [[765,205],[985,205],[1050,300],[1125,450],[1200,590],[1340,595],[1430,600],[1430,640],[1280,660],[1310,760],[1400,900],[1430,1004],[660,1004],[625,925],[625,850],[615,700],[645,560],[610,540],[612,505],[660,490],[700,340],[690,290],[690,255]],
    doors: {
      exit: { x: 1395, y: 618, rx: 38, ry: 20, arrow: { x: 1230, y: 640 }, ...toPlaza },
      hill: { x: 875, y: 212, rx: 100, ry: 10, arrow: { x: 875, y: 330 }, ko: '누마루 언덕', en: 'Pavilion hill', to: 'hill' },
      study1: { x: 705, y: 268, rx: 18, ry: 12, arrow: { x: 790, y: 300 }, ko: '공부방', en: 'Study room' },
      study2: { x: 628, y: 522, rx: 16, ry: 14, arrow: { x: 720, y: 540 }, ko: '공부방', en: 'Study room' },
      study3: { x: 640, y: 888, rx: 16, ry: 22, arrow: { x: 740, y: 890 }, ko: '공부방', en: 'Study room' },
    },
    spawn: { x: 1230, y: 640 }, greeting: { x: 900, y: 600 },
    scenery: [], spots: [{ x: 880, y: 500 }, { x: 950, y: 800 }], arrivals: { hill: 'hill' },
  },
  hill: {
    floor: [[200,470],[420,445],[610,440],[760,400],[1150,390],[1230,450],[1330,520],[1380,640],[1400,700],[1500,800],[1516,1004],[1020,1004],[1140,740],[1040,700],[900,720],[700,760],[640,1004],[440,1004],[420,900],[290,860],[270,700],[240,560]],
    doors: { exit: { x: 1280, y: 985, rx: 180, ry: 18, arrow: { x: 1220, y: 720 }, ko: '배움 골목으로', en: 'To Study lane', to: 'learning' } },
    spawn: { x: 1150, y: 640 }, greeting: { x: 700, y: 560 },
    scenery: [], spots: [{ x: 500, y: 600 }, { x: 900, y: 560 }],
  },
  festival: {
    floor: [[350,335],[430,335],[430,400],[1100,400],[1100,335],[1185,335],[1185,500],[1360,505],[1400,560],[1390,740],[1360,790],[1300,800],[300,800],[295,1004],[190,1004],[180,790],[150,740],[150,560],[130,500],[345,500]],
    blocks: [[[440,405],[650,405],[650,525],[440,525]], [[890,405],[1095,405],[1095,525],[890,525]]],
    // The east gate is painted too; only the west one is a door, so the minimap has a corner to sit in.
    doors: { exit: { x: 240, y: 960, rx: 50, ry: 30, arrow: { x: 250, y: 720 }, ...toHall } },
    spawn: { x: 300, y: 700 }, greeting: { x: 770, y: 600 },
    scenery: [], spots: [{ x: 770, y: 620 }, { x: 1000, y: 680 }],
  },
};

/** Name of each map and the phrase you practise there (Korean, then English). */
export const ROOM_INFO: Record<RoomId, { en: string; ko: string; phrase: [string, string] }> = {
  hall: { en: 'Main hall', ko: '본관 복도', phrase: ['교실이 어디예요?', 'Where is the classroom?'] },
  cafe: { en: 'Student Cafe', ko: '학생 카페', phrase: ['따뜻한 차 한 잔 주세요.', 'One cup of hot tea, please.'] },
  library: { en: 'Library', ko: '도서관', phrase: ['이 단어는 무슨 뜻이에요?', 'What does this word mean?'] },
  classroom: { en: 'Classroom', ko: '교실', phrase: ['선생님, 질문 있어요!', 'Teacher, I have a question!'] },
  club: { en: 'Club room', ko: '동아리방', phrase: ['어떤 노래를 좋아해요?', 'What songs do you like?'] },
  living: { en: 'Market lane', ko: '생활 골목', phrase: ['이거 얼마예요?', 'How much is this?'] },
  garden: { en: 'Moon garden', ko: '달빛 정원', phrase: ['꽃이 정말 예뻐요.', 'The flowers are so pretty.'] },
  learning: { en: 'Study lane', ko: '배움 골목', phrase: ['같이 공부할래요?', 'Shall we study together?'] },
  hill: { en: 'Pavilion hill', ko: '누마루 언덕', phrase: ['경치가 정말 좋아요.', 'The view is really nice.'] },
  festival: { en: 'Festival yard', ko: '행사 마당', phrase: ['축제가 기대돼요!', 'I can’t wait for the festival!'] },
};
/** Maps only full students (a paid class attended) may enter. */
export const STUDENT_ONLY_ROOMS: readonly RoomId[] = ['classroom'];

const scenes = new Map<string, SceneMap<RoomDoorId>>();
export function isRoomId(value: unknown): value is RoomId {
  return ROOM_IDS.some(id => id === value);
}
export function roomPlan(id: RoomId) { return plans[id]; }
/** True when the door leads into a map kept for full students. */
export function roomDoorStudentOnly(room: RoomId, door: string): boolean {
  const to = plans[room].doors[door]?.to;
  return !!to && to !== 'plaza' && STUDENT_ONLY_ROOMS.includes(to);
}
/** The page a door leads to, or null while it has not opened. The next map learns where you came from. */
export function roomDoorRoute(room: RoomId, door: 'exit'): string;
export function roomDoorRoute(room: RoomId, door: string): string | null;
export function roomDoorRoute(room: RoomId, door: string): string | null {
  const to = plans[room].doors[door]?.to;
  if (!to) return null;
  return (to === 'plaza' ? '/student/campus/plaza' : '/student/campus/room/' + to) + '?from=' + room;
}
/** `from` is the map you just left; you start beside the door that leads back to it. */
export function roomScene(id: RoomId, from?: string): SceneMap<RoomDoorId> {
  const plan = plans[id];
  const arrival = from && isRoomId(from) ? plan.arrivals?.[from] : undefined;
  const key = id + '|' + (arrival ?? '');
  let scene = scenes.get(key);
  if (!scene) {
    const walkable = (point: Point) => inPolygon(point, plan.floor) && !plan.blocks?.some(block => inPolygon(point, block));
    const doors = Object.entries(plan.doors);
    scenes.set(key, scene = {
      id, image: '/campus/maps/' + id + '/spring.webp', world: WORLD, spawn: arrival ? plan.doors[arrival].arrow : plan.spawn, greeting: plan.greeting,
      entrances: Object.fromEntries(doors.map(([door, { to: _to, ...oval }]) => [door, { id: door, ...oval }])), scenery: plan.scenery,
      walkable, entranceAt: point => doors.find(([, oval]) => inOval(point, oval))?.[0] ?? null, nav: createNavigation(WORLD, walkable),
    });
  }
  return scene;
}
