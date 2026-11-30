import materials from '../../../../public/campus/avatars/ken-picnic/v2/materials.json';
export const palette = Object.fromEntries(
  Object.entries(materials)
    .filter(([k]) => k !== 'version')
    .map(([k, v]) => [k, parseInt(String(v).slice(1), 16)]),
) as Record<Exclude<keyof typeof materials, 'version'>, number>;
