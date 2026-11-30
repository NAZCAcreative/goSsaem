import type { AvatarLook, Motion } from '@/lib/campus/plaza-avatar';
import { along, globe, joint, mix, Model, surface, type Mesh, type Point3, type Transform } from './avatar-mesh';

const sides = [-1, 1] as const;
const cream = 0xf6e5c8,
  sky = 0x849ebd,
  rib = 0x657c99,
  brass = 0xdba854;
const faceWidth = (y: number) => 46.6 * (1 - 0.12 * Math.max(0, -y) ** 1.6);
const skinFront = (x: number, y: number) =>
  37.7 * Math.sqrt(Math.max(0.012, 1 - (x / faceWidth(y / 40)) ** 2 - (y / 40) ** 2));
const headShape = surface(76, 46, (u, t) => {
  const [x, y, z] = globe(u, t);
  return [x * faceWidth(y), 40 * y, 37.7 * z];
});
headShape.pigment = Float32Array.from({ length: headShape.vertices.length / 6 }, (_, i) => {
  const v = headShape.vertices,
    x = (Math.abs(v[6 * i]) - 27) / 8.8,
    y = (v[6 * i + 1] + 8.4) / 5.8;
  return v[6 * i + 2] > 8 ? Math.exp(-x * x - y * y) : 0;
});
headShape.fillLight = 0.42;

function mouth(width: number, height: number, smile: number) {
  return surface(36, 16, (u, t) => {
    const [x, y, z] = globe(u, t),
      px = x * width;
    const py = -16.2 + y * height * (1 - 0.12 * x) + smile * x * x + 1.25 * x;
    return [px, py, skinFront(px, py) + z * 0.85 + 0.52];
  });
}
const smileMouth = mouth(6.7, 2.1, 2.3),
  laughMouth = mouth(7.6, 4.1, 1.5),
  wonderMouth = mouth(2.15, 2.95, 0);

const iris = surface(44, 30, globe);
iris.pigment = Float32Array.from({ length: iris.vertices.length / 6 }, (_, i) => {
  const v = iris.vertices,
    x = v[i * 6],
    y = v[i * 6 + 1],
    r = Math.hypot(x, y);
  const rim = Math.max(0, Math.min(1, (1 - r) / 0.15)),
    pupil = Math.max(0, Math.min(1, (Math.hypot(x, y - 0.1) - 0.34) / 0.2));
  return rim * pupil * (0.46 - 0.43 * y);
});

