import type { AvatarLook } from '@/lib/campus/plaza-avatar';
import { mix } from '../avatar-mesh';
import {
  cached,
  joint,
  loft,
  Model,
  origin,
  oval,
  sampleCurve,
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
const tops: Record<AvatarLook['top'], number> = {
  daisy: c.knit,
  spring: 0x91a9c9,
  varsity: 0x7594b4,
  mint: 0xb5cfb2,
  jacket: 0xa87952,
  sailor: 0xf1e4ca,
};
export const coatColor = (look: AvatarLook['top']) => tops[look];
const knitBody = loft(
  [
    [59, 0.2, 0.2, -1],
    [57.5, 11.7, 8.7, 0],
    [54.1, 17.3, 10.8, 0],
    [49.1, 21.0, 12.8, 0],
    [40, 21.2, 13.9, 0],
    [27, 21.1, 15.4, 0.4],
    [14, 21.8, 16.3, 0.5],
    [7, 21.6, 16.3, 0.4],
    [4, 20.3, 15.7, 0.3],
    [1.5, 19.3, 15, 0.2],
    [0.8, 0.1, 0.1, 0.2],
  ],
  'knit',
  (u, t, [x, y, z]) => {
    const wrinkle = 0.72 * Math.exp(-((t - 0.68) ** 2) / 0.04) * Math.sin(8 * u + 1.1 * Math.sin(2 * u) + t * 5);
    return [
      x + Math.sin(u) * wrinkle,
      y + 0.52 * Math.sin(3 * u + t * 4) * Math.sin(Math.PI * t),
      z + Math.cos(u) * wrinkle,
    ];
  },
  (u, t) =>
    0.08 +
    0.12 * (1 - Math.cos(u)) +
    0.15 * Math.exp(-((t - 0.75) ** 2) / 0.012) * (0.5 + 0.5 * Math.sin(8 * u + 5 * t)),
);
function ribBand(sections: Section[], ribs: number, amount: number) {
  return loft(
    sections,
    'knit',
    (a, _t, [x, y, z]) => [
      x + Math.sin(a) * amount * Math.cos(a * ribs),
      y,
      z + Math.cos(a) * amount * Math.cos(a * ribs),
    ],
    undefined,
    1,
    ribs * 3,
  );
}
const waistband = ribBand(
  [
    [7.0, 20.7, 15.7, 0.4],
    [6.3, 21, 16.1, 0.4],
    [4.5, 20.5, 15.7, 0.4],
    [1.2, 19.9, 15.5, 0.4],
    [0.4, 19.1, 14.7, 0.4],
  ],
  54,
  0.24,
);
const skirt = loft(
  [
    [5, 0.1, 0.1, 0],
    [4.5, 17.7, 13.3, 0],
    [0.6, 18.4, 14, 0],
    [-6, 20.5, 15.7, 0],
    [-14, 22.8, 17, 0],
    [-20.6, 24.4, 18.3, 0.4],
    [-21.2, 23.8, 17.9, 0.4],
    [-21.3, 1, 0.7, 0],
  ],
  'twill',
  (u, t, [x, y, z]) => {
    const pleat = t * (0.78 * Math.cos(u * 13 + 0.5 * t) + 0.43 * Math.cos(u * 26 + 0.85 * t));
    return [x + pleat * Math.sin(u) * 1.6, y + t * 0.8 * Math.cos(u * 13), z + pleat * Math.cos(u) * 1.6];
  },
  (u, t) => 0.11 + 0.63 * t * (0.5 + 0.5 * Math.sin(13 * u + t * 0.42)) ** 2,
  1,
  104,
);
const collarOutline: Point3[] = [
  [0.38, 56.5, 10.2],
  [1.35, 53.8, 11.75],
  [3.4, 50.1, 13.2],
  [5.6, 48.6, 13.15],
  [8.55, 48.5, 12.8],
  [11.6, 50.1, 11.5],
  [13.1, 53.1, 9.7],
  [12.8, 55.2, 7.5],
  [9.65, 57.7, 5.1],
  [6.9, 58.6, 4.2],
  [4.7, 57.9, 7.1],
  [2.4, 57.1, 9.15],
  [0.38, 56.5, 10.2],
];
function collar(side: number) {
  return sculpt(
    44,
    16,
    (u, t) => {
      const v = ((((side * u) / tau) % 1) + 1) % 1;
      const [x, y, z] = sampleCurve(collarOutline, v);
      const radius = Math.sin(Math.PI * t),
        height = Math.cos(Math.PI * t);
      return [
        side * (7.1 + (x - 7.1) * radius),
        54.2 + (y - 54.2) * radius,
        10.18 + (z - 10.18) * radius + 0.49 * height,
      ];
    },
    'twill',
  );
}
const collarPieces = sides.map(collar);
function daisy(m: Model, x: number, y: number, z: number, scale: number) {
  const p = joint(origin, [x, y, z], [-3, 18, -8]);
  for (let i = 0; i < 5; i++) {
    const q = joint(p, [0, 0, 0], [0, 0, i * 72]);
    oval(
      m,
      q,
      [0, 1.05 * scale, 0],
      [0.75 * scale, 1.13 * scale, 0.43 * scale],
      i % 2 === 1 ? c.pink : c.ivory,
      'knit',
    );
  }
  oval(m, p, [0, 0, 0.35], [0.62 * scale, 0.62 * scale, 0.46 * scale], c.brass, 'knit');
}
export const torso = cached((top: AvatarLook['top'], bottom: AvatarLook['bottom']) => {
  const m = new Model(),
    color = tops[top];
  if (bottom === 'skirt') m.add(skirt, origin, c.leaf, unitScale, c.leafShade);
  else
    oval(
      m,
      origin,
      [0, -2, 0],
      [18.7, 9.5, 14.3],
      bottom === 'denim' ? 0x697f91 : bottom === 'cocoa' ? 0x795a44 : c.leaf,
      'twill',
    );
  m.add(knitBody, origin, color, unitScale, mix(color, 0x885830, 0.47));
  m.add(waistband, origin, mix(color, c.knitShade, 0.18));
  const buttons = top === 'jacket' ? c.welt : 0xa06b38;
  // Woven front placket follows the chest rather than sitting above the garment on a vertical plane.
  const placket: Station[] = [
    [0, 50.5, 12.6, 0.5, 0.35],
    [0, 43, 14.1, 1.2, 0.5],
    [0, 30, 15.4, 1.3, 0.55],
    [0, 15, 16.8, 1.2, 0.45],
    [0, 4, 16.35, 1.15, 0.4],
    [0, 1.4, 15.55, 0.6, 0.35],
  ];
  m.add(sweep(placket, [0, 0, 1], 'knit'), origin, mix(color, c.knitShade, 0.24));
  for (const [y, z] of [
    [45, 14.65],
    [32.8, 15.65],
    [20.4, 16.65],
    [8.2, 16.95],
  ]) {
    oval(m, origin, [0, y, z], [1.67, 1.67, 0.65], buttons, 'leather');
    oval(m, origin, [0, y, z + 0.41], [1.28, 1.28, 0.39], mix(buttons, c.knit, 0.34), 'leather');
    for (const s of sides) oval(m, origin, [s * 0.33, y + 0.12 * s, z + 0.79], [0.21, 0.23, 0.1], c.welt, 'leather');
  }
  for (const piece of collarPieces) m.add(piece, origin, c.ivory);
  if (top === 'daisy') {
    seam(
      m,
      origin,
      [
        [5.2, 33, 15.1],
        [8.1, 35, 14.4],
        [10.1, 38.8, 13.7],
        [12.8, 42.3, 12],
      ],
      0.36,
      c.flowerStem,
      'knit',
    );
    oval(m, origin, [7.7, 35, 14.3], [0.7, 1.55, 0.31], c.flowerStem, 'knit', [0, 10, 54]);
    oval(m, origin, [10.4, 38.8, 13.6], [0.6, 1.43, 0.35], c.flowerStem, 'knit', [0, 15, -48]);
    daisy(m, 7.6, 36.3, 14.85, 0.71);
    daisy(m, 10.6, 39.6, 13.8, 0.83);
    daisy(m, 12.7, 42.8, 12.35, 0.72);
  } else if (top === 'varsity' || top === 'spring') {
    oval(m, origin, [10.3, 38, 12.9], [3.1, 3.8, 0.53], c.ivory, 'twill', [0, 18, 4]);
    seam(
      m,
      origin,
      [
        [8.9, 36.4, 13.9],
        [10.1, 39.7, 13.8],
        [11.5, 36.3, 13.3],
      ],
      0.46,
      color,
      'twill',
    );
  }
  return m;
});

const box = sculpt(
  36,
  20,
  (a, t) => {
    const v = Math.PI * t,
      p = (n: number, e: number) => Math.sign(n) * Math.abs(n) ** e;
    return [
      p(Math.sin(v), 0.46) * p(Math.sin(a), 0.52),
      p(Math.cos(v), 0.43),
      p(Math.sin(v), 0.46) * p(Math.cos(a), 0.52),
    ];
  },
  'leather',
);
function stitched(m: Model, points: Point3[], radius: number, color: number) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]),
      n = Math.max(1, Math.round(len / 1.65));
    for (let j = 0; j < n; j++) {
      const at = (f: number): Point3 => [
        a[0] + (b[0] - a[0]) * f,
        a[1] + (b[1] - a[1]) * f,
        a[2] + (b[2] - a[2]) * f,
      ];
      seam(m, origin, [at((j + 0.1) / n), at((j + 0.63) / n)], radius, color, 'leather');
    }
  }
}
export const satchel = cached((personal: boolean) => {
  const m = new Model(),
    leather = personal ? 0x714f3f : c.leather,
    flap = personal ? 0x906d50 : c.flap;
  m.add(box, origin, leather, personal ? [11.3, 9.4, 4.6] : [10.1, 12.0, 5.9]);
  for (const s of sides)
    m.add(box, joint(origin, [s * 9.15, -0.75, 0.1]), mix(leather, c.welt, 0.45), [1.55, 9.35, 4.7]);
  m.add(box, joint(origin, [0, 3.8, 2.35], [-6, 0, 0]), flap, [10.35, 7.85, 4.4]);
  const flapSeam: Point3[] = [
    [-9.3, 8, 6],
    [-9.25, 2.2, 6.77],
    [-8.75, -2.5, 6.7],
    [-6.6, -3.35, 6.7],
    [0, -3.55, 6.82],
    [6.4, -3.25, 6.7],
    [8.65, -2.65, 6.75],
    [9.3, -0.7, 6.8],
    [9.35, 6, 6.4],
  ];
  stitched(m, flapSeam, 0.22, c.stitch);
  m.add(box, joint(origin, [0, -3.8, 6.3]), leather, [2.0, 4.4, 0.8]);
  const keeper: Point3[] = [
    [-2, -4.8, 7.3],
    [-2.3, -4.3, 7.3],
    [-2.3, -1.5, 7.35],
    [-1.8, -0.9, 7.35],
    [1.9, -0.9, 7.35],
    [2.35, -1.5, 7.35],
    [2.35, -4.2, 7.3],
    [1.7, -4.9, 7.3],
    [-2, -4.8, 7.3],
  ];
  seam(m, origin, keeper, 0.46, c.brass, 'brass');
  seam(
    m,
    origin,
    [
      [0, -2.8, 7.5],
      [0, -4.8, 7.56],
    ],
    0.24,
    c.glint,
    'brass',
  );
  for (const s of sides)
    seam(
      m,
      origin,
      [
        [s * 9.2, 7.6, -1],
        [s * 10.4, 10.7, -0.85],
        [s * 9.8, 12.2, 0.2],
        [s * 8.75, 10.5, 1.8],
      ],
      0.44,
      c.brass,
      'brass',
    );
  return m;
});
export const strap = cached((personal: boolean) => {
  const m = new Model(),
    color = personal ? 0x755545 : c.leather;
  for (const back of [false, true]) {
    const line: Station[] = back
      ? [
          [-15, 51.6, 4, 1.9, 0.7],
          [-15.9, 52.7, -3, 2.05, 0.7],
          [-12, 46.3, -11.1, 2.15, 0.65],
          [-5, 35, -14.9, 2.2, 0.65],
          [5.9, 20.4, -15.1, 2.2, 0.75],
          [16.9, 7, -12.2, 2.35, 0.7],
          [23.5, -0.5, -6.9, 2.1, 0.8],
        ]
      : [
          [-15.0, 51.6, 4, 2, 0.74],
          [-14.5, 50.4, 9.45, 2.12, 0.7],
          [-11.3, 44, 12.8, 2.3, 0.7],
          [-4.5, 33.3, 15.2, 2.4, 0.74],
          [4.5, 20.9, 16.85, 2.45, 0.75],
          [13.8, 9.5, 13.3, 2.45, 0.78],
          [20.7, 3.4, 12.7, 2.2, 0.77],
          [25, -1.4, 12.6, 1.8, 0.7],
        ];
    m.add(sweep(line, back ? [0, 0, -1] : [0, 0, 1], 'leather'), origin, color);
    const edge: Point3[] = line.map(([x, y, z]) => [x - 0.8, y + 0.6, z + (back ? -0.72 : 0.73)]);
    seam(m, origin, edge, 0.16, mix(c.stitch, color, 0.48), 'leather', back ? [0, 0, -1] : [0, 0, 1]);
  }
  const buckle = joint(origin, [-7.6, 38.9, 15], [-8, -13, 34]);
  seam(
    m,
    buckle,
    [
      [-2.6, -2.2, 0],
      [-2.6, 2.1, 0],
      [-2.2, 2.65, 0.1],
      [2.2, 2.65, 0.1],
      [2.6, 1.9, 0],
      [2.6, -2.1, 0],
      [2.1, -2.55, 0.1],
      [-2.2, -2.55, 0.1],
      [-2.6, -2.2, 0],
    ],
    0.43,
    c.brass,
    'brass',
  );
  return m;
});
const upperLeg = loft(
  [
    [0.2, 0.1, 0.1, 0],
    [-1.9, 5.5, 5.4, 0],
    [-7.8, 6.1, 6.1, -0.25],
    [-15.2, 5.7, 5.8, -0.4],
    [-24.4, 4.75, 5.2, 0.4],
    [-28.4, 4.65, 5.1, 0.5],
    [-30.7, 3.8, 4, 0.65],
    [-31.7, 0.1, 0.1, 0.65],
  ],
  'skin',
);
const calf = loft(
  [
    [1.2, 4.6, 5.1, 0.42],
    [-3, 4.75, 5.2, 0.4],
    [-8, 5.0, 5.15, 0],
    [-13, 4.4, 4.5, -0.4],
    [-19.5, 3.8, 4, -0.4],
    [-22, 3.7, 3.85, 0],
  ],
  'skin',
);
export const thigh = cached((skin: number, bottom: AvatarLook['bottom']) => {
  const m = new Model();
  m.add(upperLeg, origin, skin);
  if (bottom !== 'skirt')
    m.add(
      loft(
        [
          [3, 6.4, 6, 0],
          [0, 8.2, 7.5, 0],
          [-7, 8.4, 7.5, 0],
          [-13.3, 7.5, 6.8, 0],
        ],
        'twill',
      ),
      origin,
      bottom === 'denim' ? 0x748999 : bottom === 'cocoa' ? 0x795a44 : c.leaf,
    );
  return m;
});
const sock = ribBand(
  [
    [-8, 5.4, 5.4, -0.1],
    [-8.7, 5.8, 5.75, -0.1],
    [-10, 5.7, 5.7, -0.1],
    [-11, 5.4, 5.5, -0.1],
    [-13.4, 5.5, 5.45, -0.15],
    [-16, 4.7, 4.8, -0.2],
    [-20.5, 4.4, 4.5, -0.1],
    [-25, 4.6, 4.75, 0],
  ],
  22,
  0.16,
);
export const shin = cached((skin: number, bottom: AvatarLook['bottom']) => {
  const m = new Model();
  m.add(calf, origin, skin);
  m.add(sock, origin, bottom === 'cocoa' ? 0x7d5a43 : bottom === 'denim' ? 0x738696 : c.sock);
  return m;
});
export const footwear = cached((shoes: AvatarLook['shoes']) => {
  const m = new Model(),
    color = shoes === 'sneakers' ? 0xf9e7c2 : shoes === 'boots' ? 0xa7744d : c.leather;
  const sole = loft(
    [
      [0.1, 0.1, 0.1, 2],
      [-0.35, 6.1, 10.1, 2.7],
      [-1, 6.8, 10.8, 2.95],
      [-2.6, 6.95, 10.85, 2.95],
      [-3.1, 6.55, 10.5, 2.8],
      [-3.15, 0.1, 0.1, 2.8],
    ],
    'leather',
    undefined,
    undefined,
    0.75,
  );
  m.add(sole, joint(origin, [0, -3.4, 0]), shoes === 'sneakers' ? 0xbfac90 : c.sole);
  m.add(
    loft(
      [
        [4.8, 3.9, 4.1, -2],
        [4.3, 4.65, 5.0, -1.7],
        [2.5, 5.25, 6.1, -0.55],
        [1, 5.95, 8.4, 1.1],
        [-0.3, 6.16, 10, 2.35],
        [-2.6, 6.46, 10.6, 2.9],
        [-3.3, 6.1, 10.1, 2.9],
        [-3.4, 0.1, 0.1, 2.9],
      ],
      'leather',
      undefined,
      undefined,
      0.82,
    ),
    origin,
    color,
  );
  oval(m, origin, [0, 2.1, 5.6], [5.22, 1.7, 3.05], mix(color, c.welt, 0.2), 'leather', [-10, 0, 0]);
  seam(
    m,
    origin,
    [
      [-4.85, 1.8, 6.2],
      [-2.4, 3.25, 5.96],
      [0, 3.7, 6],
      [2.4, 3.25, 5.96],
      [4.85, 1.8, 6.2],
    ],
    0.38,
    c.stitch,
    'leather',
  );
  seam(
    m,
    origin,
    [
      [-4.75, -0.55, 9],
      [-4, -0.75, 11.85],
      [-2.4, -0.84, 13],
      [0, -0.9, 13.4],
      [2.4, -0.84, 13],
      [4, -0.75, 11.85],
      [4.75, -0.55, 9],
    ],
    0.2,
    c.stitch,
    'leather',
  );
  if (shoes === 'boots') oval(m, origin, [0, 4.6, -1.5], [5.1, 6.7, 5.8], color, 'leather');
  return m;
});

