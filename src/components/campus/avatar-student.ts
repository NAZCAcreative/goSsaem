import { avatarTone, type AvatarLook, type Motion } from '@/lib/campus/plaza-avatar';
import { globe, joint, mix, Model, origin, surface, type Point3, type Transform } from './avatar-mesh';
import { picnicBeret, picnicColors, picnicGreeting, picnicHair, picnicSatchel } from './ken-picnic';
import {
  bookbag,
  curtainHair,
  feltBeret,
  springFace,
  studentArms,
  varsity,
  cocoaLeg,
  cocoaWaist,
  pennyLoafers,
} from './avatar-spring';

const milk = 0xfff3d8,
  ink = 0x392d31,
  gold = 0xf2b856;
const tops = { mint: 0x88b89f, jacket: 0xb58057, sailor: 0x789ab3, daisy: 0xf1c469 };
const sides = [-1, 1] as const;

type Ring = [y: number, width: number, depth: number];
function fabric(rings: Ring[], pleats = 0) {
  return surface(pleats ? 60 : 32, rings.length - 1, (u, t) => {
    const position = t * (rings.length - 1),
      i = Math.min(rings.length - 2, Math.max(0, Math.floor(position))),
      f = position - i;
    const a = rings[i],
      b = rings[i + 1];
    const fold = 1 + pleats * Math.cos(12 * u) * t;
    return [
      (a[1] + (b[1] - a[1]) * f) * Math.sin(u) * fold,
      a[0] + (b[0] - a[0]) * f,
      (a[2] + (b[2] - a[2]) * f) * Math.cos(u) * fold,
    ];
  });
}
const pullover = fabric([
  [51, 1, 1],
  [50, 13, 11],
  [47, 22, 15],
  [41, 24.5, 18],
  [30, 26, 20],
  [11, 29, 21.7],
  [3, 28, 20],
  [0, 24, 17],
  [-0.3, 1, 1],
]);
const belt = fabric([
  [3, 25, 18],
  [2, 28.3, 20.3],
  [-1, 28.4, 20.2],
  [-2, 26, 18],
]);
const skirt = fabric(
  [
    [5, 2, 2],
    [4, 22, 16],
    [-1, 25, 18],
    [-12, 30, 21],
    [-18, 32, 22],
    [-19, 31, 21],
    [-19.5, 1, 1],
  ],
  0.065
);
const faceMesh = surface(40, 26, (u, t) => {
  const [x, y, z] = globe(u, t);
  return [x * (1 + 0.035 * y), y, z * (1 - 0.035 * Math.abs(y))];
});
faceMesh.pigment = Float32Array.from({ length: faceMesh.vertices.length / 6 }, (_, i) => {
  const v = faceMesh.vertices,
    x = (Math.abs(v[i * 6]) - 0.59) / 0.2,
    y = (v[i * 6 + 1] + 0.25) / 0.105;
  return v[i * 6 + 2] > 0.3 ? Math.exp(-x * x - y * y) : 0;
});
function hairCap(length: number, cloth = false) {
  return surface(44, 16, (u, t) => {
    const front = Math.min(1, Math.max(0, (Math.cos(u) + 0.12) / 0.72));
    const fringe = cloth ? 1.08 : 1.17 + 0.11 * Math.sin(2 * u + 0.4) + 0.055 * Math.sin(5 * u);
    const hem = length + (fringe - length) * front * front * (3 - 2 * front);
    return globe(u, (t * hem) / Math.PI);
  });
}
const bobCap = hairCap(2.34),
  cropCap = hairCap(1.98),
  hoodCap = hairCap(1.72, true);
