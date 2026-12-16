// The main page as a class in session: a teacher at the chalkboard, classmates at their desks, one desk left free.
// The room is always full, so it never looks deserted, and nobody walks: pressing a place moves the view there
// and says what you can do in it.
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
const BOARD_X = 6;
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
pinboard.position.set(10.2, 2.9, .065); school.add(pinboard, shaped(block(1.62, 1.32, .06, .03), WOOD, 10.2, 2.24, .02));
const big = pottedLeaves(1.3); big.position.set(.75, 0, .8); school.add(big);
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
const DESKS = [[3.2, 4.4], [6.5, 4.4], [9.8, 4.4], [3.2, 7.7], [6.5, 7.7], [9.8, 7.7]], FREE = 5;
const desks = DESKS.map(([x, z], index) => {
  const desk = pupilDesk(); desk.position.set(x, 0, z); school.add(desk);
  if (index !== FREE) {
    const book = shaped(block(.5, .05, .36, .02), clay([0xe58b6b, 0x7fb7d6, 0xf7dc8b, 0xb48ad6, 0x4f8f76][index]), -.2, 1.2, -.08); book.rotation.y = (index % 2 ? 1 : -1) * .14;
    const pencil = shaped(post(.016, .016, .3, 8).rotateZ(Math.PI / 2), clay(0xf2c94c), .4, 1.21, .1); pencil.rotation.y = .5;
    desk.add(book, pencil, shaped(block(.34, .4, .14, .06), clay([0xf4b6ae, 0xa9d3ea, 0xf7dc8b, 0xd7c3f0, 0xa9cfa8][index]), .86, .5, -.1));
  }
  return desk;
});
// the teacher's desk, off to the side of the board
const teacherDesk = new THREE.Group(); teacherDesk.position.set(2.2, 0, 1.7);
teacherDesk.add(shaped(block(2.1, .13, 1, .05), WOOD, 0, 1.2, 0), shaped(block(1.9, 1.1, .08, .03), WOOD_DARK, 0, .1, .44));
for (const [x, z] of [[-.94, -.4], [.94, -.4], [-.94, .4], [.94, .4]]) teacherDesk.add(shaped(post(.06, .05, 1.2, 10), WOOD_DARK, x, 0, z));
teacherDesk.add(shaped(block(.6, .32, .44, .04), clay(0xe58b6b), -.5, 1.33, 0), shaped(post(.1, .085, .2), clay(0xa9d3ea), .5, 1.33, -.1), shaped(ball(.14), clay(0xd9482f), .1, 1.47, .1), shaped(post(.012, .012, .08, 6), clay(0x6b4a34), .1, 1.6, .1));
school.add(teacherDesk);

// ---- people: a teacher by the board, five classmates, and a desk kept free ----
const pick = (list, wanted, fallback) => list.includes(wanted) ? wanted : fallback;
const look = more => ({ gender: 'f', face: 'round', skin: CHOICES.skin[0], hair: 'bob', hairColor: CHOICES.hairColor[0], eyes: 'round', eyeColor: CHOICES.eyeColor[0], brows: 'soft', outfit: 'hanbokSkirt', palette: CHOICES.palette[0], hat: null, glasses: null, bag: null, ...more });
const person = (more, x, z, turn, y = 0) => {
  const body = makeCharacter(look(more)); body.traverse(part => { if (part.isMesh) { part.castShadow = true; part.receiveShadow = true; } });
  body.position.set(x, y, z); body.rotation.y = turn; school.add(body);
  return body;
};
const teacher = person({ body: 'idol', hair: pick(CHOICES.hair, 'teacherChignon', 'bun'), hairColor: CHOICES.hairColor[1], outfit: pick(CHOICES.outfit, 'modernHanbok', 'hanbokSkirt'), palette: CHOICES.palette[4], glasses: pick(CHOICES.glasses, 'round', null) }, BOARD_X + 3.05, 1.35, .35);
const PUPILS = [
  { hair: pick(CHOICES.hair, 'ponytail', 'bob'), hairColor: CHOICES.hairColor[3], skin: CHOICES.skin[2], outfit: pick(CHOICES.outfit, 'cardigan', 'hanbokSkirt'), palette: CHOICES.palette[3] },
  { gender: 'm', hair: pick(CHOICES.hair, 'comma', 'bob'), hairColor: CHOICES.hairColor[2], skin: CHOICES.skin[5], outfit: pick(CHOICES.outfit, 'cropTee', 'hanbokSkirt'), palette: CHOICES.palette[5] },
  { hair: pick(CHOICES.hair, 'wave', 'bob'), hairColor: CHOICES.hairColor[1], skin: CHOICES.skin[1], outfit: pick(CHOICES.outfit, 'sailor', 'hanbokSkirt'), palette: CHOICES.palette[2] },
  { gender: 'm', hair: pick(CHOICES.hair, 'wolf', 'bob'), hairColor: CHOICES.hairColor[0], skin: CHOICES.skin[7], outfit: pick(CHOICES.outfit, 'varsity', 'cropTee'), palette: CHOICES.palette[6] },
  { hair: pick(CHOICES.hair, 'bun', 'bob'), hairColor: CHOICES.hairColor[4], skin: CHOICES.skin[3], outfit: pick(CHOICES.outfit, 'stage', 'hanbokSkirt'), palette: CHOICES.palette[1] },
];
// Classmates face the board but sit half turned to the open side, so their faces show.
const pupils = PUPILS.map((more, index) => person(more, DESKS[index][0], DESKS[index][1] + .92, Math.PI - .95 + (index % 3 - 1) * .12, .16));

