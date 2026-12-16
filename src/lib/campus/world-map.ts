/**
 * The whole campus on one painting (1536×1024): where each place sits and whether you can go there yet.
 * `x, y` is where the name tag goes; `fog` is the oval that dims a place that has not opened.
 */
export type WorldPlaceId = 'gate' | 'plaza' | 'library' | 'cafe' | 'hall' | 'club' | 'learning' | 'living' | 'garden' | 'festival' | 'hill';
/** open: every enrolled student. student: after a paid class. soon: not built yet. */
export type WorldAccess = 'open' | 'student' | 'soon';
export type WorldPlace = { id: WorldPlaceId; ko: string; en: string; x: number; y: number; access: WorldAccess; href?: string; fog?: { x: number; y: number; rx: number; ry: number } };

export const WORLD_MAP = { image: '/campus/maps/world/spring.webp', width: 1536, height: 1024 };

export const WORLD_PLACES: WorldPlace[] = [
  // A student may step back out: they stand outside under their own name and walk in again through the gate.
  { id: 'gate', ko: '교문', en: 'School gate', x: 768, y: 745, access: 'open', href: '/student?from=plaza' },
  { id: 'plaza', ko: '광장', en: 'Plaza', x: 768, y: 615, access: 'open', href: '/student/campus/plaza' },
  { id: 'library', ko: '도서관', en: 'Library', x: 478, y: 418, access: 'open', href: '/student/campus/room/library' },
  { id: 'cafe', ko: '카페', en: 'Cafe', x: 1048, y: 410, access: 'open', href: '/student/campus/room/cafe' },
  { id: 'hall', ko: '본관', en: 'Main hall', x: 768, y: 262, access: 'open', href: '/student/campus/room/hall' },
  { id: 'club', ko: '동아리방', en: 'Club room', x: 925, y: 318, access: 'open', href: '/student/campus/room/club' },
  { id: 'learning', ko: '배움 골목', en: 'Study lane', x: 190, y: 478, access: 'open', href: '/student/campus/room/learning' },
  { id: 'living', ko: '생활 골목', en: 'Market lane', x: 1345, y: 478, access: 'open', href: '/student/campus/room/living' },
  { id: 'garden', ko: '달빛 정원', en: 'Moon garden', x: 1295, y: 165, access: 'open', href: '/student/campus/room/garden' },
  { id: 'festival', ko: '행사 마당', en: 'Festival yard', x: 768, y: 112, access: 'open', href: '/student/campus/room/festival' },
  { id: 'hill', ko: '누마루 언덕', en: 'Pavilion hill', x: 252, y: 118, access: 'open', href: '/student/campus/room/hill' },
];

/** What happens when someone standing at `here` picks `place`. */
export type WorldVisit = 'here' | 'go' | 'enrol' | 'student' | 'soon' | 'inside';
export function worldVisit(place: WorldPlace, here: WorldPlaceId, guest: boolean, full = false): WorldVisit {
  if (place.id === here) return 'here';
  if (place.access === 'soon') return 'soon';
  if (guest) return 'enrol';
  if (place.access === 'student' && !full) return 'student';
  return place.href ? 'go' : 'inside';
}

/** Leaving a room for the plaza puts you outside that room's door. */
export function worldRoute(place: WorldPlace, here: WorldPlaceId): string | null {
  if (!place.href) return null;
  return place.id === 'plaza' && here !== 'gate' ? place.href + '?from=' + here : place.href;
}
