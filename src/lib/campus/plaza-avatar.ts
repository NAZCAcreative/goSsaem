/** The same saved appearance travels with the student and renders in every campus view. */
export const avatarChoices = {
  model: ['hana', 'ken'],
  skin: ['peach', 'honey', 'umber'],
  hair: ['signature', 'tied'],
  hairColor: ['original', 'chestnut', 'auburn', 'ink'],
  top: ['spring', 'mint', 'jacket'],
  bottom: ['skirt', 'shorts'],
  shoes: ['loafers', 'sneakers'],
  accessory: ['none', 'glasses', 'blossom'],
} as const;

export type AvatarLook = { [K in keyof typeof avatarChoices]: typeof avatarChoices[K][number] };
export type Facing = 'front' | 'back' | 'left' | 'right';
export const plazaMotions = ['idle', 'walk', 'wave', 'bow', 'dance', 'sit'] as const;
export type Motion = (typeof plazaMotions)[number];
export type PlazaPose = { x: number; y: number; facing: Facing; motion: Motion };

export function modelLook(model: AvatarLook['model']): AvatarLook {
  return {
    model, skin: 'peach', hair: 'signature', hairColor: 'original', top: 'spring',
    bottom: model === 'hana' ? 'skirt' : 'shorts', shoes: model === 'hana' ? 'loafers' : 'sneakers', accessory: 'none',
  };
}

export function defaultLook(id: string): AvatarLook {
  return modelLook(parseInt(id.slice(-1), 16) % 2 === 1 ? 'ken' : 'hana');
}

export function isAvatarLook(value: unknown): value is AvatarLook {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const object = value as Record<string, unknown>;
  return Object.keys(object).length === Object.keys(avatarChoices).length &&
    Object.entries(avatarChoices).every(([part, values]) => (values as readonly unknown[]).includes(object[part]));
}
