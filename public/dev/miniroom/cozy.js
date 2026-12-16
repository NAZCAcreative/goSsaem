// "My room" with friends over: a room big enough for four to sit round a low table and talk face to face.
// Everything is shaped in code, like the campus character. Furniture stands on a grid, can be dragged and turned,
// and the people at the table move with it. A picture frame floats above each of them for their camera.
import { THREE, CHOICES, makeCharacter, CELL, SIZE, KEY, FURNITURE, START, canvas, renderer, scene, camera, middle, hemi, key, fill, lit, sky, skyDay, skyNight, neonLight } from './room-kit.js';

// ---- people: me and two friends, sitting round the table ----
const pick = (list, wanted, fallback) => list.includes(wanted) ? wanted : fallback;
const person = (name, look) => ({ name, look: { gender: 'f', face: 'round', skin: CHOICES.skin[0], hair: 'bob', hairColor: CHOICES.hairColor[0], eyes: 'round', eyeColor: CHOICES.eyeColor[0], brows: 'soft', outfit: 'hanbokSkirt', palette: CHOICES.palette[0], hat: null, glasses: null, bag: null, ...look } });
const PEOPLE = [
  person('미아', { outfit: pick(CHOICES.outfit, 'cardigan', 'hanbokSkirt'), palette: CHOICES.palette[3] }),
  person('유키', { hair: pick(CHOICES.hair, 'ponytail', 'bob'), hairColor: CHOICES.hairColor[1], skin: CHOICES.skin[1], outfit: pick(CHOICES.outfit, 'sailor', 'hanbokSkirt'), palette: CHOICES.palette[2] }),
  person('루카스', { gender: 'm', hair: pick(CHOICES.hair, 'comma', 'bob'), hairColor: CHOICES.hairColor[2], skin: CHOICES.skin[4], eyes: pick(CHOICES.eyes, 'wide', 'round'), brows: pick(CHOICES.brows, 'straight', 'soft'), outfit: pick(CHOICES.outfit, 'cropTee', 'hanbokSkirt'), palette: CHOICES.palette[5] }),
];
const SEAT_OF = [0, 1, 3];   // the far cushion is mine; friends take the two beside it, and the near one stays free

// ---- the layout ----
let saved = null;
try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* Start from the first layout. */ }
const items = [], guests = [];
const span = item => item.turn % 2 ? { w: FURNITURE[item.id].d, d: FURNITURE[item.id].w } : { w: FURNITURE[item.id].w, d: FURNITURE[item.id].d };
function settle(item) {
  const { w, d } = span(item);
  item.group.position.set((item.x + w / 2) * CELL, 0, (item.z + d / 2) * CELL);
  item.group.rotation.y = -item.turn * Math.PI / 2;
}
function fits(item, x, z, turn = item.turn) {
  const { w, d } = span({ id: item.id, turn });
  if (x < 0 || z < 0 || x + w > SIZE || z + d > SIZE) return false;
  return items.every(other => { if (other === item) return true; const o = span(other); return x + w <= other.x || other.x + o.w <= x || z + d <= other.z || other.z + o.d <= z; });
}
function lay(list) {
  for (const item of items) scene.remove(item.group);
  items.length = 0; guests.length = 0;
  for (const entry of list) {
    if (!FURNITURE[entry.id]) continue;
    const group = FURNITURE[entry.id].build(), item = { id: entry.id, x: entry.x, z: entry.z, turn: entry.turn || 0, group };
    if (entry.id === 'table') PEOPLE.forEach((who, index) => {
      const seat = group.userData.seats[SEAT_OF[index]], body = makeCharacter(who.look);
      body.traverse(part => { if (part.isMesh) { part.castShadow = true; part.receiveShadow = true; } });
      body.position.set(seat.x, -.12, seat.z); body.rotation.y = seat.turn;
      group.add(body); guests.push({ ...who, body, friend: index > 0 });
    });
    group.traverse(part => { part.userData.item = item; });
    items.push(item); scene.add(group); settle(item);
  }
}
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(items.map(({ id, x, z, turn }) => ({ id, x, z, turn })))); } catch { /* Kept for this visit only. */ } };
lay(Array.isArray(saved) && saved.length === START.length ? saved : START);

