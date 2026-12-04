import { CHARACTER_OPTIONS } from './character3d/options';

/**
 * The student's own character, built from parts. Names refer to the character module's choices and the
 * numbers are positions in its colour lists, so a saved look stays small and can be checked on the server.
 */
export type CharacterLook = {
  v: 1;
  body: 'cute' | 'idol';
  gender: 'm' | 'f';
  face: string; skin: number;
  hair: string; hairColor: number;
  eyes: string; eyeColor: number; brows: string;
  outfit: string; palette: number;
  hat: string | null; glasses: string | null; bag: string | null;
};

export const characterBodies = ['cute', 'idol'] as const;
export const characterGenders = ['f', 'm'] as const;

export function defaultCharacterLook(): CharacterLook {
  return { v: 1, body: 'cute', gender: 'f', face: 'round', skin: 0, hair: 'bob', hairColor: 0, eyes: 'round', eyeColor: 0, brows: 'soft',
    outfit: 'hanbokSkirt', palette: 0, hat: null, glasses: null, bag: null };
}

const named = (list: readonly string[], value: unknown): value is string => typeof value === 'string' && list.includes(value);
const optional = (list: readonly string[], value: unknown): value is string | null => value === null || named(list, value);
const indexed = (list: readonly unknown[], value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) < list.length;

/** Returns the look only if every part is one the character module knows; anything else is refused. */
export function readCharacterLook(value: unknown): CharacterLook | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const look = value as Record<string, unknown>, o = CHARACTER_OPTIONS;
  if (look.v !== 1 || !named(characterBodies, look.body) || !named(characterGenders, look.gender)) return null;
  if (!named(o.face, look.face) || !named(o.hair, look.hair) || !named(o.eyes, look.eyes) || !named(o.brows, look.brows) || !named(o.outfit, look.outfit)) return null;
  if (!indexed(o.skin, look.skin) || !indexed(o.hairColor, look.hairColor) || !indexed(o.eyeColor, look.eyeColor) || !indexed(o.palette, look.palette)) return null;
  if (!optional(o.hat, look.hat) || !optional(o.glasses, look.glasses) || !optional(o.bag, look.bag)) return null;
  return { v: 1, body: look.body as CharacterLook['body'], gender: look.gender as CharacterLook['gender'], face: look.face, skin: look.skin,
    hair: look.hair, hairColor: look.hairColor, eyes: look.eyes, eyeColor: look.eyeColor, brows: look.brows,
    outfit: look.outfit, palette: look.palette, hat: look.hat, glasses: look.glasses, bag: look.bag };
}

/** The colours a costume is known for, if it has any: choosing the costume starts from them. */
export const signaturePalette = (outfit: string): number | undefined => (CHARACTER_OPTIONS.signature as Record<string, number>)[outfit];

const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const maybe = (list: readonly string[], chance: number) => Math.random() < chance ? pick(list) : null;

export function randomCharacterLook(keep: Pick<CharacterLook, 'body' | 'gender'>): CharacterLook {
  const o = CHARACTER_OPTIONS, outfit = pick(o.outfit), known = signaturePalette(outfit);
  return { v: 1, ...keep, face: pick(o.face), skin: Math.floor(Math.random() * o.skin.length), hair: pick(o.hair), hairColor: Math.floor(Math.random() * o.hairColor.length),
    eyes: pick(o.eyes), eyeColor: Math.floor(Math.random() * o.eyeColor.length), brows: pick(o.brows), outfit,
    palette: known !== undefined && Math.random() < .6 ? known : Math.floor(Math.random() * o.palette.length), hat: maybe(o.hat, .45), glasses: maybe(o.glasses, .2), bag: maybe(o.bag, .25) };
}
