import type { AvatarLook } from '@/lib/campus/plaza-avatar';
import { mix } from '../avatar-mesh';
import rig from '../../../../public/campus/avatars/ken-picnic/v2/model.r2.json';
import {
  cached,
  clamp,
  joint,
  loft,
  Model,
  origin,
  oval,
  sculpt,
  seam,
  sweep,
  unitScale,
  type Point3,
  type Section,
  type Station,
} from './geometry';
import { palette as c } from './palette';

const sides = [-1, 1];
const tau = Math.PI * 2;
const gaussian = (x: number) => Math.exp(-x * x);
const skull = loft(
  rig.faceSections as Section[],
  'skin',
  undefined,
  (u, _t, [x, y]) =>
    Math.max(0, Math.cos(u)) *
    (0.68 * gaussian((Math.abs(x) - 20) / 6.7) * gaussian((y + 8) / 5) + 0.15 * gaussian((y + 15) / 7)),
  1,
  72,
);
skull.fillLight = 0.15;
const iris = sculpt(
  36,
  18,
  (a, t) => {
    const v = t * Math.PI,
      r = Math.sin(v);
    return [r * Math.sin(a), Math.cos(v), r * Math.cos(a)];
  },
  'eye',
  (a, t) => 0.75 * (1 - t) ** 1.4 + 0.14 * (1 - Math.cos(a)),
);
const faceColors: Record<AvatarLook['skin'], number> = {
  peach: c.skin,
  honey: 0xe0ac81,
  umber: 0xba825d,
  mocha: 0x935f47,
};
export const skinColor = (skin: AvatarLook['skin']) => faceColors[skin];

export const face = cached((tone: AvatarLook['skin']) => {
  const m = new Model(),
    skin = faceColors[tone],
    blush = tone === 'peach' ? c.blush : mix(skin, 0xc16350, 0.47);
  m.add(skull, origin, skin, unitScale, blush);
  for (const s of sides) {
    const ear = joint(origin, [s * 30.2, -7.0, 6.7], [5, s * 26, s * -12]);
    oval(m, ear, [0, 0, 0], [5.8, 7.2, 4.25], skin, 'skin');
    oval(m, ear, [s * 1.0, -0.2, 2.2], [3.6, 4.9, 2], mix(blush, skin, 0.28), 'skin');
    seam(
      m,
      ear,
      [
        [s * -1, -2.7, 3.8],
        [s * 1.3, -1.6, 4.55],
        [s * 1.5, 1.3, 4.5],
        [s * 0.5, 2.3, 4],
      ],
      0.6,
      skin,
      'skin',
    );
    const brow = sweep(
      [
        [s * 5.4, 7.2, 24.4, 0.15, 0.2],
        [s * 9.0, 9.3, 24.0, 0.9, 0.51],
        [s * 14.4, 10.0, 22.1, 1.1, 0.56],
        [s * 18.8, 8.3, 19.65, 0.25, 0.14],
      ],
      [s * 0.32, 0, 1],
      'hair',
    );
    m.add(brow, origin, mix(c.brow, skin, 0.11));
  }
  oval(m, origin, [0, -4.4, 24.25], [1.95, 3.2, 1.65], skin, 'skin', [-13, 0, 0]);
  oval(m, origin, [0, -5.75, 25.25], [2.6, 1.7, 1.85], mix(skin, blush, 0.2), 'skin');
  for (const s of sides)
    oval(m, origin, [s * 1.35, -6.5, 26.2], [0.65, 0.22, 0.35], mix(skin, 0xb1674d, 0.35), 'skin');
  return m;
});

