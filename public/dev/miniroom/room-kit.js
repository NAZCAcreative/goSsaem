// The room everyone's prototypes share: clay shapes, furniture, the papered room with its window, pictures and lights,
// and the stage it is drawn on. The page must have a <canvas id="stage">.
import { CHOICES, makeCharacter, THREE } from '../avatar-best/clay3d.js';

const CELL = 1.2, SIZE = 9, ROOM = CELL * SIZE, WALL = 5;
const KEY = 'gossaem-cozyroom-proto-1';

// ---- clay ----
const clay = (color, more = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: .86, sheen: .45, sheenRoughness: .6, sheenColor: 0xfff4e6, ...more });
const glow = (color, strength = 1) => clay(color, { emissive: color, emissiveIntensity: strength });
function shaped(geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
/** A box with every edge rounded, standing on y = 0 and centred on x and z. */
function block(w, h, d, r = .07) {
  r = Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001);
  const a = w / 2 - r, b = d / 2 - r, c = Math.min(r, a, b) * .9, outline = new THREE.Shape();
  outline.moveTo(-a + c, -b); outline.lineTo(a - c, -b); outline.quadraticCurveTo(a, -b, a, -b + c);
  outline.lineTo(a, b - c); outline.quadraticCurveTo(a, b, a - c, b);
  outline.lineTo(-a + c, b); outline.quadraticCurveTo(-a, b, -a, b - c);
  outline.lineTo(-a, -b + c); outline.quadraticCurveTo(-a, -b, -a + c, -b);
  const made = new THREE.ExtrudeGeometry(outline, { depth: h - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 4, curveSegments: 6 });
  made.rotateX(-Math.PI / 2); made.translate(0, r, 0);
  return made;
}
const post = (top, bottom, h, sides = 24) => new THREE.CylinderGeometry(top, bottom, h, sides).translate(0, h / 2, 0);
const ball = (rx, ry = rx, rz = rx) => new THREE.SphereGeometry(1, 28, 20).scale(rx, ry, rz);
/** A round, soft-edged slab: cushions, rugs, table tops. */
const puck = (radius, h, soft = .5) => new THREE.LatheGeometry([new THREE.Vector2(0, 0), ...Array.from({ length: 13 }, (_, i) => {
  const turn = (i / 12 - .5) * Math.PI, edge = Math.min(h / 2, radius) * soft;
  return new THREE.Vector2(radius - edge + Math.cos(turn) * edge, h / 2 + Math.sin(turn) * h / 2);
}), new THREE.Vector2(0, h)], 40);
function painted(w, h, draw, repeatX = 1, repeatY = 1) {
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const texture = new THREE.CanvasTexture(canvas); texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(repeatX, repeatY);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  return texture;
}
const picture = (w, h, texture, strength = 0) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), strength
  ? new THREE.MeshStandardMaterial({ map: texture, emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: strength, roughness: .7 })
  : new THREE.MeshStandardMaterial({ map: texture, roughness: .8 }));

// Things that shine more at night. Each entry is [material, day strength, night strength].
const lit = [];
const shining = (material, day, night) => { lit.push([material, day, night]); material.emissiveIntensity = day; return material; };
const WOOD = clay(0xd9a86c), WOOD_DARK = clay(0xb98249), CREAM = clay(0xfffaf0), BLUSH = clay(0xf4b6ae), SAGE = clay(0xa9cfa8), BUTTER = clay(0xf7dc8b), SKY = clay(0xa9d3ea);

