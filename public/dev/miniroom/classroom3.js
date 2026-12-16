// A class in a hanok, seen from the back row: paper windows, a wooden floor, low tables and floor cushions.
// The teacher asks what today's sentences mean; a right answer earns a stamp, and things in the room teach their names.
import { THREE, CHOICES, makeCharacter, clay, shaped, block, post, ball, puck, painted, picture, pottedLeaves, canvas, renderer, scene, camera, key, room as cosyRoom } from './room-kit.js';

cosyRoom.visible = false;   // the shared stage comes with the bedroom; this page builds a hanok on it instead
const W = 14, D = 11.4, WALL = 5.2;
const WOOD = clay(0xc98f52), DARK = clay(0x7a4a2a), DEEP = clay(0x5a3620), HANJI = clay(0xfbf3df), INK = clay(0x2b2622);
const school = new THREE.Group(); scene.add(school);
key.position.set(W / 2 + 8, 19, D / 2 + 4); key.target.position.set(W / 2, 1.5, D / 2);
Object.assign(key.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13 }); key.shadow.camera.updateProjectionMatrix();
const NARROW = window.matchMedia('(max-width: 720px)').matches;

// ---- the room: a plank floor, plastered walls over a wooden dado, pillars and a beam ----
const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), clay(0xffffff, { map: painted(256, 256, (ctx, s) => {
  for (let row = 0; row < 4; row++) { ctx.fillStyle = row % 2 ? '#d6a166' : '#cb955a'; ctx.fillRect(0, row * s / 4, s, s / 4); ctx.fillStyle = '#a8733f'; ctx.fillRect(0, row * s / 4, s, 3); ctx.fillRect((row * 97 + 40) % s, row * s / 4, 3, s / 4); }
}, 3, 4) }));
floor.position.set(W / 2, 0, D / 2); floor.receiveShadow = true; school.add(floor);
school.add(shaped(block(W + .56, .34, D + .56, .14), clay(0x9b6a3f), W / 2 - .28, -.35, D / 2 - .28));
const plaster = painted(128, 512, (ctx, w, h) => {
  ctx.fillStyle = '#f8f0dc'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#b07a48'; ctx.fillRect(0, h * .74, w, h * .26); ctx.fillStyle = '#7a4a2a'; ctx.fillRect(0, h * .74, w, 10);
  ctx.strokeStyle = '#8f5f36'; ctx.lineWidth = 4; ctx.strokeRect(12, h * .79, w - 24, h * .17);
}, 11, 1);
const wallMaterial = clay(0xffffff, { map: plaster, emissive: 0xffffff, emissiveMap: plaster, emissiveIntensity: .4 });
const back = new THREE.Mesh(new THREE.PlaneGeometry(W, WALL), wallMaterial); back.position.set(W / 2, WALL / 2, 0); back.receiveShadow = true;
const side = new THREE.Mesh(new THREE.PlaneGeometry(D, WALL), wallMaterial); side.position.set(0, WALL / 2, D / 2); side.rotation.y = Math.PI / 2; side.receiveShadow = true;
school.add(back, side, shaped(block(W + .28, WALL + .1, .28, .09), HANJI, W / 2 - .14, 0, -.145), shaped(block(.28, WALL + .1, D, .09), HANJI, -.145, 0, D / 2));
for (const x of [.2, 3.5, 10.5, 13.8]) school.add(shaped(block(.36, WALL, .3, .05), DARK, x, 0, .12));
for (const z of [5.2, D - .2]) school.add(shaped(block(.3, WALL, .36, .05), DARK, .12, 0, z));
school.add(shaped(block(W, .34, .34, .05), DARK, W / 2, WALL - .34, .14), shaped(block(.34, .34, D, .05), DARK, .14, WALL - .34, D / 2));

