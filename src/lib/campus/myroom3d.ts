import { defaultCharacterLook, type CharacterLook } from './character-look';
import { modelLook } from './character-stage';
import { buildPlant } from './plant3d';
import type { CharacterObject } from './character3d/clay3d';

/**
 * A student's own room, built in 3D in the look of the classroom: a papered hanok room that fills itself. The shelf
 * holds a book for every lesson attended, the plant grows with them, and the wall carries the teachers' lines of
 * praise in frames, with one bare nail waiting for the next. Browser-only; the 3D module is passed in by the caller.
 */
type Kit = typeof import('./character3d/clay3d');

export type RoomThings = {
  look: CharacterLook | null;
  /** One entry a book, oldest first; books with the same entry share a colour. */ books: string[];
  /** 0 a pot of soil … 30 a full-grown tree with blossom and fruit. */ plant: number;
  /** What each frame says, newest first. */ frames: string[];
};
/** The things on the floor that the owner may move and turn. */
export const ROOM_THINGS = ['bed', 'lamp', 'desk', 'table', 'rug', 'cushion', 'plant'] as const;
export type RoomThing = (typeof ROOM_THINGS)[number];
/** Where each moved thing stands: parts of the room's width and depth, so it holds on any screen, and quarter turns. */
export type RoomLayout = Partial<Record<RoomThing, { u: number; v: number; r?: number; /** The rug's size, a step from 0 to 3; left out it is the usual one. */ s?: number }>>;
/** How wide the rug is at each step, and the step a new room starts with. */
export const RUG_SIZES = [4, 5, 6, 7], RUG_USUAL = 1;
export type RoomPlace = { kind: 'me' } | { kind: 'shelf' } | { kind: 'plant' } | { kind: 'frame'; index: number } | { kind: 'nail' } | { kind: 'thing'; id: RoomThing } | { kind: 'seat'; index: number } | { kind: 'seats' } | { kind: 'host' } | { kind: 'mailbox' };
export type MyRoom3D = {
  /** How many frames the wall shows; one more place is kept for the bare nail. */
  shown: number;
  set(things: RoomThings): void;
  /** In a room that is being visited, its owner sits on their own cushion; the one walking about is the guest. Null takes the owner away. */
  host(look: CharacterLook | null): void;
  /** The owner waves for a moment. */
  wave(): void;
  /** The owner walks to the place on the floor under this point of the canvas, in CSS pixels. */
  walkTo(x: number, y: number): void;
  /** The owner keeps walking this way (x to the right, z towards the viewer) until told 0, 0. */
  steer(x: number, z: number): void;
  /** Puts the things where a layout says; a thing it leaves out goes back to where the room puts it. */
  arrange(layout: RoomLayout): void;
  /** How many friends can sit at the tea table. */
  seats: number;
  /** Every cushion that can be sat on: the friends' cushions first, the owner's own last. */
  cushions: number;
  /** The owner walks to a cushion and sits down on it. */
  sit(index: number): void;
  /** Which cushion lies under this point of the canvas, if any. */
  cushionAt(x: number, y: number): number | null;
  /** Sits down: on the nearest cushion if one is a step or two away, otherwise on the floor right there. Sitting already, gets up. */
  sitDown(): void;
  /** A gesture for a moment: a wave, a bow or a dance. */
  act(motion: 'wave' | 'bow' | 'dance'): void;
  /** The owner gets up from the cushion. */
  rise(): void;
  /** Gets up if seated, for a double press on the room. A seat only just taken is kept: the same double press may have chosen it. */
  standUp(): void;
  /** Called when the owner sits down on a cushion (-1: on the floor), and with null on getting up. */
  onSeat?: (index: number | null) => void;
  /** Where every thing stands now. */
  layout(): RoomLayout;
  /** Takes hold of the thing under this point of the canvas, if there is one, and says which. */
  grab(x: number, y: number): RoomThing | null;
  /** Moves the thing in hand to the floor under this point. */
  drag(x: number, y: number): void;
  drop(): void;
  /** Rings a thing, so it is seen to be the chosen one; null rings nothing. */
  choose(id: RoomThing | null): void;
  /** Moves a thing a step across the screen (x to the right, z towards the viewer), or gives it a quarter turn. */
  nudge(id: RoomThing, x: number, z: number): void;
  turn(id: RoomThing): void;
  /** Makes the rug a step larger (1) or smaller (-1), and says the step it is at now; 0 only asks. */
  rugSize(step: number): number;
  /** Shows the squares of the floor that things are set on, while the room is being arranged. */
  grid(on: boolean): void;
  /** On a narrow screen the room is shown large and the view follows the one walking; `true` steps back to show the whole room. Says whether there is a closer view at all. */
  overview(on: boolean): boolean;
  resize(): void;
  /** Called after every picture with a way to turn a place in the room into a place on the canvas, in CSS pixels. */
  onFrame?: (spot: (place: RoomPlace) => { x: number; y: number }) => void;
  dispose(): void;
};

const SPEED = 3.8, SMALL = .55, HEIGHT = 4.8, PITCH = 24 * Math.PI / 180, FRAME_GAP = 1.05, FRAME_Y = 3.15;
const BOOKS = [0xc4573d, 0x2f6a50, 0xe2a21c, 0x5b7fa6, 0x9a6bb0, 0xd98a6a, 0x6f9a63, 0x3f6f8f];
const hash = (text: string) => { let sum = 7; for (let i = 0; i < text.length; i++) sum = (sum * 31 + text.charCodeAt(i)) >>> 0; return sum; };

/** How the room is furnished to begin with: the bedding, the rug and the cushion take the owner's colours. */
const ROOMS = {
  // The bedding is dyed in Korean traditional colours: rouge red (yeonji), indigo (jjok) or jade (okseak), turned down in pine-pollen yellow (songhwa) or undyed silk (sosaek), with a band at the foot.
  f: { cloth: 0xe59aac, pale: 0xf9dde2, rug: [0xf0c2cb, 0xfbe9ec], flower: 0xf3a3b8, bed: { quilt: 0xc9506a, fold: 0xf0cf6e, band: 0x7dbba8, dot: 0xfbe9c8 } },
  m: { cloth: 0x5b7791, pale: 0xc3d1dd, rug: [0xa9bccd, 0xdde6ee], flower: 0xf2c14e, bed: { quilt: 0x2f5f8f, fold: 0xf3ead6, band: 0x8e3a59, dot: 0xf0cf6e } },
  none: { cloth: 0x7fa27a, pale: 0xdcebd2, rug: [0xb9d3b0, 0xdcebd2], flower: 0xf6a9bd, bed: { quilt: 0x7dbba8, fold: 0xf3ead6, band: 0x8e3a59, dot: 0xf0cf6e } },
};