// Move the eyes independently of the head. Their oval inset follows the cheek's tangent;
// the dark upper lash and the smaller lower iris glint stay readable in the plaza.
export const eyePair = cached((expression: AvatarLook['face'], blink: number, gaze: number, smile: number) => {
  const m = new Model(),
    closed = clamp(blink + 0.3 * smile + (expression === 'dreamy' ? 0.22 : 0));
  for (const s of sides) {
    const p = joint(origin, [s * 11.45, 0.4, 23.25], [-3, s * 20, s * (expression === 'curious' ? 5 : 1.2)]);
    if (expression === 'merry') {
      // A happy eye has a bowed lash above the cheek, even viewed at plaza size.
      const browLift = 0.8 * (1 - blink) + smile * 0.65;
      m.add(sweep([
        [-5.45, -0.6, 1.4, 0.19, 0.27],
        [-3.2, 1.1 + browLift, 2.1, 0.78, 0.62],
        [0.0, 1.85 + browLift, 2.4, 0.93, 0.73],
        [3.15, 1.1 + browLift, 2.1, 0.72, 0.59],
        [5.35, -0.5, 1.45, 0.16, 0.18],
      ], [0, 0, 1], 'hair'), p, c.lash);
      continue;
    }
    const ey = 1 - 0.92 * closed;
    oval(m, p, [0, 0, 0], [5.45, 5.25 * ey, 1.54], c.sclera, 'eye');
    const px = -0.25 + gaze * 1.05;
    if (closed < 0.83) {
      oval(m, p, [px, -0.04, 1.15], [3.9, 5.0 * ey, 1.02], c.irisRim, 'eye');
      m.add(iris, joint(p, [px, -0.17, 1.66]), c.iris, [3.42, 4.43 * ey, 0.85], 0x4d2b19);
      oval(m, p, [px, 0.34 * ey, 2.24], [2.08, 3.04 * ey, 0.51], c.pupil, 'eye');
      oval(m, p, [px - 1.23, 2.1 * ey, 2.66], [0.96, 0.99 * ey, 0.3], 0xfff8da, 'eye');
      oval(m, p, [px + 1.8, -2.13 * ey, 2.36], [0.41, 0.54 * ey, 0.22], 0xffcf7e, 'eye');
    }
    const line: Station[] = [
      [-5.55, 0.25 * ey, 0.25, 0.05, 0.07],
      [-4.3, 3.5 * ey, 1.03, 0.55, 0.45],
      [-1.1, 5.05 * ey, 1.12, 0.7, 0.54],
      [2.45, 4.67 * ey, 1.1, 0.6, 0.45],
      [4.65, 2.8 * ey, 0.65, 0.46, 0.38],
      [5.55, 0.35 * ey, 0.35, 0.08, 0.1],
    ];
    m.add(sweep(line, [0, 0, 1], 'hair'), p, c.lash);
  }
  const grin = smile;
  const mouth = joint(origin, [0, 0.1, 1.1]);
  if (expression === 'merry') {
    m.add(sweep([
      [-6.3, -11.55, 22.65, 0.16, 0.18],
      [-3.9, -12.55, 23.3, 0.86, 0.44],
      [0, -13.03, 23.46, 1.28 + smile * 0.2, 0.55],
      [4.0, -12.35, 23.21, 0.92, 0.46],
      [6.28, -11.2, 22.65, 0.16, 0.18],
    ], [0, 0, 1], 'skin'), mouth, 0x884531);
    seam(m, mouth, [[-2.5, -13.87, 23.8], [0, -14.0, 23.88], [2.45, -13.76, 23.77]],
      0.33, 0xe79c85, 'skin');
    return m;
  }
  m.add(
    sweep(
      [
        [-5.65, -12.4 + grin * 0.7, 22.7, 0.12, 0.16],
        [-3.8, -13.35, 23.1, 0.4, 0.25],
        [-0.4, -13.75 - grin * 0.35, 23.25, 0.49, 0.32],
        [2.7, -13.5, 23.2, 0.44, 0.26],
        [4.9, -12.75 + grin * 0.8, 22.8, 0.26, 0.2],
        [5.76, -12.0 + grin, 22.6, 0.09, 0.09],
      ],
      [0, 0, 1],
      'skin',
    ),
    mouth,
    0x914c36,
  );
  seam(
    m,
    mouth,
    [
      [-2.6, -14.5, 22.9],
      [0, -14.86, 23.07],
      [2.05, -14.65, 22.8],
    ],
    0.3,
    0xffcead,
    'skin',
  );
  return m;
});