export function springFace(model: Model, head: Transform, look: AvatarLook, skin: number, blink: number, gazeOffset = 0, grin = 0) {
  model.add(headShape, head, skin, [1, 1, 1], mix(skin, 0xe78b76, 0.84));
  for (const side of sides) {
    const ear = joint(head, [side * 43, -7, -1], [2, side * 24, -side * 15]);
    model.oval(ear, [0, 0, 0], [8.3, 10, 6.6], skin);
    model.oval(ear, [side * 0.25, 0.35, 4.7], [4.5, 5.7, 2.2], mix(skin, 0xb66f58, 0.37));
    const eye = joint(head, [side * 16.9, 0.2, skinFront(16.9, 0.2) + 0.4], [0, side * 18, -side * 3]);
    const smiling = look.face === 'merry' || grin > 0.69;
    if (smiling || blink === 2) {
      model.stroke(
        eye,
        [
          [-5.4, -0.4, 0.9],
          [-3, smiling ? 2.55 : 1.1, 1.4],
          [0, smiling ? 3.5 : 1.45, 1.6],
          [3, smiling ? 2.55 : 0.9, 1.45],
          [5.5, -0.45, 0.8],
        ],
        1.17,
        0x64442f
      );
    } else {
      const h = (look.face === 'dreamy' ? 5.5 : 8.1) * (blink === 1 ? 0.39 : 1) * (1 - grin * 0.58);
      const gaze = look.face === 'curious' ? 1.55 : 0;
      model.oval(eye, [0, 0, 0.5], [6.7, h, 2.2], 0xffe4bf);
      model.add(iris, joint(eye, [side * 0.15 + gazeOffset, gaze * 0.45, 1.55]), 0x5b3927, [5.85, h * 0.97, 2.55], 0xc48848);
      model.stroke(
        eye,
        [
          [-5.65, h * 0.55, 1.2],
          [-3, h * 0.88, 1.6],
          [0, h, 1.65],
          [3, h * 0.89, 1.55],
          [5.5, h * 0.58, 1.2],
        ],
        0.73,
        0x61412c
      );
      model.oval(eye, [-1.75 + gazeOffset, h * 0.48, 4.15], [1.73, Math.min(2, h * 0.29), 0.75], 0xfff8df);
    }
    const browY = look.face === 'curious' && side === 1 ? 16.6 : 13.4;
    const brow = joint(head, [side * 17, browY, skinFront(17, browY) + 0.9], [-12, side * 17, -side * 9]);
    model.oval(brow, [0, 0, 0], [5.45, 1.55, 1.3], mix(0xb77941, skin, 0.15));
    for (let i = 0; i < 3; i++) {
      const x = side * (25 + i * 2.3),
        y = -8.5 + (i === 1 ? 0.7 : 0);
      model.stroke(
        head,
        [
          [x - 0.6, y - 1.4, skinFront(x - 0.6, y - 1.4) + 0.37],
          [x + 0.65, y + 1.3, skinFront(x + 0.65, y + 1.3) + 0.37],
        ],
        0.31,
        mix(skin, 0xd67e66, 0.66)
      );
    }
  }
  model.oval(head, [0, -7.2, skinFront(0, -7.2) + 0.2], [2.75, 2.25, 2.2], mix(skin, 0xe19772, 0.24));
  model.add(look.face === 'merry' ? laughMouth : look.face === 'curious' ? wonderMouth : smileMouth, head, 0x88482f);
  if (look.face === 'merry')
    model.oval(head, [-0.1, -18.2, skinFront(0, -18.2) + 0.8], [3.6, 1.45, 0.6], 0xeb9a7e, [-22, 0, 6]);
}

// Oval cross-sections follow cubic curves. Two broad, grooved locks curl away from
// the centre part, with a second tier visible beneath each upturned end.
export function curl(points: Point3[], width: number, depth: number, grooves = 0, fitted = false): Mesh {
  return surface(40, 44, (u, t) => {
    const segments = (points.length - 1) / 3,
      pos = Math.max(0, Math.min(1, t)) * segments;
    const i = Math.min(segments - 1, Math.floor(pos)),
      f = pos - i,
      a = 1 - f;
    const [p, q, r, s] = points.slice(i * 3, i * 3 + 4);
    const at = (n: number) => a * a * a * p[n] + 3 * a * a * f * q[n] + 3 * a * f * f * r[n] + f * f * f * s[n];
    const tangent = (n: number) => a * a * (q[n] - p[n]) + 2 * a * f * (r[n] - q[n]) + f * f * (s[n] - r[n]);
    const dx = tangent(0),
      dy = tangent(1),
      length = Math.hypot(dx, dy) || 1;
    const taper = Math.max(0, Math.sin(Math.PI * t)) ** 0.58 * (1.16 - 0.32 * t);
    const cross = width * taper * Math.sin(u);
    const flute = grooves * (0.58 * Math.cos(13 * u + 1.8 * t) + 0.22 * Math.cos(21 * u - 2.4 * t));
    const y = at(1) + (dx / length) * cross;
    return [
      at(0) - (dy / length) * cross,
      fitted && y > 22 ? 22 + (y - 22) * 0.72 : y,
      at(2) + taper * (depth + flute) * Math.cos(u),
    ];
  });
}
const frontLocks = [false, true].map((fitted) =>
  sides.map((s) => [
    curl(
      [
        [s * 4, 33, 22],
        [s * 20, 42, 24],
        [s * 22, 18, 36],
        [s * 31, 10, 32],
        [s * 40, 2, 28],
        [s * 47, 7, 20],
        [s * 48, 15, 15],
      ],
      8,
      5.8,
      0.26,
      fitted
    ),
    curl(
      [
        [s * 0.25, 27.8, 32.1],
        [s * 5, 42, 31],
        [s * 18, 43, 32],
        [s * 23, 28, 35],
        [s * 28, 13, 38],
        [s * 41, 9, 30],
        [s * 51, 17, 19],
      ],
      11.4,
      6.2,
      0.3,
      fitted
    ),
  ])
);
const nape = curl(
  [
    [-4, 17, 35],
    [-7, 4, 41],
    [-5, -3, 41],
    [-2, -10, 39],
    [0, -18, 37],
    [4, -25, 32],
    [8, -23, 28],
  ],
  7.5,
  3.7,
  0.18
);
function crown(fitted: boolean, picnic = false) {
  return surface(96, 32, (u, t) => {
    const front = (Math.cos(u) + 1) / 2;
    const part = Math.atan2(Math.sin(u), Math.cos(u));
    const limit =
      2.37 -
      1.43 * front ** 3 +
      0.04 * Math.sin(4 * u) +
      0.07 * (1 - front) * Math.cos(8 * u) +
      0.065 * Math.exp(-(part * part) / 0.025);
    const [x, y, z] = globe(u, (t * limit) / Math.PI);
    const comb = 0.24 * Math.cos(19 * u + 0.8 * t) + 0.12 * Math.cos(31 * u - 2 * t);
    let py = 2 + 45 * y;
    const clearance = 37 - 18 * x;
    if (fitted && py > clearance) py = clearance + (py - clearance) * 0.6;
    const tuck = picnic ? Math.min(1, Math.max(0,(py-2)/15))*Math.max(0,x) : 0;
    return [x * (48.7 + comb - 3.8*tuck), py-1.3*tuck, -2 + z * (40.3 + comb - 2.2*tuck)];
  });
}
const crownBare = crown(false),
  crownFitted = crown(true), crownPicnic = crown(true,true);
