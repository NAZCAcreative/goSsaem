import type { Point } from './plaza-map';
import type { RoomId } from './room-maps';

export type CampusAnimalSpecies = 'dog' | 'cat' | 'bird';
type Localized = { ko: string; en: string };
export type CampusAnimal = {
  id: string;
  species: CampusAnimalSpecies;
  palette: 0 | 1 | 2 | 3;
  name: Localized;
  action: Localized;
  reaction: Localized;
  /** Ground patrol stops. For birds these are the corners of a safe flight and landing area. */
  stops: readonly Point[];
};

const actions = {
  dog: { ko: '쓰다듬기', en: 'Pet' },
  cat: { ko: '턱 긁어주기', en: 'Scratch chin' },
  bird: { ko: '휘파람 불기', en: 'Whistle' },
} satisfies Record<CampusAnimalSpecies, Localized>;

function animal(
  id: string, species: CampusAnimalSpecies, palette: CampusAnimal['palette'], name: Localized, reaction: Localized,
  ...stops: [Point, Point, ...Point[]]
): CampusAnimal {
  return { id, species, palette, name, action: actions[species], reaction, stops };
}

const residents = {
  gate: [
    animal('bori', 'dog', 1, { ko: '보리', en: 'Bori' }, { ko: '반가워서 꼬리가 빙글빙글!', en: 'My tail is going in circles!' },
      { x: 1015, y: 800 }, { x: 1070, y: 790 }, { x: 1040, y: 816 }),
    animal('kong', 'bird', 2, { ko: '콩이', en: 'Kong' }, { ko: '짹짹! 내 노래도 들어 봐!', en: 'Chirp! Listen to my song!' },
      { x: 570, y: 760 }, { x: 825, y: 945 }, { x: 370, y: 891 }),
  ],
  plaza: [
    animal('maru', 'dog', 0, { ko: '마루', en: 'Maru' }, { ko: '멍! 한 바퀴 더 돌까?', en: 'Woof! Another lap?' },
      { x: 905, y: 767 }, { x: 985, y: 746 }, { x: 955, y: 780 }),
    animal('cham', 'bird', 0, { ko: '참이', en: 'Cham' }, { ko: '짹짹, 분수 소리랑 딱 맞아!', en: 'Chirp! Right on the fountain’s beat!' },
      { x: 590, y: 550 }, { x: 960, y: 636 }, { x: 475, y: 749 }),
  ],
  cafe: [
    animal('latte', 'cat', 1, { ko: '라테', en: 'Latte' }, { ko: '고르릉… 거기가 좋아.', en: 'Purr… that’s the spot.' },
      { x: 425, y: 800 }, { x: 492, y: 779 }, { x: 466, y: 814 }),
  ],
  library: [
    animal('ink', 'cat', 3, { ko: '잉크', en: 'Ink' }, { ko: '냐옹… 여기선 조용조용.', en: 'Mew… library voice.' },
      { x: 1124, y: 601 }, { x: 1046, y: 578 }, { x: 1070, y: 612 }),
  ],
  hall: [
    animal('dali', 'dog', 2, { ko: '달이', en: 'Dali' }, { ko: '멍! 내 앞발도 잡아 줘!', en: 'Woof! Here’s my paw!' },
      { x: 905, y: 790 }, { x: 970, y: 763 }, { x: 949, y: 803 }),
  ],
  classroom: [
    animal('dubu', 'cat', 0, { ko: '두부', en: 'Dubu' }, { ko: '가르릉… 쉬는 시간이 최고야.', en: 'Purr… I love recess.' },
      { x: 635, y: 720 }, { x: 685, y: 703 }, { x: 654, y: 745 }),
  ],
  club: [
    animal('miso', 'cat', 2, { ko: '미소', en: 'Miso' }, { ko: '야옹! 나도 동아리원이야.', en: 'Meow! I’m in the club too.' },
      { x: 908, y: 754 }, { x: 978, y: 736 }, { x: 953, y: 770 }),
  ],
  living: [
    animal('hodu', 'dog', 3, { ko: '호두', en: 'Hodu' }, { ko: '킁킁, 어디서 고소한 냄새가 나!', en: 'Sniff! Is that fresh bread?' },
      { x: 371, y: 739 }, { x: 448, y: 712 }, { x: 424, y: 751 }),
  ],
  garden: [
    animal('byul', 'bird', 1, { ko: '별이', en: 'Byeol' }, { ko: '삐요! 그 가락, 나도 알아.', en: 'Tweet! I know that tune.' },
      { x: 798, y: 511 }, { x: 592, y: 355 }, { x: 854, y: 315 }),
  ],
  learning: [
    animal('nabi', 'cat', 1, { ko: '나비', en: 'Nabi' }, { ko: '가르릉… 한 번만 더!', en: 'Purr… one more scratch!' },
      { x: 1095, y: 628 }, { x: 1022, y: 603 }, { x: 1057, y: 644 }),
  ],
  hill: [
    animal('sol', 'bird', 3, { ko: '솔이', en: 'Sol' }, { ko: '삐리리! 언덕에 울려 퍼져!', en: 'Tweet! Hear the echo?' },
      { x: 1052, y: 613 }, { x: 620, y: 490 }, { x: 740, y: 703 }),
  ],
  festival: [
    animal('mandu', 'dog', 0, { ko: '만두', en: 'Mandu' }, { ko: '멍멍! 박자에 맞춰 폴짝!', en: 'Woof! I can hop to the beat!' },
      { x: 424, y: 674 }, { x: 500, y: 644 }, { x: 461, y: 691 }),
  ],
} satisfies Record<RoomId | 'plaza' | 'gate', readonly CampusAnimal[]>;

export function animalsForMap(mapId: string): readonly CampusAnimal[] {
  return Object.hasOwn(residents, mapId) ? residents[mapId as keyof typeof residents] : [];
}