const hairColors: Record<AvatarLook['hairColor'], number> = {
  original: c.honey,
  chestnut: 0x79503c,
  auburn: 0xaf6345,
  ink: 0x4a4044,
  rose: 0xd99695,
  lavender: 0xa699be,
};
const hairCap = sculpt(
  64,
  27,
  (u, t) => {
    const z = Math.cos(u),
      x = Math.sin(u);
    const edge = z > 0 ? 2 + 19 * z * z : -4 + 18 * z;
    const angle = Math.acos((edge - 2) / 33.7) * t;
    const ring = Math.max(0, Math.sin(angle)) ** 0.64;
    const e = 0.8 * Math.sin(9 * u + 2 * t) * ring;
    return [(33.8 + e) * ring * x, 2 + 33.7 * Math.cos(angle), -0.7 + (28.9 + e) * ring * z];
  },
  'hair',
  (u, t) => 0.44 * t + 0.14 * Math.cos(7 * u + 3 * t),
);
Object.assign(hairCap, {
  fiberUV: Float32Array.from({ length: 64 * 28 * 2 }, (_, i) =>
    i % 2 ? Math.floor(i / 128) / 27 : ((i / 2) % 64) / 64,
  ),
});
function mirror(points: Station[], s: number, dy = 0): Station[] {
  return points.map(([x, y, z, w, d]) => [x * s, y + dy, z, w, d]);
}
function strand(m: Model, points: Station[], out: Point3, color: number, shadow: number) {
  m.add(sweep(points, out, 'hair', true), origin, color, unitScale, shadow);
}
export const hair = cached((style: AvatarLook['hair'], colorKey: AvatarLook['hairColor']) => {
  const m = new Model(),
    color = hairColors[colorKey],
    shadow = mix(color, 0x864321, 0.65),
    light = mix(color, 0xffde97, 0.16);
  m.add(hairCap, origin, color, unitScale, shadow);
  // Thin overlapping planar locks bridge the part and the back layers and continue across the bare crown.
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12 + 0.21,
      sx = Math.sin(a),
      cz = Math.cos(a);
    const rows: Station[] = [
      [2.4, 35, -1, 1.15, 0.75],
      [-0.7, 34.6, 5.8, 2.7, 0.9],
      [-3.8, 32.4, 13, 4.8, 1.15],
      [-4.2, 28.4, 19.6, 5.1, 1.75],
      [-2.0, 22.8, 23.5, 4.6, 1.9],
      [1.9, 18.8, 25.3, 2.7, 1.3],
      [4.7, 17.9, 26, 0.07, 0.08],
    ];
    const points: Station[] = rows.map(([dx, y, r, w, d]) => [sx * r + cz * dx, y, cz * r - sx * dx - 0.8, w, d]);
    strand(m, points, [sx * 0.7, 0.68, cz * 0.7], mix(color, light, 0.3 + 0.23 * (i % 3)), shadow);
  }
  // Shingled locks radiate from the crown. The lower row deliberately breaks the nape contour.
  for (let i = 0; i < 11; i++) {
    const a = ((83 + i * 19.5) * Math.PI) / 180,
      sx = Math.sin(a),
      cz = Math.cos(a);
    const tilt = (i % 3 === 0 ? -1 : 1) * 3.8,
      tip = -9 - (i % 3) * 3.45 + (cz < 0 ? cz * 3 : 0);
    const points: Station[] = (
      [
        [-8, 30, 13, 2.2, 1.7],
        [-6.3, 22, 22, 5.4, 3.1],
        [-9.2, 12, 27.3, 7.6, 3.1],
        [-6.1, 1.6, 28.3, 7.1, 3.0],
        [-1.4, -6.5, 27.5, 5.8, 3.5],
        [tilt, tip, 24.7, 3.7, 2.8],
        [tilt + 4.6, tip + 0.7, 21.8, 0.1, 0.2],
      ] as Station[]
    ).map(([dx, y, r, w, d]) => [sx * r + cz * dx, y, cz * r - sx * dx - 1.4, w, d]);
    strand(m, points, [sx, 0, cz], mix(color, shadow, 0.1 + 0.1 * (i % 2)), shadow);
  }
  for (let i = 0; i < 7; i++) {
    const a = ((103 + i * 26) * Math.PI) / 180,
      sx = Math.sin(a),
      cz = Math.cos(a),
      s = i < 3 ? -1 : 1;
    const yTip = -10.3 - (i % 3) * 2.9;
    const rows: Station[] = [
      [-8, 20.5, 22.6, 1.2, 1.0],
      [-7.4, 15.5, 27.6, 4.8, 2.4],
      [-7.2, 7.6, 30.0, 5.4, 2.75],
      [-3.2, -1.5, 30.8, 5.3, 2.65],
      [2.5, -8.1, 29.8, 4.65, 2.6],
      [7.7, yTip, 27.5, 3.0, 2.4],
      [11.5, yTip + 1.2, 25.1, 1.65, 1.2],
      [13.0, yTip + 3.3, 23.9, 0.08, 0.1],
    ];
    const points: Station[] = rows.map(([dx, y, r, w, d]) => [
      sx * r + cz * dx * s,
      y,
      cz * r - sx * dx * s - 0.9,
      w,
      d,
    ]);
    strand(m, points, [sx, 0, cz], mix(light, color, 0.22 + 0.24 * (i % 3)), shadow);
  }
  for (const s of sides) {
    const out: Point3 = [s * 0.39, 0, 1];
    const underWave: Station[] = [
      [9.5, 24, 21.9, 1.1, 1.0],
      [16.2, 20.9, 23.7, 4.8, 3.6],
      [22.1, 15.3, 22.2, 6.2, 4.0],
      [27.4, 12.8, 19, 6.0, 4.2],
      [32.6, 13.8, 14.5, 4.5, 3.3],
      [35.2, 17.1, 10.1, 1.5, 1.5],
      [35.1, 18.9, 9.1, 0.1, 0.1],
    ];
    strand(m, mirror(underWave, s, s > 0 ? 2 : 0), out, mix(color, shadow, 0.11), shadow);
    const lower: Station[] = [
      [18, 23, 17, 2, 2],
      [23, 17, 20, 5.7, 4.2],
      [27, 8, 19.7, 5.5, 3.9],
      [29, 3.3, 16.9, 4.3, 3.3],
      [32.2, 1.2, 13, 3.1, 2.6],
      [35.8, 3.6, 10, 1.2, 1],
      [35.4, 5.1, 10, 0.09, 0.08],
    ];
    strand(m, mirror(lower, s, s < 0 ? 1 : 0), out, color, shadow);
    const side: Station[] = [
      [26, 15, 11, 2.9, 2.7],
      [29.7, 6.3, 14.8, 3.9, 3.1],
      [28.7, 0.8, 15.6, 3.1, 2.7],
      [26.6, -3.8, 14.9, 2.0, 1.7],
      [27.2, -7.4, 12.8, 1.1, 1.0],
      [29, -8.1, 12.3, 0.08, 0.08],
    ];
    strand(m, mirror(side, s), [s * 0.8, 0, 0.6], light, shadow);
  }
  // Two independently shaped waves part above the forehead, sweep toward the temples, then curl up again.
  const sweepL: Station[] = [
    [0.45, 20.6, 25.1, 0.65, 0.7],
    [-2.8, 24.2, 28.3, 3.0, 4.05],
    [-8.1, 24.0, 29.4, 5.3, 4.3],
    [-13.5, 18.0, 29.1, 6.2, 4.1],
    [-18.6, 12.5, 27.7, 6.0, 4.0],
    [-26.7, 10.8, 24.2, 5.0, 3.8],
    [-32.4, 13.0, 19.5, 2.7, 2.5],
    [-34.5, 17.4, 15.5, 0.08, 0.1],
  ];
  const sweepR: Station[] = [
    [-0.5, 21.2, 24.8, 0.72, 0.9],
    [2.9, 26.0, 28, 3.2, 4.05],
    [8.3, 27.7, 29.5, 5.8, 4.8],
    [14.5, 25.4, 29.2, 6.65, 4.65],
    [18.5, 18.7, 28.9, 6.7, 4.8],
    [24.5, 16.2, 26.0, 5.5, 4.55],
    [31.6, 17.7, 21.6, 3.35, 2.9],
    [35.5, 22.7, 16.1, 0.1, 0.13],
  ];
  if (style === 'signature') {
    // The alternate short fringe sweeps across the forehead in one direction.
    const forelock: Station[] = [
      [18.2, 25.7, 22.2, 1.5, 1.7], [11.4, 25.1, 27.3, 5.1, 3.7],
      [3.6, 20.5, 30.1, 5.7, 4.0], [-2.9, 14.8, 30.0, 5.5, 3.6],
      [-7.8, 11.3, 28.8, 3.45, 2.65], [-13.4, 9.65, 26.4, 0.12, 0.18],
    ];
    strand(m, forelock, [0, 0, 1], light, shadow);
    strand(m, [[7.6, 26.3, 25.3, 1.5, 1.3], [-2.6, 23.7, 28.5, 5.2, 3.3],
      [-9.6, 16.9, 28.5, 5.05, 3.9], [-15.8, 12.9, 26.6, 3.8, 2.65],
      [-23.3, 11.7, 23.5, 0.1, 0.14]], [-0.27, 0, 1], color, shadow);
  } else {
    strand(m, sweepL, [-0.18, 0, 1], light, shadow);
    strand(m, sweepR, [0.16, 0, 1], color, shadow);
  }
  // Narrow overlapping tips give each frontal wave a second contour in profile.
  const fringeTip: Station[] = [
    [13.2, 18.1, 26.9, 0.7, 0.65],
    [16.6, 14.3, 28.3, 1.25, 1.3],
    [21.6, 10.9, 27.4, 1.65, 1.7],
    [26.9, 10.9, 24.9, 1.7, 1.3],
    [31.1, 13.3, 20.8, 0.75, 0.8],
    [32.8, 15.7, 19.1, 0.05, 0.05],
  ];
  for (const s of sides)
    strand(
      m,
      mirror(fringeTip, s, s > 0 ? 4.25 : 0),
      [s * 0.28, 0, 1],
      mix(light, c.honeyLight, colorKey === 'original' ? 0.23 : 0),
      shadow,
    );
  if (style === 'tied') {
    for (const s of sides) {
      const bun = joint(origin, [s * 32.6, 6.2, -9.7], [6, s * 15, s * -14]);
      oval(m, bun, [0, 0, 0], [10.0, 10.5, 10.7], color, 'hair');
      // Hair winds into the heart of the bun as viewed from the front.
      const coil: Station[] = Array.from({ length: 16 }, (_, i) => {
        const t = i / 15, a = t * tau * 1.29, r = 8.25 * (1 - t);
        return [s * r * Math.cos(a), r * Math.sin(a), 5.8 + 4.8 * t, 2.15 - t * 1.45, 1.5 - t * 0.95];
      });
      m.add(sweep(coil, [0, 0, 1], 'hair', true), bun, light, unitScale, shadow);
    }
  } else if (style === 'braids') {
    for (const s of sides) {
      const p = joint(origin, [s * 22, -11, -22], [0, s * 24, s * 6]);
      for (let i = 0; i < 3; i++)
        oval(m, p, [Math.sin(i * 2.5) * 2, -i * 4.8, 0], [5 - i * 0.6, 5.3 - i * 0.65, 5.6 - i * 0.6], color, 'hair');
      oval(m, p, [0, -10.8, 0], [3.4, 1.5, 3.6], c.felt, 'felt');
    }
  } else if (style === 'curls') {
    for (const s of sides)
      for (let i = 0; i < 3; i++)
        oval(m, origin, [s * (25 + i * 2.2), -3 + i * 4.1, 14.5 - i * 3], [5.1, 5.4, 4.5], light, 'hair');
  }
  return m;
});