function fringeLock(start: number, end: number, length: number, width: number) {
  return surface(14, 18, (a, t) => {
    const taper = Math.sin(Math.PI * t) ** 0.7;
    const latitude = 0.4 + t * length;
    const longitude = start + (end - start) * t + Math.sin(a) * width * taper;
    const relief = (1.8 + 2 * Math.cos(a)) * taper;
    return [
      (50 + relief) * Math.sin(latitude) * Math.sin(longitude),
      1.9 + (45 + relief) * Math.cos(latitude),
      -1.2 + (42.6 + relief) * Math.sin(latitude) * Math.cos(longitude),
    ];
  });
}
const fringe = [
  fringeLock(-0.4, -1.06, 1.05, 0.24),
  fringeLock(0.15, -0.52, 0.91, 0.31),
  fringeLock(0.42, -0.04, 0.89, 0.27),
  fringeLock(0.53, 0.59, 0.86, 0.23),
  fringeLock(0.75, 1.08, 1.03, 0.24),
];
const faceZ = (x: number, y: number) => 40 * Math.sqrt(Math.max(0.015, 1 - (x / 48) ** 2 - (y / 43) ** 2));

function flower(model: Model, parent: Transform, at: Point3, size: number, petals: number, center: number) {
  const pin = joint(parent, at);
  for (let i = 0; i < 5; i++) {
    const a = (i * 2 * Math.PI) / 5;
    model.oval(
      pin,
      [Math.sin(a) * size * 0.47, Math.cos(a) * size * 0.47, 0],
      [size * 0.38, size * 0.51, size * 0.19],
      petals,
      [0, 0, -i * 72]
    );
  }
  model.oval(pin, [0, 0, size * 0.18], [size * 0.29, size * 0.29, size * 0.16], center);
}

function face(model: Model, head: Transform, look: AvatarLook, skin: number, animal: boolean, blink: number) {
  model.add(faceMesh, head, skin, [48, 43, 40], mix(skin, 0xe28485, 0.75));
  for (const side of sides) {
    if (!animal) {
      const ear = joint(head, [side * 46, -3, 0], [0, side * 22, -side * 13]);
      model.oval(ear, [0, 0, 0], [8.5, 10.8, 6.5], skin);
      model.oval(ear, [side * 0.6, 0, 4.4], [4.5, 6.1, 2.7], mix(skin, 0xc78572, 0.42));
    }
    const eye = joint(head, [side * 17.5, 0, faceZ(17.5, 0) + 0.3], [0, side * 17, side * 3]);
    if (look.face === 'merry' || blink === 2) {
      model.stroke(
        eye,
        [
          [-5.5, -0.5, 1],
          [-3, 2.6, 2],
          [0, 3.7, 2.3],
          [3, 2.6, 2],
          [5.5, -0.5, 1],
        ],
        1.8,
        ink
      );
    } else {
      const h = (look.face === 'dreamy' ? 6 : 9.25) * (blink === 1 ? 0.4 : 1);
      model.oval(eye, [0, 0, 1], [6.55, h, 2.7], ink);
      model.oval(eye, [0.4, -h * 0.47, 3.05], [3.65, h * 0.24, 0.68], 0x805748);
      model.oval(eye, [-1.65, h * 0.42, 3.12], [2.15, 2.3, 0.83], 0xfff9e6);
      model.oval(eye, [2.2, -h * 0.12, 3.4], [0.78, 0.82, 0.51], milk);
    }
    const browY = look.face === 'dreamy' ? 12.3 : 15.3;
    const brow = joint(head, [side * 18, browY, faceZ(18, browY)], [0, side * 21, -side * 8]);
    model.oval(brow, [0, 0, 0], [5.1, 1.35, 1.25], mix(skin, ink, 0.62));
  }
  if (animal) {
    for (const s of sides) model.oval(head, [s * 4.8, -14.5, 37.3], [8.3, 6.4, 4.4], mix(skin, milk, 0.78), [-10, s * 9, 0]);
    model.oval(head, [0, -9.2, 42], [4.1, 2.7, 2.3], look.model === 'miso' ? 0x9d6760 : 0xc38788);
  } else model.oval(head, [0, -9, 39.1], [5.2, 3.6, 4.7], mix(skin, 0xde8b6e, 0.44));
  if (look.face === 'merry') {
    const z = animal ? 40.4 : 36.5;
    model.oval(head, [0, -17, z], [5.5, 4, 1.5], 0x874b46, [-15, 0, 0]);
    model.oval(head, [0, -18.8, z + 0.8], [3.3, 1.35, 0.8], 0xef9691);
  } else if (look.face === 'curious') {
    model.oval(head, [0, -18, animal ? 40.5 : 36.9], [2.5, 3.4, 1.4], 0x945d4d, [-18, 0, 0]);
  } else {
    const lip = joint(head, [0, -16.8, animal ? 40.6 : 37], [-20, 0, 0]);
    model.stroke(
      lip,
      [
        [-5, 0.6, -0.35],
        [-2.8, -1.2, 0.3],
        [0, -1.7, 0.55],
        [2.8, -1.1, 0.3],
        [5, 0.8, -0.35],
      ],
      1.05,
      0x935d51
    );
  }
}