// ---- words, in two languages ----
const TEXT = {
  en: {
    login: 'Log in', join: 'Join free', back: '← Whole class', teacher: 'Teacher', yours: 'Your seat',
    places: { room: ['반', 'Classroom'], board: ['칠판', 'Classes'], teacher: ['쌤', 'Teachers'], seat: ['자리', 'My seat'], door: ['문', 'My room'] },
    room: { tag: 'A class in session · sample', title: 'Join the class. Speak Korean <em>out loud</em>, together.', text: 'Small live group classes with a real Korean teacher. Five classmates, one teacher, and a desk kept for you.', go: 'Find my first class' },
    board: { tag: 'The chalkboard', title: 'See what is being taught <em>this week</em>.', text: 'Every class starts from one useful sentence. Browse by topic, level and time, then take a seat.', go: 'Browse classes' },
    teacher: { tag: 'The teacher', title: 'A real Korean teacher, <em>not a script</em>.', text: 'Every teacher is a Korean speaker reviewed by our team. Read their story and choose who you would like to learn from.', go: 'Meet the teachers' },
    seat: { tag: 'The free desk', title: 'This seat is <em>yours</em>.', text: 'Join free, book one class, and sit down next to people who like what you like.', go: 'Take my seat' },
    door: { tag: 'The door', title: 'After class, go home to <em>your own room</em>.', text: 'Invite classmates, keep what you learned on the shelf, and practise in your own space.', go: 'See my room' },
    stage: 'A classroom: a teacher at the chalkboard and students at their desks, with one desk free.',
  },
  ko: {
    login: '로그인', join: '무료로 입학하기', back: '← 교실 전체', teacher: '쌤', yours: '내 자리',
    places: { room: ['반', '교실'], board: ['칠판', '수업'], teacher: ['쌤', '쌤 찾기'], seat: ['자리', '내 자리'], door: ['문', '내 방'] },
    room: { tag: '수업 중인 교실 · 견본', title: '같이 수업 들어요. 한국어를 <em>소리 내어</em> 함께 말해요.', text: '진짜 한국인 쌤과 함께하는 소규모 실시간 그룹 수업. 친구 다섯, 쌤 한 분, 그리고 비워 둔 자리 하나.', go: '첫 수업 찾기' },
    board: { tag: '칠판', title: '<em>이번 주</em>에 무엇을 배우는지 보세요.', text: '모든 수업은 쓸모 있는 한 문장에서 시작해요. 주제, 수준, 시간으로 고르고 자리에 앉으세요.', go: '수업 둘러보기' },
    teacher: { tag: '쌤', title: '대본이 아니라 <em>진짜 한국인 쌤</em>.', text: '모든 쌤은 고쌤 팀이 심사한 한국어 화자예요. 소개를 읽고 배우고 싶은 쌤을 고르세요.', go: '쌤 만나기' },
    seat: { tag: '빈 책상', title: '이 자리는 <em>내 자리</em>예요.', text: '무료로 입학하고 수업 하나를 예약하면, 같은 것을 좋아하는 친구 옆에 앉아요.', go: '내 자리 앉기' },
    door: { tag: '문', title: '수업이 끝나면 <em>내 방</em>으로 가요.', text: '친구를 초대하고, 배운 것을 책장에 두고, 내 공간에서 연습해요.', go: '내 방 보기' },
    stage: '교실: 칠판 앞의 쌤과 책상에 앉은 학생들, 그리고 빈 책상 하나.',
  },
};
// Each place: where the view goes, how close, and where its button leads.
const PLACES = {
  room: { aim: [6.2, 1.7, 5], half: 7, href: '/student/search' },
  board: { aim: [BOARD_X + .5, 2.6, .9], half: 3.2, href: '/student/search', pin: [BOARD_X + 2.3, 4.2, .2] },
  teacher: { aim: [BOARD_X + 2.7, 1.9, 1.6], half: 2.7, href: '/student/teachers', pin: [BOARD_X + 3.05, 3.3, 1.35] },
  seat: { aim: [DESKS[FREE][0] - .4, 1.3, DESKS[FREE][1] + .2], half: 3, href: '/student?auth=signup', pin: [DESKS[FREE][0], 1.55, DESKS[FREE][1] + .6] },
  door: { aim: [DOOR_X - .6, 2.1, .9], half: 3, href: './cozy.html', pin: [DOOR_X, 2.1, .3] },
};
const LINES = [[0, '자, 같이 읽어 볼까요?', 'Now, shall we read it together?'], [3, '같이 먹어요!', 'Let’s eat together!'], [0, '좋아요! 발음이 아주 좋아요.', 'Good! Your pronunciation is great.'], [1, '쌤, 질문 있어요!', 'Teacher, I have a question!'], [0, '네, 말해 보세요.', 'Yes, go ahead.']];