/** A paper window: a wooden lattice over glowing hanji. */
const lattice = (across, down) => painted(256, 256, (ctx, s) => {
  ctx.fillStyle = '#fff6dd'; ctx.fillRect(0, 0, s, s); ctx.strokeStyle = '#7a4a2a'; ctx.lineWidth = 7;
  for (let i = 0; i <= across; i++) { ctx.beginPath(); ctx.moveTo(i * s / across, 0); ctx.lineTo(i * s / across, s); ctx.stroke(); }
  for (let i = 0; i <= down; i++) for (const lift of [-9, 9]) { ctx.beginPath(); ctx.moveTo(0, i * s / down + lift); ctx.lineTo(s, i * s / down + lift); ctx.stroke(); }
  ctx.lineWidth = 16; ctx.strokeRect(0, 0, s, s);
});
const paperWindow = picture(2.3, 1.9, lattice(6, 3), .55); paperWindow.position.set(1.85, 3.5, .03); school.add(paperWindow);
// a sliding door of two paper leaves, in the right-hand bay
for (const x of [11.45, 12.85]) { const leaf = picture(1.36, 3.5, lattice(4, 5), .5); leaf.position.set(x, 1.95, .03); school.add(leaf); }
school.add(shaped(block(3, .2, .2, .04), DARK, 12.15, 3.7, .1), shaped(block(3, .16, .3, .04), DARK, 12.15, .1, .16));
// the courtyard through the open side: a tiled wall, a pine and persimmons
const courtyard = painted(256, 160, (ctx, w, h) => {
  const fade = ctx.createLinearGradient(0, 0, 0, h); fade.addColorStop(0, '#8fd0f4'); fade.addColorStop(1, '#e9f6f2'); ctx.fillStyle = fade; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#e8dcc0'; ctx.fillRect(0, 104, w, 56); ctx.fillStyle = '#4a4f57'; ctx.fillRect(0, 92, w, 14); for (let i = 0; i < 16; i++) { ctx.beginPath(); ctx.arc(8 + i * 16, 92, 8, Math.PI, 0); ctx.fill(); }
  ctx.fillStyle = '#6b4630'; ctx.fillRect(196, 30, 8, 80); ctx.fillStyle = '#3f8558'; for (const [x, y, r] of [[200, 34, 26], [176, 52, 18], [224, 56, 20]]) { ctx.beginPath(); ctx.ellipse(x, y, r, r * .5, 0, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#6b4630'; ctx.fillRect(52, 40, 5, 66); ctx.fillStyle = '#f08a3c'; for (const [x, y] of [[40, 44], [62, 36], [70, 58], [46, 64], [58, 50]]) { ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fill(); }
});
for (const z of [2.7, 7.9]) {
  const view = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.2), new THREE.MeshBasicMaterial({ map: courtyard })); view.position.set(.02, 3, z); view.rotation.y = Math.PI / 2; school.add(view);
  for (const [y, at, h, d] of [[1.84, z, .14, 3.5], [4.1, z, .14, 3.5], [1.84, z - 1.68, 2.4, .14], [1.84, z + 1.68, 2.4, .14]]) school.add(shaped(block(.14, h, d, .03), DARK, .07, y, at));
  for (const edge of [-1.3, 1.3]) { const leaf = picture(.7, 2.2, lattice(2, 4), .45); leaf.position.set(.1, 3, z + edge); leaf.rotation.y = Math.PI / 2; school.add(leaf); }
}