// ---- choosing, dragging and turning ----
const mark = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x4fae7a, transparent: true, opacity: .4, depthWrite: false }));
mark.visible = false; scene.add(mark);
const turnButton = document.getElementById('turn');
let chosen = null, drag = null;
function showMark(item, x = item.x, z = item.z, ok = true) {
  const { w, d } = span(item);
  mark.visible = true; mark.scale.set(w * CELL - .08, 1, d * CELL - .08); mark.position.set((x + w / 2) * CELL, .075, (z + d / 2) * CELL);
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
  const hit = ray.intersectObjects(items.map(item => item.group), true).find(found => found.object.visible && found.object.parent?.visible !== false), item = hit?.object.userData.item;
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
  drag.item.group.position.set((drag.x + w / 2) * CELL, .16, (drag.z + d / 2) * CELL);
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
document.getElementById('reset').addEventListener('click', () => { lay(START); choose(null); keep(); faces.forEach(face => { face.shot = false; }); showGuests(); });

// ---- the view ----
function frame3d() {
  const width = window.innerWidth, height = window.innerHeight, wide = width / height;
  renderer.setSize(width, height, false);
  const half = Math.max(7.6, 8.4 / wide);
  Object.assign(camera, { left: -half * wide, right: half * wide, top: half, bottom: -half }); camera.updateProjectionMatrix();
  camera.position.set(middle.x + 30, middle.y + 24.5, middle.z + 30); camera.lookAt(middle);
}
window.addEventListener('resize', frame3d); frame3d();

// ---- faces: one frame above each person. Mine can show this device's camera; a friend's shows a still of them. ----
const holder = document.getElementById('faces');
const faces = PEOPLE.map((who, index) => {
  const box = document.createElement('div'); box.className = 'face'; box.hidden = true;
  const still = document.createElement('img'); still.alt = '';
  const label = document.createElement('p'); label.innerHTML = '<span></span><i><b></b><b></b><b></b></i>'; label.firstChild.textContent = index ? who.name : who.name + ' (나)';
  box.append(still, label);
  if (!index) {
    const camButton = document.createElement('button'); camButton.type = 'button'; camButton.textContent = '내 카메라 켜기';
    camButton.addEventListener('click', async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240 } });
        const video = document.createElement('video'); video.autoplay = true; video.muted = true; video.playsInline = true; video.srcObject = stream;
        still.replaceWith(video); camButton.remove();
      } catch { camButton.textContent = '카메라를 쓸 수 없어요'; camButton.disabled = true; }
    });
    box.append(camButton);
  }
  holder.append(box);
  return { box, still, shot: false };
});
/** Takes a close picture of one person's face from the front, to stand in for their camera. */
const closeUp = new THREE.OrthographicCamera(-1.24, 1.24, .93, -.93, .05, 50), head = new THREE.Vector3(), front = new THREE.Vector3();
function snapshot(guest) {
  guest.body.getWorldPosition(head); head.y += 1.72;
  guest.body.getWorldDirection(front);
  // The camera stands between the face and the table, so nothing on the table or across it gets in the way.
  closeUp.position.copy(head).addScaledVector(front, 1.45).add(new THREE.Vector3(0, .22, 0)); closeUp.lookAt(head);
  const size = renderer.getSize(new THREE.Vector2()), ratio = renderer.getPixelRatio();
  renderer.setPixelRatio(1); renderer.setSize(264, 198, false); mark.visible = false;
  scene.background = new THREE.Color(state.night ? 0x4a4468 : 0xf7e6cf);
  renderer.render(scene, closeUp);
  scene.background = null;
  const url = canvas.toDataURL('image/jpeg', .86);
  renderer.setPixelRatio(ratio); renderer.setSize(size.x, size.y, false); if (chosen) mark.visible = true;
  return url;
}
const state = { friends: true, video: true, night: false };
function showGuests() { guests.forEach(guest => { guest.body.visible = !guest.friend || state.friends; }); }
const friendsButton = document.getElementById('friends'), videoButton = document.getElementById('video'), nightButton = document.getElementById('night');
friendsButton.addEventListener('click', () => {
  state.friends = !state.friends; friendsButton.setAttribute('aria-pressed', String(state.friends));
  friendsButton.textContent = state.friends ? '친구 2명 놀러 옴' : '친구 부르기'; showGuests();
});
videoButton.addEventListener('click', () => { state.video = !state.video; videoButton.setAttribute('aria-pressed', String(state.video)); });
function mood() {
  document.body.toggleAttribute('data-night', state.night);
  hemi.intensity = state.night ? .34 : 1.05; hemi.color.set(state.night ? 0x8fa0d8 : 0xfff3e4);
  key.intensity = state.night ? .22 : 2.0; key.color.set(state.night ? 0xa9b8ff : 0xfff1dc); fill.intensity = state.night ? .16 : .5;
  for (const [material, day, night] of lit) material.emissiveIntensity = state.night ? night : day;
  for (const item of items) if (item.group.userData.light) item.group.userData.light.intensity = state.night ? 26 : 0;
  neonLight.intensity = state.night ? 9 : 0; sky.material.map = state.night ? skyNight : skyDay;
  faces.forEach(face => { face.shot = false; });
}
nightButton.addEventListener('click', () => { state.night = !state.night; nightButton.setAttribute('aria-pressed', String(state.night)); mood(); });
mood();

const clock = new THREE.Clock(), at = new THREE.Vector3();
let mineX = 0;
let talker = 1, nextTalk = 2;
renderer.setAnimationLoop(() => {
  const time = clock.getElapsedTime();
  if (time > nextTalk) { talker = (talker + 1 + Math.floor(Math.random() * 2)) % guests.length; nextTalk = time + 2.2 + Math.random() * 2; }
  guests.forEach(guest => guest.body.userData.pose('sit', time));
  // Stills are taken once everyone has settled into their seat, and again after the light changes.
  if (time > 1.4) guests.forEach((guest, index) => { const face = faces[index]; if (!face.shot && guest.body.visible) { face.still.src = snapshot(guest); face.shot = true; } });
  renderer.render(scene, camera);
  guests.forEach((guest, index) => {
    const face = faces[index], shown = state.video && guest.body.visible && !drag;
    face.box.hidden = !shown; if (!shown) return;
    // Mine floats above my head; a friend's stands off to their own side, so the three never cover each other or the table.
    guest.body.getWorldPosition(at); at.y += index ? 1.5 : 2.6; at.project(camera);
    const x = (at.x + 1) / 2 * window.innerWidth, aside = index ? Math.sign(x - mineX || (index === 1 ? -1 : 1)) * face.box.offsetWidth * .95 : 0;
    if (!index) mineX = x;
    face.box.style.transform = 'translate(' + (x + aside).toFixed(1) + 'px,' + ((1 - at.y) / 2 * window.innerHeight).toFixed(1) + 'px)';
    face.box.toggleAttribute('data-talking', talker === index && (index === 0 || state.friends));
  });
});