// Sleeve coordinates run shoulder to wrist with the wrist fixed at local Y = -1.
export const sleeve = cached((shoulder: Point3, elbow: Point3, hand: Point3, color: number) => {
  const m = new Model();
  const sections: Station[] = [];
  const station = (a: Point3, b: Point3, t: number, w: number, d: number) => {
    sections.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, w, d]);
  };
  station(shoulder, elbow, -0.12, 0.14, 0.14);
  station(shoulder, elbow, -0.06, 3.9, 3.5);
  station(shoulder, elbow, 0.19, 6.45, 6.1);
  station(shoulder, elbow, 0.52, 6.5, 6.3);
  station(shoulder, elbow, 0.89, 6.65, 6.4);
  station(elbow, hand, 0.17, 6.8, 6.5);
  station(elbow, hand, 0.5, 7.1, 6.8);
  station(elbow, hand, 0.68, 7.15, 6.75);
  station(elbow, hand, 0.82, 6.25, 5.95);
  station(elbow, hand, 0.91, 4.6, 4.6);
  m.add(sweep(sections, [0, 0, 1], 'knit'), origin, color);
  return m;
});
export const cuff = ribBand(
  [
    [0, 1, 0.97, 0],
    [-0.1, 1.04, 1.0, 0],
    [-0.86, 0.98, 0.94, 0],
    [-1, 0.91, 0.9, 0],
  ],
  20,
  0.03,
);
export const fingers = cached((skin: number, s: number, open: boolean) => {
  const m = new Model();
  oval(m, origin, [0, -2.3, 0], [3.35, 4.65, 2.64], skin, 'skin');
  for (let i = 0; i < 4; i++) {
    const x = s * (i - 1.5) * 1.24,
      y = -5.7 + (i === 0 || i === 3 ? 0.55 : 0);
    oval(m, origin, [x, y, open ? 0.3 : 1.1], [0.99, open ? 2.55 : 1.76, 1.04], skin, 'skin', [
      open ? 0 : -23,
      0,
      open ? s * (i - 1.5) * 4.3 : 0,
    ]);
  }
  oval(m, origin, [-s * 3.05, -2.35, 1.38], [1.27, 2.55, 1.37], skin, 'skin', [-12, -8, -s * 28]);
  return m;
});
