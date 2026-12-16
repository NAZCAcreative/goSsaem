// A first try at "my room": one room and three pieces of furniture, all shaped in code like the campus character.
// Furniture sits on a grid of cells, can be dragged to another cell and turned, and the layout is kept on this device.
import { CHOICES, makeCharacter, THREE } from '../avatar-best/clay3d.js';

const CELL = 1.2, SIZE = 6, ROOM = CELL * SIZE, WALL = 4.4;
const KEY = 'gossaem-miniroom-proto-1';

// ---- clay: matte, softly lit shapes with rounded edges ----
const clay = (color, more = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: .86, sheen: .45, sheenRoughness: .6, sheenColor: 0xfff4e6, ...more });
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
  const made = new THREE.ExtrudeGeometry(outline, { depth: h - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 5, curveSegments: 8 });
  made.rotateX(-Math.PI / 2); made.translate(0, r, 0);
  return made;
}
const post = (top, bottom, h) => new THREE.CylinderGeometry(top, bottom, h, 20).translate(0, h / 2, 0);
const ball = (rx, ry, rz) => new THREE.SphereGeometry(1, 28, 20).scale(rx, ry, rz);

// ---- furniture: each is built around the middle of its footprint, facing +z, with its back to -z ----
function desk() {
  const group = new THREE.Group(), wood = clay(0xd9a86c), dark = clay(0xb98249);
  group.add(shaped(block(2.25, .13, 1.02, .06), wood, 0, 1.12, 0));
  for (const [x, z] of [[-1, -.4], [1, -.4], [-1, .4], [1, .4]]) group.add(shaped(post(.065, .05, 1.13), dark, x, 0, z));
  group.add(shaped(block(.78, .42, .86, .06), wood, .64, .7, 0));
  group.add(shaped(ball(.05, .05, .03), clay(0xf6e7c8), .64, .9, .44));
  // a stack of books
  group.add(shaped(block(.5, .09, .36, .03), clay(0x4f8f76), -.62, 1.25, -.12));
  const book = shaped(block(.44, .08, .33, .03), clay(0xe58b6b), -.6, 1.34, -.1); book.rotation.y = .22; group.add(book);
  // a lamp
  const brass = clay(0xe2b24a, { roughness: .45, metalness: .35 });
  group.add(shaped(post(.16, .19, .05), brass, .66, 1.25, -.2));
  const arm = shaped(post(.022, .022, .62), brass, .66, 1.29, -.2); arm.rotation.z = .22; group.add(arm);
  const shade = shaped(new THREE.CylinderGeometry(.11, .26, .26, 24, 1, true), clay(0xfff1c9, { side: THREE.DoubleSide, emissive: 0xffd98a, emissiveIntensity: .45 }), .5, 1.93, -.2);
  shade.rotation.z = .22; group.add(shade);
  // a cup with a pencil
  group.add(shaped(post(.085, .07, .17), clay(0x7fb7d6), .02, 1.25, -.26));
  const pencil = shaped(post(.014, .014, .26), clay(0xf2c94c), .03, 1.3, -.26); pencil.rotation.z = -.24; group.add(pencil);
  return group;
}
function bed() {
  const group = new THREE.Group(), wood = clay(0xcf9d63);
  group.add(shaped(block(2.2, .34, 3.36, .1), wood, 0, .08, 0));
  group.add(shaped(block(2.2, 1.05, .2, .1), wood, 0, .08, -1.6));
  for (const [x, z] of [[-.95, -1.5], [.95, -1.5], [-.95, 1.5], [.95, 1.5]]) group.add(shaped(post(.08, .06, .1), clay(0xa9773f), x, 0, z));
  group.add(shaped(block(2.04, .3, 3.1, .14), clay(0xfffaf0), 0, .38, .05));
  const pillow = shaped(ball(.62, .17, .36), clay(0xfff6e6), 0, .78, -1.05); group.add(pillow);
  group.add(shaped(block(2.14, .2, 2.05, .1), clay(0xf2a7a0), 0, .58, .62));
  group.add(shaped(block(2.16, .12, .4, .06), clay(0xfde3d6), 0, .7, -.36));
  for (const x of [-.6, 0, .6]) group.add(shaped(ball(.09, .03, .09), clay(0xfff6e6), x, .785, .7));
  return group;
}
function plant() {
  const group = new THREE.Group(), leaf = clay(0x5fa26b), deep = clay(0x3f8558);
  group.add(shaped(post(.34, .25, .5), clay(0xe38d62), 0, 0, 0));
  group.add(shaped(new THREE.TorusGeometry(.34, .05, 12, 28).rotateX(Math.PI / 2), clay(0xec9d75), 0, .5, 0));
  group.add(shaped(post(.3, .3, .04), clay(0x6b4a34), 0, .47, 0));
  const count = 8;
  for (let i = 0; i < count; i++) {
    const turn = i / count * Math.PI * 2 + (i % 2) * .3, tall = i % 2 ? 1.5 : 1.05, reach = i % 2 ? .3 : .5;
    const stem = new THREE.Group(); stem.position.y = .5; stem.rotation.y = turn;
    const stalk = shaped(post(.022, .03, tall), deep); stalk.rotation.z = -reach * .7; stem.add(stalk);
    const blade = shaped(ball(.3, .035, .2), i % 2 ? leaf : deep, Math.sin(reach * .7) * tall + .2, Math.cos(reach * .7) * tall, 0);
    blade.rotation.z = -.5 - reach * .6; stem.add(blade);
    group.add(stem);
  }
  return group;
}
const FURNITURE = {
  bed: { name: '침대', w: 2, d: 3, build: bed },
  desk: { name: '책상', w: 2, d: 1, build: desk },
  plant: { name: '화분', w: 1, d: 1, build: plant },
  me: { name: '나', w: 1, d: 1 },
};
const START = [
  { id: 'bed', x: 0, z: 0, turn: 0 }, { id: 'desk', x: 3, z: 0, turn: 0 },
  { id: 'plant', x: 0, z: 4, turn: 0 }, { id: 'me', x: 3, z: 3, turn: 0 },
];

