export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
export type Season = (typeof SEASONS)[number];

/** The campus follows the Korean calendar: spring is March to May, wherever the student is. */
export function seasonAt(now: Date = new Date()): Season {
  const month = new Date(now.getTime() + 9 * 3600000).getUTCMonth() + 1;
  return month >= 3 && month <= 5 ? 'spring' : month <= 8 && month >= 6 ? 'summer' : month >= 9 && month <= 11 ? 'autumn' : 'winter';
}

export function readSeason(value: unknown): Season | null {
  return SEASONS.find(season => season === value) ?? null;
}

/** A map may not have every season painted yet: use the nearest one that exists. */
export function paintedSeason(wanted: Season, painted: readonly Season[]): Season {
  if (painted.includes(wanted)) return wanted;
  const order: Record<Season, Season[]> = {
    spring: ['summer', 'autumn', 'winter'], summer: ['spring', 'autumn', 'winter'],
    autumn: ['summer', 'spring', 'winter'], winter: ['autumn', 'spring', 'summer'],
  };
  return order[wanted].find(season => painted.includes(season)) ?? painted[0];
}