const catEar = fabric([
  [27, 0.4, 0.4],
  [24, 2.2, 1.6],
  [18, 5.7, 3.2],
  [7, 10.8, 5.7],
  [0, 13, 7],
  [-3, 11, 6],
  [-5, 1, 1],
]);
function animalFeatures(model: Model, head: Transform, body: Transform, look: AvatarLook, fur: number, marking: number) {
  const cat = look.model === 'miso';
  const hasHood = look.hat === 'bunny' || look.hat === 'bear';
  for (const s of sides) {
    if (!hasHood) {
      const ear = joint(head, [s * (cat ? 29 : 22), cat ? 31 : 41, -5], [5, 0, -s * (cat ? 17 : 12)]);
      if (cat) {
        model.add(catEar, ear, marking);
        model.add(catEar, joint(ear, [0, 2, 4.3]), 0xe9aa9c, [0.59, 0.72, 0.43]);
      } else {
        model.oval(ear, [0, 10, 0], [8.3, 20.2, 6.7], fur);
        model.oval(ear, [0, 10, 5], [4.5, 14.3, 2.1], 0xeab5ae);
      }
    }
    if (cat) {
      for (const y of [-7, -12])
        model.stroke(
          head,
          [
            [s * 30, y, faceZ(30, y) + 0.9],
            [s * 39, y + 1.8, 26],
            [s * 46, y + 3.2, 19],
          ],
          0.75,
          mix(fur, 0x694c42, 0.62)
        );
    }
  }
  if (cat) {
    model.stroke(
      body,
      [
        [9, 2, -13],
        [22, 3, -22],
        [33, 12, -29],
        [37, 24, -29],
      ],
      6.1,
      fur
    );
    model.stroke(
      body,
      [
        [36, 20, -29],
        [37, 26, -29],
        [35, 32, -28],
      ],
      5.8,
      marking
    );
  } else model.oval(body, [0, 7, -23], [11, 10, 10], mix(fur, milk, 0.6));
  if (look.hair !== 'signature') {
    hair(model, head, look, marking);
  } else if (cat) {
    for (const s of [-1, 0, 1])
      model.oval(head, [s * 10, 25, faceZ(s * 10, 25) + 0.35], [2.7, s === 0 ? 7 : 5.3, 1.3], marking, [
        -32,
        s * 12,
        s * 14,
      ]);
  } else {
    model.oval(head, [-1, 39, 3], [7, 7, 8], marking, [0, 0, -30]);
    model.oval(head, [5, 38, 4], [5, 8, 6], marking, [5, 0, -35]);
  }
}