// ---- wallpaper and flooring, painted onto small canvases ----
function painted(size, draw, repeatX, repeatY) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const texture = new THREE.CanvasTexture(canvas); texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(repeatX, repeatY);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  return texture;
}
const WALLS = [
  { name: '크림 줄무늬', chip: '#f6e6c6', base: '#f8ead0', line: '#f1dcb6' },
  { name: '벚꽃 분홍', chip: '#f7d3cf', base: '#f9dcd8', line: '#f4c9c4' },
  { name: '새싹 연두', chip: '#d5e8c8', base: '#dcecd0', line: '#cbe1bb' },
  { name: '하늘', chip: '#cfe3ee', base: '#d8e9f2', line: '#c5dcea' },
];
const wallTexture = wall => painted(128, (ctx, s) => {
  ctx.fillStyle = wall.base; ctx.fillRect(0, 0, s, s);
  ctx.fillStyle = wall.line; ctx.fillRect(0, 0, s / 2, s);
}, 9, 1);
const FLOORS = [
  { name: '밝은 마루', chip: '#e2b77e', kind: 'wood', a: '#e6bd86', b: '#dcae74', gap: '#c3945c' },
  { name: '짙은 마루', chip: '#a9774a', kind: 'wood', a: '#b28152', b: '#a37245', gap: '#875b34' },
  { name: '체크 타일', chip: '#f3ece0', kind: 'check', a: '#f7f1e6', b: '#d9e6dc' },
  { name: '포근한 카펫', chip: '#ead0c8', kind: 'plain', a: '#efd8d0' },
];
const floorTexture = floor => floor.kind === 'wood' ? painted(256, (ctx, s) => {
  for (let row = 0; row < 4; row++) {
    ctx.fillStyle = row % 2 ? floor.a : floor.b; ctx.fillRect(0, row * s / 4, s, s / 4);
    ctx.fillStyle = floor.gap; ctx.fillRect(0, row * s / 4, s, 3);
    ctx.fillRect((row * 97 + 40) % s, row * s / 4, 3, s / 4);
  }
}, 2, 3) : floor.kind === 'check' ? painted(128, (ctx, s) => {
  ctx.fillStyle = floor.a; ctx.fillRect(0, 0, s, s);
  ctx.fillStyle = floor.b; ctx.fillRect(0, 0, s / 2, s / 2); ctx.fillRect(s / 2, s / 2, s / 2, s / 2);
}, SIZE / 2, SIZE / 2) : painted(64, (ctx, s) => {
  ctx.fillStyle = floor.a; ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 260; i++) { ctx.fillStyle = i % 2 ? '#ffffff22' : '#00000010'; ctx.fillRect(Math.random() * s, Math.random() * s, 2, 2); }
}, 8, 8);

