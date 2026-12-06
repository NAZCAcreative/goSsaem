import { ENTRANCES, FOUNTAIN_GREETING, SCENERY, SPAWN, WORLD, entranceAt, walkable, type EntranceId, type Point } from './plaza-map';
import { plazaNavigation, type Navigation } from './plaza-navigation';

/** `arrow` is where the guide arrows on the floor begin; they run from there to the door. */
export type SceneDoor<Id extends string = string> = { id: Id; x: number; y: number; ko: string; en: string; arrow?: Point };

/** Everything the walking engine needs to know about one map. Coordinates are plate pixels (foot contacts). */
export type SceneMap<Id extends string = string> = {
  id: string;
  /** Background plate; its pixel size is `world`. */
  image: string;
  world: { width: number; height: number };
  spawn: Point;
  /** Vertical screen position of the player's feet while following them, as a fraction of the viewport. */
  followHeight?: number;
  /** Where "come and say hello" walks the student. */
  greeting: Point;
  entrances: Record<Id, SceneDoor<Id>>;
  /** Silhouettes repainted above students standing behind them. */
  scenery: { id: string; depth: number; outline: [number, number][] }[];
  walkable: (point: Point) => boolean;
  entranceAt: (point: Point) => Id | null;
  nav: Navigation;
};

export const PLAZA_SCENE: SceneMap<EntranceId> = {
  id: 'plaza', image: '/campus/maps/plaza/spring.webp', world: WORLD, spawn: SPAWN, greeting: FOUNTAIN_GREETING,
  entrances: ENTRANCES, scenery: SCENERY, walkable, entranceAt, nav: plazaNavigation,
};