function hair(model: Model, head: Transform, look: AvatarLook, color: number) {
  if (look.hair === 'curtains') {
    curtainHair(model, head, color, look.hat !== 'none');
    return;
  }
  const long = look.hair === 'braids' || (look.hair === 'signature' && look.model === 'hana');
  model.add(long ? bobCap : cropCap, joint(head, [0, 1.9, -1.2]), color, [50, 45, 42.6]);
  for (const side of sides) {
    model.oval(head, [side * 43, 7, -4], [8.7, long ? 23 : 13, 18], color, [side * 9, 0, side * -7]);
    if (look.hair === 'tied') {
      model.oval(head, [side * 39, 13, -24], [14, 14, 13], 0xda8b7d);
      model.oval(head, [side * 44, 12, -29], [17, 17, 15], color);
      model.oval(head, [side * 47, 15, -36], [13, 12, 10], mix(color, 0xffd8ac, 0.07));
    }
    if (look.hair === 'braids') {
      for (let i = 0; i < 4; i++)
        model.oval(head, [side * (42 + i * 1.5), -4 - i * 7, -7 + i * 1.6], [9.3 - i, 9 - i * 0.8, 8 - i * 0.65], color, [
          0,
          0,
          side * (i % 2 ? 18 : -18),
        ]);
      model.oval(head, [side * 47, -30, -1], [6.2, 3, 5.6], 0xd87971);
      model.oval(head, [side * 48, -36, -1], [5, 7, 4.5], color, [0, 0, side * 12]);
    }
  }
  if (look.hair === 'curls') {
    for (let i = 0; i < 12; i++) {
      const a = (i * 2 * Math.PI) / 12;
      model.oval(
        head,
        [Math.sin(a) * 39, 20 + Math.cos(a) * 4, Math.cos(a) * 32],
        [13, 12.5, 12],
        i % 3 === 0 ? mix(color, 0xeac4a3, 0.075) : color
      );
    }
  } else {
    // Soft, overlapping fringe follows the round forehead and tapers at each temple.
    for (const lock of fringe) model.add(lock, head, mix(color, 0xf2c8a1, 0.035));
    if (look.model === 'ken' && look.hair === 'signature') {
      model.oval(head, [0, 41, 3], [8, 15, 9], color, [14, 0, -42]);
      model.oval(head, [12, 39, 1], [6.5, 12, 8], color, [13, 0, -58]);
    }
  }
}

function hat(model: Model, head: Transform, choice: AvatarLook['hat'], animal: boolean) {
  if (choice === 'none') return;
  if (choice === 'olive') {
    feltBeret(model, head);
    return;
  }
  if (choice === 'beret') {
    const size = animal ? 0.75 : 1;
    const brim = joint(head, [animal ? -9 : -3, animal ? 36 : 35, animal ? 4 : -1], [-1, 0, animal ? 14 : 9]);
    model.oval(brim, [0, -2, 0], [40 * size, 6.1, 34 * size], 0x527762);
    model.oval(brim, [-2, 5, -1], [44 * size, 15.8 * size, 38 * size], 0x80ac89, [0, 0, 4]);
    model.oval(brim, [-4, 5 + 14 * size, -2], [3.1, 5.2, 3.2], 0x597f60, [0, 0, -19]);
    model.oval(brim, [-9, 5 + 13 * size, -1], [5.6, 2.1, 3], 0xafc894, [0, 0, 18]);
    return;
  }
  const bear = choice === 'bear',
    wool = bear ? 0xdca56f : 0xf2d3c9,
    lining = bear ? 0xf8d3ac : 0xe7a5ae;
  model.add(hoodCap, joint(head, [0, 3, -3]), wool, [52, 45, 44]);
  for (const side of sides) {
    const ear = joint(head, [side * (bear ? 33 : 19), bear ? 39 : 52, -6], [6, 0, -side * (bear ? 15 : 13)]);
    model.oval(ear, [0, bear ? 1 : 4, 0], bear ? [12, 13, 8.5] : [7.5, 17.5, 6], wool);
    model.oval(ear, [0, bear ? 1 : 5, bear ? 6.2 : 4.5], bear ? [7.1, 7.5, 3.1] : [3.7, 11.4, 2], lining);
  }
}