// ---- the page ----
const layer = document.getElementById('layer'), placeBar = document.getElementById('places');
let lang = /^ko/i.test(navigator.language || '') ? 'ko' : 'en', here = 'room';
const speakers = [teacher, ...pupils];
const bubbles = speakers.map(() => { const bubble = document.createElement('p'); bubble.className = 'say'; layer.append(bubble); return bubble; });
const pins = Object.entries(PLACES).filter(([, place]) => place.pin).map(([id, place]) => {
  const pin = document.createElement('button'); pin.type = 'button'; pin.className = 'pin' + (id === 'seat' ? ' yours' : '');
  pin.addEventListener('click', () => go(id)); layer.append(pin);
  return { id, pin, at: new THREE.Vector3(...place.pin) };
});
const placeButtons = Object.keys(PLACES).map(id => {
  const button = document.createElement('button'); button.type = 'button';
  button.addEventListener('click', () => go(id)); placeBar.append(button);
  return { id, button };
});
function go(id) { here = id; pan = 0; paint(); }
function paint() {
  const words = TEXT[lang], copy = words[here];
  document.documentElement.lang = lang;
  document.getElementById('lang').textContent = lang === 'en' ? '한국어' : 'English';
  document.getElementById('login').textContent = words.login; document.getElementById('join').textContent = words.join;
  document.getElementById('tag').textContent = copy.tag; document.getElementById('title').innerHTML = copy.title; document.getElementById('text').textContent = copy.text;
  const link = document.getElementById('go'); link.textContent = copy.go; link.href = PLACES[here].href;
  const backButton = document.getElementById('back'); backButton.textContent = words.back; backButton.hidden = here === 'room';
  canvas.setAttribute('aria-label', words.stage);
  placeButtons.forEach(({ id, button }) => { const [mark, name] = words.places[id]; button.innerHTML = '<b lang="ko"></b><span></span>'; button.firstChild.textContent = mark; button.lastChild.textContent = name; button.setAttribute('aria-pressed', String(id === here)); });
  pins.forEach(({ id, pin }) => { pin.textContent = id === 'seat' ? words.yours : words.places[id][1]; pin.hidden = here !== 'room'; });
  showLine();
}
document.getElementById('lang').addEventListener('click', () => { lang = lang === 'en' ? 'ko' : 'en'; paint(); });
document.getElementById('back').addEventListener('click', () => go('room'));
document.addEventListener('keydown', event => { if (event.key === 'Escape' && here !== 'room') go('room'); });