// ---- the stage ----
const canvas = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 200);
const middle = new THREE.Vector3(ROOM / 2, 1.5, ROOM / 2);
scene.add(new THREE.HemisphereLight(0xfff3e4, 0xc2a090, 1.05));
const key = new THREE.DirectionalLight(0xfff1dc, 2.0); key.position.set(ROOM / 2 + 7, 17, ROOM / 2 + 3); key.target.position.copy(middle); scene.add(key, key.target);
key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 9; key.shadow.bias = -.0006; key.shadow.normalBias = .03;
Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9 });
const fill = new THREE.DirectionalLight(0xdfe9ff, .5); fill.position.set(2, 5, 14); scene.add(fill);

const room = new THREE.Group(); scene.add(room);
// Walls glow a little with their own paper, so the colour chosen is the colour seen whatever the light's angle.
const floorMaterial = clay(0xffffff), wallMaterial = clay(0xffffff, { emissive: 0xffffff, emissiveIntensity: .42 }), trim = clay(0xfffaf0);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM, ROOM).rotateX(-Math.PI / 2), floorMaterial);
floor.position.set(ROOM / 2, 0, ROOM / 2); floor.receiveShadow = true; room.add(floor);
room.add(shaped(block(ROOM + .5, .3, ROOM + .5, .12), clay(0xc9a877), ROOM / 2 - .25, -.31, ROOM / 2 - .25));
const backWall = new THREE.Mesh(new THREE.PlaneGeometry(ROOM, WALL), wallMaterial); backWall.position.set(ROOM / 2, WALL / 2, 0); backWall.receiveShadow = true;
const sideWall = new THREE.Mesh(new THREE.PlaneGeometry(ROOM, WALL), wallMaterial); sideWall.position.set(0, WALL / 2, ROOM / 2); sideWall.rotation.y = Math.PI / 2; sideWall.receiveShadow = true;
room.add(backWall, sideWall);
// wall ends, skirting and the corner post, so the room reads as a solid model
room.add(shaped(block(ROOM + .25, WALL + .1, .25, .08), trim, ROOM / 2 - .125, 0, -.13), shaped(block(.25, WALL + .1, ROOM, .08), trim, -.13, 0, ROOM / 2));
room.add(shaped(block(ROOM, .26, .06, .025), trim, ROOM / 2, 0, .03), shaped(block(.06, .26, ROOM, .025), trim, .03, 0, ROOM / 2));
// a window on the side wall
const sky = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.7), new THREE.MeshBasicMaterial({ map: painted(128, (ctx, s) => {
  const fade = ctx.createLinearGradient(0, 0, 0, s); fade.addColorStop(0, '#8fd0f4'); fade.addColorStop(1, '#e4f6fb'); ctx.fillStyle = fade; ctx.fillRect(0, 0, s, s);
  ctx.fillStyle = '#ffffffee'; for (const [x, y, r] of [[34, 44, 15], [52, 38, 19], [72, 46, 14], [92, 86, 11], [106, 82, 14]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
}, 1, 1) }));
sky.position.set(.02, 2.55, 4.2); sky.rotation.y = Math.PI / 2; room.add(sky);
const frameWood = clay(0xfffaf0);
for (const [y, z, h, d] of [[1.62, 4.2, .12, 2.14], [3.4, 4.2, .12, 2.14], [1.62, 3.19, 1.9, .12], [1.62, 5.21, 1.9, .12], [1.62, 4.2, 1.9, .07], [2.5, 4.2, .07, 2.1]]) room.add(shaped(block(.12, h, d, .03), frameWood, .06, y, z));
room.add(shaped(block(.3, .08, 2.3, .03), frameWood, .15, 1.56, 4.2));
// the student card, framed on the back wall
const card = new THREE.Mesh(new THREE.PlaneGeometry(1.15, .76), new THREE.MeshBasicMaterial({ map: painted(256, (ctx, s) => {
  ctx.fillStyle = '#fffdf6'; ctx.fillRect(0, 0, s, s); ctx.fillStyle = '#2c5a45'; ctx.fillRect(0, 0, s, 62);
  ctx.fillStyle = '#fff'; ctx.font = '800 30px sans-serif'; ctx.fillText('고쌤 학교 학생증', 16, 43);
  ctx.fillStyle = '#f2d9b8'; ctx.fillRect(18, 86, 84, 130); ctx.fillStyle = '#23382c'; ctx.font = '800 40px sans-serif'; ctx.fillText('미아', 122, 136);
  ctx.fillStyle = '#6c7a5e'; ctx.font = '700 22px sans-serif'; ctx.fillText('No. 2026-0162', 122, 180); ctx.fillStyle = '#d9534f'; ctx.beginPath(); ctx.arc(214, 212, 22, 0, 7); ctx.fill();
}, 1, 1) }));
card.position.set(5.6, 2.75, .05); room.add(card);
for (const [x, y, w, h] of [[5.6, 2.33, 1.31, .08], [5.6, 3.13, 1.31, .08], [4.99, 2.33, .08, .88], [6.21, 2.33, .08, .88]]) room.add(shaped(block(w, h, .07, .025), clay(0xcf9d63), x, y, .04));

// ---- the layout ----
let saved = null;
try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* Start from the first layout. */ }
const state = saved && Array.isArray(saved.items) ? saved : { wall: 0, floor: 0, items: START };
const items = [];
const span = item => item.turn % 2 ? { w: FURNITURE[item.id].d, d: FURNITURE[item.id].w } : { w: FURNITURE[item.id].w, d: FURNITURE[item.id].d };
function settle(item) {
  const { w, d } = span(item);
  item.group.position.set((item.x + w / 2) * CELL, 0, (item.z + d / 2) * CELL);
  // The character starts turned toward the open corner, where the viewer is.
  item.group.rotation.y = -item.turn * Math.PI / 2 + (item.id === 'me' ? Math.PI / 4 : 0);
}
/** A place is free when it is inside the room and no other piece stands on any of its cells. */
function fits(item, x, z, turn = item.turn) {
  const { w, d } = span({ id: item.id, turn });
  if (x < 0 || z < 0 || x + w > SIZE || z + d > SIZE) return false;
  return items.every(other => { if (other === item) return true; const o = span(other); return x + w <= other.x || other.x + o.w <= x || z + d <= other.z || other.z + o.d <= z; });
}
function lay(list) {
  for (const item of items) scene.remove(item.group);
  items.length = 0;
  for (const entry of list) {
    if (!FURNITURE[entry.id]) continue;
    const group = entry.id === 'me'
      ? makeCharacter({ gender: 'f', face: 'round', skin: CHOICES.skin[0], hair: 'bob', hairColor: CHOICES.hairColor[0], eyes: 'round', eyeColor: CHOICES.eyeColor[0], brows: 'soft', outfit: 'hanbokSkirt', palette: CHOICES.palette[0], hat: null, glasses: null, bag: null })
      : FURNITURE[entry.id].build();
    if (entry.id === 'me') group.traverse(part => { if (part.isMesh) { part.castShadow = true; part.receiveShadow = true; } });
    const item = { id: entry.id, x: entry.x, z: entry.z, turn: entry.turn || 0, group };
    group.traverse(part => { part.userData.item = item; });
    items.push(item); scene.add(group); settle(item);
  }
}
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ wall: state.wall, floor: state.floor, items: items.map(({ id, x, z, turn }) => ({ id, x, z, turn })) })); } catch { /* Kept for this visit only. */ } };