function top(model: Model, body: Transform, look: AvatarLook, color: number) {
  if (look.top === 'varsity') {
    varsity(model, body);
    return;
  }
  const hem = mix(color, 0x826f69, 0.22);
  model.add(pullover, body, color);
  model.add(belt, body, hem);
  if (look.top === 'sailor') {
    model.oval(body, [0, 42, -12], [22, 9, 5], milk);
    for (const s of sides) {
      model.stroke(
        body,
        [
          [s * 17, 46, 12],
          [s * 10, 37, 18],
          [0, 30, 21],
        ],
        3.2,
        milk
      );
      model.stroke(
        body,
        [
          [s * 17, 45, 14],
          [s * 10, 36, 20],
          [0, 30, 22],
        ],
        0.85,
        0x50778f
      );
    }
    model.oval(body, [0, 28, 21], [3, 9, 2.4], 0xc96862, [0, 0, -8]);
  } else if (look.top === 'spring' && look.model === 'ken') {
    model.oval(body, [0, 43, -9], [23, 13, 13], hem);
    model.oval(body, [0, 45, 0], [20, 6, 15], mix(color, milk, 0.23));
    for (const s of sides)
      model.stroke(
        body,
        [
          [s * 6, 44, 13],
          [s * 7, 36, 18],
          [s * 7.5, 32, 19],
        ],
        1.2,
        milk
      );
    model.oval(body, [0, 12, 18.5], [13, 6, 2.6], hem);
  } else {
    const collar = look.top === 'jacket' ? 0x865b49 : look.top === 'mint' ? 0xc9d9b4 : milk;
    for (const s of sides) model.oval(body, [s * 8, 44, 12.5], [9, 5.1, 4.4], collar, [18, s * 16, -s * 24]);
    model.stroke(
      body,
      [
        [0, 40, 17.5],
        [0, 29, 20.3],
        [0, 14, 21.1],
        [0, 3, 20],
      ],
      0.85,
      hem
    );
    for (const [y, z] of [
      [32, 20.7],
      [22, 21.4],
      [12, 21.7],
    ])
      model.oval(body, [0, y, z], [1.75, 1.75, 1.15], look.top === 'jacket' ? 0x624a3e : milk);
    if (look.top === 'daisy') flower(model, joint(body, [12, 31, 17.9], [5, 25, 0]), [0, 0, 1], 6.5, milk, 0xd89946);
    if (look.top === 'jacket')
      for (const s of sides) model.oval(body, [s * 16, 15, 16.3], [6.5, 4.8, 1.7], hem, [0, s * 21, 0]);
  }
}

function shoe(model: Model, ankle: Transform, look: AvatarLook) {
  if (look.shoes === 'loafers') {
    pennyLoafers(model, ankle);
    return;
  }
  const sneaker = look.shoes === 'sneakers',
    boot = look.shoes === 'boots';
  if (boot) model.oval(ankle, [0, 4.5, 0], [9.5, 9, 9], 0xaf7955);
  const upper = sneaker ? 0xffedcc : boot ? 0xba825b : 0x92634d;
  model.oval(ankle, [0, -5, 3], [11.7, 3.7, 14.3], sneaker ? 0xd3b686 : 0x704e42);
  model.oval(ankle, [0, -1.5, 3.5], [11.3, 6.7, 14.2], upper);
  if (sneaker) {
    model.oval(ankle, [0, -2, 11], [10.3, 4.7, 7.1], milk);
    for (const z of [3.5, 7])
      model.stroke(
        ankle,
        [
          [-4, 4.1, z],
          [0, 4.8, z + 1],
          [4, 4.1, z],
        ],
        0.92,
        0xadae94
      );
  } else {
    model.oval(ankle, [0, 3.3, 6.8], [8.7, 2.4, 3.2], boot ? 0xe7b87c : 0x744b3f);
    model.oval(ankle, [2.8, 5.2, 7], [2, 1.3, 1.6], gold);
  }
}