export function curtainHair(model: Model, head: Transform, color: number, fitted: boolean, sculpted = false) {
  model.add(fitted ? (sculpted ? crownPicnic : crownFitted) : crownBare, head, color);
  for (const a of sculpted ? [] : [80, 105, 131, 156, 182, 208, 234, 259, 282]) {
    model.add(nape, joint(head, [0, -0.3, -2], [0, a, 0]), mix(color, 0xbc854a, 0.06));
  }
  for (const s of sides) {
    model.oval(head, [s * 43.8, 2.8, 7], [5.5, 12, 8.8], color, [-8, s * 19, -s * 18]);
    const locks = frontLocks[Number(fitted)][s === -1 ? 0 : 1];
    model.add(locks[0], head, mix(color, 0xbc8043, 0.16));
    model.add(locks[1], head, mix(color, 0xffcd86, 0.1));
  }
}

function textured(mesh: Mesh, material: NonNullable<Mesh['material']>) {
  mesh.material = material;
  return mesh;
}
// The hem sits high above the left fringe and cups the opposite ear. The crown
// and rolled edge share a seam even when viewed from behind or without the hair.
function beretPoint(u: number, t: number): Point3 {
  const sx = Math.sin(u),
    cz = Math.cos(u);
  const hem = 23.5 - 22 * sx + 12.8 * cz;
  const latitude = t * Math.acos((hem - 4.5) / 52);
  const ring = Math.sin(latitude),
    top = Math.cos(latitude);
  const roll = 1 + 0.078 * Math.sin(Math.PI * t * 0.92) ** 2 - 0.039 * Math.max(0, (t - 0.89) / 0.11);
  const crownLift = (1 + Math.cos(Math.PI * t)) * 0.5;
  return [
    1.6 - 6.1 * crownLift + 54 * ring * sx * roll,
    4.5 + 52 * top + 5.4 * crownLift,
    -4 + 46 * ring * cz * roll + 0.45 * Math.sin(6 * u + 0.4) * ring,
  ];
}
const felt = textured(surface(88, 38, beretPoint), 'felt');
const capEdge = textured(
  surface(88, 5, (u, t) => {
    const [x, y, z] = beretPoint(u, 1);
    return [1.6 + (x - 1.6) * (1 - 0.045 * t), y - 1.5 * Math.sin(t * Math.PI * 0.9), -4 + (z + 4) * (1 - 0.045 * t)];
  }),
  'felt'
);
const capLining = surface(88, 8, (u, t) => {
  const [x, y, z] = beretPoint(u, 1),
    r = 1 - t;
  return [1.6 + (x - 1.6) * 0.955 * r, 18 + (y - 0.46 - 18) * r - 2.4 * Math.sin(Math.PI * t), -4 + (z + 4) * 0.955 * r];
});
export const loop = surface(12, 24, (u, t) => {
  const a = t * 2 * Math.PI;
  return [(2.05 + 0.58 * Math.cos(u)) * Math.cos(a), (2.45 + 0.58 * Math.cos(u)) * Math.sin(a), 0.65 * Math.sin(u)];
});
export function feltBeret(model: Model, head: Transform) {
  model.add(felt, head, 0x81794b);
  model.add(capEdge, head, 0x665f3b);
  model.add(capLining, head, 0x756c46);
  const [px, py, pz] = beretPoint(0.86, 0.82);
  const pin = joint(head, [px + 0.45, py + 0.5, pz + 1.1], [-26, 38, 7]);
  for (const [x, y, tilt] of [
    [-2.5, 1.6, 36],
    [2.4, 2, -38],
    [-2.1, -2.0, -36],
    [2.4, -1.8, 39],
  ]) {
    model.add(loop, joint(pin, [x * 1.12, y * 1.12, 0.45], [0, 0, tilt]), brass, [1.14, 1.14, 1.14]);
  }
  model.oval(pin, [0, -0.1, 1], [1.25, 1.15, 0.8], 0xf3c97c);
  model.stroke(
    pin,
    [
      [0, -3.4, 0.6],
      [0.25, -6.0, 1.2],
    ],
    0.76,
    brass
  );
  for (const x of [-0.95, 0, 0.95])
    model.stroke(
      pin,
      [
        [0, -6.4, 1.15],
        [x, -9.3, 1.28],
      ],
      0.56,
      x === 0 ? 0xf1c57a : brass
    );
}