// ---- the board: brushed ink on paper, repainted for each question ----
const BOARD_X = 7;
let boardWords = { ko: '', rom: '', meaning: '' };
function drawBoard(ctx, w, h) {
  ctx.fillStyle = '#fbf3df'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#e9dcbd'; for (let i = 0; i < 50; i++) ctx.fillRect((i * 83) % w, (i * 47) % h, 50, 2);
  ctx.fillStyle = '#8a7a5c'; ctx.font = '800 30px sans-serif'; ctx.fillText('오늘의 표현', 34, 54);
  ctx.fillStyle = '#2b2622'; ctx.font = '900 92px "Malgun Gothic", sans-serif'; ctx.fillText(boardWords.ko, 30, 164);
  ctx.fillStyle = '#8a5a2e'; ctx.font = '700 32px sans-serif'; ctx.fillText(boardWords.rom, 36, 214);
  ctx.fillStyle = '#c7513f'; ctx.font = '800 34px sans-serif'; ctx.fillText(boardWords.meaning ? '= ' + boardWords.meaning : '= ?', 36, 264);
  ctx.strokeStyle = '#c7513f'; ctx.lineWidth = 6; ctx.strokeRect(w - 96, 30, 62, 62); ctx.fillStyle = '#c7513f'; ctx.font = '900 40px "Malgun Gothic", sans-serif'; ctx.fillText('쌤', w - 86, 76);
}
const boardPaper = painted(768, 300, drawBoard);
const board = picture(5.9, 2.3, boardPaper, .3); board.position.set(BOARD_X, 2.95, .075); school.add(board);
school.add(shaped(block(6.2, 2.6, .08, .04), DARK, BOARD_X, 1.65, .02), shaped(block(6.4, .14, .2, .04), DEEP, BOARD_X, 4.22, .08), shaped(block(6.4, .14, .2, .04), DEEP, BOARD_X, 1.55, .08));
// the name board over it, and a silk lantern at each end
const plaque = picture(2.5, .56, painted(400, 90, (ctx, w, h) => { ctx.fillStyle = '#4b2e1c'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = '#e2b24a'; ctx.lineWidth = 6; ctx.strokeRect(5, 5, w - 10, h - 10); ctx.fillStyle = '#f6dfa0'; ctx.font = '900 48px "Malgun Gothic", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('틀려도 괜찮아요', w / 2, 62); }));
plaque.position.set(BOARD_X, 4.62, .34); school.add(plaque);
function lantern() {
  const group = new THREE.Group(), red = clay(0xd94b3d, { emissive: 0xd94b3d, emissiveIntensity: .45 }), blue = clay(0x3f6fb5, { emissive: 0x3f6fb5, emissiveIntensity: .4 });
  group.add(shaped(post(.012, .012, .5, 6), INK, 0, .7, 0), shaped(post(.1, .2, .1, 16), INK, 0, .6, 0), shaped(post(.2, .2, .32, 16), red, 0, .28, 0), shaped(post(.2, .2, .28, 16), blue, 0, 0, 0), shaped(post(.2, .1, .08, 16), INK, 0, -.08, 0), shaped(post(.02, .02, .3, 6), clay(0xe2b24a), 0, -.38, 0));
  return group;
}
for (const x of [3.9, 10.1]) { const hung = lantern(); hung.position.set(x, 3.55, .45); school.add(hung); }

// ---- things of the house ----
// a folding screen in the corner
const SCREEN_ART = ['#f4b6ae', '#a9cfa8', '#a9d3ea', '#f7dc8b'];
SCREEN_ART.forEach((tone, index) => {
  const panel = new THREE.Group(); panel.position.set(.95 + index * .62, 0, .95); panel.rotation.y = (index % 2 ? -1 : 1) * .34;
  const art = picture(.56, 2.1, painted(64, 240, (ctx, w, h) => {
    ctx.fillStyle = '#fbf3df'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#9db7a2'; ctx.beginPath(); ctx.moveTo(0, h * .72); ctx.lineTo(w * .4, h * .5); ctx.lineTo(w * .7, h * .64); ctx.lineTo(w, h * .46); ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.fill();
    ctx.strokeStyle = '#6b4630'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(w * .2, h * .46); ctx.lineTo(w * .6, h * .16); ctx.stroke(); ctx.fillStyle = tone; for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.arc(w * (.22 + i * .07), h * (.44 - i * .045) + (i % 2) * 8, 5, 0, 7); ctx.fill(); }
  }), .25); art.position.set(0, 1.18, .035);
  panel.add(shaped(block(.64, 2.3, .05, .02), DEEP), art); school.add(panel);
});
// jars by the door, and the class's shoes
for (const [x, z, r] of [[13.1, 2.3, .52], [12.9, 3.5, .4]]) { const jar = shaped(ball(r, r * 1.05, r), clay(0x6b4630, { roughness: .45 }), x, r, z); school.add(jar, shaped(puck(r * .62, .12), clay(0x54361f, { roughness: .45 }), x, r * 2 - .04, z)); }
[0xfffaf0, 0xf4b6ae, 0x7fb7d6].forEach((tone, index) => { for (const step of [-.11, .11]) school.add(shaped(ball(.09, .06, .2), clay(tone), 11.5 + index * .5 + step, .06, .75)); });
// a chest with spare cushions on it
school.add(shaped(block(.9, 1, 2.2, .06), DEEP, .55, 0, 10), shaped(block(.06, .3, .4, .02), clay(0xe2b24a, { metalness: .5, roughness: .4 }), 1.02, .5, 10));
[0xd94b3d, 0x3f6fb5, 0xf2c94c].forEach((tone, index) => school.add(shaped(puck(.42, .16), clay(tone), .55, 1 + index * .16, 9.6)));
const pine = pottedLeaves(.55, 0x8a9a8f); pine.position.set(.55, 1, 10.6); school.add(pine);

// ---- furniture: low tables and floor cushions ----
const CUSHIONS = [0xd94b3d, 0x3f6fb5, 0xf2c94c, 0x5fa26b, 0xb48ad6, 0xe58b6b, 0x7fb7d6, 0xf4b6ae];
function lowTable(tone) {
  const group = new THREE.Group();
  group.add(shaped(block(1.5, .1, .72, .04), WOOD, 0, .54, 0), shaped(block(1.3, .14, .5, .03), DARK, 0, .4, 0));
  for (const x of [-.64, .64]) group.add(shaped(block(.1, .54, .6, .03), DARK, x, 0, 0));
  group.add(shaped(puck(.52, .16), clay(tone), 0, 0, .9));
  return group;
}
// A phone holds two tables across, so the class sits two by two there; a wide screen seats it four by two.
const DESKS = NARROW ? [[5.3, 5.3], [8.7, 5.3], [5.3, 8.5], [8.7, 8.5]] : [[2.6, 5.4], [5.5, 5.4], [8.5, 5.4], [11.4, 5.4], [2.6, 8.4], [5.5, 8.4], [8.5, 8.4], [11.4, 8.4]], FREE = NARROW ? 3 : 6;
DESKS.forEach(([x, z], index) => {
  const desk = lowTable(CUSHIONS[index]); desk.position.set(x, 0, z); school.add(desk);
  if (index === FREE) return;
  const book = shaped(block(.5, .05, .36, .02), HANJI, -.2, .64, -.02); book.rotation.y = (index % 2 ? 1 : -1) * .14;
  const brush = shaped(post(.016, .016, .34, 8).rotateZ(Math.PI / 2), INK, .4, .66, .08); brush.rotation.y = .5;
  desk.add(book, brush);
});
// the teacher's writing desk, with books and a brush pot
const WRITING = [NARROW ? 4.6 : 4.8, 2.3];
const writing = new THREE.Group(); writing.position.set(WRITING[0], 0, WRITING[1]);
writing.add(shaped(block(1.5, .1, .7, .04), DARK, 0, .7, 0), shaped(block(.1, .7, .6, .03), DEEP, -.66, 0, 0), shaped(block(.1, .7, .6, .03), DEEP, .66, 0, 0), shaped(block(.5, .09, .36, .02), clay(0x3f6fb5), -.3, .8, 0), shaped(block(.46, .08, .34, .02), clay(0xd94b3d), -.3, .89, .02), shaped(post(.1, .09, .24, 14), clay(0x8a9a8f), .4, .8, 0));
for (const lean of [-.2, 0, .2]) { const stick = shaped(post(.012, .012, .34, 6), INK, .4 + lean * .2, .96, 0); stick.rotation.z = -lean; writing.add(stick); }
school.add(writing);

// ---- people: everyone has the slim, long-legged build ----
const pick = (list, wanted, fallback) => list.includes(wanted) ? wanted : fallback;
const look = more => ({ body: 'idol', gender: 'f', face: 'round', skin: CHOICES.skin[0], hair: 'bob', hairColor: CHOICES.hairColor[0], eyes: 'round', eyeColor: CHOICES.eyeColor[0], brows: 'soft', outfit: 'hanbokSkirt', palette: CHOICES.palette[0], hat: null, glasses: null, bag: null, ...more });
const person = (more, x, z, turn, y = 0) => {
  const body = makeCharacter(look(more)); body.traverse(part => { if (part.isMesh) { part.castShadow = true; part.receiveShadow = true; } });
  body.position.set(x, y, z); body.rotation.y = turn; school.add(body);
  return body;
};
const teacher = person({ hair: pick(CHOICES.hair, 'teacherChignon', 'bun'), hairColor: CHOICES.hairColor[1], outfit: pick(CHOICES.outfit, 'modernHanbok', 'hanbokSkirt'), palette: CHOICES.palette[4], glasses: pick(CHOICES.glasses, 'round', null) }, W / 2, 2.7, 0);
teacher.scale.setScalar(1.18);
const PUPILS = [
  { hair: pick(CHOICES.hair, 'ponytail', 'bob'), hairColor: CHOICES.hairColor[3], skin: CHOICES.skin[2], outfit: pick(CHOICES.outfit, 'cardigan', 'hanbokSkirt'), palette: CHOICES.palette[3] },
  { gender: 'm', hair: pick(CHOICES.hair, 'comma', 'bob'), hairColor: CHOICES.hairColor[2], skin: CHOICES.skin[5], outfit: pick(CHOICES.outfit, 'cropTee', 'hanbokSkirt'), palette: CHOICES.palette[5] },
  { hair: pick(CHOICES.hair, 'wave', 'bob'), hairColor: CHOICES.hairColor[1], skin: CHOICES.skin[1], outfit: pick(CHOICES.outfit, 'sailor', 'hanbokSkirt'), palette: CHOICES.palette[2] },
  { gender: 'm', hair: pick(CHOICES.hair, 'wolf', 'bob'), hairColor: CHOICES.hairColor[0], skin: CHOICES.skin[7], outfit: pick(CHOICES.outfit, 'varsity', 'cropTee'), palette: CHOICES.palette[6] },
  { hair: pick(CHOICES.hair, 'bun', 'bob'), hairColor: CHOICES.hairColor[4], skin: CHOICES.skin[3], outfit: pick(CHOICES.outfit, 'stage', 'hanbokSkirt'), palette: CHOICES.palette[1] },
  { hair: pick(CHOICES.hair, 'long', 'bob'), hairColor: CHOICES.hairColor[5], skin: CHOICES.skin[0], outfit: pick(CHOICES.outfit, 'cardigan', 'hanbokSkirt'), palette: CHOICES.palette[8] },
  { gender: 'm', hair: pick(CHOICES.hair, 'twoBlock', 'comma'), hairColor: CHOICES.hairColor[1], skin: CHOICES.skin[1], outfit: pick(CHOICES.outfit, 'sailor', 'cropTee'), palette: CHOICES.palette[7] },
];
const NAMES = ['Mia', 'Lucas', 'Yuki', 'Amara', 'Sofia', 'Linh', 'Noah'];
const SEATS = DESKS.map((_, index) => index).filter(index => index !== FREE);
// On a cushion the seat is near the floor, so the body sits lower than it would on a chair.
const SEAT_Y = Number(new URLSearchParams(location.search).get('y') ?? -.42);
const pupils = PUPILS.slice(0, SEATS.length).map((more, index) => person(more, DESKS[SEATS[index]][0], DESKS[SEATS[index]][1] + .9, Math.PI + (index % 3 - 1) * .1, SEAT_Y));

// ---- words, in two languages ----
const TEXT = {
  en: { login: 'Log in', join: 'Join free', tag: 'A class in session · sample', title: 'A cushion is free. Class has <em>started</em>.', text: 'Small live group classes with a real Korean teacher.', go: 'Take my seat', yours: 'Your seat', sit: 'Sit down', teacher: 'Teacher', inClass: 'In class', you: 'You', cam: 'Turn on my camera', noCam: 'Camera unavailable', react: 'Send a reaction', hear: 'Hear it', question: 'Question', stamps: 'Stamps', found: 'Words found', done: 'Three stamps! You just had your first Korean lesson.', again: 'Play again', word: 'Tap to learn this word', stage: 'A class in a Korean house seen from the back row: a teacher, classmates on floor cushions, and one free cushion.' },
  ko: { login: '로그인', join: '무료로 입학하기', tag: '수업 중인 교실 · 견본', title: '방석 하나 비워 뒀어요. 수업이 <em>시작됐어요</em>.', text: '진짜 한국인 쌤과 함께하는 소규모 실시간 그룹 수업.', go: '내 자리 앉기', yours: '내 자리', sit: '앉기', teacher: '쌤', inClass: '수업 중', you: '나', cam: '내 카메라 켜기', noCam: '카메라를 쓸 수 없어요', react: '반응 보내기', hear: '듣기', question: '문제', stamps: '도장', found: '찾은 단어', done: '도장 3개! 방금 첫 한국어 수업을 마쳤어요.', again: '다시 하기', word: '눌러서 단어 배우기', stage: '뒷줄에서 본 한옥 교실: 쌤, 방석에 앉은 친구들, 그리고 빈 방석 하나.' },
};
// Three questions. The teacher says a sentence; the visitor picks what it means.
const QUIZ = [
  { ko: '같이 먹어요!', rom: 'gachi meogeoyo', ask: { en: 'What is the teacher saying?', ko: '쌤이 뭐라고 했을까요?' }, picks: { en: ['Let’s eat together!', 'I’m full.', 'It’s delicious.'], ko: ['같이 먹자', '배불러', '맛있어'] }, right: 0 },
  { ko: '고마워요!', rom: 'gomawoyo', ask: { en: 'And this one?', ko: '이 말은요?' }, picks: { en: ['I’m sorry!', 'Thank you!', 'Good night!'], ko: ['미안해', '고마워', '잘 자'] }, right: 1 },
  { ko: '또 만나요!', rom: 'tto mannayo', ask: { en: 'Last one. What does it mean?', ko: '마지막! 무슨 뜻일까요?' }, picks: { en: ['Good morning!', 'I’m hungry.', 'See you again!'], ko: ['좋은 아침', '배고파', '다시 보자'] }, right: 2 },
];
const SAY = {
  ask: ['이 말은 무슨 뜻일까요?', 'What does this mean?'], right: ['참 잘했어요!', 'Well done!'], wrong: ['괜찮아요, 다시 해 봐요!', 'It’s okay, try again!'], end: ['우리 반에 온 걸 환영해요!', 'Welcome to our class!'],
  chatter: [['저요, 저요!', 'Me, me!'], ['음… 뭐였더라?', 'Hmm… what was it?'], ['알 것 같아요!', 'I think I know!']],
};
// Things in the room that teach their own names.
const WORDS = [
  { ko: '청사초롱', rom: 'cheongsachorong', en: 'silk lantern', at: [3.9, 3.05, .45] }, { ko: '병풍', rom: 'byeongpung', en: 'folding screen', at: [1.9, 2.5, .95] },
  { ko: '항아리', rom: 'hangari', en: 'clay jar', at: [13.1, 1.3, 2.3] }, { ko: '책상', rom: 'chaeksang', en: 'desk', at: [WRITING[0], 1.15, WRITING[1]] },
  { ko: '창문', rom: 'changmun', en: 'window', at: [.1, 3, 7.9] }, { ko: '신발', rom: 'sinbal', en: 'shoes', at: [12, .3, .75] }, { ko: '방석', rom: 'bangseok', en: 'floor cushion', at: [.55, 1.7, 9.6] },
].filter(word => !NARROW || (word.at[0] > 3.2 && word.at[0] < 10.8));
const EMOJI = ['👏', '❤️', '😂', '✋', '👍'];

// ---- the page ----
const layer = document.getElementById('layer'), rail = document.getElementById('rail');
let lang = /^ko/i.test(navigator.language || '') ? 'ko' : 'en';
const t = id => TEXT[lang][id];
const speakers = [teacher, ...pupils];
const bubbles = speakers.map((_, index) => { const bubble = document.createElement('p'); bubble.className = index ? 'say' : 'say beside'; layer.append(bubble); return bubble; });
const tags = speakers.map((_, index) => { const tag = document.createElement('p'); tag.className = 'name'; tag.innerHTML = '<span translate="no"></span><small></small>'; layer.append(tag); return tag; });
const seat = document.createElement('a'); seat.className = 'pin yours'; seat.href = '/student?auth=signup'; layer.append(seat);
/** Says a Korean word or sentence aloud, where the browser can. */
function speak(words) {
  if (!('speechSynthesis' in window)) return;
  const voice = new SpeechSynthesisUtterance(words); voice.lang = 'ko-KR'; voice.rate = .85;
  window.speechSynthesis.cancel(); window.speechSynthesis.speak(voice);
}
// word dots: press one, hear the word and see what it means
const found = new Set(), wordCard = document.createElement('p'); wordCard.className = 'say word'; layer.append(wordCard);
let openWord = -1;
const dots = WORDS.map((word, index) => {
  const dot = document.createElement('button'); dot.type = 'button'; dot.className = 'dot'; dot.textContent = '가'; layer.append(dot);
  dot.addEventListener('click', () => {
    openWord = openWord === index ? -1 : index; found.add(index); dot.dataset.found = ''; speak(word.ko); paintWord(); paintScore();
  });
  return dot;
});
function paintWord() {
  wordCard.toggleAttribute('data-on', openWord >= 0);
  if (openWord < 0) return;
  const word = WORDS[openWord]; wordCard.innerHTML = '<span lang="ko"></span><i></i><small></small>';
  wordCard.children[0].textContent = word.ko; wordCard.children[1].textContent = word.rom; wordCard.children[2].textContent = word.en;
}
// cameras down the side: the teacher, three classmates, and yours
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
const reactBar = document.getElementById('react'); rail.append(reactBar);
EMOJI.forEach(emoji => { const button = document.createElement('button'); button.type = 'button'; button.textContent = emoji; button.addEventListener('click', () => pop(emoji, DESKS[FREE][0], DESKS[FREE][1] + .9)); reactBar.append(button); });
/** A reaction rises from a seat and fades. */
function pop(emoji, x, z) {
  const node = document.createElement('span'); node.className = 'pop'; node.textContent = emoji; layer.append(node);
  place2d(node, at.set(x, 2, z)); node.addEventListener('animationend', () => node.remove());
  if (still.matches) setTimeout(() => node.remove(), 1500);
}

// ---- the quiz ----
const askLine = document.getElementById('ask'), picksBox = document.getElementById('picks'), stampsBox = document.getElementById('stamps'), endBox = document.getElementById('end'), quizBox = document.getElementById('quiz');
let question = 0, stamps = 0, talk = { who: 0, words: SAY.ask }, hold = 0, cheer = 0, chatter = 0, nextTalk = 4;
function paintBoard(meaning = '') {
  const now = QUIZ[Math.min(question, QUIZ.length - 1)]; boardWords = { ko: now.ko, rom: now.rom, meaning };
  drawBoard(boardPaper.image.getContext('2d'), 768, 300); boardPaper.needsUpdate = true;
}
function paintScore() {
  stampsBox.replaceChildren(...QUIZ.map((_, index) => { const stamp = document.createElement('i'); stamp.textContent = '참'; stamp.toggleAttribute('data-on', index < stamps); return stamp; }));
  stampsBox.setAttribute('aria-label', t('stamps') + ' ' + stamps + '/' + QUIZ.length);
  document.getElementById('found').textContent = t('found') + ' ' + found.size + '/' + WORDS.length;
}
function paintQuiz() {
  const over = question >= QUIZ.length; quizBox.hidden = over; endBox.hidden = !over;
  document.getElementById('done').textContent = t('done'); document.getElementById('again').textContent = t('again'); document.getElementById('sit').textContent = t('go');
  document.getElementById('hear').setAttribute('aria-label', t('hear'));
  if (over) return;
  const now = QUIZ[question];
  document.getElementById('qno').textContent = t('question') + ' ' + (question + 1) + '/' + QUIZ.length; askLine.textContent = now.ask[lang];
  picksBox.replaceChildren(...now.picks[lang].map((label, index) => {
    const button = document.createElement('button'); button.type = 'button'; button.textContent = label;
    button.addEventListener('click', () => answer(index, button));
    return button;
  }));
}
function say(who, words, seconds = 0) { talk = { who, words }; hold = clock.getElapsedTime() + seconds; showTalk(); }
function answer(index, button) {
  const now = QUIZ[question];
  if (index !== now.right) { button.disabled = true; button.dataset.wrong = ''; say(0, SAY.wrong, 2.6); return; }
  stamps += 1; paintBoard(now.picks.en[now.right]); speak(now.ko); cheer = clock.getElapsedTime() + 2.4;
  pupils.forEach((_, who) => setTimeout(() => pop('👏', DESKS[SEATS[who]][0], DESKS[SEATS[who]][1] + .9), who * 110));
  for (const other of picksBox.children) other.disabled = true; button.dataset.right = '';
  say(0, SAY.right, 2.4); paintScore();
  setTimeout(() => { question += 1; if (question < QUIZ.length) { paintBoard(); say(0, SAY.ask, 3); } else say(0, SAY.end, 6); paintQuiz(); }, 2200);
}
document.getElementById('hear').addEventListener('click', () => speak(QUIZ[Math.min(question, QUIZ.length - 1)].ko));
document.getElementById('again').addEventListener('click', () => { question = 0; stamps = 0; paintBoard(); paintScore(); paintQuiz(); say(0, SAY.ask, 3); });

function showTalk() {
  bubbles.forEach((bubble, index) => {
    const on = talk.who === index; bubble.toggleAttribute('data-on', on);
    if (!on) return;
    bubble.innerHTML = '<span lang="ko"></span><small></small>'; bubble.firstChild.textContent = talk.words[0]; bubble.lastChild.textContent = talk.words[1];
  });
  tiles.forEach(({ index, tile }) => tile.toggleAttribute('data-talking', talk.who === index));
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
  dots.forEach(dot => dot.setAttribute('aria-label', t('word')));
  paintQuiz(); paintScore(); showTalk();
}
document.getElementById('lang').addEventListener('click', () => { lang = lang === 'en' ? 'ko' : 'en'; paint(); });

// ---- the view: from behind the back row, looking at the front of the room ----
const FRONT = new THREE.Vector3(W / 2, 1.4, NARROW ? 6.9 : 4.8);
let size = { width: 1, height: 1 };
function frame() {
  const box = canvas.getBoundingClientRect(); size = { width: box.width, height: box.height };
  renderer.setSize(box.width, box.height, false);
  const wide = box.width / Math.max(1, box.height), half = NARROW ? 5 / wide : Math.max(6.3, (W / 2 + .5) / wide);
  Object.assign(camera, { left: -half * wide, right: half * wide, top: half, bottom: -half }); camera.updateProjectionMatrix();
  camera.position.set(FRONT.x, FRONT.y + 27, FRONT.z + 27); camera.lookAt(FRONT);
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
  renderer.setPixelRatio(1); renderer.setSize(264, 198, false); scene.background = new THREE.Color(0xf3e6cc);
  renderer.render(scene, closeUp);
  const url = canvas.toDataURL('image/jpeg', .86);
  scene.background = null; renderer.setPixelRatio(ratio); renderer.setSize(size.width, size.height, false);
  return url;
}

// ---- the lesson goes on ----
let nextPop = 3.5;
const place2d = (node, point) => { point.project(camera); node.style.transform = 'translate(' + ((point.x + 1) / 2 * size.width).toFixed(1) + 'px,' + ((1 - point.y) / 2 * size.height).toFixed(1) + 'px)'; };
const at = new THREE.Vector3(), clock = new THREE.Clock(), still = window.matchMedia('(prefers-reduced-motion: reduce)');
renderer.setAnimationLoop(() => {
  const time = clock.getElapsedTime();
  // Between answers the teacher's question and a classmate's muttering take turns.
  if (time > hold && time > nextTalk && question < QUIZ.length) {
    if (talk.who === 0) { const who = 1 + (chatter % pupils.length); talk = { who, words: SAY.chatter[chatter % SAY.chatter.length] }; chatter += 1; } else talk = { who: 0, words: SAY.ask };
    nextTalk = time + (still.matches ? 6 : 3.4); showTalk();
  }
  if (time > nextPop && !still.matches) { const who = Math.floor(Math.random() * pupils.length); pop(EMOJI[Math.floor(Math.random() * 3)], DESKS[SEATS[who]][0], DESKS[SEATS[who]][1] + .9); nextPop = time + 3.5 + Math.random() * 3; }
  teacher.userData.pose((time < cheer || talk.who === 0) && !still.matches ? 'wave' : 'idle', time);
  pupils.forEach(body => body.userData.pose('sit', still.matches ? 2 : time));
  if (time > .5 && !tops.length) speakers.forEach(body => tops.push(bounds.setFromObject(body).max.y));
  if (time > 1.4) tiles.forEach(entry => { if (!entry.shot) { entry.tile.firstChild.src = snapshot(speakers[entry.index], entry.index); entry.shot = true; } });
  renderer.render(scene, camera);
  speakers.forEach((body, index) => {
    body.getWorldPosition(at); const x = at.x, z = at.z, top = tops[index] ?? (index ? 2.2 : 4), grow = body.scale.y;
    place2d(bubbles[index], index ? at.set(x, top + .3, z) : at.set(x + .75, top - 1.05, z)); place2d(tags[index], at.set(x, top + (index ? -.38 : .1) * grow, z));
  });
  place2d(seat, at.set(DESKS[FREE][0], 1.1, DESKS[FREE][1] + .7));
  dots.forEach((dot, index) => place2d(dot, at.set(...WORDS[index].at)));
  if (openWord >= 0) { const high = WORDS[openWord].at[1] > 2.9; wordCard.toggleAttribute('data-below', high); place2d(wordCard, at.set(WORDS[openWord].at[0], WORDS[openWord].at[1] + (high ? -.4 : .45), WORDS[openWord].at[2])); }
});
paintBoard(); paint();