// ---- small things that make it a home ----
function bananaMilk() {
  const group = new THREE.Group();
  group.add(shaped(post(.085, .075, .2), clay(0xfdf1b8)), shaped(post(.07, .085, .05), clay(0xfdf1b8), 0, .2, 0), shaped(post(.06, .06, .025), clay(0x4f9a6a), 0, .25, 0));
  return group;
}
function ramenPot() {
  const group = new THREE.Group(), brass = clay(0xe9b949, { roughness: .4, metalness: .5 });
  group.add(shaped(post(.3, .25, .2), brass), shaped(post(.27, .27, .02), clay(0xd9482f), 0, .185, 0));
  for (const x of [-.36, .36]) group.add(shaped(block(.14, .035, .1, .015), brass, x, .13, 0));
  const noodles = clay(0xf7d77a);
  for (let i = 0; i < 5; i++) { const ring = shaped(new THREE.TorusGeometry(.1 + i % 2 * .05, .022, 8, 20).rotateX(Math.PI / 2), noodles, Math.sin(i * 2.1) * .07, .21, Math.cos(i * 1.7) * .07); group.add(ring); }
  group.add(shaped(ball(.06, .02, .06), clay(0xfffdf2), .08, .225, .03), shaped(ball(.035, .015, .035), clay(0xf7b733), .08, .24, .03));
  group.add(shaped(ball(.04, .012, .025), clay(0x6aa85c), -.1, .23, -.06), shaped(ball(.04, .012, .025), clay(0x6aa85c), -.02, .23, .12));
  return group;
}
function plush() {
  const group = new THREE.Group(), fur = clay(0xe9c9a0), light = clay(0xfbeeda);
  group.add(shaped(ball(.2, .22, .18), fur, 0, .2, 0), shaped(ball(.19, .17, .17), fur, 0, .5, 0), shaped(ball(.09, .07, .07), light, 0, .46, .13));
  for (const x of [-.14, .14]) group.add(shaped(ball(.065), fur, x, .65, 0), shaped(ball(.07, .09, .07), fur, x * 1.5, .22, .08), shaped(ball(.02), clay(0x2b2424), x * .5, .54, .15));
  group.add(shaped(ball(.022, .016, .016), clay(0x2b2424), 0, .49, .19));
  return group;
}
function pottedLeaves(scale = 1, pot = 0xe38d62) {
  const group = new THREE.Group(), leaf = clay(0x5fa26b), deep = clay(0x3f8558);
  group.add(shaped(post(.34, .25, .5), clay(pot)), shaped(new THREE.TorusGeometry(.34, .05, 10, 26).rotateX(Math.PI / 2), clay(pot), 0, .5, 0), shaped(post(.3, .3, .04), clay(0x6b4a34), 0, .47, 0));
  for (let i = 0; i < 9; i++) {
    const stem = new THREE.Group(), tall = .9 + (i * 37 % 10) / 10 * .9, reach = .25 + (i * 53 % 10) / 10 * .45;
    stem.position.y = .5; stem.rotation.y = i / 9 * Math.PI * 2 + i % 2 * .35;
    const stalk = shaped(post(.022, .03, tall, 8), deep); stalk.rotation.z = -reach * .7; stem.add(stalk);
    const blade = shaped(ball(.34, .03, .22), i % 2 ? leaf : deep, Math.sin(reach * .7) * tall + .22, Math.cos(reach * .7) * tall, 0);
    blade.rotation.z = -.45 - reach * .6; stem.add(blade); group.add(stem);
  }
  group.scale.setScalar(scale);
  return group;
}