// ---- the view glides to wherever was pressed ----
const aim = new THREE.Vector3(...PLACES.room.aim), wanted = new THREE.Vector3();
let half = 9, pan = 0, grab = null, size = { width: 1, height: 1 };
function resize() { size = { width: window.innerWidth, height: window.innerHeight }; renderer.setSize(size.width, size.height, false); }
window.addEventListener('resize', resize); resize();
canvas.addEventListener('pointerdown', event => { grab = { x: event.clientX, pan }; canvas.setPointerCapture(event.pointerId); canvas.classList.add('panning'); });
canvas.addEventListener('pointermove', event => { if (grab) pan = Math.max(-5, Math.min(5, grab.pan - (event.clientX - grab.x) * (camera.right - camera.left) / size.width)); });
for (const kind of ['pointerup', 'pointercancel']) canvas.addEventListener(kind, () => { grab = null; canvas.classList.remove('panning'); });
function look3d(ease) {
  const place = PLACES[here], wide = size.width / size.height, phone = size.width < 720;
  // On a wide screen the class sits right of the words; on a phone it sits below them and shows fewer desks, larger.
  const fit = here === 'room' ? (phone ? 5.2 / wide * .62 : Math.max(place.half, 10.4 / wide)) : (phone ? place.half * 1.25 : place.half);
  wanted.set(...place.aim);
  const shiftX = phone ? 0 : -fit * wide * .22, shiftY = phone ? fit * .42 : 0;
  wanted.x += (shiftX + pan) * Math.SQRT1_2 + shiftY * .4; wanted.z += -(shiftX + pan) * Math.SQRT1_2 + shiftY * .4; wanted.y += shiftY * .35;
  if (phone && here === 'room') { wanted.x += 1.6; wanted.z -= 1.2; }
  aim.lerp(wanted, ease); half += (fit - half) * ease;
  Object.assign(camera, { left: -half * wide, right: half * wide, top: half, bottom: -half }); camera.updateProjectionMatrix();
  camera.position.set(aim.x + 30, aim.y + 24.5, aim.z + 30); camera.lookAt(aim);
}

// ---- the lesson goes on: one line at a time ----
let line = -1, nextLine = 1;
function showLine() {
  bubbles.forEach((bubble, index) => {
    const current = LINES[line], on = current && current[0] === index;
    bubble.toggleAttribute('data-on', Boolean(on));
    if (!on) return;
    bubble.innerHTML = (index ? '' : '<i></i>') + '<span lang="ko"></span><small></small>';
    if (!index) bubble.firstChild.textContent = TEXT[lang].teacher;
    bubble.children[index ? 0 : 1].textContent = current[1]; bubble.lastChild.textContent = current[2];
  });
}
const place2d = (node, point) => { point.project(camera); node.style.visibility = Math.abs(point.x) > .98 || Math.abs(point.y) > .98 ? 'hidden' : ''; node.style.transform = 'translate(' + ((point.x + 1) / 2 * size.width).toFixed(1) + 'px,' + ((1 - point.y) / 2 * size.height).toFixed(1) + 'px)'; };
const at = new THREE.Vector3(), clock = new THREE.Clock(), still = window.matchMedia('(prefers-reduced-motion: reduce)');
look3d(1);
renderer.setAnimationLoop(() => {
  const time = clock.getElapsedTime();
  if (time > nextLine) { line = (line + 1) % LINES.length; nextLine = time + (still.matches ? 5 : 3); showLine(); }
  // The teacher gestures at the board while speaking; whoever answers looks up from their desk.
  teacher.userData.pose(LINES[line]?.[0] === 0 && !still.matches ? 'wave' : 'idle', time);
  pupils.forEach(body => body.userData.pose('sit', still.matches ? 2 : time));
  look3d(still.matches ? 1 : .09);
  renderer.render(scene, camera);
  speakers.forEach((body, index) => { body.getWorldPosition(at); at.y += index ? 2.6 : 3.25; place2d(bubbles[index], at); });
  pins.forEach(({ pin, at: where }) => place2d(pin, at.copy(where)));
});
paint();