export function mountMyRoom3D(kit: Kit, canvas: HTMLCanvasElement, owner: 'm' | 'f' | null = null): MyRoom3D {
  const { THREE } = kit, R = ROOMS[owner ?? 'none'];
  // A phone gets a narrower room with three places on the wall; a wide screen five and a window.
  const narrow = canvas.clientWidth < 720, W = narrow ? 7.5 : 14, D = narrow ? 13 : 11, slots = narrow ? 3 : 5;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  // A phone draws fewer points, and its picture is looked at closely: it may be as sharp as the screen.
  renderer.setPixelRatio(Math.min(narrow ? 3 : 2, window.devicePixelRatio || 1));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.22; // a bright, sunny day: the filmic curve alone leaves the scene dim
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 200);
  scene.add(new THREE.HemisphereLight(0xfff1dc, 0xc9a67e, .95));
  const key = new THREE.DirectionalLight(0xffe4bd, 2.0); key.position.set(W / 2 + 7, 22, D / 2 + 9); key.target.position.set(W / 2, 1.5, D / 2);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 6; key.shadow.bias = -.0006; key.shadow.normalBias = .03;
  Object.assign(key.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, far: 80 });
  const fill = new THREE.DirectionalLight(0xdfe9ff, .7); fill.position.set(-4, 3, D + 5);
  const rim = new THREE.DirectionalLight(0xffe2c4, .8); rim.position.set(W / 2 + 2, 5, -8);
  scene.add(key, key.target, fill, rim);

  // ---- small makers. What they make is kept in a bin, so a part that is rebuilt can free its own things. ----
  type Bin = { dispose(): void }[];
  const made: Bin = [];
  let bin = made;
  const keep = <T extends { dispose(): void }>(thing: T) => { bin.push(thing); return thing; };
  const clay = (color: number, more: Record<string, unknown> = {}) => keep(new THREE.MeshStandardMaterial({ color, roughness: .86, ...more }));
  /** A box with rounded edges, standing on y = 0 and centred on x and z. */
  function block(w: number, h: number, d: number, round = .06) {
    const r = Math.min(round, w / 2 - .001, h / 2 - .001, d / 2 - .001), a = w / 2 - r, b = d / 2 - r, outline = new THREE.Shape();
    outline.moveTo(-a, -b); outline.lineTo(a, -b); outline.lineTo(a, b); outline.lineTo(-a, b); outline.lineTo(-a, -b);
    const shape = new THREE.ExtrudeGeometry(outline, { depth: h - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 3 });
    shape.rotateX(-Math.PI / 2); shape.translate(0, r, 0);
    return keep(shape);
  }
  const post = (top: number, bottom: number, h: number, sides = 16) => keep(new THREE.CylinderGeometry(top, bottom, h, sides).translate(0, h / 2, 0));
  const ball = (rx: number, ry = rx, rz = rx) => keep(new THREE.SphereGeometry(1, 16, 12).scale(rx, ry, rz));
  function shaped(geometry: unknown, material: unknown, x = 0, y = 0, z = 0) {
    const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true;
    return mesh;
  }
  function painted(w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, repeatX = 1, repeatY = 1) {
    const paper = document.createElement('canvas'); paper.width = w; paper.height = h;
    draw(paper.getContext('2d')!, w, h);
    const texture = keep(new THREE.CanvasTexture(paper)); texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(repeatX, repeatY);
    texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
    return texture;
  }
  const picture = (w: number, h: number, texture: unknown, more: Record<string, unknown> = {}) => new THREE.Mesh(keep(new THREE.PlaneGeometry(w, h)),
    keep(new THREE.MeshStandardMaterial({ map: texture, roughness: .8, ...more })));

  const WOOD = clay(0xb98a5c), WOOD_DARK = clay(0x5f3f2b), FRAME = clay(0x6b4630), PLASTER = clay(0xf8f0e0), LINEN = clay(0xf2e9d6), CLOTH = clay(R.cloth, { roughness: .95 }), PALE = clay(R.pale, { roughness: .95 }), BRASS = clay(0xd9a441, { metalness: .5, roughness: .4 });
  const room = new THREE.Group(); scene.add(room);

  // ---- the room: an oiled-paper floor, paper walls between wooden posts, rafters over the beam ----
  // Grain, fibres and petals fall in the same places every time the room is built.
  let seed = 11;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const flat = <M extends { castShadow: boolean }>(mesh: M) => { mesh.castShadow = false; return mesh; };
  /** A soft shadow painted where two surfaces meet: dark along its far edge, fading to nothing. */
  const fade = painted(4, 64, (ctx, w, h) => { const ink = ctx.createLinearGradient(0, 0, 0, h); ink.addColorStop(0, '#ffffffff'); ink.addColorStop(.35, '#ffffff66'); ink.addColorStop(1, '#ffffff00'); ctx.fillStyle = ink; ctx.fillRect(0, 0, w, h); });
  function shade(w: number, d: number, strength: number, lying = true) {
    const geometry = keep(new THREE.PlaneGeometry(w, d)); if (lying) geometry.rotateX(-Math.PI / 2);
    return new THREE.Mesh(geometry, keep(new THREE.MeshBasicMaterial({ map: fade, color: 0x3a2413, transparent: true, depthWrite: false, opacity: strength })));
  }
  const STONE = clay(0xbbb4a6, { roughness: .95 }), GLAZE = clay(0xf6f1e6, { roughness: .28 });
  // Sheets of oiled paper, their seams barely showing.
  const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2)), clay(0xffffff, { roughness: .5, map: painted(512, 512, (ctx, s) => {
    ctx.fillStyle = '#ecd09a'; ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 26; i++) { const x = rnd() * s, y = rnd() * s, cloud = ctx.createRadialGradient(x, y, 0, x, y, 90 + rnd() * 60); cloud.addColorStop(0, i % 2 ? '#fff4d21f' : '#c9a25a1c'); cloud.addColorStop(1, '#ffffff00'); ctx.fillStyle = cloud; ctx.fillRect(0, 0, s, s); }
    ctx.lineWidth = 1; for (let i = 0; i < 260; i++) { const x = rnd() * s, y = rnd() * s, turn = rnd() * Math.PI, long = 5 + rnd() * 12; ctx.strokeStyle = i % 2 ? '#ffffff1a' : '#8a6a3a12'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(turn) * long, y + Math.sin(turn) * long); ctx.stroke(); }
    ctx.fillStyle = '#c9a05a88'; ctx.fillRect(0, 0, s, 2); ctx.fillRect(0, 0, 2, s); ctx.fillStyle = '#fff6dc55'; ctx.fillRect(0, 2, s, 1.5); ctx.fillRect(2, 0, 1.5, s);
  }, W / 2, D / 2) }));
  floor.position.set(W / 2, 0, D / 2); floor.receiveShadow = true;
  // The room stands on a dark sill, with a soft shadow on the ground around it.
  const halo = new THREE.Mesh(keep(new THREE.PlaneGeometry((W + .56) / .6, (D + .56) / .6).rotateX(-Math.PI / 2)), keep(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: .32, map: painted(256, 256, (ctx, s) => {
    ctx.shadowColor = '#2a1a0e'; ctx.shadowBlur = 34; ctx.fillStyle = '#2a1a0e'; ctx.fillRect(s * .2, s * .2, s * .6, s * .6);
  }) })));
  halo.position.set(W / 2 - .28, -.37, D / 2 - .1);
  room.add(halo, floor, shaped(block(W + .56, .34, D + .56, .1), FRAME, W / 2 - .28, -.35, D / 2 - .28));
  // Walls of paper over plaster: fibres show in it.
  const hanji = clay(0xffffff, { roughness: .95, map: painted(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#f8f0e0'; ctx.fillRect(0, 0, w, h); ctx.lineWidth = 1;
    for (let i = 0; i < 620; i++) { const x = rnd() * w, y = rnd() * h, turn = rnd() * Math.PI, long = 6 + rnd() * 14; ctx.strokeStyle = i % 2 ? '#ffffff16' : '#3a24130b'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(turn) * long, y + Math.sin(turn) * long); ctx.stroke(); }
  }, 3, 1.2) });
  const back = new THREE.Mesh(keep(new THREE.PlaneGeometry(W, HEIGHT)), hanji); back.position.set(W / 2, HEIGHT / 2, 0); back.receiveShadow = true;
  const side = new THREE.Mesh(keep(new THREE.PlaneGeometry(D, HEIGHT)), hanji); side.position.set(0, HEIGHT / 2, D / 2); side.rotation.y = Math.PI / 2; side.receiveShadow = true;
  room.add(back, side, flat(shaped(block(W + .28, HEIGHT + .1, .28), PLASTER, W / 2 - .14, 0, -.145)), flat(shaped(block(.28, HEIGHT + .1, D), PLASTER, -.145, 0, D / 2)));
  // Shade where the walls meet the floor and under the beams, so the room has depth without harsh light.
  const byWall = shade(W, 1.4, .26); byWall.position.set(W / 2, .016, .9);
  const bySide = shade(D, 1.3, .26); bySide.rotation.y = Math.PI / 2; bySide.position.set(.75, .016, D / 2);
  const underBeam = shade(W, 1.2, .12, false); underBeam.position.set(W / 2, HEIGHT - .96, .012);
  const underPlate = shade(D, 1.2, .12, false); underPlate.rotation.y = Math.PI / 2; underPlate.position.set(.012, HEIGHT - .96, D / 2);
  room.add(byWall, bySide, underBeam, underPlate);

  // Along the back wall, left to right: the shelf, the frames over a low chest, and on a wide screen a window with the plant under it.
  const SHELF_X = narrow ? 1.35 : 1.9, SHELF_W = narrow ? 1.9 : 2.4, FRAME_X = narrow ? 3.25 : 4.05;
  const wallMid = FRAME_X + FRAME_GAP * (slots - 1) / 2, wallEnd = FRAME_X + FRAME_GAP * (slots - 1) + .62;
  const posts = narrow ? [.2, (SHELF_X + SHELF_W / 2 + FRAME_X - .48) / 2, W - .2] : [.2, (SHELF_X + SHELF_W / 2 + FRAME_X - .48) / 2, wallEnd + .05, W - .2];
  const sidePosts = [.13]; for (let z = 3.6; z < D - .6; z += 3.6) sidePosts.push(z); sidePosts.push(D - .1);
  // Posts on stone feet, a beam over them, and a rail at sitting height with boarded wall under it.
  for (const x of posts) room.add(shaped(block(.3, HEIGHT, .28, .04), FRAME, x, 0, .13), shaped(block(.48, .15, .44, .05), STONE, x, 0, .16));
  room.add(shaped(block(W, .36, .32, .05), FRAME, W / 2, HEIGHT - .36, .14), shaped(block(W, .26, .16, .04), FRAME, W / 2, 0, .08), shaped(block(W, .13, .15, .03), FRAME, W / 2, 1.05, .08));
  for (const z of sidePosts.slice(1, -1)) room.add(shaped(block(.28, HEIGHT, .3, .04), FRAME, .13, 0, z), shaped(block(.44, .15, .48, .05), STONE, .16, 0, z));
  room.add(shaped(block(.32, .36, D, .05), FRAME, .14, HEIGHT - .36, D / 2), shaped(block(.16, .26, D, .04), FRAME, .08, 0, D / 2), shaped(block(.15, .13, D, .03), FRAME, .08, 1.05, D / 2));
  // The near end of the side wall is closed by a post, with a plate along its top, so no cut wall shows from the side.
  room.add(shaped(block(.4, HEIGHT + .16, .4, .04), FRAME, -.14, 0, D - .1), shaped(block(.36, .1, D, .03), FRAME, -.14, HEIGHT + .08, D / 2));
  for (let i = 0; i < posts.length - 1; i++) {
    const from = posts[i] + .15, span = posts[i + 1] - .15 - from, count = Math.max(1, Math.round(span / 1.15));
    room.add(flat(shaped(block(span, .8, .05, .01), WOOD_DARK, from + span / 2, .25, .03)));
    for (let n = 0; n < count; n++) room.add(flat(shaped(block(span / count - .12, .56, .03, .01), WOOD, from + (n + .5) * span / count, .37, .06)));
  }
  for (let i = 0; i < sidePosts.length - 1; i++) {
    const from = sidePosts[i] + .15, span = sidePosts[i + 1] - .15 - from, count = Math.max(1, Math.round(span / 1.15));
    room.add(flat(shaped(block(.05, .8, span, .01), WOOD_DARK, .03, .25, from + span / 2)));
    for (let n = 0; n < count; n++) room.add(flat(shaped(block(.03, .56, span / count - .12, .01), WOOD, .06, .37, from + (n + .5) * span / count)));
  }
  // A round purlin on the beam and the ends of the rafters over it.
  const rafter = keep(new THREE.CylinderGeometry(.085, .085, 1, 12).rotateX(Math.PI / 2)), rafterEnd = keep(new THREE.CircleGeometry(.068, 14));
  room.add(shaped(keep(new THREE.CylinderGeometry(.15, .15, W + .3, 16).rotateZ(Math.PI / 2)), FRAME, W / 2 - .1, HEIGHT + .03, .15));
  for (let x = .42; x < W; x += .68) { const end = new THREE.Mesh(rafterEnd, WOOD); end.position.set(x, HEIGHT + .2, .801); room.add(shaped(rafter, WOOD_DARK, x, HEIGHT + .2, .3), end); }

  /** A paper window with a wooden lattice: upright bars crossed by three bands of rails. `branch` lets a flowering branch outside show through the paper. */
  const lattice = (leaves = 1, branch = false) => painted(512, 512, (ctx, s) => {
    const glow = ctx.createRadialGradient(s / 2, s * .45, 30, s / 2, s / 2, s * .8); glow.addColorStop(0, '#fffbf1'); glow.addColorStop(1, '#f4e4c6');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, s, s);
    if (branch) {
      ctx.lineCap = 'round'; ctx.strokeStyle = '#5a3d2e55';
      const twig = (x: number, y: number, turn: number, long: number, wide: number) => {
        const tx = x + Math.cos(turn) * long, ty = y + Math.sin(turn) * long;
        ctx.lineWidth = wide; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo((x + tx) / 2 + (rnd() - .5) * 30, (y + ty) / 2 + (rnd() - .5) * 30, tx, ty); ctx.stroke();
        for (let i = 0; i < 3; i++) { const bx = x + (tx - x) * (.4 + i * .3), by = y + (ty - y) * (.4 + i * .3); ctx.fillStyle = i % 2 ? '#e79ab14d' : '#f3bccb59'; for (let petal = 0; petal < 5; petal++) { ctx.beginPath(); ctx.arc(bx + Math.cos(petal * 1.257) * 8, by + Math.sin(petal * 1.257) * 8, 7, 0, 7); ctx.fill(); } }
        if (wide > 3) { twig(tx, ty, turn - .5 - rnd() * .3, long * .62, wide * .6); twig(tx, ty, turn + .45 + rnd() * .3, long * .58, wide * .6); }
      };
      twig(s * 1.02, s * .92, -2.5, s * .42, 11);
    }
    ctx.strokeStyle = '#5f3f2b'; ctx.lineWidth = 4;
    for (let i = 1; i < 9; i++) { ctx.beginPath(); ctx.moveTo(i * s / 9, 0); ctx.lineTo(i * s / 9, s); ctx.stroke(); }
    for (const at of [.1, .15, .2, .45, .5, .55, .8, .85, .9]) { ctx.beginPath(); ctx.moveTo(0, at * s); ctx.lineTo(s, at * s); ctx.stroke(); }
    ctx.lineWidth = 20; ctx.strokeRect(0, 0, s, s);
  }, leaves, 1);
  // Two-leaved windows along the side wall, each in its wooden frame.
  const sideWindow = lattice(2);
  for (let i = 0; i < sidePosts.length - 1; i++) {
    const z = (sidePosts[i] + sidePosts[i + 1]) / 2, wide = Math.min(2.4, sidePosts[i + 1] - sidePosts[i] - 1), pane = picture(wide, 2, sideWindow, { emissive: 0xffffff, emissiveMap: sideWindow, emissiveIntensity: .5 });
    pane.position.set(.05, 3, z); pane.rotation.y = Math.PI / 2;
    room.add(pane, flat(shaped(block(.16, .12, wide + .24, .02), FRAME, .07, 4, z)), flat(shaped(block(.2, .12, wide + .34, .02), FRAME, .09, 1.88, z)));
    for (const end of [-1, 1]) room.add(flat(shaped(block(.16, 2, .12, .02), FRAME, .07, 2, z + end * (wide / 2 + .06))));
  }
  // Light through the lattice, lying soft and slanted across the floor.
  const sunShape = keep(new THREE.PlaneGeometry(3.4, 3).rotateX(-Math.PI / 2)), corners = sunShape.attributes.position;
  for (let i = 0; i < corners.count; i++) corners.setZ(i, corners.getZ(i) + corners.getX(i) * .45);
  const sun = new THREE.Mesh(sunShape, keep(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .36, map: painted(256, 256, (ctx, s) => {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, s, s); ctx.filter = 'blur(5px)'; ctx.fillStyle = '#6b4a1c';
    for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) ctx.fillRect(x * 54 + 26, y * 54 + 26, 42, 42);
    ctx.filter = 'none';
    const dim = ctx.createLinearGradient(0, 0, s, 0); dim.addColorStop(0, '#00000000'); dim.addColorStop(1, '#000000b0'); ctx.fillStyle = dim; ctx.fillRect(0, 0, s, s);
  }) })));
  sun.position.set(2.6, .02, (sidePosts[0] + sidePosts[1]) / 2 + .9); room.add(sun);

  /** A paper lantern, round as an egg, with split bamboo ribs under the paper. */
  function lantern(size = .4) {
    const group = new THREE.Group(), wide = size * .56, tall = size * 1.3, shell = shaped(keep(new THREE.SphereGeometry(wide, 24, 16)), clay(0xfff0cf, { emissive: 0xffc36b, emissiveIntensity: .9, roughness: .95 }), 0, tall / 2, 0);
    shell.scale.y = tall / 2 / wide; group.add(shell);
    for (const at of [.3, .5, .7]) group.add(flat(shaped(keep(new THREE.TorusGeometry(wide * Math.sin(Math.acos((at - .5) * 2)) + .004, .006, 6, 28).rotateX(Math.PI / 2)), clay(0xd9b98a), 0, tall * at, 0)));
    group.add(shaped(post(wide * .5, wide * .62, .07, 18), WOOD_DARK, 0, tall - .05, 0), shaped(post(wide * .62, wide * .5, .07, 18), WOOD_DARK, 0, -.02, 0));
    return group;
  }
  /** A glazed jar with a flowering branch. */
  function vase(size = 1) {
    const group = new THREE.Group(), petals = [clay(0xf3a3b8), clay(0xfbdde4)], twig = clay(0x6f4a35);
    const pot = shaped(keep(new THREE.SphereGeometry(.22 * size, 24, 16)), GLAZE, 0, .2 * size, 0); pot.scale.y = .95;
    group.add(pot, shaped(post(.09 * size, .11 * size, .08 * size, 16), GLAZE, 0, .37 * size, 0));
    for (const [lean, turn, tall] of [[.35, 0, .7], [-.4, 1.2, .6], [.15, 2.6, .85]]) {
      const stem = shaped(post(.01, .016, tall * size, 6), twig, 0, .42 * size, 0); stem.rotation.set(0, turn, lean); group.add(stem);
      for (let i = 0; i < 7; i++) { const up = (.25 + i * .12) * tall * size, off = (i % 2 ? .035 : -.035) * size; group.add(shaped(keep(new THREE.SphereGeometry((.03 + (i % 3) * .008) * size, 8, 6)), petals[i % 2], -Math.sin(lean) * up * Math.cos(turn) + off, .42 * size + Math.cos(lean) * up, Math.sin(lean) * up * Math.sin(turn) + (i % 3 - 1) * .03 * size)); }
    }
    return group;
  }
  // the low chest under the frames, on feet, with brass on its corners: a lantern, a jar with a branch, rolled scrolls and a brush pot
  const chestWidth = Math.min(3.6, wallEnd - FRAME_X + .1);
  room.add(shaped(block(chestWidth, .72, .7, .04), WOOD, wallMid, .08, .58), shaped(block(chestWidth + .12, .08, .8, .03), WOOD_DARK, wallMid, .8, .58));
  for (const x of [-1, 1]) room.add(shaped(block(.14, .1, .6, .02), WOOD_DARK, wallMid + x * (chestWidth / 2 - .12), 0, .58), flat(shaped(block(.15, .15, .02, .005), BRASS, wallMid + x * (chestWidth / 2 - .08), .64, .935)), flat(shaped(block(.15, .15, .02, .005), BRASS, wallMid + x * (chestWidth / 2 - .08), .09, .935)));
  for (let door = 0; door < 3; door++) { const x = wallMid + (door - 1) * chestWidth / 3; room.add(flat(shaped(block(chestWidth / 3 - .16, .46, .03, .01), WOOD_DARK, x, .2, .935)), flat(shaped(keep(new THREE.CylinderGeometry(.065, .065, .02, 20).rotateX(Math.PI / 2)), BRASS, x, .5, .965)), shaped(keep(new THREE.TorusGeometry(.05, .013, 8, 16)), BRASS, x, .44, .98)); }
  const lamp = lantern(); lamp.position.set(wallMid - chestWidth / 2 + .45, .92, .58); room.add(lamp);
  const jar = vase(1.1); jar.position.set(wallMid + .1, .88, .5); room.add(jar);
  for (const [x, y] of [[.1, 0], [.34, 0], [.22, .17]]) room.add(shaped(post(.09, .09, .46, 12).rotateX(Math.PI / 2), clay(0xf1e3cf), wallMid + chestWidth / 2 - 1.2 + x, .97 + y, .35));
  room.add(shaped(post(.1, .09, .2, 12), clay(0x8a6a4a), wallMid + chestWidth / 2 - .32, .88, .62));
  for (const lean of [-.2, 0, .2]) { const brush = shaped(post(.014, .014, .3, 6), clay(0xe9c58a), wallMid + chestWidth / 2 - .32 + lean * .2, 1.02, .62); brush.rotation.z = -lean; room.add(brush); }
  if (!narrow) {
    // A window on the far wall with a blossoming branch outside it.
    const WINDOW_X = (wallEnd + .2 + W - .35) / 2, blossom = lattice(2, true), pane = picture(2.2, 1.8, blossom, { emissive: 0xffffff, emissiveMap: blossom, emissiveIntensity: .5 });
    pane.position.set(WINDOW_X, 3.1, .05);
    room.add(pane, flat(shaped(block(2.44, .12, .16, .02), FRAME, WINDOW_X, 4, .07)), flat(shaped(block(2.54, .12, .22, .02), FRAME, WINDOW_X, 2.08, .1)));
    for (const end of [-1, 1]) room.add(flat(shaped(block(.12, 1.8, .16, .02), FRAME, WINDOW_X + end * 1.16, 2.2, .07)));
  }

  // ---- the shelf: three boards of books ----
  const BOARDS = [.1, 1.02, 1.94], SHELF_Z = .36, SHELF_TOP = 2.9;
  room.add(shaped(block(SHELF_W, SHELF_TOP, .06, .02), clay(0xe4cfa6, { roughness: .95 }), SHELF_X, 0, .1));
  for (const x of [-1, 1]) room.add(shaped(block(.1, SHELF_TOP, .52, .03), WOOD, SHELF_X + x * (SHELF_W / 2 - .05), 0, SHELF_Z));
  for (const y of [...BOARDS, SHELF_TOP - .08]) room.add(shaped(block(SHELF_W, .08, .52, .03), WOOD, SHELF_X, y - .08, SHELF_Z));
  const perBoard = Math.floor((SHELF_W - .3) / .17);
  // On top of the shelf: a small jar and a lidded box, so a shelf that has no books yet is not bare.
  room.add(shaped(keep(new THREE.SphereGeometry(.2, 20, 14)), GLAZE, SHELF_X - SHELF_W / 2 + .5, SHELF_TOP + .18, SHELF_Z), shaped(post(.08, .1, .07, 14), GLAZE, SHELF_X - SHELF_W / 2 + .5, SHELF_TOP + .34, SHELF_Z),
    shaped(block(.5, .22, .34, .03), CLOTH, SHELF_X + SHELF_W / 2 - .55, SHELF_TOP, SHELF_Z), shaped(block(.54, .06, .38, .02), WOOD_DARK, SHELF_X + SHELF_W / 2 - .55, SHELF_TOP + .22, SHELF_Z));

  // ---- where the owner stands: on a round rug, a tea table beside them ----
  const ME = { x: narrow ? W / 2 + .4 : wallMid + .4, z: narrow ? 6 : 5.2 };
  // Each thing on the floor is a group of its own, so the owner can move it and turn it. The floor is squared off in half steps:
  // a thing covers whole squares and is set down square to them, so pieces meet edge to edge and sit flush against a wall.
  const CELL = .5, FLOOR = { left: .5, right: W, back: 1.5, front: D }, snap = (value: number) => Math.round(value / CELL) * CELL;
  type Thing = { group: { position: { x: number; z: number }; rotation: { y: number }; add(...parts: unknown[]): void }; home: { x: number; z: number; r: number }; r: number; /** The floor it covers before it is turned: across and deep. */ size: [number, number];
    /** Lies flat, so other things may stand on it. */ under?: boolean; /** What the owner walks round: circles, as places beside the thing. */ solid: { x: number; z: number; r: number }[] };
  const thing = (home: { x: number; z: number; r?: number }, size: [number, number], solid: Thing['solid'], ...parts: unknown[]): Thing => {
    const group = new THREE.Group(); group.add(...parts); room.add(group);
    return { group, home: { x: home.x, z: home.z, r: home.r ?? 0 }, r: 0, size, solid };
  };
  const WHITE = clay(0xfdfaf3, { roughness: .95 }), GLOW = clay(0xfff0cf, { emissive: 0xffc36b, emissiveIntensity: .9, roughness: .9 });
  const legs = (w: number, d: number, h: number, material: unknown, y = 0, z = 0) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, at]) => shaped(block(.1, h, .1, .02), material, x * (w / 2 - .09), y, z + at * (d / 2 - .09)));
  // The rug, and on it the tea table with the friends' seats: in the middle of the open floor.
  const SET = { x: snap(narrow ? W / 2 + .5 : W / 2 + 1.5), z: snap(narrow ? 6.5 : 6) }, GUEST_SEATS = [[1.43, -.46], [.88, 1.21], [-.88, 1.21], [-1.43, -.46]];
  const things: Record<RoomThing, Thing> = {
    rug: { ...thing(SET, [5, 5], [], flat(shaped(post(2.5, 2.5, .04, 64), clay(R.rug[0]), 0, .001, 0)), flat(shaped(post(2.3, 2.3, .045, 64), clay(R.rug[1]), 0, .002, 0)),
      // A ring where the cushions lie, a paler round under the table, and five petals between the cushions.
      flat(shaped(keep(new THREE.RingGeometry(1.02, 1.98, 64).rotateX(-Math.PI / 2)), clay(R.rug[0], { roughness: 1 }), 0, .05, 0)), flat(shaped(keep(new THREE.TorusGeometry(2.14, .014, 6, 80).rotateX(Math.PI / 2)), clay(R.rug[0]), 0, .05, 0)),
      ...[0, 1, 2, 3, 4].map(i => flat(shaped(ball(.11, .012, .11), clay(R.rug[1]), Math.cos((i * 72 - 54) * Math.PI / 180) * 1.5, .052, Math.sin((i * 72 - 54) * Math.PI / 180) * 1.5)))), under: true },
    // The tea table with four round cushions about it: where friends who come by sit down.
    table: thing(SET, [4, 4], [{ x: 0, z: 0, r: .95 }], shaped(post(.74, .74, .07, 36), WOOD, 0, .34, 0), shaped(post(.68, .62, .05, 36), WOOD_DARK, 0, .29, 0), shaped(post(.18, .4, .3, 18), WOOD_DARK),
      shaped(post(.09, .07, .1, 14), clay(0xf7f1e4, { roughness: .4 }), -.14, .41, .1), shaped(post(.11, .11, .015, 16), clay(0xf7f1e4, { roughness: .4 }), -.14, .41, .1), shaped(block(.3, .05, .22, .02), clay(0xc4573d), .15, .41, -.08),
      ...GUEST_SEATS.flatMap(([x, z]) => [shaped(post(.42, .44, .13, 28), PALE, x, 0, z), flat(shaped(post(.33, .33, .02, 28), CLOTH, x, .125, z)), flat(shaped(ball(.045, .025, .045), PALE, x, .14, z))])),
    // The owner's own cushion: the fifth round the table, in the deeper colour with a brass button. It lies flat, so it may be put anywhere.
    cushion: { ...thing({ x: SET.x, z: SET.z - 1.5 }, [1, 1], [], shaped(post(.42, .44, .17, 28), CLOTH), flat(shaped(post(.33, .33, .02, 28), PALE, 0, .165, 0)), flat(shaped(keep(new THREE.TorusGeometry(.33, .018, 6, 28).rotateX(Math.PI / 2)), CLOTH, 0, .185, 0)),
      flat(shaped(ball(.05, .025, .05), BRASS, 0, .19, 0))), under: true },
    // A low wooden bed: a padded headboard, a white mattress and pillow, and a quilt in a Korean traditional colour turned down at the top.
    bed: thing({ x: 1.5, z: D - 2, }, [2, 3], [-1, 0, 1].map(part => ({ x: 0, z: part * .95, r: 1.15 })),
      shaped(block(1.92, .2, 2.9, .05), WOOD, 0, .14, 0), ...legs(1.92, 2.9, .16, WOOD_DARK),
      shaped(block(1.94, 1.15, .14, .06), WOOD_DARK, 0, 0, -1.4), shaped(block(1.62, .62, .07, .03), CLOTH, 0, .46, -1.31), shaped(block(1.94, .52, .1, .04), WOOD_DARK, 0, 0, 1.42),
      shaped(block(1.76, .2, 2.62, .09), WHITE, 0, .33, .02),
      shaped(block(1.06, .15, .5, .07), WHITE, 0, .5, -.98), shaped(block(.52, .17, .4, .08), clay(R.bed.band), .34, .58, -.72),
      shaped(block(1.86, .15, 1.72, .07), clay(R.bed.quilt), 0, .45, .44), shaped(block(1.86, .17, .34, .08), clay(R.bed.fold), 0, .45, -.52), shaped(block(1.88, .16, .26, .06), clay(R.bed.band), 0, .455, 1.02),
      ...[0, 1, 2, 3, 4].map(i => flat(shaped(ball(.07, .02, .07), clay(R.bed.dot), -.55 + (i % 3) * .55, .605, -.02 + Math.floor(i / 3) * .5 + (i % 2) * .22)))),
    // A bedside chest with a lamp and a book.
    lamp: thing({ x: 3, z: D - 3 }, [1, 1], [{ x: 0, z: 0, r: .7 }], shaped(block(.86, .62, .86, .05), WOOD, 0, .08, 0), ...legs(.86, .86, .1, WOOD_DARK), shaped(block(.9, .06, .9, .02), WOOD_DARK, 0, .7, 0),
      flat(shaped(block(.66, .2, .03, .01), WOOD_DARK, 0, .42, .435)), flat(shaped(block(.66, .2, .03, .01), WOOD_DARK, 0, .16, .435)), shaped(ball(.035), BRASS, 0, .52, .46), shaped(ball(.035), BRASS, 0, .26, .46),
      shaped(post(.12, .15, .05, 16), WOOD_DARK, -.15, .76, -.1), shaped(post(.02, .02, .3, 8), BRASS, -.15, .8, -.1), shaped(post(.15, .25, .3, 20), GLOW, -.15, 1.06, -.1),
      shaped(block(.34, .05, .25, .015), clay(R.cloth), .2, .76, .16)),
    // A writing desk against the wall with a chair: a shelf of books, a pencil cup and an open notebook.
    desk: thing({ x: 1.5, z: narrow ? 3.5 : 4, r: 1 }, [2, 2], [{ x: -.45, z: -.4, r: .85 }, { x: .45, z: -.4, r: .85 }, { x: 0, z: .45, r: .6 }],
      shaped(block(1.9, .08, .86, .03), WOOD, 0, .74, -.5), ...legs(1.9, .86, .74, WOOD_DARK, 0, -.5), shaped(block(1.7, .16, .04, .01), WOOD_DARK, 0, .58, -.1),
      shaped(block(1.9, .34, .06, .02), WOOD_DARK, 0, .82, -.9), shaped(block(.8, .05, .22, .02), WOOD, -.45, 1.05, -.8),
      ...[0xc4573d, 0x2f6a50, 0xe2a21c, 0x5b7fa6].map((color, i) => shaped(block(.09, .26 + (i % 2) * .04, .18, .015), clay(color), -.72 + i * .11, 1.1, -.8)),
      shaped(post(.07, .06, .15, 12), clay(0xf7f1e4, { roughness: .4 }), .7, .82, -.7), ...[-.2, .2].map(lean => { const pen = shaped(post(.011, .011, .2, 6), clay(lean > 0 ? 0xe2a21c : 0x5b7fa6), .7 + lean * .15, .9, -.7); pen.rotation.z = -lean; return pen; }),
      flat(shaped(block(.3, .02, .4, .008), WHITE, -.16, .82, -.42)), flat(shaped(block(.3, .02, .4, .008), WHITE, .16, .82, -.42)), flat(shaped(block(.64, .012, .42, .005), CLOTH, 0, .815, -.42)),
      shaped(block(.62, .07, .6, .03), WOOD, 0, .42, .42), ...legs(.62, .6, .42, WOOD_DARK, 0, .42), shaped(block(.62, .6, .06, .03), WOOD, 0, .5, .72), flat(shaped(block(.5, .06, .48, .03), CLOTH, 0, .49, .4))),
    plant: thing(narrow ? { x: W - 1, z: 2.5 } : { x: snap((wallEnd + .2 + W - .35) / 2), z: 2 }, [1, 1], [{ x: 0, z: 0, r: .7 }], shaped(post(.4, .34, .5, 20), WOOD_DARK), shaped(post(.44, .44, .04, 20), WOOD, 0, .5, 0)),
  };
  // The squares of the floor, drawn only while arranging, and the outline of the chosen thing's own squares.
  // While arranging, a plain floor is laid over the papered one, so its seams do not cross the squares: a fine line every half step, a firmer one every step.
  const lines = new THREE.Mesh(keep(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2)), clay(0xffffff, { roughness: .6, map: painted(128, 128, (ctx, s) => {
    ctx.fillStyle = '#eccf93'; ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = '#ffffff59'; ctx.fillRect(s / 2 - .5, 0, 1, s); ctx.fillRect(0, s / 2 - .5, s, 1);
    ctx.fillStyle = '#a9824a8c'; ctx.fillRect(0, 0, 1.5, s); ctx.fillRect(0, 0, s, 1.5);
  }, W, D) }));
  lines.receiveShadow = true;
  lines.position.set(W / 2, .012, D / 2); lines.visible = false; room.add(lines);
  const chosen = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), keep(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false, map: painted(128, 128, (ctx, s) => {
    ctx.fillStyle = '#e2a21c44'; ctx.fillRect(0, 0, s, s); ctx.strokeStyle = '#e2a21c'; ctx.lineWidth = 10; ctx.strokeRect(0, 0, s, s);
  }) })));
  chosen.position.y = .03; chosen.visible = false; chosen.renderOrder = 5; room.add(chosen);
  let ringed: RoomThing | null = null, held: { id: RoomThing; dx: number; dz: number } | null = null;
  /** The floor a thing covers as it is turned: across and deep. */
  const spread = (id: RoomThing, r = things[id].r) => r % 2 ? [things[id].size[1], things[id].size[0]] : things[id].size;
  /** Whether a thing would stand clear of the others there. What lies flat is never in the way. */
  function clear(id: RoomThing, x: number, z: number, r: number) {
    if (things[id].under) return true;
    const [w, d] = spread(id, r);
    return ROOM_THINGS.every(other => { if (other === id || things[other].under) return true; const [ow, od] = spread(other), at = things[other].group.position;
      return Math.abs(at.x - x) >= (w + ow) / 2 - .01 || Math.abs(at.z - z) >= (d + od) / 2 - .01; });
  }
  /** Stands a thing on the squares nearest a place, inside the walls and clear of what lines the back wall. False when something else is already there, unless it is `forced`. */
  function stand(id: RoomThing, x: number, z: number, r = things[id].r, forced = false) {
    const item = things[id], turn = ((Math.round(r) % 4) + 4) % 4, [w, d] = spread(id, turn);
    // The middle of a thing an odd number of squares wide falls in the middle of a square.
    const fit = (value: number, size: number, low: number, high: number) => { const odd = Math.round(size / CELL) % 2 ? CELL / 2 : 0; return Math.min(high - size / 2, Math.max(low + size / 2, snap(value - odd) + odd)); };
    const nx = fit(x, w, FLOOR.left, FLOOR.right), nz = fit(z, d, FLOOR.back, FLOOR.front);
    if (!forced && !clear(id, nx, nz, turn)) return false;
    item.group.position.x = nx; item.group.position.z = nz; item.r = turn; item.group.rotation.y = turn * Math.PI / 2;
    if (ringed === id) { chosen.position.x = nx; chosen.position.z = nz; chosen.scale.set(w, 1, d); }
    return true;
  }
  // The rug comes in four sizes; whatever lies on it stays where it is.
  let rugStep = RUG_USUAL;
  function sizeRug(step: number) {
    rugStep = Math.min(RUG_SIZES.length - 1, Math.max(0, Math.round(step)));
    const wide = RUG_SIZES[rugStep], rug = things.rug, by = wide / RUG_SIZES[RUG_USUAL];
    rug.size = [wide, wide]; (rug.group as unknown as { scale: { set(x: number, y: number, z: number): void } }).scale.set(by, 1, by);
    stand('rug', rug.group.position.x, rug.group.position.z, rug.r, true);
    return rugStep;
  }
  for (const id of ROOM_THINGS) stand(id, things[id].home.x, things[id].home.z, things[id].home.r, true);

  // ---- outside: a porch round the open sides, a garden behind the walls, and sand running down to the sea ----
  // What stands before the open sides is kept low, so nothing outside hides the room.
  const GROUND = -.36, PORCH = 1.7, outside = new THREE.Group(); outside.position.y = GROUND; scene.add(outside);
  const lawn = new THREE.Mesh(keep(new THREE.PlaneGeometry(240, 240).rotateX(-Math.PI / 2)), clay(0xffffff, { roughness: 1, map: painted(64, 64, (ctx, w) => {
    ctx.fillStyle = '#bfdc9f'; ctx.fillRect(0, 0, w, w); ctx.fillStyle = '#b3d493'; ctx.fillRect(0, 0, w / 2, w / 2); ctx.fillRect(w / 2, w / 2, w / 2, w / 2);
  }, 60, 60) }));
  lawn.receiveShadow = true; lawn.position.set(W / 2, -.01, D / 2); outside.add(lawn);
  // The porch: boards along the front and round the open end, a step down from the room.
  const boards = (w: number, d: number, along: boolean) => clay(0xffffff, { roughness: .8, map: painted(128, 128, (ctx, size) => {
    ctx.fillStyle = '#c99a68'; ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 4; i++) { ctx.fillStyle = i % 2 ? '#00000010' : '#ffffff14'; if (along) ctx.fillRect(0, i * size / 4, size, size / 4); else ctx.fillRect(i * size / 4, 0, size / 4, size); ctx.fillStyle = '#7a52308c'; if (along) ctx.fillRect(0, i * size / 4, size, 2); else ctx.fillRect(i * size / 4, 0, 2, size); }
  }, along ? w / 2.4 : w / 1.2, along ? d / 1.2 : d / 2.4) });
  const front = shaped(block(W + .56 + PORCH, .2, PORCH, .04), boards(W + PORCH, PORCH, true), W / 2 - .28 + PORCH / 2, 0, D + PORCH / 2), end = shaped(block(PORCH, .2, D + .56, .04), boards(PORCH, D, false), W + PORCH / 2, 0, D / 2 - .28);
  outside.add(front, end, shaped(block(W + .56 + PORCH, .2, .14, .03), WOOD_DARK, W / 2 - .28 + PORCH / 2, -.02, D + PORCH + .02), shaped(block(.14, .2, D + .56 + PORCH, .03), WOOD_DARK, W + PORCH + .02, -.02, D / 2 - .28 + PORCH / 2));
  // Sand and sea lie off the near corner of the porch, the shore running away to the right: each a wide sheet with a wandering edge.
  const sea = new THREE.Group(), toSea = { x: -.6, z: .8 };
  sea.position.set(1.2, 0, D + PORCH); sea.rotation.y = Math.atan2(-toSea.x, -toSea.z); outside.add(sea);
  const wander = (u: number) => Math.sin(u * .55) * .3 + Math.sin(u * .21 + 1) * .45;
  function strand(from: number, to: number | null, color: number, y: number, more: Record<string, unknown> = {}) {
    const edge = new THREE.Shape();
    for (let u = -70; u <= 70; u += .5) { if (u === -70) edge.moveTo(u, from + wander(u)); else edge.lineTo(u, from + wander(u)); }
    if (to === null) { edge.lineTo(70, 90); edge.lineTo(-70, 90); } else for (let u = 70; u >= -70; u -= .5) edge.lineTo(u, to + wander(u));
    const mesh = new THREE.Mesh(keep(new THREE.ShapeGeometry(edge).rotateX(-Math.PI / 2)), clay(color, { roughness: .9, ...more })); mesh.position.y = y; mesh.receiveShadow = true;
    sea.add(mesh);
    return mesh;
  }
  strand(.3, null, 0xf3dfb4, .004); strand(1.7, null, 0xe6cf9c, .008);
  const shallows = strand(2.2, null, 0x9fe3d6, .014, { roughness: .35 }), foam = strand(2.05, 2.35, 0xffffff, .02, { roughness: 1, transparent: true, opacity: .92 }), foam2 = strand(3.4, 3.56, 0xffffff, .024, { roughness: 1, transparent: true, opacity: .55 });
  const deep = strand(4.2, null, 0x58c4dc, .018, { roughness: .3 });
  /** A place on the sand: so far along the shore, so far down towards the water. */
  const ashore = (u: number, v: number, ...parts: { position: { x: number; z: number } }[]) => { const group = new THREE.Group(); group.position.set(-u, 0, -v); group.add(...parts); sea.add(group); return group; };
  const HOT = clay(0xff6b5e), SUN = clay(0xffc94d), MINT = clay(0x62c7b5), INK = clay(0x35405a), SNOW = clay(0xfffdf6);
  // A striped parasol over a mat, with a ball beside it.
  const shadeTop = shaped(keep(new THREE.ConeGeometry(1.25, .5, 12).translate(0, .25, 0)), clay(0xffffff, { roughness: .9, flatShading: true, map: painted(192, 8, (ctx, w, h) => { for (let i = 0; i < 12; i++) { ctx.fillStyle = i % 2 ? '#fffdf6' : '#ff6b5e'; ctx.fillRect(i * w / 12, 0, w / 12 + 1, h); } }) }), 0, 1.55, 0);
  ashore(1.5, 1.05, shaped(post(.035, .035, 1.75, 8), SNOW), shadeTop, shaped(ball(.06), SUN, 0, 2.05, 0),
    flat(shaped(block(1.9, .04, 1.1, .02), MINT, .35, .02, .75)), flat(shaped(block(1.9, .045, .16, .02), SNOW, .35, .02, .75)), shaped(block(.5, .12, .36, .05), SUN, -.2, .05, .72), shaped(ball(.26), SNOW, 1.75, .26, .2), flat(shaped(ball(.262, .262, .09), HOT, 1.75, .26, .2)));
  // Surfboards stood in the sand, one lying by the water.
  const board = (color: unknown, stripe: unknown) => { const group = new THREE.Group(); group.add(shaped(keep(new THREE.SphereGeometry(1, 20, 10).scale(.26, 1, .05)), color), flat(shaped(block(.05, 1.6, .012, .005), stripe, 0, -.8, .05))); return group; };
  [[-1.5, .75, HOT, SNOW, .16], [-.95, .9, SUN, INK, -.1], [-.4, .7, MINT, SNOW, .06]].forEach(([u, v, color, stripe, lean]) => { const one = board(color, stripe); one.position.y = .85; one.rotation.set(-.12, .5, lean as number); ashore(u as number, v as number, one); });
  const lying = board(INK, SUN); lying.rotation.set(Math.PI / 2, 0, .9); lying.position.y = .06; ashore(4.2, 1.45, lying);
  // Shells, a starfish and a sand castle with a flag.
  for (let i = 0; i < 9; i++) ashore(-9 + i * 1.7 + rnd() * 1.2, .6 + rnd() * 1.3, flat(shaped(ball(.09, .05, .07), i % 3 ? SNOW : clay(0xf7b8a6), 0, .03, 0)));
  ashore(3.2, 1.6, ...[0, 1, 2, 3, 4].map(i => { const arm = flat(shaped(ball(.17, .035, .055), HOT, Math.cos(i * 1.257) * .12, .03, Math.sin(i * 1.257) * .12)); arm.rotation.y = -i * 1.257; return arm; }));
  const SAND = clay(0xe2c588, { roughness: 1 });
  ashore(-3, 1.1, shaped(post(.42, .5, .3, 14), SAND), shaped(post(.24, .3, .32, 12), SAND, 0, .3, 0), ...[[-.34, -.2], [.34, -.2], [0, .38]].map(([x, z]) => shaped(post(.1, .13, .42, 10), SAND, x, 0, z)), shaped(post(.012, .012, .34, 6), INK, 0, .62, 0), shaped(block(.2, .12, .015, .004), HOT, .1, .82, 0));
  // Stepping stones from the porch down to the sand, and a pair of slippers left on the step.
  [[3.4, .55], [3.05, 1.3], [3.3, 2.05]].forEach(([x, z]) => outside.add(flat(shaped(post(.4, .44, .07, 9), STONE, x, 0, D + PORCH + z - .35))));
  outside.add(...[-.13, .13].map(x => shaped(block(.16, .06, .36, .03), HOT, 3.4 + x, .2, D + PORCH - .35)));
  // Low planters on the porch, and a paper lantern on its boards.
  const BLOOMS = [0xff8fa3, 0xffc94d, 0xffffff, 0xff6b5e];
  function planter(x: number, z: number, long: number, along: boolean) {
    const group = new THREE.Group(); group.position.set(x, .2, z); if (!along) group.rotation.y = Math.PI / 2;
    group.add(shaped(block(long, .3, .42, .05), SNOW), flat(shaped(block(long - .1, .04, .32, .01), clay(0x6b4a2f), 0, .27, 0)));
    for (let at = -long / 2 + .22; at < long / 2 - .1; at += .3) group.add(shaped(ball(.17, .15, .17), clay(0x6fae6a), at, .38 + rnd() * .04, 0), flat(shaped(ball(.06, .05, .06), clay(BLOOMS[Math.floor(rnd() * BLOOMS.length)]), at + .05, .52, .06)));
    outside.add(group);
  }
  planter(narrow ? 5.4 : 6.2, D + PORCH - .34, 2.4, true); planter(W - 2.2, D + PORCH - .34, 2.4, true); planter(W + PORCH - .34, 2.6, 2.4, false); planter(W + PORCH - .34, D - 2.4, 2.4, false);
  outside.add(shaped(post(.16, .13, .34, 14), clay(0xfff0cf, { emissive: 0xffc36b, emissiveIntensity: .8 }), W + .7, .22, D + .8), shaped(post(.17, .17, .04, 14), WOOD_DARK, W + .7, .2, D + .8), shaped(post(.12, .17, .04, 14), WOOD_DARK, W + .7, .56, D + .8));
  // A red letter box on the porch, its flag up: where a teacher's letters arrive.
  // On a phone the porch is mostly off the screen, so the letter box stands right at the edge of the floor, towards the front, where it shows.
  const MAIL = narrow ? { x: W + .55, z: D - 4.5 } : { x: W + PORCH - .6, z: 5 }, MAIL_SIZE = 1.4, POST_RED = clay(0xd8483a, { roughness: .5 });
  const mailbox = new THREE.Group(); mailbox.add(shaped(post(.06, .07, .95, 10), WOOD_DARK, 0, .2, 0), shaped(block(.4, .3, .62, .12), POST_RED, 0, 1.12, 0), shaped(block(.42, .05, .64, .02), POST_RED, 0, 1.1, 0),
    flat(shaped(block(.02, .05, .3, .008), clay(0x7a1f17), -.2, 1.3, 0)), shaped(block(.02, .26, .03, .008), SUN, -.21, 1.3, .2), shaped(block(.02, .12, .16, .008), SUN, -.21, 1.46, .13),
    flat(shaped(block(.03, .16, .24, .01), SNOW, -.21, 1.16, -.12)));
  mailbox.position.set(MAIL.x, .2 * (1 - MAIL_SIZE), MAIL.z); mailbox.scale.setScalar(MAIL_SIZE); outside.add(mailbox);
  // Behind the walls, round trees and clipped bushes: their crowns show over the roof.
  const LEAVES = [clay(0x7fbf7a, { roughness: 1 }), clay(0x5fa873, { roughness: 1 }), clay(0xf7a8b8, { roughness: 1 }), clay(0x9ccf7e, { roughness: 1 })];
  function tree(x: number, z: number, tall: number, kind: number) {
    const crown = tall * .3;
    outside.add(shaped(post(.16, .24, tall * .62, 10), WOOD_DARK, x, 0, z), shaped(ball(crown, crown * .92, crown), LEAVES[kind], x, tall * .72, z), shaped(ball(crown * .66), LEAVES[kind], x - crown * .6, tall * .58, z + crown * .3), shaped(ball(crown * .6), LEAVES[kind], x + crown * .62, tall * .62, z - crown * .1));
  }
  [[-2.4, -2.6, 7.8, 1], [2.2, -2.4, 6.8, 0], [6.2, -3, 7.5, 2], [10, -2.4, 6.6, 3], [13.6, -3, 7.6, 1], [W + 3.4, -1.6, 6, 0], [-2.6, 2.4, 6.4, 2], [-3, 6, 7, 0], [-2.6, D - 2.6, 5.6, 3]].forEach(([x, z, tall, kind]) => { if (x < W + 4) tree(x, z, tall, kind); });
  for (let i = 0; i < 7; i++) outside.add(shaped(ball(.5, .42, .5), LEAVES[i % 2 ? 3 : 0], W + PORCH + 1.2 + (i % 2) * .9, .3, -1 + i * 1.5), flat(shaped(ball(.07), clay(BLOOMS[i % 4]), W + PORCH + 1.2 + (i % 2) * .9 + .2, .7, -1 + i * 1.5 + .2)));
  // A string of lamps under the beams, sagging between the posts.
  const BULBS = [clay(0xfff3c4, { emissive: 0xffc94d, emissiveIntensity: 1.1 }), clay(0xffd0d6, { emissive: 0xff8fa3, emissiveIntensity: .9 }), clay(0xc9f3ea, { emissive: 0x62c7b5, emissiveIntensity: .9 })];
  const festoon = (count: number, place: (part: number, drop: number) => [number, number, number]) => { for (let i = 0; i <= count; i++) { const part = i / count, drop = Math.abs(Math.sin(part * Math.PI * Math.max(2, Math.round(count / 7)))) * .22; room.add(flat(shaped(ball(.07, .09, .07), BULBS[i % 3], ...place(part, drop))), flat(shaped(ball(.02, .02, .02), WOOD_DARK, ...place(part + .5 / count, drop * .9 - .1)))); } };
  festoon(Math.round(W * 1.6), (part, drop) => [.5 + part * (W - .9), HEIGHT - .62 - drop, .42]);
  festoon(Math.round(D * 1.6), (part, drop) => [.44, HEIGHT - .62 - drop, .5 + part * (D - .9)]);
  // What is outside throws no shadows: there is a great deal of it, and the room is what the light is for.
  outside.traverse((piece: { isMesh?: boolean; castShadow?: boolean }) => { if (piece.isMesh) piece.castShadow = false; });
  // ---- soft light: every lamp in the room glows, and warms what is near it ----
  const halo2 = painted(128, 128, (ctx, w) => { const fire = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); fire.addColorStop(0, '#ffffffff'); fire.addColorStop(.25, '#ffffff88'); fire.addColorStop(.6, '#ffffff22'); fire.addColorStop(1, '#ffffff00'); ctx.fillStyle = fire; ctx.fillRect(0, 0, w, w); });
  const breathing: { material: { opacity: number }; base: number; at: number }[] = [];
  /** A soft ball of light that always faces the eye. */
  function glow(wide: number, color: number, strength: number) {
    const material = keep(new THREE.SpriteMaterial({ map: halo2, color, transparent: true, opacity: strength, depthWrite: false, blending: THREE.AdditiveBlending })), sprite = new THREE.Sprite(material);
    sprite.scale.set(wide, wide, 1); breathing.push({ material, base: strength, at: breathing.length * 1.7 });
    return sprite;
  }
  /** Lamplight lying on the floor or a wall. */
  function pool(wide: number, strength: number, lying = true) {
    const mesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(wide, wide)), keep(new THREE.MeshBasicMaterial({ map: halo2, color: 0xffc777, transparent: true, opacity: strength, depthWrite: false, blending: THREE.AdditiveBlending })));
    if (lying) mesh.rotation.x = -Math.PI / 2;
    return mesh;
  }
  function lamplight(strength: number, reach: number) { const light = new THREE.PointLight(0xffc27a, strength, reach, 1.6); light.castShadow = false; return light; }
  // The bedside lamp goes where its chest goes.
  { const light = lamplight(5, 6), ball = glow(1.5, 0xffd9a0, .5), floor = pool(3.4, .2); light.position.set(-.15, 1.25, -.1); ball.position.set(-.15, 1.2, -.1); floor.position.set(-.15, -.06, -.1); things.lamp.group.add(light, ball, floor); }
  // The paper lantern on the chest lights the wall behind it and the floor before it.
  { const x = wallMid - chestWidth / 2 + .45, light = lamplight(4, 5.5), ball = glow(1.3, 0xffd9a0, .45), wall = pool(2.6, .2, false), floor = pool(2.8, .14); light.position.set(x, 1.2, .9); ball.position.set(x, 1.18, .62); wall.position.set(x, 1.5, .02); floor.position.set(x, .02, 1.6); room.add(light, ball, wall, floor); }
  // The string of lamps: a small glow on every other bulb.
  for (let i = 0; i <= Math.round(W * .8); i++) { const dot = glow(.42, [0xffe08a, 0xffb3c0, 0x9fe6d8][i % 3], .5); dot.position.set(.5 + i / Math.round(W * .8) * (W - .9), HEIGHT - .74, .46); room.add(dot); }
  for (let i = 0; i <= Math.round(D * .8); i++) { const dot = glow(.42, [0xffe08a, 0xffb3c0, 0x9fe6d8][i % 3], .5); dot.position.set(.48, HEIGHT - .74, .5 + i / Math.round(D * .8) * (D - .9)); room.add(dot); }
  // The lantern on the porch.
  { const ball = glow(1.1, 0xffd9a0, .45); ball.position.set(W + .7, GROUND + .45, D + .8); scene.add(ball); }
  const glimmer = (now: number) => { for (const lamp of breathing) lamp.material.opacity = lamp.base * (.86 + Math.sin(now * 1.3 + lamp.at) * .14); };

  // The water comes and goes.
  const tide = (now: number) => { const out = Math.sin(now * .9) * .16; foam.position.z = -out; shallows.position.z = -out * .8; foam2.position.z = -Math.sin(now * .9 + 1.4) * .22; deep.position.z = -Math.sin(now * .6) * .1; };

  // Where the owner can walk: the open floor, around the things that stand on it.
  const pos = { x: SET.x - 2.2, z: SET.z + 2.4 }, drive = { x: 0, z: 0 };
  let goal: { x: number; z: number } | null = null, facing = 0;
  // The cushions: the friends' four go round with the tea table, the owner's own is the last. Each is sat on at its very middle.
  let satAt = 0;
  let heading: number | null = null, seated: number | null = null, acting: { motion: string; until: number } | null = null;
  function seat(index: number) {
    const own = index >= GUEST_SEATS.length, item = own ? things.cushion : things.table, turn = item.group.rotation.y, [x, z] = own ? [0, 0] : GUEST_SEATS[index];
    const at = { x: item.group.position.x + x * Math.cos(turn) + z * Math.sin(turn), z: item.group.position.z - x * Math.sin(turn) + z * Math.cos(turn) };
    // Friends' cushions look to the table; on their own cushion the owner looks out of the room.
    const table = things.table.group.position, near = !own || Math.hypot(table.x - at.x, table.z - at.z) < 2.2;
    return { ...at, y: own ? .17 : .13, facing: near ? Math.atan2(table.x - at.x, table.z - at.z) : YAW };
  }
  const rise = () => { if (seated === null && heading === null) return; const was = seated; seated = null; heading = null; if (was !== null) api.onSeat?.(null); };
  function onFloor(x: number, z: number) {
    // What stands in the way, where it stands now and as it was turned.
    const BLOCKS = ROOM_THINGS.flatMap(id => { const item = things[id], cos = Math.cos(item.group.rotation.y), sin = Math.sin(item.group.rotation.y);
      return item.solid.map(part => ({ x: item.group.position.x + part.x * cos + part.z * sin, z: item.group.position.z - part.x * sin + part.z * cos, r: part.r })); });
    for (const thing of BLOCKS) { const dx = x - thing.x, dz = z - thing.z, far = Math.hypot(dx, dz); if (far < thing.r) { x = thing.x + (far ? dx / far : 1) * thing.r; z = thing.z + (far ? dz / far : 0) * thing.r; } }
    return { x: Math.min(W - .8, Math.max(.8, x)), z: Math.min(D - .6, Math.max(1.7, z)) };
  }
  // The owner starts in front of the rug, clear of whatever stands there.
  Object.assign(pos, onFloor(pos.x, pos.z));
  const marker = new THREE.Mesh(keep(new THREE.RingGeometry(.17, .26, 28).rotateX(-Math.PI / 2)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .85, depthWrite: false })));
  marker.position.y = .03; marker.visible = false; room.add(marker);

  // ---- the parts that change with the lessons ----
  type Part = { group: { add(...things: unknown[]): void; clear(): void }; bin: Bin };
  const part = (inside: { add(...things: unknown[]): void } = room): Part => { const group = new THREE.Group(); inside.add(group); return { group, bin: [] }; };
  function rebuild(target: Part, build: (group: Part['group']) => void) {
    target.bin.forEach(thing => thing.dispose()); target.group.clear();
    bin = target.bin = [];
    try { build(target.group); } finally { bin = made; }
  }
  const shelf = part(), plant = part(things.plant.group), wall = part();
  let plantTop = 1.1, hung = 0;

  function fillShelf(books: string[]) {
    const colors = new Map<number, unknown>(), left = SHELF_X - SHELF_W / 2, add = (...parts: unknown[]) => shelf.group.add(...parts);
    // Boards the books have not reached yet hold a few keepsakes, so a new room's shelf is not empty: they make way as the books come.
    if (books.length <= perBoard * 2) add(shaped(post(.22, .18, .3, 18), clay(0xc9a36b, { roughness: 1 }), left + .45, BOARDS[0], SHELF_Z + .04), shaped(keep(new THREE.TorusGeometry(.21, .025, 6, 20).rotateX(Math.PI / 2)), clay(0xa9824a), left + .45, BOARDS[0] + .3, SHELF_Z + .04),
      ...[0, 1, 2].map(i => shaped(block(.5 - i * .05, .09, .34, .02), clay([0x5b7fa6, 0xfdfaf3, 0xc4573d][i]), SHELF_X + SHELF_W / 2 - .5, BOARDS[0] + i * .09, SHELF_Z + .04)));
    if (books.length <= perBoard) add(shaped(keep(new THREE.SphereGeometry(.17, 18, 12)), GLAZE, SHELF_X + SHELF_W / 2 - .45, BOARDS[1] + .16, SHELF_Z + .04), shaped(post(.07, .09, .06, 12), GLAZE, SHELF_X + SHELF_W / 2 - .45, BOARDS[1] + .3, SHELF_Z + .04),
      shaped(block(.36, .44, .05, .02), WOOD_DARK, left + .5, BOARDS[1], SHELF_Z - .02), flat(shaped(block(.27, .35, .02, .008), clay(R.cloth), left + .5, BOARDS[1] + .045, SHELF_Z + .01)));
    if (!books.length) add(...[0, 1, 2, 3].map(i => shaped(block(.13, .5 + (i % 2) * .07, .32, .02), clay([0xe9dcc0, 0xd9c7a2, 0xe9dcc0, 0xcbb489][i], { roughness: 1 }), left + .26 + i * .15, BOARDS[2], SHELF_Z + .04)),
      shaped(post(.1, .08, .16, 14), clay(0xf7f1e4, { roughness: .4 }), SHELF_X + SHELF_W / 2 - .4, BOARDS[2], SHELF_Z + .04));
    books.slice(-perBoard * BOARDS.length).forEach((entry, index) => {
      const seed = hash(entry), tall = .56 + (hash(entry + index) % 5) * .04, color = BOOKS[seed % BOOKS.length];
      if (!colors.has(color)) colors.set(color, clay(color));
      // The top board fills first: it is the one the eye meets.
      const board = BOARDS[BOARDS.length - 1 - Math.floor(index / perBoard)], x = SHELF_X - SHELF_W / 2 + .24 + (index % perBoard) * .17;
      shelf.group.add(shaped(block(.14, tall, .34, .02), colors.get(color), x, board, SHELF_Z + .04), shaped(block(.145, .05, .345, .01), clay(0xfff3d6), x, board + tall * .72, SHELF_Z + .04));
    });
  }
  /** The plant in its pot, at the stage it has grown to. How each stage looks is in plant3d. */
  function growPlant(grown: number) { plantTop = buildPlant(THREE, plant.group, grown, keep); }
  /** A sheet of paper with the teacher's line brushed on it and a red seal in the corner. */
  const sheet = (text: string) => painted(280, 360, (ctx, w, h) => {
    ctx.fillStyle = '#fffaf0'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e7d7b5'; ctx.lineWidth = 6; ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = '#2c2a26'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // Wrap by measuring: Korean breaks between any two letters, other writing between words.
    for (const size of [46, 38, 31, 25]) {
      ctx.font = '700 ' + size + 'px "Nanum Myeongjo", "Batang", "AppleMyungjo", "Noto Serif KR", serif';
      const lines: string[] = [];
      let line = '';
      for (const piece of text.trim().split(/(\s+)/)) {
        if (ctx.measureText(line + piece).width <= w - 60) { line += piece; continue; }
        if (line.trim()) lines.push(line.trim());
        line = '';
        for (const letter of piece.trimStart()) { if (ctx.measureText(line + letter).width > w - 60) { lines.push(line); line = ''; } line += letter; }
      }
      if (line.trim()) lines.push(line.trim());
      const most = Math.floor((h - 120) / (size * 1.3));
      if (lines.length > most && size > 25) continue;
      const fits = lines.slice(0, most); if (lines.length > most) fits[most - 1] = fits[most - 1].slice(0, -1) + '…';
      fits.forEach((words, index) => ctx.fillText(words, w / 2, (h - 60) / 2 + (index - (fits.length - 1) / 2) * size * 1.3));
      break;
    }
    ctx.fillStyle = '#c4402f'; ctx.fillRect(w - 74, h - 78, 44, 44);
    ctx.fillStyle = '#fff6ea'; ctx.font = '800 28px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif'; ctx.fillText('쌤', w - 52, h - 55);
  });
  function hang(frames: string[]) {
    hung = Math.min(frames.length, slots - 1);
    for (let index = 0; index <= hung; index++) {
      const x = FRAME_X + index * FRAME_GAP, nail = shaped(ball(.035), BRASS, x, FRAME_Y + .62, .1); nail.castShadow = false;
      wall.group.add(nail);
      if (index === hung) {
        // The bare nail: only the mark of where the next frame will hang.
        const mark = picture(.74, .94, painted(140, 180, (ctx, w, h) => { ctx.strokeStyle = '#b98a4f'; ctx.lineWidth = 5; ctx.setLineDash([14, 12]); ctx.strokeRect(8, 8, w - 16, h - 16); }), { transparent: true, opacity: .55, depthWrite: false });
        mark.position.set(x, FRAME_Y, .03); wall.group.add(mark);
        continue;
      }
      const frame = new THREE.Group(), paper = picture(.7, .9, sheet(frames[index]));
      paper.position.set(0, 0, .085);
      frame.add(shaped(block(.86, 1.06, .07, .02), index % 2 ? WOOD_DARK : WOOD, 0, -.53, .045), paper);
      frame.position.set(x, FRAME_Y, 0); frame.rotation.z = (index % 2 ? 1 : -1) * .025;
      wall.group.add(frame);
    }
  }

  // ---- the owner ----
  type Figure = CharacterObject & { scale: { set(x: number, y: number, z: number): void }; userData: CharacterObject['userData'] };
  let me: Figure | null = null, lookKey = '', top = 3.2, measured = 0, waving = 0;
  const bounds = new THREE.Box3();
  const free = (figure: Figure) => { room.remove(figure); figure.traverse(piece => { if (piece.isMesh) piece.geometry?.dispose(); }); };
  let host: Figure | null = null, hostKey = '';
  function seatHost(look: CharacterLook | null) {
    const next = JSON.stringify(look ?? null);
    if (next === hostKey) return;
    if (host) free(host);
    hostKey = next; host = null;
    if (!look) return;
    if (seated === GUEST_SEATS.length || heading === GUEST_SEATS.length) rise();
    const figure = kit.makeCharacter(modelLook(kit, look)) as Figure, holder = new THREE.Group();
    holder.add(figure); holder.userData.pose = figure.userData.pose; holder.scale.set(SMALL, SMALL, SMALL);
    host = holder as Figure;
    host.traverse(piece => { if (piece.isMesh) { (piece as { castShadow?: boolean }).castShadow = true; (piece as { receiveShadow?: boolean }).receiveShadow = true; } });
    room.add(host);
  }
  function dress(look: CharacterLook | null) {
    const next = JSON.stringify(look ?? null);
    if (me && next === lookKey) return;
    if (me) free(me);
    lookKey = next;
    // The figure sets its own size every time it moves, so the smaller size the big room wants is given to a holder around it.
    const figure = kit.makeCharacter(modelLook(kit, look ?? defaultCharacterLook())) as Figure, holder = new THREE.Group();
    holder.add(figure); holder.userData.pose = figure.userData.pose; holder.scale.set(SMALL, SMALL, SMALL);
    me = holder as Figure;
    me.traverse(piece => { if (piece.isMesh) { (piece as { castShadow?: boolean }).castShadow = true; (piece as { receiveShadow?: boolean }).receiveShadow = true; } });
    me.position.x = pos.x; me.position.z = pos.z; me.rotation.y = facing; room.add(me);
    measured = 0;
  }

  // ---- the view, from the open side of the room ----
  let size = { width: 1, height: 1 };
  // Seen from the right of the open side, as the classroom is, so the windowed side wall shows. A phone turns less: the room must still fill its narrow screen.
  const YAW = (narrow ? 7 : 25) * Math.PI / 180, corner = new THREE.Vector3();
  let fit = { across: 0, middle: 0, half: 1, wide: 1, close: 1 }, whole = false;
  const view = { x: 0, y: 0, zoom: 1 };
  function resize() {
    size = { width: canvas.clientWidth || 1, height: canvas.clientHeight || 1 };
    renderer.setSize(size.width, size.height, false);
    const up = Math.cos(PITCH), away = Math.sin(PITCH), wide = size.width / size.height, aim = new THREE.Vector3(W / 2, 1.4, D / 2);
    camera.position.set(aim.x + Math.sin(YAW) * up * 40, aim.y + away * 40, aim.z + Math.cos(YAW) * up * 40); camera.lookAt(aim); camera.updateMatrixWorld();
    let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity;
    for (const x of [-.6, W + (narrow ? 1 : .1)]) for (const y of [-.35, HEIGHT + .3]) for (const z of [-.3, D + .3]) {
      corner.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
      left = Math.min(left, corner.x); right = Math.max(right, corner.x); bottom = Math.min(bottom, corner.y); top = Math.max(top, corner.y);
    }
    const tall = (top - bottom) / 2 + .8, half = Math.max(tall, ((right - left) / 2 + .5) / wide), across = (left + right) / 2, middle = (top + bottom) / 2 + .35;
    // Where the whole room fits only by being small, a closer view fills the height of the screen instead, and follows the one walking.
    // On a phone the profile lies over the top of the screen, so the room sits a little lower and its wall stays free.
    const lowered = narrow ? middle + 28 * 2 * half / size.height : middle;
    fit = { across, middle: lowered, half, wide, close: Math.min(1.7, Math.max(1, half / tall * .9)) };
    if (fit.close < 1.12) fit.close = 1;
    view.zoom = whole ? 1 : fit.close; view.x = across; view.y = lowered; follow(1);
  }
  /** Moves the view towards the one walking, as far as the room's edges allow: all the way at once, or a part of the way. */
  function follow(part: number) {
    const zoom = view.zoom + ((whole ? 1 : fit.close) - view.zoom) * part, slack = 1 - 1 / zoom;
    corner.set(pos.x, 1.3, pos.z).applyMatrix4(camera.matrixWorldInverse);
    const x = Math.min(fit.across + fit.half * fit.wide * slack, Math.max(fit.across - fit.half * fit.wide * slack, corner.x)), y = Math.min(fit.middle + fit.half * slack, Math.max(fit.middle - fit.half * slack, corner.y));
    const nx = view.x + (x - view.x) * part, ny = view.y + (y - view.y) * part;
    if (Math.abs(nx - view.x) + Math.abs(ny - view.y) + Math.abs(zoom - view.zoom) < 1e-4 && part < 1) return;
    view.x = nx; view.y = ny; view.zoom = zoom;
    Object.assign(camera, { left: nx - fit.half * fit.wide / zoom, right: nx + fit.half * fit.wide / zoom, top: ny + fit.half / zoom, bottom: ny - fit.half / zoom }); camera.updateProjectionMatrix();
  }
  resize();
  const point = new THREE.Vector3(), near = new THREE.Vector3(), finder = new THREE.Raycaster(), pointer = new THREE.Vector2();
  /** The floor under a point of the canvas: the line of sight through it, followed down. */
  function under(x: number, y: number, height = 0) {
    near.set(x / size.width * 2 - 1, 1 - y / size.height * 2, -1).unproject(camera);
    const sight = camera.getWorldDirection(point);
    if (sight.y > -.01) return null;
    const reach = (height - near.y) / sight.y;
    return { x: near.x + sight.x * reach, z: near.z + sight.z * reach };
  }
  const spot = (place: RoomPlace) => {
    if (place.kind === 'mailbox') point.set(MAIL.x, GROUND + .2 + 1.02 * MAIL_SIZE, MAIL.z);
    else if (place.kind === 'host') { const at = seat(GUEST_SEATS.length); point.set(at.x, top * .8, at.z); }
    else if (place.kind === 'me') point.set(pos.x, seated === null ? top : top * .78, pos.z);
    else if (place.kind === 'seats') point.set(things.table.group.position.x, .05, things.table.group.position.z + 2.45);
    else if (place.kind === 'seat') { const at = seat(place.index); point.set(at.x, at.y + .1, at.z); }
    else if (place.kind === 'shelf') point.set(SHELF_X, SHELF_TOP + .2, SHELF_Z);
    else if (place.kind === 'plant') point.set(things.plant.group.position.x, plantTop + .15, things.plant.group.position.z);
    else if (place.kind === 'thing') { const at = things[place.id].group.position, [, deep] = spread(place.id); point.set(at.x, place.id === 'rug' ? .05 : place.id === 'plant' ? plantTop + .15 : place.id === 'bed' || place.id === 'desk' || place.id === 'lamp' ? 1.35 : .7, place.id === 'rug' ? at.z + deep / 2 - .3 : at.z); }
    else point.set(FRAME_X + (place.kind === 'nail' ? hung : place.index) * FRAME_GAP, FRAME_Y, .1);
    point.project(camera);
    return { x: (point.x + 1) / 2 * size.width, y: (1 - point.y) / 2 * size.height };
  };

  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0, last = performance.now() / 1000, stopped = false, shelfKey: string | null = null, plantKey = -1, wallKey = '';
  const api: MyRoom3D = {
    shown: slots - 1, seats: GUEST_SEATS.length, cushions: GUEST_SEATS.length + 1, resize,
    host: seatHost,
    cushionAt(x, y) {
      const top = under(x, y, .15);
      if (top) for (let index = 0; index < GUEST_SEATS.length + (host ? 0 : 1); index++) { const at = seat(index); if (Math.hypot(at.x - top.x, at.z - top.z) < .46) return index; }
      return null;
    },
    sit(index) {
      if (index < 0 || index > GUEST_SEATS.length || seated === index || (host && index === GUEST_SEATS.length)) return;
      rise(); heading = index; waving = 0; drive.x = drive.z = 0;
      const at = seat(index); goal = { x: at.x, z: at.z };
    },
    standUp() { if (seated !== null && performance.now() - satAt > 450) api.rise(); },
    sitDown() {
      if (seated !== null || heading !== null) { api.rise(); return; }
      let best = -1, near = 1.5;
      for (let index = 0; index < GUEST_SEATS.length + (host ? 0 : 1); index++) { const at = seat(index), far = Math.hypot(at.x - pos.x, at.z - pos.z); if (far < near) { near = far; best = index; } }
      if (best >= 0) { api.sit(best); return; }
      goal = null; waving = 0; acting = null; drive.x = drive.z = 0; seated = -1; satAt = performance.now(); facing = YAW; api.onSeat?.(-1);
    },
    act(motion) { if (seated !== null || heading !== null) return; goal = null; waving = 0; facing = YAW; acting = { motion, until: performance.now() / 1000 + (motion === 'dance' ? 4.2 : 2.2) }; },
    rise() { if (seated === null || seated < 0) { rise(); return; } const at = seat(seated); rise(); goal = onFloor(at.x + Math.sin(YAW) * .9, at.z + Math.cos(YAW) * .9); },
    set(things) {
      dress(things.look);
      const books = things.books.join('\n'), frames = things.frames.slice(0, slots - 1).join('\n') + '|' + things.frames.length;
      if (books !== shelfKey) { shelfKey = books; rebuild(shelf, () => fillShelf(things.books)); }
      if (things.plant !== plantKey) { plantKey = things.plant; rebuild(plant, () => growPlant(things.plant)); }
      if (frames !== wallKey) { wallKey = frames; rebuild(wall, () => hang(things.frames)); }
    },
    wave() { waving = performance.now() / 1000 + 2.2; if (seated === null) { heading = null; goal = null; facing = YAW; } },
    walkTo(x, y) {
      // A press on a cushion sits the owner down on it; anywhere else is a place to walk to.
      const on = api.cushionAt(x, y);
      if (on !== null) { api.sit(on); return; }
      const at = under(x, y);
      if (!at) return;
      rise(); acting = null; goal = onFloor(at.x, at.z); waving = 0;
      marker.position.x = goal.x; marker.position.z = goal.z;
    },
    arrange(layout) {
      sizeRug(layout.rug?.s ?? RUG_USUAL);
      // A layout is kept as shares of the floor, and the floor of a phone is another shape than that of a wide screen: what was set apart on one can land on top of
      // another on the other. So the largest things are stood first, and whatever would overlap one already standing goes to the nearest clear squares instead.
      const stood: RoomThing[] = [], order = [...ROOM_THINGS].sort((a, b) => things[b].size[0] * things[b].size[1] - things[a].size[0] * things[a].size[1]);
      const apart = (id: RoomThing) => { const [w, d] = spread(id), at = things[id].group.position;
        return stood.every(other => { const [ow, od] = spread(other), there = things[other].group.position; return Math.abs(there.x - at.x) >= (w + ow) / 2 - .01 || Math.abs(there.z - at.z) >= (d + od) / 2 - .01; }); };
      for (const id of order) {
        const at = layout[id], home = things[id].home, x = at ? at.u * W : home.x, z = at ? at.v * D : home.z, r = at ? at.r ?? 0 : home.r;
        stand(id, x, z, r, true);
        if (things[id].under) continue;
        if (!apart(id)) {
          let best: { x: number; z: number; far: number } | null = null;
          for (let tx = FLOOR.left; tx <= FLOOR.right; tx += CELL) for (let tz = FLOOR.back; tz <= FLOOR.front; tz += CELL) {
            stand(id, tx, tz, r, true);
            const far = Math.hypot(things[id].group.position.x - x, things[id].group.position.z - z);
            if (apart(id) && (!best || far < best.far)) best = { x: things[id].group.position.x, z: things[id].group.position.z, far };
          }
          stand(id, best ? best.x : x, best ? best.z : z, r, true);
        }
        stood.push(id);
      }
    },
    layout() { return Object.fromEntries(ROOM_THINGS.map(id => [id, { u: things[id].group.position.x / W, v: things[id].group.position.z / D, r: things[id].r, ...(id === 'rug' && rugStep !== RUG_USUAL ? { s: rugStep } : {}) }])) as RoomLayout; },
    rugSize(step) { return step ? sizeRug(rugStep + step) : rugStep; },
    grab(x, y) {
      pointer.set(x / size.width * 2 - 1, 1 - y / size.height * 2); finder.setFromCamera(pointer, camera);
      // The nearest thing the line of sight meets; the rug lies under the others, so it is only taken where nothing stands on it.
      const hit = finder.intersectObjects(ROOM_THINGS.map(id => things[id].group), true)[0], at = under(x, y);
      const id: RoomThing | undefined = hit && ROOM_THINGS.find(name => { for (let node = hit.object; node; node = node.parent) if (node === things[name].group) return true; return false; });
      if (!id || !at) return null;
      held = { id, dx: things[id].group.position.x - at.x, dz: things[id].group.position.z - at.z }; api.choose(id);
      return id;
    },
    drag(x, y) { const at = held && under(x, y); if (held && at) stand(held.id, at.x + held.dx, at.z + held.dz); },
    drop() { held = null; },
    choose(id) {
      ringed = id; chosen.visible = Boolean(id);
      if (id) { const [w, d] = spread(id); chosen.scale.set(w, 1, d); chosen.position.x = things[id].group.position.x; chosen.position.z = things[id].group.position.z; }
    },
    // A step is one square, across the screen: the nearer of the room's two directions.
    nudge(id, x, z) {
      const wx = x * Math.cos(YAW) + z * Math.sin(YAW), wz = z * Math.cos(YAW) - x * Math.sin(YAW), item = things[id];
      stand(id, item.group.position.x + (Math.abs(wx) >= Math.abs(wz) ? Math.sign(wx) * CELL : 0), item.group.position.z + (Math.abs(wx) >= Math.abs(wz) ? 0 : Math.sign(wz) * CELL));
    },
    // Turned where it stands; if it no longer fits there it is tried a square to each side before giving up.
    turn(id) {
      const at = things[id].group.position, r = things[id].r + 1;
      for (const [dx, dz] of [[0, 0], [CELL, 0], [-CELL, 0], [0, CELL], [0, -CELL]]) if (stand(id, at.x + dx, at.z + dz, r)) return;
    },
    grid(on) { lines.visible = on; },
    overview(on) { whole = on; return fit.close > 1; },
    steer(x, z) { drive.x = x * Math.cos(YAW) + z * Math.sin(YAW); drive.z = z * Math.cos(YAW) - x * Math.sin(YAW); if (x || z) { rise(); goal = null; waving = 0; } },
    dispose() {
      stopped = true; cancelAnimationFrame(frame);
      if (me) free(me);
      if (host) free(host);
      for (const bits of [made, shelf.bin, plant.bin, wall.bin]) bits.forEach(thing => thing.dispose());
      renderer.dispose();
    },
  };
  function draw() {
    if (stopped) return;
    frame = requestAnimationFrame(draw);
    if (document.hidden) return;
    const now = performance.now() / 1000, passed = Math.min(.1, now - last); last = now;
    let walking = false;
    // The cushion being walked to, or sat on, is followed if it is moved.
    if (heading !== null) { const at = seat(heading); goal = { x: at.x, z: at.z }; }
    if (seated !== null && seated >= 0) { const at = seat(seated); pos.x = at.x; pos.z = at.z; facing = at.facing; goal = null; }
    const dx = drive.x || drive.z ? drive.x : goal ? goal.x - pos.x : 0, dz = drive.x || drive.z ? drive.z : goal ? goal.z - pos.z : 0, far = Math.hypot(dx, dz);
    if (far > .03) {
      // Without motion the owner is simply there; otherwise a step at a time, sliding round what stands in the way.
      const step = still.matches && goal ? far : Math.min(goal ? far : Infinity, SPEED * passed), straight = { x: pos.x + dx / far * step, z: pos.z + dz / far * step };
      // On the way to a cushion the last steps go straight onto it, and so does a way that is blocked.
      let next = heading !== null && far < 1 ? straight : onFloor(straight.x, straight.z);
      if (heading !== null && goal && Math.hypot(goal.x - next.x, goal.z - next.z) > far - step * .3) next = straight;
      const moved = Math.hypot(next.x - pos.x, next.z - pos.z);
      if (moved > step * .2) { walking = !still.matches; facing = Math.atan2(next.x - pos.x, next.z - pos.z); } else goal = null;
      pos.x = next.x; pos.z = next.z;
    } else if (heading !== null) { seated = heading; satAt = performance.now(); heading = null; goal = null; const at = seat(seated); pos.x = at.x; pos.z = at.z; facing = at.facing; api.onSeat?.(seated); }
    else goal = null;
    marker.visible = Boolean(goal) && heading === null;
    if (me) {
      me.position.x = pos.x; me.position.z = pos.z; if (walking) acting = null;
      me.position.y = seated === null || seated < 0 ? 0 : seat(seated).y; me.rotation.y = facing;
      me.userData.pose(seated !== null ? 'sit' : walking ? 'walk' : acting && now < acting.until && !still.matches ? acting.motion : now < waving && !still.matches ? 'wave' : 'idle', still.matches ? 2 : now);
      // The hit area sits on the figure: measured once it has settled.
      if (!measured) measured = now; else if (measured > 0 && now - measured > .4) { top = bounds.setFromObject(me).max.y; measured = -1; }
    }
    follow(still.matches ? 1 : Math.min(1, passed * 5));
    if (host) { const at = seat(GUEST_SEATS.length); host.position.x = at.x; host.position.y = at.y; host.position.z = at.z; host.rotation.y = at.facing; host.userData.pose('sit', still.matches ? 2 : now + 1.3); }
    if (!still.matches) { tide(now); glimmer(now); }
    renderer.render(scene, camera);
    api.onFrame?.(spot);
  }
  frame = requestAnimationFrame(draw);
  return api;
}