// ---- choosing, dragging and turning ----
const mark = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x4fae7a, transparent: true, opacity: .4, depthWrite: false }));
mark.position.y = .012; mark.visible = false; scene.add(mark);
const turnButton = document.getElementById('turn');
let chosen = null, drag = null;
function showMark(item, x = item.x, z = item.z, ok = true) {
  const { w, d } = span(item);
  mark.visible = true; mark.scale.set(w * CELL - .08, 1, d * CELL - .08); mark.position.set((x + w / 2) * CELL, .012, (z + d / 2) * CELL);
  mark.material.color.set(ok ? 0x4fae7a : 0xd9534f);
}
function choose(item) {
  chosen = item; mark.visible = false;
  turnButton.disabled = !item; turnButton.textContent = item ? FURNITURE[item.id].name + ' 돌리기' : '돌리기';
  if (item) showMark(item);
}
const ray = new THREE.Raycaster(), pointer = new THREE.Vector2(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), spot = new THREE.Vector3();
function aimAt(event) {
  const box = canvas.getBoundingClientRect();
  pointer.set((event.clientX - box.left) / box.width * 2 - 1, -((event.clientY - box.top) / box.height) * 2 + 1);
  ray.setFromCamera(pointer, camera);
}
canvas.addEventListener('pointerdown', event => {
  aimAt(event);
  const hit = ray.intersectObjects(items.map(item => item.group), true)[0], item = hit?.object.userData.item;
  choose(item ?? null);
  if (!item || !ray.ray.intersectPlane(ground, spot)) return;
  const { w, d } = span(item);
  drag = { item, dx: spot.x - (item.x + w / 2) * CELL, dz: spot.z - (item.z + d / 2) * CELL, x: item.x, z: item.z, ok: true };
  canvas.setPointerCapture(event.pointerId); canvas.classList.add('dragging');
});
canvas.addEventListener('pointermove', event => {
  if (!drag) return;
  aimAt(event);
  if (!ray.ray.intersectPlane(ground, spot)) return;
  const { w, d } = span(drag.item);
  drag.x = Math.max(0, Math.min(SIZE - w, Math.round((spot.x - drag.dx) / CELL - w / 2)));
  drag.z = Math.max(0, Math.min(SIZE - d, Math.round((spot.z - drag.dz) / CELL - d / 2)));
  drag.ok = fits(drag.item, drag.x, drag.z);
  drag.item.group.position.set((drag.x + w / 2) * CELL, .18, (drag.z + d / 2) * CELL);
  showMark(drag.item, drag.x, drag.z, drag.ok);
});
function drop() {
  if (!drag) return;
  if (drag.ok) { drag.item.x = drag.x; drag.item.z = drag.z; keep(); }
  settle(drag.item); showMark(drag.item);
  drag = null; canvas.classList.remove('dragging');
}
canvas.addEventListener('pointerup', drop);
canvas.addEventListener('pointercancel', drop);
/** Turns the chosen piece a quarter. If it no longer fits where it stands, the nearest free place is taken. */
function turn() {
  if (!chosen) return;
  const next = (chosen.turn + 1) % 4;
  let best = null;
  for (let x = 0; x < SIZE; x++) for (let z = 0; z < SIZE; z++) {
    if (!fits(chosen, x, z, next)) continue;
    const far = Math.abs(x - chosen.x) + Math.abs(z - chosen.z);
    if (!best || far < best.far) best = { x, z, far };
  }
  if (!best) return;
  Object.assign(chosen, { x: best.x, z: best.z, turn: next }); settle(chosen); showMark(chosen); keep();
}
turnButton.addEventListener('click', turn);
window.addEventListener('keydown', event => { if (event.key === 'r' || event.key === 'R') turn(); });

