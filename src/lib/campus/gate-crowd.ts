import { characterBodies, characterGenders, randomCharacterLook, type CharacterLook } from './character-look';
import { headingAt, modelLook, type AvatarLook, type Facing, type PlazaPose } from './plaza-avatar';
import type { Point } from './plaza-map';
import type { SceneMap } from './scene-map';

export type CrowdMember = { id: string; name: string; flag: string; look: AvatarLook; character?: CharacterLook; spot: Point };
const PASSERS: [string, string][] = [['Mia', 'US'], ['Yuki', 'JP'], ['Lucas', 'BR'], ['Linh', 'VN'], ['Sofia', 'FR'], ['Amir', 'ID'], ['Emma', 'DE'], ['Noah', 'CA'], ['Chloe', 'GB'], ['Diego', 'MX'], ['Mei', 'TW'], ['Arjun', 'IN']];

/**
 * A new set of passers-by for each visit: code-built characters with random looks, and pixel characters.
 * Each gets a random spot that can be reached from the entrance and is clear of it and of the others.
 */
export function randomCrowd(scene: Pick<SceneMap, 'walkable' | 'nav' | 'world' | 'spawn'>, characters: number, pixels: number, random: () => number = Math.random): CrowdMember[] {
  const names = [...PASSERS].sort(() => random() - .5), spots: Point[] = [], cast: CrowdMember[] = [];
  const far = (a: Point, b: Point, distance: number) => Math.hypot(a.x - b.x, a.y - b.y) > distance;
  for (let tries = 0; spots.length < characters + pixels && tries < 600; tries++) {
    const spot = { x: Math.round(60 + random() * (scene.world.width - 120)), y: Math.round(60 + random() * (scene.world.height - 120)) };
    if (scene.walkable(spot) && far(spot, scene.spawn, 170) && spots.every(other => far(spot, other, 150)) && scene.nav.routeTo(scene.spawn, spot)) spots.push(spot);
  }
  spots.forEach((spot, index) => {
    const [name, flag] = names[index % names.length], pixel = index >= characters;
    cast.push({ id: 'npc-passer-' + index, name, flag, spot, look: modelLook(pixel ? 'ken-picnic-v3' : 'hana'),
      character: pixel ? undefined : randomCharacterLook({ body: characterBodies[Math.floor(random() * 2)], gender: characterGenders[Math.floor(random() * 2)] }) });
  });
  return cast;
}

type Walker = { home: Point; position: Point; path: Point[]; rest: number; wave: number; facing: Facing; eightWay: boolean };
const SPEED = 0.085; // plate pixels per millisecond: a stroll, slower than a student walking on purpose

/**
 * Scripted visitors who stroll around their own spot in front of the gate.
 * They are scenery, not other people: nothing here touches the network.
 */
export function createCrowd(scene: Pick<SceneMap, 'walkable' | 'nav'>, homes: { spot: Point; eightWay: boolean }[], random: () => number = Math.random) {
  const walkers: Walker[] = homes.map(({ spot, eightWay }, index) => ({
    home: spot, position: { ...spot }, path: [], rest: 600 + index * 900, wave: 0, facing: 'front', eightWay,
  }));
  function wander(walker: Walker) {
    const target = { x: walker.home.x + (random() - .5) * 240, y: walker.home.y + (random() - .5) * 110 };
    const route = scene.walkable(target) ? scene.nav.routeTo(walker.position, target) : null;
    if (route) walker.path = route; else walker.rest = 900;
  }
  function advance(walker: Walker, elapsed: number) {
    let budget = elapsed * SPEED;
    while (walker.path.length && budget > 0) {
      const target = walker.path[0], dx = target.x - walker.position.x, dy = target.y - walker.position.y;
      const distance = Math.hypot(dx, dy / .82);
      if (distance > .01) walker.facing = walker.eightWay ? headingAt(Math.atan2(dx, dy) * 180 / Math.PI)
        : Math.abs(dx) > Math.abs(dy) * 1.15 ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'back' : 'front');
      if (distance <= budget) { walker.position = target; walker.path.shift(); budget -= distance; }
      else { walker.position = { x: walker.position.x + dx * budget / distance, y: walker.position.y + dy * budget / distance }; budget = 0; }
    }
    if (!walker.path.length) {
      walker.rest = 2500 + random() * 5500;
      if (random() < .3) { walker.wave = 1700; walker.facing = 'front'; }
    }
  }
  return {
    step(elapsed: number): PlazaPose[] {
      return walkers.map(walker => {
        if (walker.path.length) advance(walker, elapsed);
        else if ((walker.rest -= elapsed) <= 0) wander(walker);
        walker.wave = Math.max(0, walker.wave - elapsed);
        return { ...walker.position, facing: walker.facing, motion: walker.path.length ? 'walk' : walker.wave ? 'wave' : 'idle' };
      });
    },
  };
}