function beretPoint(a: number, t: number): Point3 {
  const { radius, depth, crown, rim, lean, earDrop } = rig.beret;
  const sx = Math.sin(a),
    cz = Math.cos(a),
    theta = t * Math.PI * 0.6;
  const ring = Math.sin(theta),
    puff = Math.sin(Math.PI * t);
  const folded = clamp(-sx) ** 3 * Math.exp(-((t - 0.91) ** 2) / 0.015);
  const lowerFold = smoothFold(t),
    gathers = (0.65 * Math.cos(5 * a + 0.4) + 0.48 * Math.sin(8 * a - 1.6)) * Math.sin(t * Math.PI);
  return [
    lean * (1 - ring) * -0.8 + (radius + 2.2 * puff - 1.5 * folded - 2.15 * lowerFold + gathers) * ring * sx,
    rim +
      (crown - rim) * Math.cos(theta) +
      earDrop * sx * ring +
      3.0 * cz * ring -
      1.9 * folded +
      1.3 * puff +
      0.6 * gathers,
    -1.6 + (depth + 1.8 * puff - 2.2 * lowerFold + gathers) * ring * cz,
  ];
}
const smoothFold = (t: number) => clamp((t - 0.78) / 0.22) ** 1.2;
const crown = sculpt(
  76,
  26,
  beretPoint,
  'felt',
  (a, t) => 0.2 * t + 0.3 * Math.exp(-((t - 0.94) ** 2) / 0.009) * clamp(-Math.sin(a)),
);
const band = sculpt(
  76,
  10,
  (a, t) => {
    const [x, y, z] = beretPoint(a, 1),
      radius = 1 - 0.13 * t;
    return [x * radius, y - 1.75 * Math.sin(Math.PI * t) - 3.8 * t, -1.6 + (z + 1.6) * radius];
  },
  'felt',
);
const underside = sculpt(
  76,
  6,
  (a, t) => {
    const [x, y, z] = beretPoint(a, 1);
    return [x * 0.87 * (1 - t), y - 3.8 - 1.4 * t, -1.6 + (z + 1.6) * 0.87 * (1 - t)];
  },
  'felt',
);
export const headwear = cached((hat: AvatarLook['hat']) => {
  const m = new Model();
  if (hat === 'none') return m;
  const olive = hat === 'beret' || hat === 'olive';
  if (!olive) {
    oval(m, origin, [0, 24, -2], [34, 17, 28], hat === 'bear' ? 0xb08a61 : c.ivory, 'felt');
    for (const s of sides)
      oval(
        m,
        origin,
        [s * 22, hat === 'bear' ? 35 : 41, -4],
        hat === 'bear' ? [7, 7, 4.8] : [4.8, 13, 4.1],
        hat === 'bear' ? 0x96704e : c.ivory,
        'felt',
        [0, 0, -s * 12],
      );
    return m;
  }
  m.add(crown, origin, c.felt, unitScale, c.feltShadow);
  m.add(band, origin, c.feltEdge);
  m.add(underside, origin, c.feltUnder);
  oval(m, origin, [-1.1, 44.7, -4.8], [1.45, 2.9, 1.42], c.felt, 'felt', [13, 3, 21]);
  const p = beretPoint(0.53, 0.7),
    brooch = joint(origin, [p[0] + 0.4, p[1] + 0.3, p[2] + 0.7], [-25, 25, 21]);
  for (let i = 0; i < 4; i++) {
    const q = joint(brooch, [0, 0, 0], [0, 0, 45 + i * 90]);
    seam(
      m,
      q,
      [
        [0, 0.28, 0.65],
        [-1.65, 1.2, 0.75],
        [-1.61, 2.7, 0.75],
        [-0.64, 3.42, 0.7],
        [0.75, 3.35, 0.7],
        [1.58, 2.51, 0.72],
        [1.43, 1.32, 0.73],
        [0.15, 0.62, 0.78],
      ],
      0.5,
      c.brass,
      'brass',
    );
  }
  oval(m, brooch, [0, 0, 0.92], [1.13, 1.13, 0.58], c.glint, 'brass');
  return m;
});