// ---- wallpaper, flooring, reset ----
function chips(holder, list, field, apply) {
  const buttons = list.map((option, index) => {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'swatch'; button.title = option.name; button.setAttribute('aria-label', option.name);
    button.innerHTML = '<i style="background:' + option.chip + '"></i>';
    button.addEventListener('click', () => { state[field] = index; paint(); keep(); });
    holder.append(button);
    return button;
  });
  const paint = () => { apply(list[state[field]] ?? list[0]); buttons.forEach((button, index) => button.setAttribute('aria-pressed', String(index === state[field]))); };
  paint();
  return paint;
}
const paintWall = chips(document.getElementById('walls'), WALLS, 'wall', wall => { wallMaterial.map?.dispose(); wallMaterial.map = wallMaterial.emissiveMap = wallTexture(wall); wallMaterial.needsUpdate = true; });
const paintFloor = chips(document.getElementById('floors'), FLOORS, 'floor', option => { floorMaterial.map?.dispose(); floorMaterial.map = floorTexture(option); floorMaterial.needsUpdate = true; });
document.getElementById('reset').addEventListener('click', () => { state.wall = 0; state.floor = 0; lay(START); choose(null); paintWall(); paintFloor(); keep(); });
lay(state.items);

// ---- the view: looked at from the open corner, sized so the whole room fits ----
function frame() {
  const width = window.innerWidth, height = window.innerHeight, wide = width / height;
  renderer.setSize(width, height, false);
  const half = Math.max(5.6, 6.4 / wide);
  Object.assign(camera, { left: -half * wide, right: half * wide, top: half, bottom: -half }); camera.updateProjectionMatrix();
  camera.position.set(middle.x + 30, middle.y + 24.5 - (wide < 1 ? .6 : 0), middle.z + 30); camera.lookAt(middle.x, middle.y - (wide < 1 ? .6 : 0), middle.z);
}
window.addEventListener('resize', frame); frame();
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const time = clock.getElapsedTime();
  for (const item of items) if (item.id === 'me') item.group.userData.pose(drag?.item === item ? 'walk' : 'idle', time);
  renderer.render(scene, camera);
});
