// A class seen from the back row: the teacher at a lectern beside the board, classmates in two rows with their names
// over their heads, and everyone's camera down the side. One desk is free. Built on the same classroom as classroom.js.
import { THREE, CHOICES, makeCharacter, clay, shaped, block, post, ball, puck, painted, picture, pottedLeaves, canvas, renderer, scene, camera, key, room as cosyRoom } from './room-kit.js';

cosyRoom.visible = false;   // the shared stage comes with the bedroom; this page builds a classroom on it instead
const W = 14, D = 11.4, WALL = 5.2;
const WOOD = clay(0xd9a86c), WOOD_DARK = clay(0xb98249), CREAM = clay(0xfffaf0), SAGE = clay(0xa9cfa8), STEEL = clay(0x9aa7a0, { roughness: .5, metalness: .3 });
const school = new THREE.Group(); scene.add(school);
key.position.set(W / 2 + 8, 19, D / 2 + 4); key.target.position.set(W / 2, 1.5, D / 2);
Object.assign(key.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13 }); key.shadow.camera.updateProjectionMatrix();

// ---- the room: a wooden floor, green-panelled walls, a row of windows down one side ----
const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), clay(0xffffff, { map: painted(256, 256, (ctx, s) => {
  for (let row = 0; row < 4; row++) { ctx.fillStyle = row % 2 ? '#e3bd8a' : '#d9af7a'; ctx.fillRect(0, row * s / 4, s, s / 4); ctx.fillStyle = '#c0935d'; ctx.fillRect(0, row * s / 4, s, 3); ctx.fillRect((row * 97 + 40) % s, row * s / 4, 3, s / 4); }
}, 4, 5) }));
floor.position.set(W / 2, 0, D / 2); floor.receiveShadow = true; school.add(floor);
school.add(shaped(block(W + .56, .34, D + .56, .14), clay(0xc9a877), W / 2 - .28, -.35, D / 2 - .28));
const paper = painted(128, 512, (ctx, w, h) => {
  ctx.fillStyle = '#fbf3e2'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#b9d8b4'; ctx.fillRect(0, h * .7, w, h * .3); ctx.fillStyle = '#fffaf0'; ctx.fillRect(0, h * .7, w, 9);
  ctx.strokeStyle = '#a3c79d'; ctx.lineWidth = 4; ctx.strokeRect(14, h * .745, w - 28, h * .21);
}, 11, 1);
const wallMaterial = clay(0xffffff, { map: paper, emissive: 0xffffff, emissiveMap: paper, emissiveIntensity: .42 });
const back = new THREE.Mesh(new THREE.PlaneGeometry(W, WALL), wallMaterial); back.position.set(W / 2, WALL / 2, 0); back.receiveShadow = true;
const side = new THREE.Mesh(new THREE.PlaneGeometry(D, WALL), wallMaterial); side.position.set(0, WALL / 2, D / 2); side.rotation.y = Math.PI / 2; side.receiveShadow = true;
school.add(back, side, shaped(block(W + .28, WALL + .1, .28, .09), CREAM, W / 2 - .14, 0, -.145), shaped(block(.28, WALL + .1, D, .09), CREAM, -.145, 0, D / 2));
const outside = painted(256, 160, (ctx, w, h) => {
  const fade = ctx.createLinearGradient(0, 0, 0, h); fade.addColorStop(0, '#8fd0f4'); fade.addColorStop(1, '#e4f6fb'); ctx.fillStyle = fade; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#7a5a44'; ctx.fillRect(40, 60, 9, 100); ctx.fillRect(196, 78, 8, 82);
  for (let i = 0; i < 70; i++) { ctx.fillStyle = i % 3 ? '#f9c6d3' : '#fbdde5'; ctx.beginPath(); ctx.arc((i % 2 ? 44 : 200) + Math.sin(i * 2.4) * 50, 52 + Math.cos(i * 1.7) * 34 + (i % 2 ? 0 : 16), 11, 0, 7); ctx.fill(); }
});
for (const z of [2.9, 7.4]) {
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(3, 2), new THREE.MeshBasicMaterial({ map: outside })); glass.position.set(.02, 3.1, z); glass.rotation.y = Math.PI / 2; school.add(glass);
  for (const [y, at, h, d] of [[2.02, z, .13, 3.26], [4.1, z, .13, 3.26], [2.02, z - 1.56, 2.2, .13], [2.02, z + 1.56, 2.2, .13], [2.02, z, 2.2, .07], [2.02, z - .78, 2.2, .05], [2.02, z + .78, 2.2, .05]]) school.add(shaped(block(.12, h, d, .03), CREAM, .06, y, at));
  school.add(shaped(block(.36, .09, 3.5, .03), CREAM, .18, 1.94, z));
}
const sill = pottedLeaves(.4, 0xfffaf0); sill.position.set(.22, 2.03, 2.0); school.add(sill);
// the chalkboard, with today's sentence on it
const BOARD_X = 7;
const chalk = painted(640, 256, (ctx, w, h) => {
  ctx.fillStyle = '#2f5d4a'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#ffffff14'; for (let i = 0; i < 60; i++) ctx.fillRect((i * 73) % w, (i * 41) % h, 60, 2);
  ctx.fillStyle = '#fdf6e3'; ctx.font = '800 30px sans-serif'; ctx.fillText('오늘의 표현', 30, 52);
  ctx.font = '800 76px sans-serif'; ctx.fillText('같이 먹어요!', 30, 150);
  ctx.fillStyle = '#ffd98a'; ctx.font = '700 30px sans-serif'; ctx.fillText('Let’s eat together!', 34, 204);
  ctx.strokeStyle = '#f9b4c1'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(548, 96, 44, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(548, 96, 20, 0, 7); ctx.stroke();
  ctx.strokeStyle = '#fdf6e3'; ctx.beginPath(); ctx.moveTo(500, 170); ctx.lineTo(600, 170); ctx.moveTo(520, 190); ctx.lineTo(580, 190); ctx.stroke();
});
const board = picture(5.6, 2.24, chalk); board.position.set(BOARD_X, 2.9, .075); school.add(board);
school.add(shaped(block(5.9, 2.5, .08, .04), WOOD, BOARD_X, 1.65, .02), shaped(block(5.7, .1, .22, .03), WOOD, BOARD_X, 1.62, .15));
for (const [x, colour] of [[-1.6, 0xfffaf0], [-1.3, 0xf9b4c1], [1.4, 0xffd98a]]) school.add(shaped(block(.2, .05, .05, .02), clay(colour), BOARD_X + x, 1.72, .17));
school.add(shaped(block(.36, .12, .12, .03), clay(0x5d7fb8), BOARD_X + 2.1, 1.72, .16));
// above the board: the class motto and a clock
const motto = picture(2.3, .5, painted(368, 80, (ctx, w, h) => { ctx.fillStyle = '#fffaf0'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = '#b98249'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, w - 6, h - 6); ctx.fillStyle = '#23382c'; ctx.font = '800 42px sans-serif'; ctx.fillText('틀려도 괜찮아요', 34, 56); }));
motto.position.set(BOARD_X - .6, 4.55, .04); school.add(motto);
const clockFace = new THREE.Mesh(new THREE.CircleGeometry(.36, 40), new THREE.MeshStandardMaterial({ map: painted(128, 128, (ctx, s) => { ctx.fillStyle = '#fffdf6'; ctx.fillRect(0, 0, s, s); ctx.strokeStyle = '#23382c'; ctx.lineCap = 'round'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(64, 64); ctx.lineTo(64, 30); ctx.moveTo(64, 64); ctx.lineTo(88, 76); ctx.stroke(); for (let i = 0; i < 12; i++) ctx.fillRect(64 + Math.sin(i * .5236) * 52 - 2, 64 - Math.cos(i * .5236) * 52 - 2, 4, 4); }), roughness: .6 }));
clockFace.position.set(BOARD_X + 1.6, 4.55, .06); school.add(clockFace, shaped(new THREE.TorusGeometry(.37, .045, 10, 40), clay(0x2c5a45), BOARD_X + 1.6, 4.55, .05));
// the door, standing ajar, and a board of class photos beside it
const DOOR_X = 12.3;
school.add(shaped(block(1.7, 3.5, .1, .04), WOOD, DOOR_X, 0, .05), shaped(block(1.46, 3.26, .08, .03), clay(0xf0d9a8), DOOR_X, .1, .1), shaped(ball(.07), clay(0xe2b24a, { metalness: .5, roughness: .4 }), DOOR_X - .52, 1.6, .2));
const doorGlass = picture(.7, .9, painted(64, 80, (ctx, w, h) => { ctx.fillStyle = '#cfe9f5'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#ffffffaa'; ctx.fillRect(8, 8, 14, h - 16); })); doorGlass.position.set(DOOR_X, 2.7, .15); school.add(doorGlass);
const sign = picture(1.2, .34, painted(192, 56, (ctx, w, h) => { ctx.fillStyle = '#214b39'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#fff'; ctx.font = '800 32px sans-serif'; ctx.fillText('1학년 1반', 30, 40); })); sign.position.set(DOOR_X, 3.85, .06); school.add(sign);
const pinboard = picture(1.5, 1.2, painted(200, 160, (ctx, w, h) => { ctx.fillStyle = '#d8b98a'; ctx.fillRect(0, 0, w, h); const tones = ['#f4b6ae', '#a9d3ea', '#f7dc8b', '#a9cfa8', '#fffaf0', '#d7c3f0']; for (let i = 0; i < 6; i++) { ctx.save(); ctx.translate(36 + (i % 3) * 64, 44 + Math.floor(i / 3) * 72); ctx.rotate((i % 2 ? 1 : -1) * .07); ctx.fillStyle = '#fff'; ctx.fillRect(-25, -30, 50, 60); ctx.fillStyle = tones[i]; ctx.fillRect(-20, -25, 40, 38); ctx.restore(); } }));
pinboard.position.set(2.1, 3.1, .065); school.add(pinboard, shaped(block(1.62, 1.32, .06, .03), WOOD, 2.1, 2.44, .02));
const big = pottedLeaves(1.3); big.position.set(11, 0, 1); school.add(big);
// a locker shelf along the window wall, with bags and a globe
school.add(shaped(block(.8, 1.3, 2.4, .06), WOOD, .45, 0, 10));
for (let i = 0; i < 3; i++) school.add(shaped(block(.06, .5, .68, .02), CREAM, .86, .12 + (i % 2) * .6, 9.22 + i * .78), shaped(block(.4, .42, .5, .12), clay([0xf4b6ae, 0x7fb7d6, 0xf7dc8b][i]), .45, 1.3, 9.25 + i * .75));
school.add(shaped(ball(.28), clay(0x7fb7d6), .45, 2.06, 10.9), shaped(post(.05, .16, .48), WOOD_DARK, .45, 1.3, 10.9));

// ---- furniture ----
function pupilDesk() {
  const group = new THREE.Group();
  group.add(shaped(block(1.5, .12, .9, .05), WOOD, 0, 1.08, 0), shaped(block(1.34, .22, .74, .04), WOOD_DARK, 0, .84, .02));
  for (const [x, z] of [[-.66, -.36], [.66, -.36], [-.66, .36], [.66, .36]]) group.add(shaped(post(.04, .04, 1.08, 10), STEEL, x, 0, z));
  group.add(shaped(puck(.44, .14), SAGE, 0, .54, .92), shaped(block(.84, .7, .1, .05), SAGE, 0, .84, 1.36));
  for (const [x, z] of [[-.34, .62], [.34, .62], [-.34, 1.3], [.34, 1.3]]) group.add(shaped(post(.035, .035, .56, 10), STEEL, x, 0, z));
  return group;
}
// A phone holds two desks across, so the class sits two by two there; a wide screen seats it four by two.
const NARROW = window.matchMedia('(max-width: 720px)').matches;
const DESKS = NARROW ? [[5.3, 5.3], [8.7, 5.3], [5.3, 8.5], [8.7, 8.5]] : [[2.6, 5.4], [5.5, 5.4], [8.5, 5.4], [11.4, 5.4], [2.6, 8.4], [5.5, 8.4], [8.5, 8.4], [11.4, 8.4]], FREE = NARROW ? 3 : 6;
const desks = DESKS.map(([x, z], index) => {
  const desk = pupilDesk(); desk.position.set(x, 0, z); school.add(desk);
  if (index !== FREE) {
    const book = shaped(block(.5, .05, .36, .02), clay([0xe58b6b, 0x7fb7d6, 0xf7dc8b, 0xb48ad6, 0x4f8f76][index % 5]), -.2, 1.2, -.08); book.rotation.y = (index % 2 ? 1 : -1) * .14;
    const pencil = shaped(post(.016, .016, .3, 8).rotateZ(Math.PI / 2), clay(0xf2c94c), .4, 1.21, .1); pencil.rotation.y = .5;
    desk.add(book, pencil, shaped(block(.34, .4, .14, .06), clay([0xf4b6ae, 0xa9d3ea, 0xf7dc8b, 0xd7c3f0, 0xa9cfa8][index % 5]), .86, .5, -.1));
  }
  return desk;
});
// a lectern beside the teacher, who stands in the middle of the front
const LECTERN = [NARROW ? 4.7 : 4.9, 2.2];
const lectern = new THREE.Group(); lectern.position.set(LECTERN[0], 0, LECTERN[1]);
lectern.add(shaped(block(.9, 1.5, .6, .08), WOOD_DARK), shaped(block(1.2, .12, .8, .05), WOOD, 0, 1.5, 0), shaped(block(.5, .04, .36, .015), CREAM, 0, 1.62, 0), shaped(post(.012, .012, .5, 6), STEEL, .4, 1.62, -.2), shaped(ball(.045), clay(0x2b2e3a), .4, 2.13, -.2));
school.add(lectern);
const sofa = new THREE.Group(); sofa.position.set(1.6, 0, .9);
sofa.add(shaped(block(2.2, .5, .9, .16), CREAM, 0, .22, 0), shaped(block(2.2, 1, .28, .12), CREAM, 0, .22, -.34), shaped(block(.26, .7, .9, .1), CREAM, -1.02, .22, 0), shaped(block(.26, .7, .9, .1), CREAM, 1.02, .22, 0));
for (const [x, z] of [[-.9, -.3], [.9, -.3], [-.9, .3], [.9, .3]]) sofa.add(shaped(post(.05, .04, .24, 8), WOOD_DARK, x, 0, z));
school.add(sofa);

// ---- people: a teacher by the board, five classmates, and a desk kept free ----
const pick = (list, wanted, fallback) => list.includes(wanted) ? wanted : fallback;
// Everyone has the slim, long-legged build.
const look = more => ({ body: 'idol', gender: 'f', face: 'round', skin: CHOICES.skin[0], hair: 'bob', hairColor: CHOICES.hairColor[0], eyes: 'round', eyeColor: CHOICES.eyeColor[0], brows: 'soft', outfit: 'hanbokSkirt', palette: CHOICES.palette[0], hat: null, glasses: null, bag: null, ...more });
const person = (more, x, z, turn, y = 0) => {
  const body = makeCharacter(look(more)); body.traverse(part => { if (part.isMesh) { part.castShadow = true; part.receiveShadow = true; } });
  body.position.set(x, y, z); body.rotation.y = turn; school.add(body);
  return body;
};
const teacher = person({ body: 'idol', hair: pick(CHOICES.hair, 'teacherChignon', 'bun'), hairColor: CHOICES.hairColor[1], outfit: pick(CHOICES.outfit, 'modernHanbok', 'hanbokSkirt'), palette: CHOICES.palette[4], glasses: pick(CHOICES.glasses, 'round', null) }, W / 2, 2.7, 0);
teacher.scale.setScalar(1.18);
const PUPILS = [
  { hair: pick(CHOICES.hair, 'ponytail', 'bob'), hairColor: CHOICES.hairColor[3], skin: CHOICES.skin[2], outfit: pick(CHOICES.outfit, 'cardigan', 'hanbokSkirt'), palette: CHOICES.palette[3] },
  { gender: 'm', hair: pick(CHOICES.hair, 'comma', 'bob'), hairColor: CHOICES.hairColor[2], skin: CHOICES.skin[5], outfit: pick(CHOICES.outfit, 'cropTee', 'hanbokSkirt'), palette: CHOICES.palette[5] },
  { hair: pick(CHOICES.hair, 'wave', 'bob'), hairColor: CHOICES.hairColor[1], skin: CHOICES.skin[1], outfit: pick(CHOICES.outfit, 'sailor', 'hanbokSkirt'), palette: CHOICES.palette[2] },
  { gender: 'm', hair: pick(CHOICES.hair, 'wolf', 'bob'), hairColor: CHOICES.hairColor[0], skin: CHOICES.skin[7], outfit: pick(CHOICES.outfit, 'varsity', 'cropTee'), palette: CHOICES.palette[6] },
  { hair: pick(CHOICES.hair, 'bun', 'bob'), hairColor: CHOICES.hairColor[4], skin: CHOICES.skin[3], outfit: pick(CHOICES.outfit, 'stage', 'hanbokSkirt'), palette: CHOICES.palette[1] },
];
PUPILS.push({ hair: pick(CHOICES.hair, 'long', 'bob'), hairColor: CHOICES.hairColor[5], skin: CHOICES.skin[0], outfit: pick(CHOICES.outfit, 'cardigan', 'hanbokSkirt'), palette: CHOICES.palette[8] },
  { gender: 'm', hair: pick(CHOICES.hair, 'twoBlock', 'comma'), hairColor: CHOICES.hairColor[1], skin: CHOICES.skin[1], outfit: pick(CHOICES.outfit, 'sailor', 'cropTee'), palette: CHOICES.palette[7] });
const NAMES = ['Mia', 'Lucas', 'Yuki', 'Amara', 'Sofia', 'Linh', 'Noah'];
// Everyone faces the front, so the view from the back row sees the class as a classmate would.
const SEATS = DESKS.map((_, index) => index).filter(index => index !== FREE);
const SEAT_Y = Number(new URLSearchParams(location.search).get('y') ?? .16);
const pupils = PUPILS.slice(0, SEATS.length).map((more, index) => person(more, DESKS[SEATS[index]][0], DESKS[SEATS[index]][1] + .92, Math.PI + (index % 3 - 1) * .1, SEAT_Y));


// ---- words, in two languages ----
const TEXT = {
  en: { login: 'Log in', join: 'Join free', tag: 'A class in session · sample', title: 'Pull up a chair. Class has <em>started</em>.', text: 'Small live group classes with a real Korean teacher. Classmates from around the world, one teacher, and a desk kept for you.', go: 'Take my seat', yours: 'Your seat', sit: 'Sit down', teacher: 'Teacher', inClass: 'In class', you: 'You', cam: 'Turn on my camera', noCam: 'Camera unavailable', react: 'Send a reaction', stage: 'A classroom seen from the back row: a teacher at a lectern, classmates at their desks, and one free desk.' },
  ko: { login: '로그인', join: '무료로 입학하기', tag: '수업 중인 교실 · 견본', title: '의자를 당겨 앉으세요. 수업이 <em>시작됐어요</em>.', text: '진짜 한국인 쌤과 함께하는 소규모 실시간 그룹 수업. 세계 곳곳의 친구들, 쌤 한 분, 그리고 비워 둔 자리 하나.', go: '내 자리 앉기', yours: '내 자리', sit: '앉기', teacher: '쌤', inClass: '수업 중', you: '나', cam: '내 카메라 켜기', noCam: '카메라를 쓸 수 없어요', react: '반응 보내기', stage: '뒷줄에서 본 교실: 교탁의 쌤, 책상에 앉은 친구들, 그리고 빈 책상 하나.' },
};
const LINES = [[0, '자, 같이 읽어 볼까요?', 'Now, shall we read it together?'], [3, '같이 먹어요!', 'Let’s eat together!'], [0, '좋아요! 발음이 아주 좋아요.', 'Good! Your pronunciation is great.'], [NARROW ? 1 : 6, '쌤, 질문 있어요!', 'Teacher, I have a question!'], [0, '네, 말해 보세요.', 'Yes, go ahead.']];
const EMOJI = ['👏', '❤️', '😂', '✋', '👍'];

// ---- the page ----
const layer = document.getElementById('layer'), rail = document.getElementById('rail');
let lang = /^ko/i.test(navigator.language || '') ? 'ko' : 'en';
const t = id => TEXT[lang][id];
const speakers = [teacher, ...pupils];
const bubbles = speakers.map(() => { const bubble = document.createElement('p'); bubble.className = 'say'; layer.append(bubble); return bubble; });
const tags = speakers.map((_, index) => { const tag = document.createElement('p'); tag.className = 'name'; tag.innerHTML = '<span translate="no"></span><small></small>'; layer.append(tag); return tag; });
const seat = document.createElement('a'); seat.className = 'pin yours'; seat.href = '/student?auth=signup'; layer.append(seat);
// Cameras down the side: the teacher, three classmates, and yours.
const ON_RAIL = NARROW ? [0, 3, 1, 2] : [0, 3, 6, 1];
const tiles = ON_RAIL.map(index => {
  const tile = document.createElement('figure'); tile.className = index ? 'tile' : 'tile lead'; tile.innerHTML = '<img alt=""><figcaption></figcaption>';
  rail.append(tile);
  return { index, tile, shot: false };
});
const mine = document.createElement('figure'); mine.className = 'tile mine'; mine.innerHTML = '<div></div><figcaption></figcaption><button type="button"></button>'; rail.append(mine);
mine.lastChild.addEventListener('click', async event => {
  const button = event.currentTarget;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240 } });
    const video = document.createElement('video'); video.autoplay = true; video.muted = true; video.playsInline = true; video.srcObject = stream;
    mine.firstChild.replaceWith(video); button.remove();
  } catch { button.dataset.failed = ''; button.disabled = true; paint(); }
});
const reactBar = document.getElementById('react');
EMOJI.forEach(emoji => { const button = document.createElement('button'); button.type = 'button'; button.textContent = emoji; button.addEventListener('click', () => pop(emoji, DESKS[FREE][0], DESKS[FREE][1] + .9)); reactBar.append(button); });
/** A reaction rises from a desk and fades. */
function pop(emoji, x, z) {
  const node = document.createElement('span'); node.className = 'pop'; node.textContent = emoji; layer.append(node);
  place2d(node, at.set(x, 2.6, z)); node.addEventListener('animationend', () => node.remove());
  if (still.matches) setTimeout(() => node.remove(), 1500);
}
function paint() {
  document.documentElement.lang = lang;
  document.getElementById('lang').textContent = lang === 'en' ? '한국어' : 'English';
  document.getElementById('login').textContent = t('login'); document.getElementById('join').textContent = t('join');
  document.getElementById('tag').textContent = t('tag'); document.getElementById('title').innerHTML = t('title'); document.getElementById('text').textContent = t('text');
  document.getElementById('go').textContent = t('go'); seat.innerHTML = '<span></span><b></b>'; seat.firstChild.textContent = t('yours'); seat.lastChild.textContent = t('sit') + ' →'; reactBar.setAttribute('aria-label', t('react')); canvas.setAttribute('aria-label', t('stage'));
  tags.forEach((tag, index) => { tag.firstChild.textContent = index ? NAMES[index - 1] : t('teacher'); tag.lastChild.textContent = index ? t('inClass') : ''; });
  tiles.forEach(({ index, tile }) => { tile.lastChild.textContent = index ? NAMES[index - 1] : t('teacher'); });
  mine.children[1].textContent = t('you'); const camButton = mine.querySelector('button'); if (camButton) camButton.textContent = 'failed' in camButton.dataset ? t('noCam') : t('cam');
  showLine();
}
document.getElementById('lang').addEventListener('click', () => { lang = lang === 'en' ? 'ko' : 'en'; paint(); });

// ---- the view: from behind the back row, looking at the front of the room ----
const FRONT = new THREE.Vector3(W / 2, 1.4, NARROW ? 5.2 : 4.6);
let size = { width: 1, height: 1 };
function frame() {
  const box = canvas.getBoundingClientRect(); size = { width: box.width, height: box.height };
  renderer.setSize(box.width, box.height, false);
  const wide = box.width / Math.max(1, box.height), half = Math.max(5.6, (W / 2 + .5) / wide);
  Object.assign(camera, { left: -half * wide, right: half * wide, top: half, bottom: -half }); camera.updateProjectionMatrix();
  const aim = FRONT.clone();
  if (NARROW) { const reach = 4.1; Object.assign(camera, { left: -reach, right: reach, top: reach / wide, bottom: -reach / wide }); camera.updateProjectionMatrix(); }
  camera.position.set(aim.x, aim.y + 27, aim.z + 27); camera.lookAt(aim);
}
new ResizeObserver(frame).observe(canvas); frame();
const card = document.querySelector('.card');
new ResizeObserver(() => document.body.style.setProperty('--card-h', card.offsetHeight + 'px')).observe(card);

// ---- camera pictures: a still of each face from the front, since the class is seen from behind ----
const closeUp = new THREE.OrthographicCamera(-1.24, 1.24, .93, -.93, .05, 50), head = new THREE.Vector3(), forward = new THREE.Vector3();
const bounds = new THREE.Box3(), tops = [];
function snapshot(body, index) {
  const grow = body.scale.y; body.getWorldPosition(head); head.y = tops[index] - .86 * grow; body.getWorldDirection(forward);
  closeUp.zoom = 1.02 / grow; closeUp.updateProjectionMatrix();
  closeUp.position.copy(head).addScaledVector(forward, 1.2).add(new THREE.Vector3(0, .15, 0)); closeUp.lookAt(head);
  const ratio = renderer.getPixelRatio();
  renderer.setPixelRatio(1); renderer.setSize(264, 198, false); scene.background = new THREE.Color(0xdcecd6);
  renderer.render(scene, closeUp);
  const url = canvas.toDataURL('image/jpeg', .86);
  scene.background = null; renderer.setPixelRatio(ratio); renderer.setSize(size.width, size.height, false);
  return url;
}

// ---- the lesson goes on ----
let line = -1, nextLine = 1, nextPop = 2.5;
function showLine() {
  bubbles.forEach((bubble, index) => {
    const current = LINES[line], on = current && current[0] === index;
    bubble.toggleAttribute('data-on', Boolean(on));
    if (!on) return;
    bubble.innerHTML = '<span lang="ko"></span><small></small>'; bubble.firstChild.textContent = current[1]; bubble.lastChild.textContent = current[2];
  });
  tiles.forEach(({ index, tile }) => tile.toggleAttribute('data-talking', LINES[line]?.[0] === index));
}
const place2d = (node, point) => { point.project(camera); node.style.transform = 'translate(' + ((point.x + 1) / 2 * size.width).toFixed(1) + 'px,' + ((1 - point.y) / 2 * size.height).toFixed(1) + 'px)'; };
const at = new THREE.Vector3(), clock = new THREE.Clock(), still = window.matchMedia('(prefers-reduced-motion: reduce)');
renderer.setAnimationLoop(() => {
  const time = clock.getElapsedTime();
  if (time > nextLine) { line = (line + 1) % LINES.length; nextLine = time + (still.matches ? 5 : 3); showLine(); }
  if (time > nextPop && !still.matches) { const who = Math.floor(Math.random() * pupils.length); pop(EMOJI[Math.floor(Math.random() * 3)], DESKS[SEATS[who]][0], DESKS[SEATS[who]][1] + .9); nextPop = time + 2.4 + Math.random() * 2.5; }
  teacher.userData.pose(LINES[line]?.[0] === 0 && !still.matches ? 'wave' : 'idle', time);
  pupils.forEach(body => body.userData.pose('sit', still.matches ? 2 : time));
  if (time > .5 && !tops.length) speakers.forEach(body => tops.push(bounds.setFromObject(body).max.y));
  if (time > 1.4) tiles.forEach(entry => { if (!entry.shot) { entry.tile.firstChild.src = snapshot(speakers[entry.index], entry.index); entry.shot = true; } });
  renderer.render(scene, camera);
  speakers.forEach((body, index) => {
    body.getWorldPosition(at); const x = at.x, z = at.z;
    const top = tops[index] ?? (index ? 2.7 : 4);
    const grow = body.scale.y;
    place2d(bubbles[index], at.set(x, top + (index ? .3 : .75) * grow, z)); place2d(tags[index], at.set(x, top + (index ? -.38 : .1) * grow, z));
  });
  place2d(seat, at.set(DESKS[FREE][0], 1.7, DESKS[FREE][1] + .7));
});
paint();
