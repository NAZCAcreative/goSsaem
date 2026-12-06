/** The same saved appearance travels with the student and renders in every campus view. */
export const avatarChoices = {
  model: ['hana', 'ken', 'miso', 'bomi', 'ken-picnic-v1', 'ken-picnic-v2', 'ken-picnic-v3'],
  skin: ['peach', 'honey', 'umber', 'mocha'],
  face: ['bright', 'merry', 'curious', 'dreamy'],
  hair: ['curtains', 'signature', 'tied', 'curls', 'braids'],
  hairColor: ['original', 'chestnut', 'auburn', 'ink', 'rose', 'lavender'],
  top: ['varsity', 'spring', 'mint', 'jacket', 'sailor', 'daisy'],
  bottom: ['cocoa', 'skirt', 'shorts', 'denim'],
  shoes: ['loafers', 'sneakers', 'boots'],
  hat: ['none', 'olive', 'beret', 'bear', 'bunny'],
  accessory: ['none', 'bookbag', 'glasses', 'blossom', 'satchel', 'scarf'],
} as const;

export type AvatarLook = { [K in keyof typeof avatarChoices]: typeof avatarChoices[K][number] };
export type EquippedAvatar = { look: AvatarLook; updatedAt: string };
export const plazaFacings = ['front','front-right','right','back-right','back','back-left','left','front-left'] as const;
export type Facing = (typeof plazaFacings)[number];
export const headingAt = (degrees: number): Facing => plazaFacings[(Math.round(degrees / 45) % 8 + 8) % 8];
export const plazaMotions = ['idle', 'walk', 'run', 'wave', 'bow', 'dance', 'sit'] as const;
export type Motion = (typeof plazaMotions)[number];
export type PlazaPose = { x: number; y: number; facing: Facing; motion: Motion };
export const isMovingMotion = (motion: Motion) => motion === 'walk' || motion === 'run';

const skinTones = { peach: 0xffcfad, honey: 0xdeaa79, umber: 0xb57d59, mocha: 0x8c5b47 };
const coatTones = { hana: skinTones.peach, ken: skinTones.peach, miso: 0xe9b989, bomi: 0xf5e2d1, 'ken-picnic-v1': skinTones.peach, 'ken-picnic-v2': skinTones.peach, 'ken-picnic-v3': skinTones.peach };
const hairTones = { chestnut: 0x694333, auburn: 0xb75e43, ink: 0x443b45, rose: 0xe99a9b, lavender: 0xab95bf };
const naturalHair = { hana: 0x885c47, ken: 0xe7aa63, miso: 0xb77952, bomi: 0xddbeb2, 'ken-picnic-v1': 0xf0bd6b, 'ken-picnic-v2': 0xf0bd6b, 'ken-picnic-v3': 0xf0bd6b };

type PicnicKenModel = Extract<AvatarLook['model'], `ken-picnic-v${number}`>;
export const picnicKenAssetRoot = '/campus/avatars/ken-picnic/v1';
export function isPicnicKen(model: string): model is PicnicKenModel {
  return model === 'ken-picnic-v1' || model === 'ken-picnic-v2' || model === 'ken-picnic-v3';
}
export function picnicAssetRoot(model: PicnicKenModel): string {
  return '/campus/avatars/ken-picnic/' + model.slice('ken-picnic-'.length);
}
export function picnicKenLook(model: PicnicKenModel = 'ken-picnic-v3'): AvatarLook {
  return { model, skin: 'peach', face: 'bright', hair: 'curtains', hairColor: 'original',
    top: 'daisy', bottom: 'skirt', shoes: 'loafers', hat: 'beret', accessory: 'satchel' };
}

export function avatarTone(look: AvatarLook, part: 'skin' | 'hairColor') {
  if (part === 'skin') return look.skin === 'peach' ? coatTones[look.model] : skinTones[look.skin];
  return look.hairColor === 'original' ? naturalHair[look.model] : hairTones[look.hairColor];
}

export function modelLook(model: AvatarLook['model']): AvatarLook {
  if (isPicnicKen(model)) return picnicKenLook(model);
  if (model === 'ken') return defaultLook();
  return {
    model, skin: 'peach', face: 'bright', hair: 'signature', hairColor: 'original',
    top: model === 'miso' ? 'daisy' : model === 'bomi' ? 'mint' : 'spring',
    hat: model === 'hana' ? 'beret' : 'none',
    bottom: model === 'hana' || model === 'bomi' ? 'skirt' : 'shorts', shoes: model === 'hana' ? 'loafers' : 'sneakers',
    accessory: model === 'miso' ? 'satchel' : model === 'bomi' ? 'blossom' : 'none',
  };
}

export function defaultLook(): AvatarLook {
  return { model:'ken', skin:'peach', face:'bright', hair:'curtains', hairColor:'original', top:'varsity',
    bottom:'cocoa', shoes:'loafers', hat:'olive', accessory:'bookbag' };
}

export function readAvatarLook(value: unknown): AvatarLook | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const saved = value as Record<string, unknown>;
  // The original eight-part outfits included Hana's beret in her hair texture.
  const look: Record<string, unknown> = { face: 'bright', hat: saved.model === 'hana' ? 'beret' : 'none', ...saved };
  if (Object.keys(look).length !== Object.keys(avatarChoices).length ||
    !Object.entries(avatarChoices).every(([part, choices]) => (choices as readonly unknown[]).includes(look[part]))) return null;
  return look as AvatarLook;
}

export function storedAvatarLook(value: unknown, id: string): AvatarLook {
  if (value && typeof value === 'object' && 'version' in value && value.version === 2 && 'look' in value)
    return readAvatarLook(value.look) ?? defaultLook();
  const legacy = readAvatarLook(value);
  if (!legacy) return defaultLook();
  const previousDefault = parseInt(id.slice(-1),16)%2 === 1
    ? { ...modelLook('hana'), model:'ken', hat:'none', bottom:'shorts', shoes:'sneakers' }
    : modelLook('hana');
  const parts = Object.keys(avatarChoices) as (keyof AvatarLook)[];
  return parts.every(part => legacy[part] === previousDefault[part]) ? defaultLook() : legacy;
}
