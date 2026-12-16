import { CHARACTER_OPTIONS } from './character3d/options';
import { teacherEffects, teacherHairstyles, teacherWardrobe, type TeacherEffect } from './teacher-wardrobe';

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
  effect?: TeacherEffect;
};

export const characterBodies = ['cute', 'idol'] as const;
export const characterGenders = ['f', 'm'] as const;

export function defaultCharacterLook(): CharacterLook {
  return { v: 1, body: 'cute', gender: 'f', face: 'round', skin: 0, hair: 'bob', hairColor: 0, eyes: 'round', eyeColor: 0, brows: 'soft',
    outfit: 'hanbokSkirt', palette: 0, hat: null, glasses: null, bag: null };
}

/**
 * The figure of someone who has not made a character: a visitor at the gate, or a student before their first visit to the maker.
 * Everyone gets the same plain one, in a skin tone of their own, so a character that was made stands out beside it.
 */
export function plainCharacterLook(skin = Math.floor(Math.random() * CHARACTER_OPTIONS.skin.length)): CharacterLook {
  return { v: 1, body: 'cute', gender: 'm', face: 'round', skin: Math.min(CHARACTER_OPTIONS.skin.length - 1, Math.max(0, Math.trunc(skin) || 0)), hair: 'short', hairColor: 1, eyes: 'round', eyeColor: 0, brows: 'soft',
    outfit: 'modelTee', palette: 2, hat: null, glasses: null, bag: null };
}

/** What each gender starts from. Nothing is locked: these are only the parts a first choice of gender brings with it. */
const genderStart = {
  f: { hair: 'wave', eyes: 'dewy', brows: 'soft', outfit: 'cardigan' },
  m: { hair: 'comma', eyes: 'wide', brows: 'straight', outfit: 'hoodie' },
} as const;
/** What goes with the starting clothes: the calm colours of a Seoul street, a hat and a bag. Given once, with the first character. */
const genderExtras = {
  f: { palette: 40, hat: 'beret', bag: 'crossbag' },
  m: { palette: 11, hat: 'cap', bag: 'crossbag' },
} as const;
/** The character someone starts with once they have said whether they are a boy or a girl. */
export const genderCharacterLook = (gender: CharacterLook['gender']): CharacterLook => ({ ...defaultCharacterLook(), gender, ...genderStart[gender], ...genderExtras[gender] });
/** Changes the gender. A part still at the other gender's starting choice follows; a part the student chose stays. */
export function withGender(look: CharacterLook, gender: CharacterLook['gender']): CharacterLook {
  if (look.gender === gender) return look;
  const from = genderStart[look.gender], to = genderStart[gender], next = { ...look, gender };
  for (const part of ['hair', 'eyes', 'brows', 'outfit'] as const) if (look[part] === from[part]) next[part] = to[part];
  return next;
}

const named = (list: readonly string[], value: unknown): value is string => typeof value === 'string' && list.includes(value);
const optional = (list: readonly string[], value: unknown): value is string | null => value === null || named(list, value);
const indexed = (list: readonly unknown[], value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) < list.length;

/** Returns the look only if every part is one the character module knows; anything else is refused. */
export function readCharacterLook(value: unknown, role: 'student' | 'teacher' = 'student'): CharacterLook | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const look = value as Record<string, unknown>, o = CHARACTER_OPTIONS;
  if (look.v !== 1 || !named(characterBodies, look.body) || !named(characterGenders, look.gender)) return null;
  const outfits = role === 'teacher' ? teacherWardrobe.map(item => item.id) : o.outfit;
  const hair = look.hair;
  if (!named(o.hair, hair) && !(role === 'teacher' && named(teacherHairstyles.map(item => item.id), hair))) return null;
  if (!named(o.face, look.face) || !named(o.eyes, look.eyes) || !named(o.brows, look.brows) || !named(outfits, look.outfit)) return null;
  if (!indexed(o.skin, look.skin) || !indexed(o.hairColor, look.hairColor) || !indexed(o.eyeColor, look.eyeColor) || !indexed(o.palette, look.palette)) return null;
  const teacherHat = role === 'teacher' ? teacherWardrobe.find(item => item.id === look.outfit)?.hat : null;
  if (!optional(o.hat, look.hat) && (typeof look.hat !== 'string' || look.hat !== teacherHat)) return null;
  if (!optional(o.glasses, look.glasses) || !optional(o.bag, look.bag)) return null;
  const effect = teacherEffects.find(item => item.id === look.effect)?.id;
  if (look.effect !== undefined && (role !== 'teacher' || !effect)) return null;
  return { v: 1, body: look.body as CharacterLook['body'], gender: look.gender as CharacterLook['gender'], face: look.face, skin: look.skin,
    hair, hairColor: look.hairColor, eyes: look.eyes, eyeColor: look.eyeColor, brows: look.brows,
    outfit: look.outfit, palette: look.palette, hat: look.hat, glasses: look.glasses, bag: look.bag, ...(effect && {effect}) };
}

/** The colours a costume is known for, if it has any: choosing the costume starts from them. */
export const signaturePalette = (outfit: string): number | undefined => (CHARACTER_OPTIONS.signature as Record<string, number>)[outfit];

const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const maybe = (list: readonly string[], chance: number) => Math.random() < chance ? pick(list) : null;

/** Choices that lean to one gender. A surprise mostly avoids the other gender's, and one time in four takes anything. */
const leaning = {
  f: { hair: ['bob', 'wave', 'long', 'pigtails', 'bun', 'ponytail', 'twinBuns', 'highPony', 'braids'], eyes: ['lash', 'doll'], brows: ['thin', 'arched'],
    outfit: ['seonnyeo', 'queen', 'sailor', 'modernHanbok', 'hanbokSkirt', 'hanbokLong', 'dress'] },
  m: { hair: ['short', 'bowl', 'sidePart', 'spiky', 'comma', 'twoBlock', 'leafCut', 'ivyLeague', 'frenchCrop', 'sheerDandy', 'stageSweep', 'layeredMullet'], eyes: [] as string[], brows: ['thick', 'bushy', 'bold'],
    outfit: ['sillaWarrior', 'joseonWarrior', 'king', 'prince', 'dopo', 'suit', 'hanbokBaji'] },
};
export function randomCharacterLook(keep: Pick<CharacterLook, 'body' | 'gender'>): CharacterLook {
  const all = CHARACTER_OPTIONS, other = leaning[keep.gender === 'f' ? 'm' : 'f'];
  const suited = (part: 'hair' | 'eyes' | 'brows' | 'outfit') => Math.random() < .25 ? all[part] : all[part].filter(name => !other[part].includes(name));
  const o = { ...all, hair: suited('hair'), eyes: suited('eyes'), brows: suited('brows'), outfit: suited('outfit') };
  const outfit = pick(o.outfit), known = signaturePalette(outfit);
  return { v: 1, ...keep, face: pick(o.face), skin: Math.floor(Math.random() * o.skin.length), hair: pick(o.hair), hairColor: Math.floor(Math.random() * o.hairColor.length),
    eyes: pick(o.eyes), eyeColor: Math.floor(Math.random() * o.eyeColor.length), brows: pick(o.brows), outfit,
    palette: known !== undefined && Math.random() < .6 ? known : Math.floor(Math.random() * o.palette.length), hat: maybe(o.hat, .45), glasses: maybe(o.glasses, .2), bag: maybe(o.bag, .25) };
}