// ---- furniture: built around the middle of its footprint, back to -z ----
function bed() {
  const group = new THREE.Group();
  group.add(shaped(block(3.2, .4, 4.5, .12), WOOD, 0, .08, 0), shaped(block(3.2, 1.5, .24, .12), WOOD, 0, .08, -2.16));
  group.add(shaped(block(2.5, .9, .1, .05), clay(0xf7e3c4), 0, .62, -2.02));
  group.add(shaped(block(3, .36, 4.2, .16), CREAM, 0, .44, .06));
  for (const x of [-.72, .72]) { const pillow = shaped(ball(.6, .19, .4), x < 0 ? CREAM : BUTTER, x, .92, -1.5); pillow.rotation.y = x * .15; group.add(pillow); }
  group.add(shaped(block(3.12, .24, 2.9, .11), BLUSH, 0, .68, .8), shaped(block(3.14, .14, .5, .07), clay(0xfde3d6), 0, .82, -.62));
  for (let i = 0; i < 9; i++) group.add(shaped(ball(.1, .03, .1), CREAM, -1.05 + (i % 3) * 1.05, .925, .1 + Math.floor(i / 3) * .85));
  const throwBlanket = shaped(block(1.2, .12, 1.5, .06), SAGE, .95, .86, 1.55); throwBlanket.rotation.y = .2; group.add(throwBlanket);
  const bear = plush(); bear.position.set(.1, .92, -1.0); bear.scale.setScalar(1.35); group.add(bear);
  return group;
}
function shelf() {
  const group = new THREE.Group(), w = 2.2, d = .8, h = 3.3;
  group.add(shaped(block(w, h, .08, .03), clay(0xf3e3c8), 0, 0, -d / 2 + .04));
  for (const x of [-w / 2 + .06, w / 2 - .06]) group.add(shaped(block(.12, h, d, .04), WOOD, x, 0, 0));
  const boards = [.0, .82, 1.64, 2.46, h - .12];
  for (const y of boards) group.add(shaped(block(w, .12, d, .04), WOOD, 0, y, 0));
  const colours = [0xe58b6b, 0x4f8f76, 0xf2c94c, 0x7fb7d6, 0xb48ad6, 0xf4b6ae, 0xfffaf0, 0x5d7fb8];
  // rows of books
  for (const [row, from, count] of [[1, -.9, 7], [2, -.2, 5], [3, -.9, 5]]) {
    let x = from;
    for (let i = 0; i < count; i++) { const wide = .13 + (i * 7 % 4) * .025, tall = .5 + (i * 5 % 4) * .06; group.add(shaped(block(wide, tall, .5, .02), clay(colours[(i * 3 + row) % colours.length]), x + wide / 2, boards[row] + .12, -.05)); x += wide + .012; }
  }
  // a light stick, the kind fans wave at concerts
  const stick = new THREE.Group(); stick.position.set(.72, boards[3] + .12, .05);
  stick.add(shaped(post(.045, .055, .3), CREAM), shaped(ball(.15), shining(glow(0xff9fc2, .5), .5, 2.2), 0, .42, 0), shaped(post(.1, .1, .03), CREAM, 0, .29, 0));
  group.add(stick);
  // a small pot, a framed photo and a row of albums
  const small = pottedLeaves(.42, 0xfffaf0); small.position.set(-.62, boards[2] + .12, .05); group.add(small);
  group.add(shaped(block(.42, .5, .05, .02), clay(0xcf9d63), .5, boards[1] + .12, .12));
  const photo = picture(.32, .4, painted(64, 80, (ctx, w, h) => { ctx.fillStyle = '#bfe3f2'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#f7b9a8'; ctx.beginPath(); ctx.arc(22, 46, 13, 0, 7); ctx.arc(42, 46, 13, 0, 7); ctx.fill(); ctx.fillStyle = '#5a3a2c'; ctx.beginPath(); ctx.arc(22, 40, 13, 3.14, 0); ctx.arc(42, 40, 13, 3.14, 0); ctx.fill(); }));
  photo.position.set(.5, boards[1] + .37, .15); group.add(photo);
  for (let i = 0; i < 4; i++) group.add(shaped(block(.34, .34, .06, .015), clay([0x1e1e25, 0xff5fa2, 0x9d7bea, 0xbdf04e][i]), -.75 + i * .09, boards[0] + .12, .1 - i * .1));
  group.add(shaped(ball(.2, .17, .2), clay(0xf7dc8b), .45, boards[4] + .12, 0), shaped(block(.5, .28, .36, .05), BLUSH, -.5, boards[4] + .12, 0));
  return group;
}
function desk() {
  const group = new THREE.Group(), back = -.55;
  group.add(shaped(block(3.1, .14, 1.1, .06), WOOD, 0, 1.2, back));
  for (const [x, z] of [[-1.42, -.42], [1.42, -.42], [-1.42, .42], [1.42, .42]]) group.add(shaped(post(.07, .055, 1.2), WOOD_DARK, x, 0, back + z));
  group.add(shaped(block(.9, .5, .95, .06), WOOD, .98, .72, back), shaped(ball(.05, .05, .03), CREAM, .98, .96, back + .49));
  // a screen with today's study on it
  const screenArt = painted(256, 160, (ctx, w, h) => {
    ctx.fillStyle = '#fdf6e9'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#2c5a45'; ctx.fillRect(0, 0, w, 30);
    ctx.fillStyle = '#23382c'; ctx.font = '800 34px sans-serif'; ctx.fillText('오늘의 한국어', 18, 78);
    ctx.fillStyle = '#d9534f'; ctx.font = '800 26px sans-serif'; ctx.fillText('같이 먹어요!', 18, 122);
  });
  group.add(shaped(block(1.5, .95, .08, .04), clay(0x2b2e3a), -.35, 1.56, back - .25), shaped(post(.05, .05, .24), clay(0x2b2e3a), -.35, 1.34, back - .25), shaped(block(.6, .04, .34, .02), clay(0x2b2e3a), -.35, 1.34, back - .22));
  const screen = picture(1.38, .83, screenArt, 1); shining(screen.material, .7, 1.5); screen.position.set(-.35, 2.035, back - .2); group.add(screen);
  group.add(shaped(block(.95, .05, .34, .02), CREAM, -.35, 1.34, back + .18), shaped(ball(.09, .045, .12), BLUSH, .42, 1.34, back + .18));
  const mug = shaped(post(.1, .085, .2), SKY, -1.2, 1.34, back + .1); group.add(mug);
  for (const [lean, colour] of [[-.2, 0xf2c94c], [.15, 0xe58b6b], [.02, 0x4f8f76]]) { const pen = shaped(post(.016, .016, .34, 8), clay(colour), -1.2, 1.4, back + .1); pen.rotation.z = lean; group.add(pen); }
  // a round chair pulled up to it
  const seat = new THREE.Group(); seat.position.set(-.3, 0, .62); seat.rotation.y = .25;
  seat.add(shaped(puck(.5, .2), BUTTER, 0, .72, 0), shaped(block(.95, .9, .14, .07), BUTTER, 0, .78, .44));
  for (const [x, z] of [[-.34, -.3], [.34, -.3], [-.34, .34], [.34, .34]]) seat.add(shaped(post(.045, .035, .74, 10), WOOD_DARK, x, 0, z));
  group.add(seat);
  return group;
}
function fridge() {
  const group = new THREE.Group(), mint = clay(0xa8dccb);
  group.add(shaped(block(1, 1.55, .95, .13), mint), shaped(block(.96, .03, .04, .012), clay(0x7fbfa9), 0, .98, .47), shaped(block(.05, .34, .05, .02), CREAM, -.36, 1.08, .5), shaped(block(.05, .5, .05, .02), CREAM, -.36, .32, .5));
  for (const [x, colour] of [[.12, 0xff8fa3], [.3, 0xf7dc8b]]) group.add(shaped(ball(.06, .06, .015), clay(colour), x, 1.28, .478));
  const milk = bananaMilk(); milk.position.set(-.24, 1.55, .05); milk.scale.setScalar(1.25);
  const milk2 = bananaMilk(); milk2.position.set(.0, 1.55, -.12); milk2.scale.setScalar(1.25);
  group.add(milk, milk2, shaped(post(.13, .1, .22), clay(0xd9482f), .28, 1.55, .1), shaped(post(.135, .135, .025), CREAM, .28, 1.77, .1));
  return group;
}
function lamp() {
  const group = new THREE.Group(), brass = clay(0xe2b24a, { roughness: .45, metalness: .35 });
  group.add(shaped(post(.3, .34, .07), brass), shaped(post(.03, .03, 2.5, 10), brass));
  group.add(shaped(new THREE.CylinderGeometry(.26, .46, .58, 28, 1, true), shining(clay(0xfff1c9, { side: THREE.DoubleSide, emissive: 0xffd98a }), .4, 2.4), 0, 2.72, 0));
  const light = new THREE.PointLight(0xffc67a, 0, 14, 1.6); light.position.y = 2.6; group.add(light); group.userData.light = light;
  return group;
}
function vanity() {
  const group = new THREE.Group();
  group.add(shaped(block(2.1, .95, .8, .08), CREAM));
  for (const [x, y] of [[-.5, .56], [.5, .56], [-.5, .14], [.5, .14]]) group.add(shaped(block(.92, .34, .04, .02), clay(0xfdeedd), x, y, .4), shaped(ball(.045, .045, .03), clay(0xe2b24a), x, y + .17, .43));
  group.add(shaped(new THREE.TorusGeometry(.56, .06, 12, 40), clay(0xe2b24a, { roughness: .4, metalness: .4 }), 0, 1.62, -.2), shaped(post(.1, .16, .12), clay(0xe2b24a), 0, .95, -.2));
  const glass = new THREE.Mesh(new THREE.CircleGeometry(.54, 40), new THREE.MeshStandardMaterial({ color: 0xdff1f5, roughness: .15, metalness: .6 })); glass.position.set(0, 1.62, -.19); group.add(glass);
  for (const [x, colour, tall] of [[-.75, 0xf4b6ae, .26], [-.55, 0xb48ad6, .18], [.6, 0xa8dccb, .22], [.8, 0xf7dc8b, .14]]) group.add(shaped(post(.06, .07, tall), clay(colour), x, .95, .1), shaped(ball(.04), CREAM, x, .95 + tall + .02, .1));
  group.add(shaped(block(.34, .03, .44, .012), clay(0xbfe3d6), .12, .95, .12));   // a sheet mask
  return group;
}
/** The heart of the room: a rug, a low table set with a late-night meal, and four cushions. */
function tableSet() {
  const group = new THREE.Group();
  const rug = shaped(puck(2.35, .05, .9), clay(0xf7e7d4), 0, 0, 0), ring = shaped(puck(2.05, .058, .9), BLUSH), inner = shaped(puck(1.75, .066, .9), clay(0xfdf3e3));
  rug.castShadow = ring.castShadow = inner.castShadow = false; group.add(rug, ring, inner);
  group.add(shaped(puck(1.08, .13), WOOD, 0, .52, 0), shaped(post(.5, .62, .5), WOOD_DARK, 0, .04, 0));
  const pot = ramenPot(); pot.position.set(0, .65, 0); pot.scale.setScalar(1.1); group.add(pot);
  group.add(shaped(post(.2, .15, .1), clay(0xfffaf0), -.55, .65, .3), shaped(ball(.17, .05, .17), clay(0xd9482f), -.55, .74, .3));   // tteokbokki
  for (let i = 0; i < 5; i++) group.add(shaped(ball(.05, .03, .028), clay(0xfbe9dc), -.55 + Math.sin(i * 2.3) * .08, .775, .3 + Math.cos(i * 1.9) * .08));
  group.add(shaped(post(.17, .17, .03), clay(0xfffaf0), .5, .65, -.42));
  for (let i = 0; i < 4; i++) group.add(shaped(post(.045, .045, .1), clay(0x2b2e3a), .5 + (i % 2) * .1 - .05, .68, -.42 + Math.floor(i / 2) * .1 - .05), shaped(post(.03, .03, .012), clay(0xfffaf0), .5 + (i % 2) * .1 - .05, .78, -.42 + Math.floor(i / 2) * .1 - .05));   // gimbap
  const seats = [];
  for (let i = 0; i < 4; i++) {
    const turn = Math.PI * 5 / 4 + i * Math.PI / 2, x = Math.sin(turn) * 1.7, z = Math.cos(turn) * 1.7;
    const cushion = shaped(puck(.56, .2, .95), [BLUSH, SAGE, BUTTER, SKY][i], x, .05, z); group.add(cushion);
    group.add(shaped(ball(.05, .02, .05), CREAM, x, .25, z));
    const drink = bananaMilk(); drink.position.set(Math.sin(turn) * .78, .65, Math.cos(turn) * .78); group.add(drink);
    seats.push({ x, z, turn: turn + Math.PI });
  }
  group.userData.seats = seats;
  return group;
}
const FURNITURE = {
  bed: { name: '침대', w: 3, d: 4, build: bed },
  shelf: { name: '책장', w: 2, d: 1, build: shelf },
  desk: { name: '책상', w: 3, d: 2, build: desk },
  fridge: { name: '냉장고', w: 1, d: 1, build: fridge },
  lamp: { name: '스탠드', w: 1, d: 1, build: lamp },
  vanity: { name: '화장대', w: 2, d: 1, build: vanity },
  plant: { name: '화분', w: 1, d: 1, build: () => pottedLeaves(1.25) },
  table: { name: '밥상', w: 4, d: 4, build: tableSet },
};
const START = [
  { id: 'bed', x: 0, z: 0, turn: 0 }, { id: 'shelf', x: 3, z: 0, turn: 0 }, { id: 'desk', x: 5, z: 0, turn: 0 }, { id: 'fridge', x: 8, z: 0, turn: 0 },
  { id: 'lamp', x: 0, z: 4, turn: 0 }, { id: 'vanity', x: 0, z: 5, turn: 3 }, { id: 'plant', x: 0, z: 8, turn: 0 }, { id: 'table', x: 4, z: 4, turn: 0 },
];

// ---- the stage ----
const canvas = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 200);
const middle = new THREE.Vector3(ROOM / 2, 1.7, ROOM / 2);
const hemi = new THREE.HemisphereLight(0xfff3e4, 0xc2a090, 1.05); scene.add(hemi);
const key = new THREE.DirectionalLight(0xfff1dc, 2.0); key.position.set(ROOM / 2 + 8, 19, ROOM / 2 + 4); key.target.position.copy(middle); scene.add(key, key.target);
key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 9; key.shadow.bias = -.0006; key.shadow.normalBias = .03;
Object.assign(key.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11 });
const fill = new THREE.DirectionalLight(0xdfe9ff, .5); fill.position.set(2, 5, 16); scene.add(fill);

// ---- the room: papered walls over a painted panel, a wooden floor, a window, pictures and a string of lights ----
const room = new THREE.Group(); scene.add(room);
const floorMaterial = clay(0xffffff, { map: painted(256, 256, (ctx, s) => {
  for (let row = 0; row < 4; row++) {
    ctx.fillStyle = row % 2 ? '#e9c391' : '#e0b57f'; ctx.fillRect(0, row * s / 4, s, s / 4);
    ctx.fillStyle = '#c89b64'; ctx.fillRect(0, row * s / 4, s, 3); ctx.fillRect((row * 97 + 40) % s, row * s / 4, 3, s / 4);
  }
}, 3, 4.5) });
const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM, ROOM).rotateX(-Math.PI / 2), floorMaterial);
floor.position.set(ROOM / 2, 0, ROOM / 2); floor.receiveShadow = true; room.add(floor);
room.add(shaped(block(ROOM + .56, .34, ROOM + .56, .14), clay(0xc9a877), ROOM / 2 - .28, -.35, ROOM / 2 - .28));
const paper = painted(128, 512, (ctx, w, h) => {
  ctx.fillStyle = '#fbf0dc'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#f6dfc6'; for (let y = 16; y < h * .7; y += 44) for (let x = (y / 44 % 2) * 32 + 16; x < w; x += 64) { ctx.beginPath(); ctx.arc(x, y, 4.5, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#f7cfc6'; ctx.fillRect(0, h * .72, w, h * .28);
  ctx.fillStyle = '#fffaf0'; ctx.fillRect(0, h * .72, w, 9);
  ctx.strokeStyle = '#f2bdb2'; ctx.lineWidth = 4; ctx.strokeRect(14, h * .76, w - 28, h * .2);
}, 10, 1);
const wallMaterial = shining(clay(0xffffff, { map: paper, emissive: 0xffffff, emissiveMap: paper }), .42, .1);
const backWall = new THREE.Mesh(new THREE.PlaneGeometry(ROOM, WALL), wallMaterial); backWall.position.set(ROOM / 2, WALL / 2, 0); backWall.receiveShadow = true;
const sideWall = new THREE.Mesh(new THREE.PlaneGeometry(ROOM, WALL), wallMaterial); sideWall.position.set(0, WALL / 2, ROOM / 2); sideWall.rotation.y = Math.PI / 2; sideWall.receiveShadow = true;
room.add(backWall, sideWall);
room.add(shaped(block(ROOM + .28, WALL + .1, .28, .09), CREAM, ROOM / 2 - .14, 0, -.145), shaped(block(.28, WALL + .1, ROOM, .09), CREAM, -.145, 0, ROOM / 2));
room.add(shaped(block(ROOM, .24, .06, .025), CREAM, ROOM / 2, 0, .03), shaped(block(.06, .24, ROOM, .025), CREAM, .03, 0, ROOM / 2));
/** Puts something flat on the side wall, turned to face the room. */
const onSide = (thing, y, z, out = .03) => { thing.position.set(out, y, z); thing.rotation.y = Math.PI / 2; room.add(thing); return thing; };
// the window, with the sky outside and a curtain on each side
const skyDay = painted(128, 128, (ctx, s) => {
  const fade = ctx.createLinearGradient(0, 0, 0, s); fade.addColorStop(0, '#8fd0f4'); fade.addColorStop(1, '#e4f6fb'); ctx.fillStyle = fade; ctx.fillRect(0, 0, s, s);
  ctx.fillStyle = '#ffffffee'; for (const [x, y, r] of [[34, 44, 15], [52, 38, 19], [72, 46, 14], [92, 86, 11], [106, 82, 14]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
});
const skyNight = painted(128, 128, (ctx, s) => {
  const fade = ctx.createLinearGradient(0, 0, 0, s); fade.addColorStop(0, '#1b2350'); fade.addColorStop(1, '#4a4f8a'); ctx.fillStyle = fade; ctx.fillRect(0, 0, s, s);
  ctx.fillStyle = '#fff6c9'; ctx.beginPath(); ctx.arc(88, 38, 15, 0, 7); ctx.fill(); ctx.fillStyle = '#1e2757'; ctx.beginPath(); ctx.arc(81, 33, 13, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; for (let i = 0; i < 26; i++) ctx.fillRect((i * 53) % s, (i * 31) % 100, 2, 2);
});
const WINDOW_Z = 5.3;
const sky = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2), new THREE.MeshBasicMaterial({ map: skyDay })); onSide(sky, 3.05, WINDOW_Z, .02);
for (const [y, z, h, d] of [[1.98, WINDOW_Z, .13, 2.56], [4.05, WINDOW_Z, .13, 2.56], [1.98, WINDOW_Z - 1.21, 2.2, .13], [1.98, WINDOW_Z + 1.21, 2.2, .13], [1.98, WINDOW_Z, 2.2, .07], [3.02, WINDOW_Z, .07, 2.5]]) room.add(shaped(block(.12, h, d, .03), CREAM, .06, y, z));
room.add(shaped(block(.36, .09, 2.8, .03), CREAM, .18, 1.9, WINDOW_Z), shaped(post(.03, .03, 3.3, 10).rotateX(Math.PI / 2).translate(0, 0, -1.65), clay(0xe2b24a), .16, 4.36, WINDOW_Z + 1.65));
for (const side of [-1, 1]) for (let i = 0; i < 4; i++) room.add(shaped(block(.12, 2.5, .2, .06), i % 2 ? clay(0xfde3d6) : BLUSH, .12 + (i % 2) * .04, 1.86, WINDOW_Z + side * (1.2 + i * .15)));
const sill = pottedLeaves(.36, 0xfffaf0); sill.position.set(.22, 1.99, WINDOW_Z + .7); room.add(sill);
// pictures above the bed
const frame = (w, h, texture, x, y, tilt = 0) => {
  const group = new THREE.Group(); group.position.set(x, y, .04); group.rotation.z = tilt;
  group.add(shaped(block(w + .14, h + .14, .06, .025), CREAM, 0, -(h + .14) / 2, 0)); const art = picture(w, h, texture); art.position.z = .035; group.add(art); room.add(group);
};
frame(.9, 1.2, painted(120, 160, (ctx, w, h) => { ctx.fillStyle = '#fbe3da'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#f28b7d'; ctx.beginPath(); ctx.arc(60, 70, 34, 0, 7); ctx.fill(); ctx.fillStyle = '#2c5a45'; ctx.font = '800 24px sans-serif'; ctx.fillText('서울', 36, 138); }), .95, 3.7, -.03);
frame(.7, .7, painted(96, 96, (ctx, w, h) => { ctx.fillStyle = '#dcecd0'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#5fa26b'; for (const [x, y] of [[30, 60], [48, 40], [66, 60]]) { ctx.beginPath(); ctx.ellipse(x, y, 12, 22, (x - 48) / 40, 0, 7); ctx.fill(); } }), 2.0, 3.95, .04);
frame(.7, .5, painted(112, 80, (ctx, w, h) => { ctx.fillStyle = '#fff6d8'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#23382c'; ctx.font = '800 30px sans-serif'; ctx.fillText('한글', 26, 52); }), 2.05, 3.05, -.02);
// two photo-booth strips, four frames each
for (const [x, tilt, tone] of [[3.2, .06, '#f4b6ae'], [3.62, -.05, '#a9d3ea']]) {
  const strip = picture(.34, 1.1, painted(64, 208, (ctx, w, h) => { ctx.fillStyle = '#fffdf6'; ctx.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) { ctx.fillStyle = tone; ctx.fillRect(7, 7 + i * 47, 50, 41); ctx.fillStyle = '#f7d9c4'; ctx.beginPath(); ctx.arc(24, 30 + i * 47, 9, 0, 7); ctx.arc(42, 32 + i * 47, 9, 0, 7); ctx.fill(); ctx.fillStyle = '#5a3a2c'; ctx.beginPath(); ctx.arc(24, 26 + i * 47, 9, 3.14, 0); ctx.fill(); ctx.fillStyle = '#2a2529'; ctx.beginPath(); ctx.arc(42, 28 + i * 47, 9, 3.14, 0); ctx.fill(); } }));
  strip.position.set(x, 4.05, .02); strip.rotation.z = tilt; room.add(strip);
  room.add(shaped(ball(.045, .045, .02), clay(0xd9534f), x, 4.6, .03));
}
// a neon greeting over the desk
const neonArt = painted(384, 160, (ctx, w, h) => { ctx.clearRect(0, 0, w, h); ctx.font = '800 104px sans-serif'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#ff7fb0'; ctx.lineWidth = 11; ctx.strokeText('안녕!', 46, 116); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.strokeText('안녕!', 46, 116); });
const neon = new THREE.Mesh(new THREE.PlaneGeometry(2.3, .96), new THREE.MeshStandardMaterial({ map: neonArt, transparent: true, emissive: 0xff7fb0, emissiveMap: neonArt, roughness: .6 }));
shining(neon.material, .9, 3.2); neon.position.set(7.55, 3.95, .03); room.add(neon);
const neonLight = new THREE.PointLight(0xff8fb8, 0, 7, 1.8); neonLight.position.set(7.55, 3.9, .7); room.add(neonLight);
// a shelf on the side wall for albums and a cactus
room.add(shaped(block(.4, .07, 1.7, .03), WOOD, .2, 3.1, 2.1));
for (let i = 0; i < 5; i++) room.add(shaped(block(.3, .42, .07, .02), clay([0xff5fa2, 0x9d7bea, 0xbdf04e, 0x1e1e25, 0xf7d56b][i]), .2, 3.17, 1.5 + i * .09));
const cactus = new THREE.Group(); cactus.position.set(.2, 3.17, 2.62); cactus.add(shaped(post(.1, .08, .14), BLUSH), shaped(ball(.08, .16, .08), clay(0x5fa26b), 0, .25, 0), shaped(ball(.035, .035, .035), clay(0xff8fa3), 0, .42, 0)); room.add(cactus);
// a string of lights along the top of both walls
const bulb = shining(glow(0xffe2a0, .6), .6, 3.2);
function string(points) {
  const cord = clay(0x6b5a48);
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b] = [points[i], points[i + 1]], sag = new THREE.QuadraticBezierCurve3(a, a.clone().lerp(b, .5).add(new THREE.Vector3(0, -.36, 0)), b);
    const line = new THREE.Mesh(new THREE.TubeGeometry(sag, 16, .012, 5), cord); room.add(line);
    for (let k = 1; k <= 5; k++) { const at = sag.getPoint(k / 6); room.add(shaped(ball(.055), bulb, at.x, at.y - .06, at.z)).castShadow = false; }
    room.add(shaped(ball(.03), cord, a.x, a.y, a.z));
  }
}
string(Array.from({ length: 6 }, (_, i) => new THREE.Vector3(.5 + i * (ROOM - 1) / 5, WALL - .32, .08)));
string(Array.from({ length: 6 }, (_, i) => new THREE.Vector3(.08, WALL - .32, .5 + i * (ROOM - 1) / 5)));


export { THREE, CHOICES, makeCharacter, CELL, SIZE, ROOM, WALL, KEY, clay, glow, shaped, block, post, ball, puck, painted, picture, lit, shining,
  FURNITURE, START, canvas, renderer, scene, camera, middle, hemi, key, fill, room, sky, skyDay, skyNight, neonLight, pottedLeaves, bananaMilk };