function legs(model: Model, look: AvatarLook, skin: number, seated: boolean, swing: number, lift: number) {
  const denim = look.bottom === 'denim',
    cloth = denim ? 0x7993a1 : look.bottom === 'cocoa' ? 0x876043 : 0x777e7b;
  for (const s of sides) {
    if (seated) {
      model.stroke(
        origin,
        [
          [s * 11, 25, -2],
          [s * 30, 12, 9],
        ],
        10,
        look.bottom === 'skirt' ? skin : cloth
      );
      model.stroke(
        origin,
        [
          [s * 30, 12, 9],
          [s * 10, 7, 24],
        ],
        7.5,
        denim ? cloth : skin
      );
      shoe(model, joint(origin, [s * 7, 9, 23 + s * 3], [0, -s * 58, 0]), look);
      continue;
    }
    const root = joint(origin, [s * 12.5, 49 + lift, -2], [s * swing, 0, s * 3.5]);
    model.oval(root, [0, -17, 0], [7.8, 15, 8], skin);
    model.oval(root, [0, -32, 0], [7.1, 10.7, 7.3], milk);
    model.oval(root, [0, -25, 0], [7.4, 2.8, 7.5], 0xe4d6bb);
    if (look.bottom === 'cocoa') cocoaLeg(model, root);
    else if (look.bottom !== 'skirt') {
      model.oval(root, [0, denim ? -17 : -2, 0], denim ? [10.5, 20, 10] : [12, 12, 12], cloth);
      model.oval(root, [0, denim ? -31 : -10, 0], denim ? [9.7, 3, 9.7] : [11, 3.1, 11], mix(cloth, milk, 0.21));
    }
    shoe(model, joint(root, [0, -39, 0]), look);
  }
}

function accessories(model: Model, head: Transform, body: Transform, look: AvatarLook) {
  if (look.accessory === 'bookbag') {
    bookbag(model, body);
    return;
  }
  if (look.accessory === 'glasses') {
    const frame = 0x705047;
    for (const side of sides) {
      const rim = joint(head, [side * 17.7, 0.5, faceZ(17.7, 0.5) + 4], [0, side * 13, 0]);
      const loop: Point3[] = [];
      for (let i = 0; i <= 18; i++) loop.push([10 * Math.cos((i * Math.PI) / 9), 9.5 * Math.sin((i * Math.PI) / 9), 0]);
      model.stroke(rim, loop, 1.12, frame);
      model.stroke(
        head,
        [
          [side * 27, 4, 36.5],
          [side * 39, 5, 25],
          [side * 46, 2, 4],
        ],
        1.05,
        frame
      );
    }
    model.stroke(
      head,
      [
        [-7.8, 4.4, 41],
        [0, 6.4, 42],
        [7.8, 4.4, 41],
      ],
      1.1,
      frame
    );
  }
  if (look.accessory === 'blossom')
    flower(model, joint(head, [-36, 20, 25], [-10, -32, -18]), [0, 0, 3], 9.2, 0xffb0ba, gold);
  if (look.accessory === 'satchel') {
    model.stroke(
      body,
      [
        [-19, 46, 9],
        [-14, 37, 17.5],
        [0, 23, 21.7],
        [15, 12, 18.5],
        [24, 5, 12],
      ],
      2.65,
      0x9f6947
    );
    model.stroke(
      body,
      [
        [-19, 46, 9],
        [-20, 47, -4],
        [-14, 40, -14],
        [2, 24, -22],
        [22, 6, -12],
      ],
      2.4,
      0x9f6947
    );
    const bag = joint(body, [24, 3, 9], [0, 30, -12]);
    model.oval(bag, [0, 0, 0], [11.5, 9, 6.5], 0xc48653);
    model.oval(bag, [0, 2.7, 3.5], [11.5, 6, 4.8], 0xe1a567);
    model.oval(bag, [0, 0.4, 8], [1.9, 1.8, 1], gold);
  }
  if (look.accessory === 'scarf') {
    model.oval(body, [0, 48, 0], [19, 7.8, 15.5], 0xd77468);
    const tie = joint(body, [-10, 34, 15.8], [12, -10, -19]);
    model.oval(tie, [0, 0, 0], [5.3, 13, 3.8], 0xe28474);
    model.oval(tie, [0, -7, 2.3], [4.8, 1.8, 1.6], 0xf6c59c);
  }
}