function signedPower(n: number, power: number) {
  return Math.sign(n) * Math.abs(n) ** power;
}
export const leatherBox = textured(
  surface(44, 26, (u, t) => {
    const [x, y, z] = globe(u, t);
    return [signedPower(x, 0.52), signedPower(y, 0.48), signedPower(z, 0.52)];
  }),
  'leather'
);
const shoeLeather = textured(
  surface(40, 22, (u, t) => {
    const [x, y, z] = globe(u, t);
    return [signedPower(x, 0.88) * (1 - 0.03 * z), signedPower(y, 0.89) * (1 - 0.14 * z), signedPower(z, 0.83)];
  }),
  'leather'
);
export function pennyLoafers(model: Model, ankle: Transform) {
  model.add(leatherBox, joint(ankle, [0, -5.9, -4.5]), 0x664a39, [8.5, 2.65, 6.1]);
  model.add(shoeLeather, joint(ankle, [0, -5.7, 3.2]), 0x73503b, [11.35, 2.2, 14.4]);
  model.add(shoeLeather, joint(ankle, [0, -1.65, 3.4]), 0x9f6d47, [10.8, 6.15, 13.9]);
  model.oval(ankle, [0, 3.7, 1.3], [7.0, 2.8, 7.6], 0x986440, [-13, 0, 0]);
  const arch: Point3[] = [
    [-8.2, 1.8, 5.9],
    [-6.1, 4.2, 6.9],
    [-2.8, 5.6, 7.45],
    [0, 5.85, 7.55],
    [3, 5.55, 7.45],
    [6.1, 4.2, 6.9],
    [8.2, 1.8, 5.9],
  ];
  model.stroke(ankle, arch, 1.26, 0xb27b50);
  model.stroke(
    ankle,
    [
      [-2.2, 6.25, 8.1],
      [0, 6.4, 8.2],
      [2.2, 6.25, 8.1],
    ],
    0.42,
    0x644530
  );
}
const trouser = textured(
  surface(40, 20, (u, t) => {
    const [x, y, z] = globe(u, t);
    return [signedPower(x, 0.86), signedPower(y, 0.36), signedPower(z, 0.86)];
  }),
  'twill'
);
export function cocoaLeg(model: Model, root: Transform) {
  model.add(trouser, joint(root, [0, -3.2, -0.6]), 0x876043, [12.5, 14.6, 12.3]);
  model.add(trouser, joint(root, [0, -14.0, -0.35]), 0x9c7151, [12.6, 3.65, 12.6]);
}
export function cocoaWaist(model: Model, body: Transform) {
  model.add(trouser, joint(body, [0, -1.1, -1]), 0x876043, [24.25, 8.4, 15.9]);
}
export function buckle(model: Model, base: Transform, w: number, h: number) {
  model.stroke(
    base,
    [
      [-w, -h, 0],
      [-w, h, 0],
      [w, h, 0],
      [w, -h, 0],
      [-w, -h, 0],
    ],
    0.73,
    brass
  );
  model.stroke(
    base,
    [
      [0.2, -0.55, 0.35],
      [0.2, h + 0.1, 0.45],
    ],
    0.48,
    0xf2c77a
  );
}
// Rounded shoulder and hem in a front-open jacket. Both the binding and the
// leather strap follow this same cross-section so they stay on the cloth at every yaw.
const jacketRings = [
  [49, 12, 10],
  [47, 18, 13],
  [43, 23, 16.5],
  [35, 25, 19],
  [23, 26, 20.1],
  [10, 27.7, 20.8],
  [3, 27.3, 20.2],
  [1, 26, 19.3],
];
function jacketAt(y: number) {
  const i = jacketRings.findIndex((ring, j) => j < jacketRings.length - 1 && y >= jacketRings[j + 1][0]);
  const a = jacketRings[i < 0 ? jacketRings.length - 2 : i],
    b = jacketRings[i < 0 ? jacketRings.length - 1 : i + 1];
  const t = Math.max(0, Math.min(1, (y - a[0]) / (b[0] - a[0])));
  return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function jacketZ(x: number, y: number) {
  const [w, d] = jacketAt(y);
  return d * Math.sqrt(Math.max(0.035, 1 - (x / w) ** 2));
}
function strapPoint(u: number, t: number): Point3 {
  const x = -16.4 + 41.4 * t + 2.05 * Math.sin(u),
    y = 45.3 - 44.5 * t + 1.9 * Math.sin(u);
  return [x, y, jacketZ(x, y) + 1.55 + 1.05 * Math.cos(u)];
}
const strap = textured(surface(24, 48, strapPoint), 'leather');
const strapEdges = [-1.05, 1.05].map((edge) =>
  surface(8, 40, (u, t) => {
    const [x, y, z] = strapPoint(edge, t);
    return [x + 0.2 * Math.sin(u), y + 0.18 * Math.sin(u), z + 0.08 + 0.18 * Math.cos(u)];
  })
);
export function bookbag(model: Model, body: Transform) {
  model.stroke(
    body,
    [
      strapPoint(0, 0),
      [-17.5, 46.4, 6.1],
      [-18.2, 46.5, 0],
      [-16, 45, -13],
      [-6, 35, -19.5],
      [12, 18, -20],
      [23, 4, -13],
      [25, 1, 4],
    ],
    2.4,
    0xa16a40
  );
  model.add(strap, body, 0xb97840);
  for (const edge of strapEdges) model.add(edge, body, 0xd39a62);
  const slider = joint(body, [-8.2, 36.8, jacketZ(-8.2, 36.8) + 3.0], [-14, -17, 41]);
  buckle(model, slider, 3.7, 2.55);
  const bag = joint(body, [27, -3.3, 9], [1, 24, 7]);
  model.add(leatherBox, bag, 0xaf7041, [12.6, 11.7, 6.5]);
  model.add(leatherBox, joint(bag, [0, 3.25, 3.45]), 0xcf8e50, [12.6, 7.45, 4.15]);
  model.stroke(
    bag,
    [
      [-10, 4, 7.1],
      [-9.5, -0.5, 7.3],
      [-6, -2.15, 7.7],
      [7, -2.15, 7.7],
      [10, -0.6, 7.3],
    ],
    0.35,
    0xe6af77
  );
  model.add(leatherBox, joint(bag, [0.6, -3.8, 7.25]), 0xa5683d, [2.7, 4.4, 1.2]);
  buckle(model, joint(bag, [0.6, -3.8, 8.35]), 2.65, 2.75);
}

const jacketShell = textured(
  surface(
    64,
    34,
    (u, t) => {
      const y = 49 - 48 * t,
        [w, d] = jacketAt(y);
      const opening = 0.13 + 0.31 * (1 - t) ** 3 + 0.035 * t * t;
      const a = opening + u * (1 - opening / Math.PI);
      return [Math.sin(a) * w, y, Math.cos(a) * d];
    },
    true
  ),
  'twill'
);
const shirt = textured(
  surface(48, 28, (u, t) => {
    const y = 51.5 - 52 * t,
      [w, d] = jacketAt(y);
    const neck = Math.min(1, 0.68 + (0.32 * Math.max(0, 51 - y)) / 3);
    return [Math.sin(u) * (w - 3.0) * neck, y, Math.cos(u) * (d - 1.95) * neck];
  }),
  'twill'
);
function knitCollar(u: number, t: number, relief = 0): Point3 {
  const a = 0.26 + u * (1 - 0.26 / Math.PI),
    front = Math.max(0, Math.cos(a));
  const y = 51.2 - 5.8 * front ** 2 - 5.3 * t - 3.2 * t * front ** 3,
    [w, d] = jacketAt(y);
  return [Math.sin(a) * (w + 0.65 + relief), y, Math.cos(a) * (d + 0.85 + relief)];
}
const collarBand = textured(
  surface(60, 10, (u, t) => knitCollar(u, t), true),
  'twill'
);
const collarStripe = surface(60, 4, (u, t) => knitCollar(u, 0.38 + 0.225 * t, 0.21), true);
const jacketHem = surface(
  56,
  5,
  (u, t) => {
    const a = 0.165 + u * (1 - 0.165 / Math.PI);
    return [Math.sin(a) * (26 - 2.6 * t), 1 - 0.42 * Math.sin(t * Math.PI), Math.cos(a) * (19.3 - 1.9 * t)];
  },
  true
);
export function varsity(model: Model, body: Transform) {
  model.add(jacketShell, body, sky);
  model.add(shirt, body, cream);
  model.add(jacketHem, body, rib);
  model.add(collarBand, body, rib);
  model.add(collarStripe, body, cream);
  for (const s of sides) {
    const welt = joint(body, [s * 17, 15, 16.2], [-3, s * 24, -s * 32]);
    model.oval(welt, [0, 0, 0], [1.85, 6.4, 1.15], cream);
    for (const [y, col] of [
      [2.8, rib],
      [4.8, cream],
      [6.45, rib],
    ]) {
      model.stroke(
        body,
        [4.8, 10, 15, 20, 24, 26].map((x) => [s * x, y, jacketZ(x, y) + 0.32] as Point3),
        0.83,
        col
      );
    }
  }
  for (const [x, y] of [
    [7.1, 36],
    [5.6, 23],
    [5.5, 10],
    [5.7, 3],
  ]) {
    const z = jacketZ(x, y) + 0.35;
    model.oval(body, [x, y, z], [1.85, 1.85, 1.05], 0xb99b77);
    model.oval(body, [x - 0.2, y + 0.2, z + 0.65], [1.48, 1.48, 0.88], 0xffedcd);
  }
}

const tailoredSleeves = new Map<string, Mesh>();
function bentSleeve(from: Point3, elbow: Point3, to: Point3, width: number) {
  const key = [...from, ...elbow, ...to, width].map((v) => v.toFixed(2)).join('/');
  const cached = tailoredSleeves.get(key);
  if (cached) return cached;
  const mid = elbow.map((v, i) => 2 * v - (from[i] + to[i]) * 0.5);
  const shape = textured(
    surface(32, 24, (u, t) => {
      const a = 1 - t;
      const at = (i: number) => a * a * from[i] + 2 * a * t * mid[i] + t * t * to[i];
      const d = to.map((v, i) => a * (mid[i] - from[i]) + t * (v - mid[i]));
      const xy = Math.hypot(d[0], d[1]) || 1,
        len = Math.hypot(...d) || 1,
        nx = -d[1] / xy,
        ny = d[0] / xy;
      const r = width * (0.89 + 0.16 * Math.sin(Math.PI * t)) * Math.min(1, Math.max(0, t * 8) ** 0.6) * (1 - 0.12 * t ** 4);
      const sn = r * Math.sin(u),
        cs = r * Math.cos(u);
      return [
        at(0) + nx * sn - ((d[2] * ny) / len) * cs,
        at(1) + ny * sn + ((d[2] * nx) / len) * cs,
        at(2) + (xy / len) * cs,
      ];
    }),
    'twill'
  );
  if (tailoredSleeves.size >= 192) tailoredSleeves.delete(tailoredSleeves.keys().next().value!);
  tailoredSleeves.set(key, shape);
  return shape;
}
export function studentArms(
  model: Model,
  body: Transform,
  look: AvatarLook,
  skin: number,
  cloth: number,
  motion: Motion,
  beat: number,
  greeting?: { arm: number; fingers: number }
) {
  const letterman = look.top === 'varsity',
    color = letterman ? cream : cloth;
  for (const s of sides) {
    const wave = motion === 'wave' && s === -1;
    const swing = motion === 'walk' ? beat * s * 14 : 0;
    const dance = motion === 'dance' ? s * beat : 0;
    const shoulder: Point3 = [s * 18.8, 47, 0];
    const elbow: Point3 = wave
      ? [-39, 39, 10]
      : [s * (29 + (motion === 'dance' ? 7 : 0)), motion === 'dance' ? 35 + dance * 8 : 26, 3 - swing * 0.4];
    const wrist: Point3 = wave
      ? [-50 + 2.6 * beat, 65 + 0.8 * beat, 21]
      : motion === 'sit'
        ? [s * 26, 19, 22]
        : [s * (motion === 'dance' ? 41 : 28), motion === 'dance' ? 41 + dance * 13 : 14, 8 - swing];
    if (greeting && s === -1 && wave) {
      const lift = greeting.arm;
      elbow[0] = -29 - 14 * lift;
      elbow[1] = 26 + 12 * lift;
      elbow[2] = 3 + 20 * lift;
      wrist[0] = -28 - 25 * lift + 2.2 * greeting.fingers;
      wrist[1] = 14 + 54 * lift;
      wrist[2] = 8 + 46 * lift;
    }
    if (greeting && s === 1 && look.accessory === 'satchel' && motion !== 'sit') {
      // The supporting arm rests just outside the gusset and in front of the sling.
      elbow[0] += 3;
      wrist[0] += 4;
      wrist[2] += 11;
    }
    model.add(bentSleeve(shoulder, elbow, wrist, letterman ? 9.25 : 8.1), body, color);
    const end = wrist.map((v, i) => v + (1.5 * v - 2 * elbow[i] + 0.5 * shoulder[i])) as Point3;
    const axis = along(body, wrist, end);
    model.oval(axis, [0, 0.1, 0], [7.9, 3.55, 7.8], letterman ? rib : mix(cloth, cream, 0.22));
    if (letterman) model.oval(axis, [0, 0.0, 0], [8.04, 0.97, 7.95], 0xffedcc);
    if (wave && (!greeting || greeting.arm > 0.03)) {
      const raise = greeting?.arm ?? 1;
      const palm = joint(body, [wrist[0] - 0.9, wrist[1] - 4 + 9 * raise, wrist[2] + 1.4],
        [-5, -8, 175 * (1 - raise) + (12 + (greeting?.fingers ?? beat) * 16) * raise]);
      model.oval(palm, [0, 0.7, 0], [5.5, 6.1, 3.5], skin);
      for (const [x, y, h, angle] of [
        [-4.65, 6.2, 3.3, 28],
        [-1.9, 8.4, 4.0, 12],
        [1.1, 8.5, 4.05, -5],
        [3.9, 7.1, 3.5, -19],
      ]) {
        model.oval(palm, [x, y, 0], [1.44, h, 1.6], skin, [0, 0, angle]);
      }
      model.oval(palm, [5.2, 1.7, 1.2], [2.1, 4, 2.0], skin, [0, 0, -37]);
    } else {
      const hand = joint(axis, [0, 4.4, 0]);
      model.oval(hand, [0, 0, 0], [5.65, 6.2, 5.7], skin);
      model.oval(hand, [-s * 3.55, 0, 2.6], [3, 3.9, 2.8], skin);
    }
  }
}
