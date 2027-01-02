import { defaultCharacterLook, type CharacterLook } from './character-look';
import { modelLook } from './character-stage';
import type { ClassroomStyle } from './classroom-styles';
import type { CharacterObject } from './character3d/clay3d';
import type { Point } from './plaza-map';
import { roomCraft } from './room-craft';

/**
 * The classroom of one lesson, built in 3D after the painted one and seen from behind the back row: the green board,
 * the teacher's step with a mat, a cushion and a low desk to sit at, paper windows, and low tables with cushions to sit on, gathered in the middle of the floor. Browser-only; the 3D module is passed in by the caller.
 */
type Kit = typeof import('./character3d/clay3d');

/** A place on the floor, as parts of the room's width and depth: the same for every screen, whatever size it builds the room. */
export type FloorSpot = { u: number; v: number };
/** Someone in the room. `seat` is the desk they sit at, or null while they stand. `front` is the teacher, who sits by the board and faces the class. `spot` is where someone on foot has walked to; without one they wait at the back. */
export type RoomPerson = { id: string; look: CharacterLook | null; seat: number | null; motion?: string; front?: boolean; spot?: FloorSpot | null };
/** A floor spot as a point on the walking map of the same room, and back. */
export const spotPoint = (spot: FloorSpot): Point => ({ x: Math.round(440 + spot.u * 650), y: Math.round(430 + spot.v * 420) });
export const pointSpot = (point: Point): FloorSpot => ({ u: Math.min(1, Math.max(0, (point.x - 440) / 650)), v: Math.min(1, Math.max(0, (point.y - 430) / 420)) });
/** Where the teacher stands, as a point on the walking map of the same room: in front of the board. */
export const TEACHER_POINT: Point = { x: 765, y: 400 };
/** Whether someone who says they stand at this point is the teacher at the board. */
export function atTheBoard(point: Point) { return Math.hypot(point.x - TEACHER_POINT.x, point.y - TEACHER_POINT.y) < 30; }
export type Classroom3D = {
  /** How many desks the room has. */
  seats: number;
  setPeople(people: RoomPerson[]): void;
  /** What the teacher wrote on the board. */
  setBoard(text: string): void;
  /** The colours of the notes pinned beside the board, newest first. */
  setNotes(colors: string[]): void;
  resize(): void;
  /** The floor under a point of the screen, kept inside the walls; null when it is not on the floor. */
  floor(clientX: number, clientY: number): FloorSpot | null;
  /** Walks someone on foot in a direction for as long as it is not zero: x to the right, z towards the back of the room. */
  steer(id: string, x: number, z: number): void;
  /** Where someone stands right now. */
  where(id: string): FloorSpot | null;
  /** Called after every picture with a way to turn a place in the room into a place on the canvas, in CSS pixels. */
  onFrame?: (spot: (place: Place) => { x: number; y: number }) => void;
  dispose(): void;
};
export type Place = { kind: 'person'; id: string } | { kind: 'seat'; seat: number } | { kind: 'board' } | { kind: 'notes' };

/** Desks stand four across. In the walking view of the same room, a seat is this point on its floor. */
const ACROSS = 4;
export function seatPoint(seat: number): Point {
  return { x: 560 + (seat % ACROSS) * 137, y: 500 + Math.floor(seat / ACROSS) * 95 };
}
/** The seat someone sits at, read back from where they say they are. */
export function seatAt(point: Point, seats: number) {
  for (let seat = 0; seat < seats; seat++) { const at = seatPoint(seat); if (Math.hypot(at.x - point.x, at.y - point.y) < 40) return seat; }
  return null;
}
/** Rooms come in four sizes: a study with one desk for a private lesson, a room of four desks for a small class, one of eight, and a hall with a desk for each student, sixteen at most. */
export function seatCount(members: number) {
  return members <= 1 ? 1 : members <= 4 ? 4 : members <= 8 ? 8 : Math.min(16, members);
}

const WALK = 4.2, FRONT_ROW = 5.2, ROW_GAP = 3.9, HEIGHT = 5.2;
// The camera looks down at the angle the campus maps draw their figures from, so a character has the same build here as there.
const PITCH = 24 * Math.PI / 180;
// People are drawn smaller than the furniture was first built for, so a head does not cover the desk in front; the teacher's floor by the board is a step up.
const SMALL = .55, STEP = .14;

/** What each furnishing is made of: the frame of the room, its furniture, walls, cushions, glazed jars, the rug, floor boards, the board, the cloth edge of the mats and the light. */
type Theme = { frame: number; wood: number; dark: number; plaster: number; linen: number; cushion: number; glaze: number; rug: string; planks: string[]; seam: string; board: string; mat: number;
  sky: [number, number, number]; sun: [number, number]; glow: number; patch: string; night?: boolean;
  /** The beam over the wall is painted: its ground colour. */ painted?: string; /** Silk lanterns, red over blue. */ silk?: boolean; /** Panelled walls, a name board over the board and a door open to the garden. */ hall?: boolean };
const THEMES: Record<ClassroomStyle, Theme> = {
  seodang: { frame: 0x6b4630, wood: 0xb98a5c, dark: 0x5f3f2b, plaster: 0xf8f0e0, linen: 0xf2e9d6, cushion: 0x5b7791, glaze: 0xf6f1e6, rug: '#e7d8b2', planks: ['#cfa675', '#cba170', '#d2aa7a', '#c89e6d'], seam: '#96693b', board: '#3e6b55', mat: 0xb4553f,
    sky: [0xfff4e4, 0xc9a67e, .8], sun: [0xffe8c6, 2.3], glow: .9, patch: '#6b4a1c' },
  dancheong: { frame: 0xa83c2b, wood: 0xb9834e, dark: 0x74452a, plaster: 0xf7efde, linen: 0xf2e6cc, cushion: 0x2f7468, glaze: 0xf6f1e6, rug: '#e8d9b3', planks: ['#c69c6c', '#c29767', '#caa071', '#bf9464'], seam: '#916438', board: '#356f5f', mat: 0x2f5f95,
    sky: [0xfff4e4, 0xc9a67e, .8], sun: [0xffe8c6, 2.3], glow: 1, patch: '#6b4a1c', painted: '#2f7d6b', silk: true },
  hyanggyo: { frame: 0x56352a, wood: 0x94603c, dark: 0x4f3022, plaster: 0xcf9c92, linen: 0xf4eddc, cushion: 0xd9cdb4, glaze: 0xefe9dc, rug: '#d9c79c', planks: ['#6f4a35', '#674431', '#76503a', '#6b4732'], seam: '#3f271b', board: '#35523f', mat: 0x7a4a30,
    sky: [0xfff1dc, 0x8a6a55, .8], sun: [0xffe6c4, 2.1], glow: 1.1, patch: '#6b5a2a', painted: '#3f8f7a', hall: true },
  dalbit: { frame: 0x4f3327, wood: 0x86573a, dark: 0x452b1e, plaster: 0x3c4a6b, linen: 0xe4d9ee, cushion: 0x7d73a8, glaze: 0xe9e6f2, rug: '#b79a6a', planks: ['#7a4c33', '#72462f', '#815238', '#764931'], seam: '#48291a', board: '#2f4a44', mat: 0xcfa350,
    sky: [0xaebcff, 0x3a2a3a, .75], sun: [0xc4d2ff, 1.15], glow: 1.9, patch: '#39466e', night: true },
  cheongja: { frame: 0xb39c76, wood: 0xd6bc92, dark: 0x9f865f, plaster: 0xdfece4, linen: 0xf3f0e2, cushion: 0x79b3a1, glaze: 0xa9cfc0, rug: '#ece3c8', planks: ['#e3cba2', '#dcc298', '#e8d2ab', '#dfc79e'], seam: '#b09668', board: '#4a877e', mat: 0x6fa896,
    sky: [0xf2fff8, 0xc9c2a0, .9], sun: [0xfff4dc, 2], glow: .8, patch: '#5d5a2a' },
};
const css = (color: number) => '#' + color.toString(16).padStart(6, '0');