export function studentModel(look: AvatarLook, motion: Motion, phase: number) {
  const picnic = look.model === 'ken-picnic-v1';
  const greeting = picnic ? picnicGreeting(motion === 'wave' ? phase : 0) : undefined;
  const ken = picnic || look.model === 'ken';
  const model = new Model(),
    cycle = phase * 2 * Math.PI,
    beat = Math.sin(cycle);
  const seated = motion === 'sit',
    walking = motion === 'walk',
    dancing = motion === 'dance',
    bowing = motion === 'bow';
  const lift = walking ? 2.2 * Math.abs(beat) : dancing ? 3.5 * Math.abs(beat) : 0;
  const pitch = bowing ? 34 * Math.sin(Math.PI * phase) : 0;
  const body = joint(
    origin,
    [dancing ? beat * 4 : 0, (seated ? 16 : 49) + lift, 0],
    [pitch, dancing ? beat * 10 : greeting ? -5 * greeting.arm : motion === 'wave' ? -12 + beat * 1.7 : 0, dancing ? beat * 9 : 0]
  );
  const head = joint(
    body,
    [0, ken ? 89.5 : 92, -1],
    [
      bowing ? pitch * 0.38 : look.face === 'curious' ? -8 : 1,
      dancing ? -beat * 9 : greeting ? -7 * greeting.gaze : motion === 'wave' ? 10 : 0,
      greeting && motion === 'wave' ? -3.5 * greeting.arm : motion === 'wave' ? -3.5 : look.face === 'curious' ? 4 : 0,
    ]
  );
  const animal = look.model === 'miso' || look.model === 'bomi';
  const skin = avatarTone(look, 'skin'),
    locks = avatarTone(look, 'hairColor');
  const color =
    look.top === 'varsity'
      ? 0x849ebd
      : look.top === 'spring'
        ? look.model === 'hana'
          ? 0xe69687
          : 0x849fbb
        : picnic && look.top === 'daisy' ? picnicColors.butter : tops[look.top];
  legs(model, look, skin, seated, walking ? beat * 27 : 0, lift);
  if (look.bottom === 'skirt') model.add(skirt, body, picnic ? picnicColors.sage : 0x657f77, seated ? [1.08, 0.62, 1.17] : [1, 1, 1]);
  else if (look.bottom === 'cocoa') cocoaWaist(model, body);
  else model.oval(body, [0, 0, -0.5], [24.6, 12.5, 17.3], look.bottom === 'denim' ? 0x7993a1 : 0x777e7b);
  model.oval(body, [0, 50, 0], [10, 10, 10], skin);
  top(model, body, look, color);
  studentArms(model, body, look, skin, color, motion, beat, greeting);
  const blink = motion === 'idle' ? Math.round(phase * 12) : 0;
  if (ken) springFace(model, head, look, skin, blink, greeting && -2.2*greeting.gaze, greeting?.smile);
  else face(model, head, look, skin, animal, blink);
  if (animal) animalFeatures(model, head, body, look, skin, locks);
  else if (picnic && look.hair === 'curtains') picnicHair(model,head,locks,look.hat !== 'none');
  else hair(model, head, look, locks);
  if (picnic && look.hat === 'beret') picnicBeret(model,head);
  else hat(model, head, look.hat, animal);
  if (picnic && look.accessory === 'satchel') picnicSatchel(model,body,greeting?.sway ?? 0);
  else accessories(model, head, body, look);
  return model;
}