export function mountClassroom3D(kit: Kit, canvas: HTMLCanvasElement, seats: number, style: ClassroomStyle = 'seodang'): Classroom3D {
  const { THREE } = kit, T = THEMES[style];
  // Rows are as even as the class allows, four desks across at most. A tall screen holds two across, so the same seats stand in more rows there.
  // The room of four is a smaller one, its desks two by two; a private lesson has a study with a single desk.
  const phone = canvas.clientWidth < 720, cosy = seats <= 4, solo = seats <= 1;
  const most = phone || cosy ? 2 : ACROSS, rows = Math.ceil(seats / most), columns = Math.ceil(seats / rows);
  const W = phone ? 8.6 : solo ? 11.2 : cosy ? 12 : 14, D = FRONT_ROW + rows * ROW_GAP + 1.9, boardWidth = Math.min(solo ? 4.2 : cosy ? 5 : 5.8, W - 3.4);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.22; // a bright, sunny day: the filmic curve alone leaves the scene dim
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 200);
  // How far the view is turned to the right of the back row; a phone turns less: the room must still fill its narrow screen.
  const YAW = (phone ? 7 : 25) * Math.PI / 180;
  scene.add(new THREE.HemisphereLight(T.sky[0], T.sky[1], T.sky[2]));
  // Lit like the campus figures: the key from the upper front left, a cool fill and a warm rim from behind.
  // By day one strong sun and little else, so the room has light and shade; the moonlit room keeps its soft light.
  const key = new THREE.DirectionalLight(T.sun[0], T.night ? T.sun[1] : T.sun[1] * 1.2); key.position.set(W / 2 + 9, 21, D / 2 + 12); key.target.position.set(W / 2, 1.5, D / 2);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 7; key.shadow.bias = -.0006; key.shadow.normalBias = .03;
  Object.assign(key.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, far: 80 });
  const fill = new THREE.DirectionalLight(0xdfe9ff, T.night ? .45 : .35); fill.position.set(-4, 3, D + 5);
  const rim = new THREE.DirectionalLight(0xffe2c4, T.night ? .7 : .5); rim.position.set(W / 2 + 2, 5, -8);
  scene.add(key, key.target, fill, rim);

  // ---- small makers ----
  const made: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(thing: T) => { made.push(thing); return thing; };
  // The finer handiwork shared with the student's room (grain, tiles, leaves, grass) keeps its own count, so what was drawn before falls where it always did.
  let craftSeed = 23;
  const craft = roomCraft(kit, renderer, keep, () => (craftSeed = craftSeed * 16807 % 2147483647) / 2147483647, phone, { x: Math.sin(YAW) * Math.cos(PITCH), y: Math.sin(PITCH), z: Math.cos(YAW) * Math.cos(PITCH) });
  const clay = (color: number, more: Record<string, unknown> = {}) => keep(new THREE.MeshStandardMaterial({ color, roughness: .86, ...more }));
  // Wood has a grain, laid along the longest side of each piece, and holds a little of the light.
  const timber = new Set<unknown>();
  const wood = (color: number, roughness: number, shine: number) => { const made = clay(color, { map: craft.grain, ...(phone ? {} : { bumpMap: craft.grain, bumpScale: .6 }), roughness, ...craft.shiny(shine) }); craft.polish(made, shine); timber.add(made); return made; };
  /** A box with rounded edges, standing on y = 0 and centred on x and z. */
  function block(w: number, h: number, d: number, round = .06) {
    const r = Math.min(round, w / 2 - .001, h / 2 - .001, d / 2 - .001), a = w / 2 - r, b = d / 2 - r, outline = new THREE.Shape();
    outline.moveTo(-a, -b); outline.lineTo(a, -b); outline.lineTo(a, b); outline.lineTo(-a, b); outline.lineTo(-a, -b);
    const shape = new THREE.ExtrudeGeometry(outline, { depth: h - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 3 });
    shape.rotateX(-Math.PI / 2); shape.translate(0, r, 0);
    return keep(shape);
  }
  const post = (top: number, bottom: number, h: number, sides = 16) => keep(new THREE.CylinderGeometry(top, bottom, h, sides).translate(0, h / 2, 0));
  function shaped(geometry: unknown, material: unknown, x = 0, y = 0, z = 0) {
    if (timber.has(material)) craft.along(geometry as Parameters<typeof craft.along>[0]);
    const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true;
    return mesh;
  }
  function painted(w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, repeatX = 1, repeatY = 1) {
    const paper = document.createElement('canvas'); paper.width = w; paper.height = h;
    draw(paper.getContext('2d')!, w, h);
    const texture = keep(new THREE.CanvasTexture(paper)); texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(repeatX, repeatY);
    texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
    return texture;
  }
  const picture = (w: number, h: number, texture: unknown, glow = 0) => new THREE.Mesh(keep(new THREE.PlaneGeometry(w, h)),
    keep(new THREE.MeshStandardMaterial(glow ? { map: texture, emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: glow, roughness: .8 } : { map: texture, roughness: .8 })));
  // Grain, fibres and petals fall in the same places every time the room is built.
  let seed = 11;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  /** A soft shadow painted where two surfaces meet: dark along its far edge, fading to nothing. */
  const fade = painted(4, 64, (ctx, w, h) => { const ink = ctx.createLinearGradient(0, 0, 0, h); ink.addColorStop(0, '#ffffffff'); ink.addColorStop(.35, '#ffffff66'); ink.addColorStop(1, '#ffffff00'); ctx.fillStyle = ink; ctx.fillRect(0, 0, w, h); });
  function shade(w: number, d: number, strength: number, flat = true) {
    const geometry = keep(new THREE.PlaneGeometry(w, d)); if (flat) geometry.rotateX(-Math.PI / 2);
    return new THREE.Mesh(geometry, keep(new THREE.MeshBasicMaterial({ map: fade, color: T.night ? 0x0a0c1c : 0x3a2413, transparent: true, depthWrite: false, opacity: strength })));
  }

  const WOOD = wood(T.wood, .5, .35), WOOD_DARK = wood(T.dark, .42, .4), PLASTER = clay(T.plaster), LINEN = clay(T.linen), FRAME = wood(T.frame, .46, .36), CUSHION = clay(T.cushion, { roughness: .95 });
  const BRASS = clay(0xe0ad4a, { metalness: .85, roughness: .28, envMap: craft.reflections, envMapIntensity: T.night ? .4 : 1.1 }), STONE = clay(T.night ? 0x6f6c78 : 0xbbb4a6, { roughness: .95 }), GLAZE = clay(T.glaze, { roughness: .2, envMap: craft.reflections, envMapIntensity: T.night ? .15 : .5 }), PAGE = clay(0xfbf6ea);
  const room = new THREE.Group(); scene.add(room);
  const still3d = <M extends { castShadow: boolean }>(mesh: M) => { mesh.castShadow = false; return mesh; };

  // ---- the room: a boarded floor, paper walls between wooden posts, rafters over the beam ----
  // Oiled boards, as in the student's room, stained to the room's own wood: the boards are drawn pale, so the stain is the wanted colour over theirs.
  const stain = new THREE.Color(T.planks[0]).convertLinearToSRGB(), oak = new THREE.Color('#d6b694').convertLinearToSRGB();
  const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2)), clay(0xffffff, { ...craft.boards(W, D), color: new THREE.Color().setRGB(Math.min(1, stain.r / oak.r), Math.min(1, stain.g / oak.g), Math.min(1, stain.b / oak.b), THREE.SRGBColorSpace), envMap: craft.reflections, envMapIntensity: T.night ? .08 : .3 }));
  floor.position.set(W / 2, 0, D / 2); floor.receiveShadow = true;
  // The room stands on a dark sill, with a soft shadow on the ground around it.
  const halo = new THREE.Mesh(keep(new THREE.PlaneGeometry((W + .56) / .6, (D + .56) / .6).rotateX(-Math.PI / 2)), keep(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: T.night ? .5 : .32, map: painted(256, 256, (ctx, s) => {
    ctx.shadowColor = '#2a1a0e'; ctx.shadowBlur = 34; ctx.fillStyle = '#2a1a0e'; ctx.fillRect(s * .2, s * .2, s * .6, s * .6);
  }) })));
  halo.position.set(W / 2 - .28, -.37, D / 2 - .1);
  room.add(halo, floor, shaped(block(W + .56, .34, D + .56, .1), FRAME, W / 2 - .28, -.35, D / 2 - .28));
  // Outside, as round a student's room: a lawn with grass and small flowers, leafy trees behind the two walls whose crowns show over the roof, and clipped bushes off to the side.
  {
    const garden = new THREE.Group(); garden.position.y = -.4; scene.add(garden);
    const dark = Boolean(T.night), round = (rx: number, ry = rx, rz = rx) => keep(new THREE.SphereGeometry(1, 16, 12).scale(rx, ry, rz));
    const lawn = new THREE.Mesh(keep(new THREE.PlaneGeometry(240, 240).rotateX(-Math.PI / 2)), clay(dark ? 0x7f95b8 : 0xffffff, { roughness: 1, map: craft.lawn() }));
    lawn.receiveShadow = true; lawn.position.set(W / 2, 0, D / 2); garden.add(lawn);
    const HEARTS = craft.hearts.map(heart => heart.paint), TRUNK = wood(dark ? 0x2f2019 : 0x5a3a22, .7, .1);
    // Under the leaves each crown is a plain dark round, so no light shows through it.
    const tree = (x: number, z: number, tall: number, kind: number) => { const crown = tall * .3;
      garden.add(shaped(post(.16, .24, tall * .62, 10), TRUNK, x, 0, z));
      for (const [cx, cy, cz, r, flat] of [[x, tall * .72, z, crown, .92], [x - crown * .6, tall * .58, z + crown * .3, crown * .66, 1], [x + crown * .62, tall * .62, z - crown * .1, crown * .6, 1]]) { garden.add(shaped(round(r * .84, r * .84 * flat, r * .84), HEARTS[kind], cx, cy, cz)); craft.crown(cx, cy, cz, r, kind, flat, .2); } };
    [[-3.4, -3.6, 7.8, 1], [W * .22, -3.6, 6.8, 0], [W * .5, -4, 7.6, 2], [W * .78, -3.6, 6.6, 3], [W + 3, -2.4, 7.2, 1], [-3.9, D * .25, 6.4, 2], [-4.3, D * .58, 7, 0], [-3.7, D * .92, 5.8, 3]].forEach(([x, z, tall, kind]) => tree(x, z, tall, kind));
    for (let i = 0; i < 6; i++) { const x = W + 1.7 + (i % 2) * 1, z = .4 + i * (D / 6), r = .62 + (i % 3) * .06, kind = i % 2 ? 3 : 0; craft.crown(x, r * .55, z, r, kind, .84, .105); garden.add(shaped(round(r * .84, r * .7, r * .84), HEARTS[kind], x, r * .5, z)); }
    garden.add(craft.leaves());
    // Grass wherever the ground is open: not under the room.
    craft.grass(garden, { x: -9, z: -7, w: W + 20, d: D + 15 }, (x, z) => !(x > -.75 && x < W + .4 && z > -.75 && z < D + .4));
    craft.gardenLight(dark);
    if (dark) for (const shine of craft.polished) shine.material.envMapIntensity = shine.by * .22;
  }
  // Walls of paper over plaster: fibres show in it.
  const hanji = clay(0xffffff, { roughness: .95, map: painted(512, 512, (ctx, w, h) => {
    ctx.fillStyle = css(T.plaster); ctx.fillRect(0, 0, w, h); ctx.lineWidth = 1;
    for (let i = 0; i < 620; i++) { const x = rnd() * w, y = rnd() * h, turn = rnd() * Math.PI, long = 6 + rnd() * 14; ctx.strokeStyle = i % 2 ? '#ffffff16' : '#3a24130b'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(turn) * long, y + Math.sin(turn) * long); ctx.stroke(); }
  }, W / 4.5, 1.2) });
  const back = new THREE.Mesh(keep(new THREE.PlaneGeometry(W, HEIGHT)), hanji); back.position.set(W / 2, HEIGHT / 2, 0); back.receiveShadow = true;
  const side = new THREE.Mesh(keep(new THREE.PlaneGeometry(D, HEIGHT)), hanji); side.position.set(0, HEIGHT / 2, D / 2); side.rotation.y = Math.PI / 2; side.receiveShadow = true;
  room.add(back, side, still3d(shaped(block(W + .28, HEIGHT + .1, .28), PLASTER, W / 2 - .14, 0, -.145)), still3d(shaped(block(.28, HEIGHT + .1, D), PLASTER, -.145, 0, D / 2)));
  // Shade where the walls meet the floor and under the beam, so the room has depth without harsh light.
  const byWall = shade(W, 1.5, .28); byWall.position.set(W / 2, .016, .95);
  const bySide = shade(D, 1.3, .3); bySide.rotation.y = Math.PI / 2; bySide.position.set(.75, .016, D / 2);
  const underBeam = shade(W, 1.3, .13, false); underBeam.position.set(W / 2, HEIGHT - 1.0, .012);
  room.add(byWall, bySide, underBeam);
  const BOARD_X = W / 2, bay = boardWidth / 2 + .55, POSTS = [.2, BOARD_X - bay, BOARD_X + bay, W - .2];
  // Posts on stone feet.
  for (const x of POSTS) room.add(shaped(block(.3, HEIGHT, .28, .04), FRAME, x, 0, .13), shaped(block(.48, .15, .44, .05), STONE, x, 0, .16));
  room.add(shaped(block(W, .36, .32, .05), FRAME, W / 2, HEIGHT - .36, .14), shaped(block(W, .26, .16, .04), FRAME, W / 2, 0, .08), shaped(block(W, .13, .15, .03), FRAME, W / 2, 1.05, .08));
  for (let z = 4.6; z < D; z += 4.6) room.add(shaped(block(.28, HEIGHT, .3, .04), FRAME, .13, 0, z));
  room.add(shaped(block(.32, .36, D, .05), FRAME, .14, HEIGHT - .36, D / 2), shaped(block(.16, .26, D, .04), FRAME, .08, 0, D / 2));
  // The near end of the side wall is closed by a post, so no cut wall shows.
  room.add(shaped(block(.4, HEIGHT + .16, .4, .04), FRAME, -.14, 0, D - .1), shaped(block(.36, .1, D, .03), FRAME, -.14, HEIGHT + .08, D / 2));
  // A round purlin on the beam and the ends of the rafters over it.
  const rafter = keep(new THREE.CylinderGeometry(.085, .085, 1, 12).rotateX(Math.PI / 2)), rafterEnd = keep(new THREE.CircleGeometry(.068, 14));
  const RAFTER = T.painted ? clay(parseInt(T.painted.slice(1), 16)) : WOOD_DARK, RAFTER_END = T.painted ? clay(0xf4ead2) : WOOD;
  room.add(shaped(keep(new THREE.CylinderGeometry(.15, .15, W + .3, 16).rotateZ(Math.PI / 2)), FRAME, W / 2 - .1, HEIGHT + .03, .15));
  for (let x = .42; x < W; x += .68) { const end = new THREE.Mesh(rafterEnd, RAFTER_END); end.position.set(x, HEIGHT + .2, .801); room.add(shaped(rafter, RAFTER, x, HEIGHT + .2, .3), end); }
  // A tiled roof edge over the back wall, and on a wide screen over the side wall too; on a phone the side roof would hide the windows.
  const roof = craft.eaves(W + (phone ? .9 : 1.72), phone ? 0 : 1.72); roof.position.set(phone ? -.5 : -1.32, HEIGHT + .34, .04); room.add(roof);
  if (!phone) { const sideRoof = craft.eaves(D + .78, 0, D - .95); sideRoof.position.set(-.64, HEIGHT + .34, D + .14); sideRoof.rotation.y = Math.PI / 2; room.add(sideRoof); }
  if (!T.hall) {
    // Under the rail the wall is boarded: a panel between every two stiles.
    for (let i = 0; i < POSTS.length - 1; i++) {
      const from = POSTS[i] + .15, span = POSTS[i + 1] - .15 - from, count = Math.round(span / 1.15);
      if (span < 1.2) continue;
      room.add(still3d(shaped(block(span, .8, .05, .01), WOOD_DARK, from + span / 2, .25, .03)));
      for (let n = 0; n < count; n++) room.add(still3d(shaped(block(span / count - .12, .56, .03, .01), WOOD, from + (n + .5) * span / count, .37, .06)));
    }
  }

  /** A paper window with a wooden lattice: upright bars crossed by three bands of rails. `branch` lets a flowering branch outside show through the paper. */
  const lattice = (leaves = 1, branch = false) => painted(512, 512, (ctx, s) => {
    const glow = ctx.createRadialGradient(s / 2, s * .45, 30, s / 2, s / 2, s * .8); glow.addColorStop(0, T.night ? '#e3e9ff' : '#fffbf1'); glow.addColorStop(1, T.night ? '#a9b5de' : '#f4e4c6');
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
    ctx.strokeStyle = css(T.dark); ctx.lineWidth = 4;
    for (let i = 1; i < 9; i++) { ctx.beginPath(); ctx.moveTo(i * s / 9, 0); ctx.lineTo(i * s / 9, s); ctx.stroke(); }
    for (const at of [.1, .15, .2, .45, .5, .55, .8, .85, .9]) { ctx.beginPath(); ctx.moveTo(0, at * s); ctx.lineTo(s, at * s); ctx.stroke(); }
    ctx.lineWidth = 20; ctx.strokeRect(0, 0, s, s);
  }, leaves, 1);
  /** The wooden frame a window or door sits in. */
  function framed(x: number, y: number, w: number, h: number) {
    room.add(still3d(shaped(block(w + .24, .12, .16, .02), FRAME, x, y + h / 2, .07)), still3d(shaped(block(w + .24, .12, .16, .02), FRAME, x, y - h / 2 - .12, .07)));
    for (const at of [-1, 1]) room.add(still3d(shaped(block(.12, h, .16, .02), FRAME, x + at * (w / 2 + .06), y - h / 2, .07)));
  }
  const sideWindow = lattice();
  for (let z = 2.4; z < D - 1.5; z += 4.6) { const pane = picture(2.6, 2.3, sideWindow, .5); pane.position.set(.03, 2.9, z); pane.rotation.y = Math.PI / 2; room.add(pane); }
  // Light through the lattice, lying soft and slanted across the floor.
  const sunShape = keep(new THREE.PlaneGeometry(4.4, 3.6).rotateX(-Math.PI / 2)), corners = sunShape.attributes.position;
  for (let i = 0; i < corners.count; i++) corners.setX(i, corners.getX(i) - corners.getZ(i) * .55);
  const sun = new THREE.Mesh(sunShape, keep(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .42, map: painted(256, 256, (ctx, s) => {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, s, s); ctx.filter = 'blur(5px)'; ctx.fillStyle = T.patch;
    for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) ctx.fillRect(x * 54 + 26, y * 54 + 26, 42, 42);
    ctx.filter = 'none';
    const dim = ctx.createLinearGradient(0, 0, 0, s); dim.addColorStop(0, '#00000000'); dim.addColorStop(1, '#000000b0'); ctx.fillStyle = dim; ctx.fillRect(0, 0, s, s);
  }) })));
  sun.position.set(W - 3.4, .02, 4.6); room.add(sun);

  // ---- the board, repainted when the teacher writes on it ----
  let boardText = '';
  function drawBoard(ctx: CanvasRenderingContext2D, w: number, h: number) {
    ctx.fillStyle = T.board; ctx.fillRect(0, 0, w, h);
    // Wiped chalk: pale clouds and the strokes of the cloth, darker towards the frame.
    let dust = 5;
    const next = () => (dust = dust * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 9; i++) { const x = next() * w, y = next() * h, cloud = ctx.createRadialGradient(x, y, 0, x, y, 150); cloud.addColorStop(0, '#ffffff10'); cloud.addColorStop(1, '#ffffff00'); ctx.fillStyle = cloud; ctx.fillRect(0, 0, w, h); }
    ctx.fillStyle = '#ffffff0b'; for (let i = 0; i < 70; i++) ctx.fillRect(next() * w, next() * h, 40 + next() * 70, 1.5);
    const edge = ctx.createRadialGradient(w / 2, h / 2, h * .5, w / 2, h / 2, w * .62); edge.addColorStop(0, '#00000000'); edge.addColorStop(1, '#00000038'); ctx.fillStyle = edge; ctx.fillRect(0, 0, w, h);
    const text = boardText.trim();
    if (!text) return;
    ctx.fillStyle = '#fbf5e6'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // Wrap by measuring: Korean breaks between any two letters, other writing between words.
    for (const size of [64, 50, 40, 32]) {
      ctx.font = '700 ' + size + 'px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
      const lines: string[] = [];
      for (const paragraph of text.split('\n')) {
        let line = '';
        for (const piece of paragraph.split(/(\s+)/)) {
          if (ctx.measureText(line + piece).width <= w - 70) { line += piece; continue; }
          if (line.trim()) lines.push(line.trim());
          line = '';
          for (const letter of piece.trimStart()) { if (ctx.measureText(line + letter).width > w - 70) { lines.push(line); line = ''; } line += letter; }
        }
        if (line.trim()) lines.push(line.trim());
      }
      const most = Math.floor((h - 36) / (size * 1.25));
      if (lines.length > most && size > 32) continue;
      const shown = lines.slice(0, most); if (lines.length > most) shown[most - 1] = shown[most - 1].slice(0, -1) + '…';
      shown.forEach((line, index) => ctx.fillText(line, w / 2, h / 2 + (index - (shown.length - 1) / 2) * size * 1.25));
      break;
    }
  }
  const boardPaper = painted(768, 300, drawBoard), boardHeight = boardWidth * .39, BOARD_Y = 3.15, TRAY_Y = BOARD_Y - boardHeight / 2 - .26;
  const board = picture(boardWidth, boardHeight, boardPaper, .22); board.position.set(BOARD_X, BOARD_Y, .13);
  room.add(board, shaped(block(boardWidth + .3, boardHeight + .3, .12, .04), FRAME, BOARD_X, BOARD_Y - boardHeight / 2 - .15, .03), shaped(block(boardWidth + .5, .08, .26, .03), FRAME, BOARD_X, TRAY_Y, .17));
  // chalk and a felt eraser on its ledge
  [0xffffff, 0xf7d774, 0xf2a7b5].forEach((color, index) => room.add(shaped(block(.17, .045, .045, .015), clay(color), BOARD_X + boardWidth / 2 - 1.5 + index * .24, TRAY_Y + .08, .2)));
  room.add(shaped(block(.3, .09, .13, .02), WOOD_DARK, BOARD_X - boardWidth / 2 + .5, TRAY_Y + .08, .2));
  /** A paper lantern, round as an egg; under painted beams a silk one, red above and blue below. */
  function lantern(size = .46) {
    const group = new THREE.Group(), wide = size * .56, tall = size * 1.3, RIB = clay(T.silk ? 0xf0c75e : 0xd9b98a);
    const half = (color: number, lit: number, upper: boolean, strength: number) => {
      const shell = shaped(keep(new THREE.SphereGeometry(wide, 24, 12, 0, Math.PI * 2, upper ? 0 : Math.PI / 2, Math.PI / 2)), clay(color, { emissive: lit, emissiveIntensity: strength, roughness: .95 }), 0, tall / 2, 0);
      shell.scale.y = tall / 2 / wide; return shell;
    };
    if (T.silk) group.add(half(0xd8503f, 0xd8503f, true, .5), half(0x3f6fb5, 0x3f6fb5, false, .5));
    else group.add(half(0xfff0cf, 0xffc36b, true, T.glow), half(0xfff0cf, 0xffc36b, false, T.glow));
    // split bamboo ribs under the paper
    for (const at of [.3, .5, .7]) { const r = wide * Math.sin(Math.acos((at - .5) * 2)) + .004, rib = still3d(shaped(keep(new THREE.TorusGeometry(r, .006, 6, 28).rotateX(Math.PI / 2)), RIB, 0, tall * at, 0)); group.add(rib); }
    group.add(shaped(post(wide * .5, wide * .62, .07, 18), WOOD_DARK, 0, tall - .05, 0), shaped(post(wide * .62, wide * .5, .07, 18), WOOD_DARK, 0, -.02, 0));
    group.add(still3d(shaped(post(.01, .01, .2, 6), clay(0xb4402f), 0, -.22, 0)), still3d(shaped(keep(new THREE.SphereGeometry(.03, 10, 8)), clay(0xb4402f), 0, -.03, 0)));
    return group;
  }
  // one hangs from a bracket on each post beside the board
  for (const x of [BOARD_X - bay, BOARD_X + bay]) { const hung = lantern(); hung.position.set(x, 3.25, .56); room.add(hung, shaped(post(.012, .012, .5, 6), WOOD_DARK, x, 3.85, .56), shaped(block(.09, .09, .5, .02), FRAME, x, 4.33, .45)); }
  /** A glazed jar with a flowering branch. */
  function vase(size = 1) {
    const group = new THREE.Group(), petals = [clay(0xf3a3b8), clay(0xfbdde4)], twig = clay(0x6f4a35);
    const pot = shaped(keep(new THREE.SphereGeometry(.22 * size, 24, 16)), GLAZE, 0, .2 * size, 0); pot.scale.y = .95;
    group.add(pot, shaped(post(.09 * size, .11 * size, .08 * size, 16), GLAZE, 0, .37 * size, 0), shaped(post(.1 * size, .1 * size, .03 * size, 16), GLAZE, 0, 0, 0));
    for (const [lean, turn, tall] of [[.35, 0, .7], [-.4, 1.2, .6], [.15, 2.6, .85]]) {
      const stem = shaped(post(.01, .016, tall * size, 6), twig, 0, .42 * size, 0); stem.rotation.set(0, turn, lean); group.add(stem);
      for (let i = 0; i < 7; i++) { const up = (.25 + i * .12) * tall * size, off = (i % 2 ? .035 : -.035) * size; group.add(shaped(keep(new THREE.SphereGeometry((.03 + (i % 3) * .008) * size, 8, 6)), petals[i % 2], -Math.sin(lean) * up * Math.cos(turn) + off, .42 * size + Math.cos(lean) * up, Math.sin(lean) * up * Math.sin(turn) + (i % 3 - 1) * .03 * size)); }
    }
    return group;
  }
  // ---- what makes it a Korean room: painted beams, a folding screen with ink mountains, a woven mat under the desks ----
  if (T.painted) {
    // Dancheong: the beam over the wall painted in bands of green, red, blue and gold.
    const band = painted(256, 64, (ctx, w, h) => {
      ctx.fillStyle = T.painted!; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#c8402e'; ctx.fillRect(0, 0, w, 9); ctx.fillRect(0, h - 9, w, 9);
      ctx.fillStyle = '#f0c75e'; ctx.fillRect(0, 9, w, 3); ctx.fillRect(0, h - 12, w, 3);
      for (let i = 0; i < 4; i++) {
        const x = i * 64 + 32;
        for (const [r, color] of [[24, '#27528f'], [18, '#f4ead2'], [13, '#c8402e'], [7, '#f0c75e']] as const) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, h / 2, r, 0, 7); ctx.fill(); }
        ctx.fillStyle = '#f4ead2'; ctx.beginPath(); ctx.moveTo(x + 32, h / 2 - 12); ctx.lineTo(x + 40, h / 2); ctx.lineTo(x + 32, h / 2 + 12); ctx.lineTo(x + 24, h / 2); ctx.fill();
      }
    }, W / 1.4, 1);
    const beam = picture(W, .36, band, .15); beam.position.set(W / 2, HEIGHT - .18, .305); room.add(beam);
  }
  if (T.hall) {
    // The old lecture hall: each bay of wall is a faded panel in a dark frame, and a black name board hangs over the board.
    const panel = clay(0xb9776d);
    for (let i = 0; i < 3; i += 2) {
      const from = POSTS[i] + .32, to = POSTS[i + 1] - .32;
      if (to - from < .8) continue;
      for (const [y, tall] of [[1.3, 3.2], [.38, .56]]) {
        const frame = shaped(block(to - from, tall, .05, .02), FRAME, (from + to) / 2, y, .03), inner = shaped(block(to - from - .22, tall - .22, .06, .02), panel, (from + to) / 2, y + .11, .035);
        frame.castShadow = inner.castShadow = false; room.add(frame, inner);
      }
    }
    const name = picture(2.3, .5, painted(512, 112, (ctx, w, h) => {
      ctx.fillStyle = '#17120f'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = '#6b4a2e'; ctx.lineWidth = 10; ctx.strokeRect(0, 0, w, h);
      ctx.fillStyle = '#f6f1e4'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '700 70px "Batang", "Nanum Myeongjo", "Noto Serif KR", serif';
      // Read from the right, as on old boards: "a hall of learning".
      ['堂', '習', '學'].forEach((letter, index) => ctx.fillText(letter, w / 2 + (index - 1) * 130, h / 2 + 4));
    }));
    // It hangs from the beam, leaning out a little, as name boards do.
    name.position.set(BOARD_X, HEIGHT - .5, .42); name.rotation.x = .16; room.add(name, shaped(block(2.42, .6, .05, .02), WOOD_DARK, BOARD_X, HEIGHT - .8, .37));
  }
  if (T.night) {
    // Lamplight pooled by the board, so the night room is dark at the edges and warm in the middle.
    for (const x of [BOARD_X - bay, BOARD_X + bay]) { const lamp = new THREE.PointLight(0xffc37a, 14, 9, 1.6); lamp.position.set(x, 3.2, 1.1); scene.add(lamp); }
  }
  if (W > 13) {
    // A four-fold screen under the note board: mountains in ink wash fading into mist, silk above and below, a red sun on one fold and a seal on the last.
    const fold = (index: number) => painted(160, 480, (ctx, w, h) => {
      const paper = ctx.createLinearGradient(0, 0, 0, h); paper.addColorStop(0, T.night ? '#ebe5d6' : '#f8f2e3'); paper.addColorStop(1, T.night ? '#d9d0bb' : '#ece1c9');
      ctx.fillStyle = paper; ctx.fillRect(0, 0, w, h);
      if (index === 2) { ctx.fillStyle = '#c8402e'; ctx.beginPath(); ctx.arc(w * .62, h * .2, 13, 0, 7); ctx.fill(); }
      for (const [base, tall, tone, n] of [[.58, .2, '#9aa6a2', 0], [.7, .17, '#6c7a76', 1], [.84, .14, '#39464300', 2]] as const) {
        const ink = tone.slice(0, 7), top = h * (base - tall * (1 + ((index * 37 + n * 53) % 30) / 60)), wash = ctx.createLinearGradient(0, top, 0, h * (base + .1));
        wash.addColorStop(0, ink); wash.addColorStop(.55, ink + 'aa'); wash.addColorStop(1, ink + '00');
        ctx.fillStyle = wash; ctx.beginPath(); ctx.moveTo(0, h * base);
        const peak = w * (.2 + ((index * 29 + n * 41) % 50) / 100);
        ctx.bezierCurveTo(peak * .5, h * base, peak - 14, top + 6, peak, top); ctx.bezierCurveTo(peak + 16, top + 8, w * .75, top + h * tall * .45, w, top + h * tall * (.3 + (index + n) % 3 * .2));
        ctx.lineTo(w, h * (base + .12)); ctx.lineTo(0, h * (base + .12)); ctx.fill();
      }
      if (index === 3) { ctx.fillStyle = '#c8402e'; ctx.fillRect(w - 34, h * .74, 15, 15); }
      // silk mounting
      ctx.fillStyle = '#2c3d5c'; ctx.fillRect(0, 0, w, h * .075); ctx.fillRect(0, h * .9, w, h * .1);
      ctx.fillStyle = '#c9a85a'; ctx.fillRect(0, h * .075, w, 2); ctx.fillRect(0, h * .9 - 2, w, 2);
    });
    const screen = new THREE.Group(); screen.position.set(Math.max(1.25, (BOARD_X - bay) / 2 - .4), 0, .8);
    for (let index = 0; index < 4; index++) {
      const panel = new THREE.Group(), turn = (index % 2 ? -1 : 1) * .42, face = picture(.6, 1.96, fold(index));
      face.position.set(0, 1.06, .024); face.castShadow = true;
      panel.add(shaped(block(.66, 2.1, .035, .01), WOOD_DARK), face); panel.position.set(index * .6, 0, index % 2 ? 0 : .12); panel.rotation.y = turn; screen.add(panel);
    }
    room.add(screen);
  }
  // The teacher's own floor: a low step under the board with, in its middle, a mat with the teacher's cushion and low desk.
  const stepWidth = boardWidth + 1.5, STEP_DEPTH = 3.1, TEACHER_DESK = 1.25;
  const MAT = { x: BOARD_X, z: 1.6 };
  room.add(shaped(block(stepWidth, STEP, STEP_DEPTH, .04), WOOD, BOARD_X, 0, .3 + STEP_DEPTH / 2), shaped(block(stepWidth + .1, STEP - .05, STEP_DEPTH + .1, .03), WOOD_DARK, BOARD_X, 0, .3 + STEP_DEPTH / 2));
  const stepShade = shade(stepWidth + .4, .7, .22); stepShade.rotation.y = Math.PI; stepShade.position.set(BOARD_X, .016, .3 + STEP_DEPTH + .32); room.add(stepShade);
  const mat = shaped(post(.92, .92, .035, 48), clay(T.mat), MAT.x, STEP, MAT.z), matInner = shaped(post(.8, .8, .045, 48), LINEN, MAT.x, STEP, MAT.z);
  mat.castShadow = matInner.castShadow = false; room.add(mat, matInner);
  // right of the board: a window with a blossoming branch outside, over a chest with brass fittings, books, a lamp and a jar
  const RIGHT_X = Math.min(W - 1.5, BOARD_X + bay + (W - BOARD_X - bay) / 2);
  if (W > 10) {
    if (T.night) {
      // A round window with the full moon in it.
      const moon = new THREE.Mesh(keep(new THREE.CircleGeometry(.95, 48)), keep(new THREE.MeshStandardMaterial({ roughness: .8, emissive: 0xffffff, emissiveIntensity: 1.1, emissiveMap: painted(256, 256, (ctx, s) => {
        ctx.fillStyle = '#1c2748'; ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = '#ffffff'; for (let i = 0; i < 26; i++) ctx.fillRect((i * 97) % s, (i * 59) % s, 2, 2);
        const glow = ctx.createRadialGradient(s * .56, s * .42, 20, s * .56, s * .42, 110); glow.addColorStop(0, '#fff6c8'); glow.addColorStop(.45, '#f4e3a3'); glow.addColorStop(.5, '#f4e3a355'); glow.addColorStop(1, '#f4e3a300');
        ctx.fillStyle = glow; ctx.fillRect(0, 0, s, s);
        ctx.strokeStyle = '#2a1c14'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(0, s * .8); ctx.quadraticCurveTo(s * .4, s * .7, s * .75, s * .92); ctx.stroke();
      }) })));
      moon.material.map = moon.material.emissiveMap; moon.position.set(RIGHT_X, 3.5, .04);
      const ring = shaped(keep(new THREE.TorusGeometry(.97, .07, 10, 48)), FRAME, RIGHT_X, 3.5, .06); ring.castShadow = false;
      room.add(moon, ring);
    } else if (T.hall) {
      // A door standing open to the garden: trees in soft light over a stone wall with a tiled top.
      const garden = picture(2.1, 1.8, painted(384, 330, (ctx, w, h) => {
        const air = ctx.createLinearGradient(0, 0, 0, h); air.addColorStop(0, '#eaf5ea'); air.addColorStop(1, '#f5f0dc'); ctx.fillStyle = air; ctx.fillRect(0, 0, w, h);
        ctx.filter = 'blur(3px)';
        for (let i = 0; i < 90; i++) { ctx.fillStyle = ['#8cc47a', '#6aa85c', '#a6d38a', '#57954f'][i % 4] + 'cc'; ctx.beginPath(); ctx.arc(rnd() * w, rnd() * h * .58, 14 + rnd() * 22, 0, 7); ctx.fill(); }
        ctx.filter = 'none';
        ctx.fillStyle = '#c4bdac'; ctx.fillRect(0, h * .66, w, h * .14); ctx.fillStyle = '#9d9788'; for (let x = 0; x < w; x += 44) ctx.fillRect(x + (x % 88 ? 0 : 22), h * .66, 2, h * .14);
        ctx.fillStyle = '#4d4a48'; ctx.fillRect(0, h * .62, w, h * .05);
        ctx.fillStyle = '#d6c29c'; ctx.fillRect(0, h * .8, w, h * .2);
        ctx.strokeStyle = css(T.frame); ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.stroke();
      }), .7);
      garden.position.set(RIGHT_X, 3.45, .11); room.add(garden); framed(RIGHT_X, 3.45, 2.1, 1.8);
    } else { const blossomWindow = picture(2.2, 1.8, lattice(2, true), .5); blossomWindow.position.set(RIGHT_X, 3.45, .05); room.add(blossomWindow); framed(RIGHT_X, 3.45, 2.2, 1.8); }
    // the chest: on feet, three doors with ring pulls, brass on its corners
    room.add(shaped(block(2.3, .92, .8, .04), WOOD, RIGHT_X, .1, .62), shaped(block(2.42, .08, .9, .03), WOOD_DARK, RIGHT_X, 1.02, .62));
    for (const x of [-1, 1]) room.add(shaped(block(.14, .12, .7, .02), WOOD_DARK, RIGHT_X + x * 1.02, 0, .62), still3d(shaped(block(.16, .16, .02, .005), BRASS, RIGHT_X + x * 1.06, .84, 1.03)), still3d(shaped(block(.16, .16, .02, .005), BRASS, RIGHT_X + x * 1.06, .12, 1.03)));
    for (const x of [-.72, 0, .72]) room.add(still3d(shaped(block(.6, .56, .03, .01), WOOD_DARK, RIGHT_X + x, .28, 1.025)), still3d(shaped(keep(new THREE.CylinderGeometry(.075, .075, .02, 20).rotateX(Math.PI / 2)), BRASS, RIGHT_X + x, .62, 1.055)), shaped(keep(new THREE.TorusGeometry(.055, .014, 8, 16)), BRASS, RIGHT_X + x, .56, 1.07));
    [T.cushion, 0xe9dcc0, T.mat].forEach((color, index) => room.add(shaped(block(.5 - index * .04, .06, .36, .012), clay(color), RIGHT_X - .7, 1.1 + index * .06, .6)));
    const small = lantern(.34); small.position.set(RIGHT_X + .05, 1.14, .6); room.add(small);
    const tall = vase(1.45); tall.position.set(RIGHT_X + .78, 1.1, .6); room.add(tall);
  }
  // left of the board: the class's notes, pinned on a wooden board
  const NOTES_X = W > 10 ? Math.max(1.5, (BOARD_X - bay) / 2 + .1) : BOARD_X + boardWidth / 2 - .5, NOTES_Y = W > 10 ? 3.1 : BOARD_Y + boardHeight / 2 + .5;
  const NOTE_SPOTS = [[-.36, .2], [0, .2], [.36, .2], [-.36, -.2], [0, -.2], [.36, -.2]];
  if (W > 10) room.add(shaped(block(1.46, 1.2, .07, .02), FRAME, NOTES_X, NOTES_Y - .6, .03), shaped(block(1.32, 1.06, .03, .01), clay(0xdcc596), NOTES_X, NOTES_Y - .53, .075));
  const noteGeometry = keep(new THREE.PlaneGeometry(.3, .3));
  const noteSheets = NOTE_SPOTS.map(([x, y], index) => {
    const sheet = new THREE.Mesh(noteGeometry, clay(0xffe58a)); sheet.position.set(NOTES_X + x * (W > 10 ? 1 : .8), NOTES_Y + y * (W > 10 ? 1 : 0), .13); sheet.rotation.z = (index % 2 ? 1 : -1) * .07; sheet.visible = false; room.add(sheet);
    return sheet;
  });

  // ---- low reading desks and floor cushions, gathered in the middle so the sides stay clear ----
  const deskTop = block(1.5, .06, .74, .025), deskEnd = block(.07, .06, .74, .02), deskSide = block(.08, .47, .6, .02), deskRail = block(1.14, .1, .04, .01);
  const seatPad = block(.88, .13, .76, .06), seatTop = block(.6, .03, .5, .012), bookCover = block(.6, .014, .4, .005), bookPage = block(.28, .024, .36, .008), pencil = keep(new THREE.CylinderGeometry(.011, .011, .26, 6).rotateZ(Math.PI / 2));
  const PENCIL = clay(0xe2b04a);
  function desk() {
    const group = new THREE.Group();
    group.add(shaped(deskTop, WOOD, 0, .47, 0));
    for (const x of [-1, 1]) group.add(shaped(deskEnd, WOOD_DARK, x * .74, .5, 0), shaped(deskSide, WOOD_DARK, x * .6, 0, 0));
    for (const z of [-1, 1]) group.add(shaped(deskRail, WOOD_DARK, 0, .36, z * .27));
    // an open book and a pencil
    group.add(still3d(shaped(bookCover, CUSHION, -.22, .53, .02)), still3d(shaped(bookPage, PAGE, -.365, .54, .02)), still3d(shaped(bookPage, PAGE, -.075, .54, .02)), still3d(shaped(pencil, PENCIL, .38, .545, .1)));
    group.add(shaped(seatPad, CUSHION, 0, 0, .95), still3d(shaped(seatTop, LINEN, 0, .115, .95)));
    return group;
  }
  const gapX = most === 2 ? 2.9 : 2.3;
  // A woven rush mat under the desks, bound in cloth.
  const rugWide = columns * gapX + 1.5, rugDeep = rows * ROW_GAP + .5, rugAt = { x: W / 2, z: FRONT_ROW + (rows - 1) * ROW_GAP / 2 + .5 };
  const binding = new THREE.Mesh(keep(new THREE.PlaneGeometry(rugWide, rugDeep).rotateX(-Math.PI / 2)), clay(T.cushion, { roughness: .95 }));
  const rush = new THREE.Mesh(keep(new THREE.PlaneGeometry(rugWide - .26, rugDeep - .26).rotateX(-Math.PI / 2)), clay(0xffffff, { roughness: .92, map: painted(256, 256, (ctx, s) => {
    ctx.fillStyle = T.rug; ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 4) { ctx.fillStyle = y % 8 ? '#ffffff1c' : '#5a401c1c'; ctx.fillRect(0, y, s, 1.5); }
    for (let x = 0; x < s; x += 64) { ctx.fillStyle = '#5a401c14'; ctx.fillRect(x, 0, 2, s); }
  }, rugWide / 2.2, rugDeep / 2.2) }));
  binding.position.set(rugAt.x, .01, rugAt.z); rush.position.set(rugAt.x, .014, rugAt.z); binding.receiveShadow = rush.receiveShadow = true; room.add(binding, rush);
  const desks = Array.from({ length: seats }, (_, seat) => {
    // Every row is centred on the board. Full rows are set half a step aside from the one in front, so nobody sits right behind another head; a shorter last row falls between them by itself.
    const row = Math.floor(seat / columns), inRow = Math.min(columns, seats - row * columns), aside = rows > 1 && inRow === columns ? (row % 2 ? 1 : -1) * gapX / 4 : 0;
    const at = { x: W / 2 + (seat % columns - (inRow - 1) / 2) * gapX + aside, z: FRONT_ROW + row * ROW_GAP };
    const one = desk(); one.position.set(at.x, 0, at.z); room.add(one);
    return at;
  });
  const standing = (order: number, of: number) => ({ x: W / 2 + (order - (of - 1) / 2) * 1.25, z: D - .6 });
  // The teacher sits on the mat, up on the step by the board, behind a low desk of their own, a little larger than a student's, and facing the class.
  const AT_BOARD = MAT;
  const teacherSeat = desk(); teacherSeat.rotation.y = Math.PI; teacherSeat.scale.setScalar(TEACHER_DESK); teacherSeat.position.set(MAT.x, STEP, MAT.z + .95 * TEACHER_DESK); room.add(teacherSeat);
  const floorAt = (x: number, z: number) => Math.abs(x - BOARD_X) < stepWidth / 2 && z < .3 + STEP_DEPTH ? STEP : 0;
  const walking = (person: RoomPerson) => !person.front && !person.spot && (person.seat === null || !desks[person.seat]);
  const inside = (x: number, z: number) => ({ x: Math.min(W - .8, Math.max(.8, x)), z: Math.min(D - .5, Math.max(1.2, z)) });
  const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  function floorUnder(clientX: number, clientY: number): FloorSpot | null {
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((clientX - box.left) / box.width * 2 - 1, 1 - (clientY - box.top) / box.height * 2), camera);
    if (!ray.ray.intersectPlane(ground, hit) || hit.x < 0 || hit.x > W || hit.z < .3 || hit.z > D) return null;
    const at = inside(hit.x, hit.z);
    return { u: at.x / W, v: at.z / D };
  }

  // ---- people ----
  type Actor = { character: CharacterObject & { scale: { set(x: number, y: number, z: number): void }; userData: CharacterObject['userData'] }; look: string; seat: number | null; spot: FloorSpot | null; motion: string; x: number; z: number; top: number; born: number; measuredAs: boolean | null; settling: boolean | null; since: number; front: boolean };
  const cast = new Map<string, Actor>(), bounds = new THREE.Box3();
  let wanted: RoomPerson[] = [];
  const free = (actor: Actor) => { room.remove(actor.character); actor.character.traverse(part => { if (part.isMesh) part.geometry?.dispose(); }); };
  function setPeople(people: RoomPerson[]) {
    wanted = people;
    const now = performance.now() / 1000, here = new Set(people.map(person => person.id));
    for (const [id, actor] of cast) if (!here.has(id)) { free(actor); cast.delete(id); }
    const onFoot = people.filter(walking);
    for (const person of people) {
      const look = JSON.stringify(person.look ?? null), before = cast.get(person.id);
      const seat = !person.front && person.seat !== null && desks[person.seat] ? person.seat : null;
      const goal = person.front ? AT_BOARD : seat !== null ? { x: desks[seat].x, z: desks[seat].z + .95 } : person.spot ? inside(person.spot.u * W, person.spot.v * D) : standing(onFoot.indexOf(person), onFoot.length);
      if (before && before.look === look) { before.seat = seat; before.spot = person.spot ?? null; before.front = !!person.front; before.motion = person.motion ?? 'idle'; continue; }
      // Everyone in this room has the slim, long-legged build, whatever build they chose: seen from behind in rows, big heads hide the class.
      const figure = kit.makeCharacter(modelLook(kit, { ...(person.look ?? defaultCharacterLook()), body: 'idol' })) as Actor['character'];
      // The figure sets its own size every time it moves, so the smaller size is given to a holder around it.
      const holder = new THREE.Group(); holder.add(figure); holder.userData.pose = figure.userData.pose;
      const character = holder as Actor['character'];
      character.traverse(part => { if (part.isMesh) { (part as { castShadow?: boolean }).castShadow = true; (part as { receiveShadow?: boolean }).receiveShadow = true; } });
      // A new arrival appears where they are; someone whose look changed keeps their place.
      const at = before ?? goal;
      character.scale.set(SMALL, SMALL, SMALL);
      character.position.x = at.x; character.position.z = at.z; character.rotation.y = Math.PI; room.add(character);
      if (before) free(before);
      cast.set(person.id, { character, look, seat, spot: person.spot ?? null, motion: person.motion ?? 'idle', x: at.x, z: at.z, top: 3.3, born: now, measuredAs: null, settling: null, since: 0, front: !!person.front });
    }
  }

  // ---- the view, from behind the back row ----
  let size = { width: 1, height: 1 };
  // Seen from the right of the back row, so the windowed side wall shows and the room has depth. A phone turns less: the room must still fill its narrow screen.
  const corner = new THREE.Vector3();
  function resize() {
    size = { width: canvas.clientWidth || 1, height: canvas.clientHeight || 1 };
    renderer.setSize(size.width, size.height, false);
    const up = Math.cos(PITCH), away = Math.sin(PITCH), wide = size.width / size.height, aim = new THREE.Vector3(W / 2, 1.4, D / 2);
    camera.position.set(aim.x + Math.sin(YAW) * up * 40, aim.y + away * 40, aim.z + Math.cos(YAW) * up * 40); camera.lookAt(aim); camera.updateMatrixWorld();
    // The picture holds the whole room, from the rafters to the near edge of the floor; a little is left for the bar above.
    let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity;
    for (const x of [-.6, W + .1]) for (const y of [-.35, HEIGHT + 1.15]) for (const z of [-.3, D + .3]) {
      corner.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
      left = Math.min(left, corner.x); right = Math.max(right, corner.x); bottom = Math.min(bottom, corner.y); top = Math.max(top, corner.y);
    }
    const half = Math.max((top - bottom) / 2 + .8, ((right - left) / 2 + .5) / wide), across = (left + right) / 2, middle = (top + bottom) / 2 + .35;
    Object.assign(camera, { left: across - half * wide, right: across + half * wide, top: middle + half, bottom: middle - half }); camera.updateProjectionMatrix();
  }
  resize();
  const point = new THREE.Vector3();
  const spot = (place: Place) => {
    if (place.kind === 'person') { const actor = cast.get(place.id); if (!actor) return { x: -999, y: -999 }; point.set(actor.x, actor.top, actor.z); }
    else if (place.kind === 'seat') point.set(desks[place.seat]?.x ?? 0, .7, (desks[place.seat]?.z ?? 0) + .7);
    else if (place.kind === 'board') point.set(BOARD_X + boardWidth / 2 - .7, BOARD_Y - boardHeight / 2 + .35, .2);
    else if (W > 10) point.set(NOTES_X, NOTES_Y - .75, .15);
    else point.set(BOARD_X - boardWidth / 2 + .9, BOARD_Y - boardHeight / 2 + .35, .2);
    point.project(camera);
    return { x: (point.x + 1) / 2 * size.width, y: (1 - point.y) / 2 * size.height };
  };

  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0, last = performance.now() / 1000, stopped = false, driven: { id: string; x: number; z: number } | null = null;
  const api: Classroom3D = {
    seats, setPeople, resize, floor: floorUnder,
    // The keys point across the screen, which is turned from the room.
    steer(id, x, z) { driven = x || z ? { id, x: x * Math.cos(YAW) + z * Math.sin(YAW), z: z * Math.cos(YAW) - x * Math.sin(YAW) } : null; },
    where(id) { const actor = cast.get(id); return actor ? { u: actor.x / W, v: actor.z / D } : null; },
    setBoard(text) { if (text === boardText) return; boardText = text; drawBoard(boardPaper.image.getContext('2d'), 768, 300); boardPaper.needsUpdate = true; },
    setNotes(colors) { noteSheets.forEach((sheet, index) => { sheet.visible = index < colors.length; if (colors[index]) sheet.material.color.set(colors[index]); }); },
    dispose() {
      stopped = true; cancelAnimationFrame(frame);
      for (const actor of cast.values()) free(actor);
      cast.clear(); made.forEach(thing => thing.dispose()); renderer.dispose();
    },
  };
  const air = kit.atmosphere;
  function draw() {
    if (stopped) return;
    frame = requestAnimationFrame(draw);
    if (document.hidden) return;
    const now = performance.now() / 1000, passed = Math.min(.1, now - last); last = now;
    const onFoot = wanted.filter(walking);
    for (const person of wanted) {
      const actor = cast.get(person.id);
      if (!actor) continue;
      const goal = actor.front ? AT_BOARD : actor.seat !== null ? { x: desks[actor.seat].x, z: desks[actor.seat].z + .95 } : actor.spot ? inside(actor.spot.u * W, actor.spot.v * D) : standing(onFoot.indexOf(person), onFoot.length);
      const dx = goal.x - actor.x, dz = goal.z - actor.z, far = Math.hypot(dx, dz), step = WALK * passed;
      const body = actor.character;
      if (driven && driven.id === person.id && !actor.front && actor.seat === null) {
        // Steered by the keys: it walks where they point and stays where it stops.
        const long = Math.hypot(driven.x, driven.z), at = inside(actor.x + driven.x / long * step, actor.z + driven.z / long * step);
        actor.x = at.x; actor.z = at.z; actor.spot = { u: at.x / W, v: at.z / D };
        body.rotation.y = Math.atan2(driven.x, driven.z); body.position.y = floorAt(actor.x, actor.z); body.userData.pose('walk', now);
      } else if (far > .02 && !still.matches) {
        // Walking to a desk or back to the door.
        actor.x += dx / far * Math.min(far, step); actor.z += dz / far * Math.min(far, step);
        body.rotation.y = Math.atan2(dx, dz); body.position.y = floorAt(actor.x, actor.z); body.userData.pose('walk', now);
      } else {
        actor.x = goal.x; actor.z = goal.z; // Someone who walked somewhere keeps looking the way they came; at a desk or waiting at the back they face the board.
        if (actor.front) body.rotation.y = 0; else if (actor.seat !== null || !actor.spot) body.rotation.y = Math.PI;
        // The figure lowers itself to sit; made smaller it would sink into the cushion, so it is lifted by what it lost.
        const seated = actor.front || actor.seat !== null;
        body.position.y = seated ? (actor.front ? STEP + .13 * (TEACHER_DESK - 1) : 0) + .45 * (1 - SMALL) : floorAt(actor.x, actor.z);
        body.userData.pose(seated ? 'sit' : actor.motion === 'sit' ? 'idle' : actor.motion, still.matches ? 2 : now - actor.born);
        // The name tag sits on the head: measured once the figure has settled into standing or sitting.
        const sitting = seated;
        if (actor.measuredAs !== sitting) {
          if (actor.settling !== sitting) { actor.settling = sitting; actor.since = now; }
          if (now - actor.since > .4) { actor.top = bounds.setFromObject(body).max.y; actor.measuredAs = sitting; }
        }
      }
      body.position.x = actor.x; body.position.z = actor.z;
    }
    // In the moonlit room the figures take the blue of the night and the warm light of the lanterns by the board.
    // The light of the place is shared by every screen that draws a figure: it is set for this picture and put back after it.
    if (T.night) { air.tint.value.setRGB(.74, .74, .88); air.lamp.value.setRGB(.55, .33, .13); air.from.value.set(0, 1.1, -2.2).normalize(); }
    renderer.render(scene, camera);
    if (T.night) { air.tint.value.setRGB(1, 1, 1); air.lamp.value.setRGB(0, 0, 0); }
    api.onFrame?.(spot);
  }
  frame = requestAnimationFrame(draw);
  return api;
}
