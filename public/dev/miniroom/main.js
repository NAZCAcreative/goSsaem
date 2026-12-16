// The main page: the promise in words, and the same promise happening in the room beside it.
// A teacher and two learners sit round the table and talk about the visitor's chosen interest; one cushion is left free.
// Things in the room teach a word when pressed, so a visitor learns a little Korean before signing up.
import { THREE, CHOICES, makeCharacter, CELL, FURNITURE, START, canvas, renderer, scene, camera, hemi, key, fill, lit, sky, skyDay, skyNight, neonLight } from './room-kit.js';

// ---- words on the page, in two languages ----
const TEXT = {
  en: {
    login: 'Log in', join: 'Join free', night: 'Night lights',
    h1: 'Talk about what you love — <em>in Korean</em>, with a real Korean teacher.',
    lead: 'Small live classes with teachers in Korea.<span> Bring your favorite song, drama or dish. Leave able to say it.</span>',
    ask: 'What brings you to Korean?', go: 'Find my first class', free: 'Free to join · Pay only for the classes you book',
    howTitle: 'From “I know some words” to “we talked”.', howLead: 'Apps teach you words. A teacher gets you talking. Here is how a first week goes.',
    s1: 'Tell us what you love', s1p: 'K-pop, dramas, food, travel or exams. Your classes and your room start from there.',
    s2: 'Meet a teacher who loves it too', s2p: 'Every teacher is a Korean speaker reviewed by our team. Pick the one you would like to talk to.',
    s3: 'Sit down and talk', s3p: 'Join a small group or go one-to-one, live on video. What you said that day stays in your room.',
    whyTitle: 'Why learners pick a class over one more app', whyLead: 'Four things you only get with people.',
    w1: 'You speak from day one', w1p: 'Short turns, real answers, someone who waits for you.',
    w2: 'A teacher, not a script', w2p: 'Ask why. Bring a lyric. Get it explained the way you need.',
    w3: 'A small group', w3p: 'Classmates at your level who like what you like.',
    w4: 'Fits your evening', w4p: 'Evening in the Americas is morning in Korea, when teachers are fresh.',
    lastTitle: 'There is a seat at the table for you.', lastLead: 'Join free, look around the classes, and book when one feels right.',
    fTeachers: 'Meet the teachers', fGuide: 'How it works', fTeach: 'Teach on GoSsaem',
    seat: 'Your seat', teacher: 'Teacher', hear: 'Hear it', seoul: 'in Seoul right now',
    tray0: 'Tap a glowing dot to learn a word · Drag to look around', tray: (n, all) => 'You know <b>' + n + ' of ' + all + '</b> words in this room', trayAll: 'You just learned <b>6 Korean words</b>. Now say them to a teacher.',
    stage: 'A teacher and two students talking round a low table in a cosy Korean room.',
  },
  ko: {
    login: '로그인', join: '무료로 입학하기', night: '밤 조명',
    h1: '좋아하는 것을 <em>한국어로</em>, 진짜 한국인 쌤과 이야기해요.',
    lead: '한국에 있는 쌤과 함께하는 소규모 실시간 수업.<span> 좋아하는 노래, 드라마, 음식을 가져오세요. 그걸 한국어로 말하게 돼요.</span>',
    ask: '한국어를 배우는 이유가 뭐예요?', go: '첫 수업 찾기', free: '입학은 무료 · 예약한 수업만 결제해요',
    howTitle: '“단어는 좀 알아요”에서 “이야기했어요”까지.', howLead: '앱은 단어를 알려 주고, 쌤은 말하게 해 줘요. 첫 주는 이렇게 흘러가요.',
    s1: '좋아하는 것을 알려 주세요', s1p: 'K-팝, 드라마, 음식, 여행, 시험. 수업과 내 방이 거기서 시작돼요.',
    s2: '같은 것을 좋아하는 쌤을 만나요', s2p: '모든 쌤은 고쌤 팀이 심사한 한국어 화자예요. 이야기하고 싶은 쌤을 골라요.',
    s3: '앉아서 이야기해요', s3p: '소그룹이나 1:1로, 화상으로 만나요. 그날 한 말은 내 방에 남아요.',
    whyTitle: '앱 하나 더 대신 수업을 고르는 이유', whyLead: '사람이 있어야만 얻는 네 가지.',
    w1: '첫날부터 말해요', w1p: '짧게 주고받고, 진짜 대답을 듣고, 기다려 주는 사람이 있어요.',
    w2: '대본이 아니라 쌤', w2p: '왜 그런지 물어보세요. 가사를 가져오세요. 필요한 방식으로 설명해 줘요.',
    w3: '소그룹', w3p: '내 수준에, 같은 것을 좋아하는 친구들.',
    w4: '저녁 시간에 딱', w4p: '미주의 저녁은 한국의 아침이라 쌤이 가장 활기찬 시간이에요.',
    lastTitle: '밥상에 한 자리가 비어 있어요.', lastLead: '무료로 입학하고, 수업을 둘러보고, 마음에 들 때 예약하세요.',
    fTeachers: '쌤 만나기', fGuide: '이용 안내', fTeach: '고쌤에서 가르치기',
    seat: '내 자리', teacher: '쌤', hear: '발음 듣기', seoul: '지금 서울',
    tray0: '반짝이는 점을 누르면 단어를 배워요 · 끌어서 둘러보기', tray: (n, all) => '이 방의 단어 <b>&nbsp;' + all + '개 중 ' + n + '개</b>를 알아요', trayAll: '방금 <b>한국어 단어 6개</b>를 배웠어요. 이제 쌤에게 말해 보세요.',
    stage: '아늑한 한국 방의 밥상에 쌤과 학생 두 명이 둘러앉아 이야기하고 있어요.',
  },
};
// What the table talks about for each interest. Each line: who speaks (0 teacher, 1 and 2 learners), Korean, English.
const TOPICS = [
  { id: 'kpop', en: 'K-pop', ko: 'K-팝', lead: 'stick', lines: [[0, '무슨 노래 좋아해요?', 'What song do you like?'], [1, '이 노래 정말 좋아해요!', 'I really love this song!'], [0, '저도요! 가사 같이 읽어 봐요.', 'Me too! Let’s read the lyrics.']] },
  { id: 'drama', en: 'K-dramas', ko: '드라마', lead: 'screen', lines: [[0, '어제 드라마 봤어요?', 'Did you watch the drama yesterday?'], [2, '네! 너무 재미있었어요.', 'Yes! It was so good.'], [0, '그 대사, 같이 말해 봐요.', 'Let’s say that line together.']] },
  { id: 'food', en: 'Food', ko: '음식', lead: 'ramyeon', lines: [[0, '라면 먹을래요?', 'Want some ramyeon?'], [1, '네, 좋아요! 배고파요.', 'Yes, please! I’m hungry.'], [2, '맛있게 드세요!', 'Enjoy your meal!']] },
  { id: 'travel', en: 'Travel', ko: '여행', lead: 'milk', lines: [[0, '서울에 언제 와요?', 'When are you coming to Seoul?'], [2, '다음 달에 가요!', 'I’m going next month!'], [0, '맛집 알려 줄게요.', 'I’ll tell you where to eat.']] },
  { id: 'study', en: 'Study & work', ko: '유학·취업', lead: 'bed', lines: [[0, '오늘 뭐 공부해요?', 'What are we studying today?'], [1, '토픽 준비해요.', 'I’m preparing for TOPIK.'], [0, '같이 해요. 할 수 있어요!', 'Let’s do it together. You can!']] },
];
// Things in the room that teach a word: the piece they sit on, where on it, and the word.
const WORDS = [
  { id: 'ramyeon', on: 'table', at: [0, 1.05, 0], ko: '라면', say: 'ra-myeon', en: 'instant noodles' },
  { id: 'stick', on: 'shelf', at: [.72, 3.05, .05], ko: '응원봉', say: 'eung-won-bong', en: 'light stick' },
  { id: 'screen', on: 'desk', at: [-.35, 2.1, -.75], ko: '컴퓨터', say: 'keom-pyu-teo', en: 'computer' },
  { id: 'milk', on: 'fridge', at: [-.1, 1.95, 0], ko: '바나나우유', say: 'ba-na-na-u-yu', en: 'banana milk' },
  { id: 'bed', on: 'bed', at: [.1, 1.75, -1], ko: '곰 인형', say: 'gom in-hyeong', en: 'teddy bear' },
  { id: 'plant', on: 'plant', at: [0, 2.3, 0], ko: '화분', say: 'hwa-bun', en: 'potted plant' },
];

// ---- the room, as it was left: everything in its first place ----
const pieces = {};
for (const entry of START) {
  const kind = FURNITURE[entry.id], group = kind.build(), w = entry.turn % 2 ? kind.d : kind.w, d = entry.turn % 2 ? kind.w : kind.d;
  group.position.set((entry.x + w / 2) * CELL, 0, (entry.z + d / 2) * CELL); group.rotation.y = -entry.turn * Math.PI / 2;
  scene.add(group); pieces[entry.id] = group;
}
// ---- the people: a teacher facing us, a learner on each side, and one cushion left free ----
const pick = (list, wanted, fallback) => list.includes(wanted) ? wanted : fallback;
const look = more => ({ gender: 'f', face: 'round', skin: CHOICES.skin[0], hair: 'bob', hairColor: CHOICES.hairColor[0], eyes: 'round', eyeColor: CHOICES.eyeColor[0], brows: 'soft', outfit: 'hanbokSkirt', palette: CHOICES.palette[0], hat: null, glasses: null, bag: null, ...more });
const CAST = [
  { seat: 0, look: look({ body: 'idol', hair: pick(CHOICES.hair, 'teacherChignon', 'bun'), hairColor: CHOICES.hairColor[1], outfit: pick(CHOICES.outfit, 'modernHanbok', 'hanbokSkirt'), palette: CHOICES.palette[4], glasses: pick(CHOICES.glasses, 'round', null) }) },
  { seat: 1, look: look({ hair: pick(CHOICES.hair, 'ponytail', 'bob'), hairColor: CHOICES.hairColor[3], skin: CHOICES.skin[2], outfit: pick(CHOICES.outfit, 'cardigan', 'hanbokSkirt'), palette: CHOICES.palette[3] }) },
  { seat: 3, look: look({ gender: 'm', hair: pick(CHOICES.hair, 'comma', 'bob'), hairColor: CHOICES.hairColor[2], skin: CHOICES.skin[5], eyes: pick(CHOICES.eyes, 'wide', 'round'), brows: pick(CHOICES.brows, 'straight', 'soft'), outfit: pick(CHOICES.outfit, 'cropTee', 'hanbokSkirt'), palette: CHOICES.palette[5] }) },
];
const seats = pieces.table.userData.seats;
const people = CAST.map(member => {
  const body = makeCharacter(member.look), seat = seats[member.seat];
  body.traverse(part => { if (part.isMesh) { part.castShadow = true; part.receiveShadow = true; } });
  // Learners sit half turned to the open side of the table, so their faces show instead of the backs of their heads.
  const toViewer = Math.PI / 4, swing = Math.atan2(Math.sin(toViewer - seat.turn), Math.cos(toViewer - seat.turn));
  body.position.set(seat.x, -.12, seat.z); body.rotation.y = seat.turn + (member.seat ? swing * .45 : 0); pieces.table.add(body);
  return body;
});

// At night a warm light hangs over the meal, so the faces at the table stay bright.
const glowOverTable = new THREE.PointLight(0xffd9a0, 0, 9, 1.5); glowOverTable.position.set(0, 3.1, 0); pieces.table.add(glowOverTable);

// ---- the page ----
const hero = document.getElementById('hero'), layer = document.getElementById('layer'), tray = document.getElementById('tray');
let lang = /^ko/i.test(navigator.language || '') ? 'ko' : 'en';
const t = id => TEXT[lang][id];
const bubbles = people.map(() => { const bubble = document.createElement('p'); bubble.className = 'say'; layer.append(bubble); return bubble; });
const seatLink = document.createElement('a'); seatLink.className = 'seat'; seatLink.href = '/student/search'; layer.append(seatLink);
const card = document.createElement('div'); card.className = 'word plate'; card.hidden = true; card.setAttribute('role', 'status');
card.innerHTML = '<strong lang="ko"></strong><span></span><span></span><button type="button"></button>';
const found = new Set();
let open = null;
const dots = WORDS.map(word => {
  const dot = document.createElement('button'); dot.type = 'button'; dot.className = 'dot';
  dot.addEventListener('click', () => { open = open === word ? null : word; found.add(word.id); dot.toggleAttribute('data-found', true); paint(); if (open) speak(word.ko); });
  layer.append(dot);
  return dot;
});
layer.append(card);
function speak(text) {
  if (!('speechSynthesis' in window)) return;
  const voice = new SpeechSynthesisUtterance(text); voice.lang = 'ko-KR'; voice.rate = .85;
  window.speechSynthesis.cancel(); window.speechSynthesis.speak(voice);
}
card.lastChild.addEventListener('click', () => { if (open) speak(open.ko); });
document.addEventListener('keydown', event => { if (event.key === 'Escape' && open) { open = null; paint(); } });

let topic = TOPICS.find(item => item.id === new URLSearchParams(location.search).get('topic')) ?? TOPICS[0];
const topicList = document.getElementById('topics');
const topicButtons = TOPICS.map(item => {
  const entry = document.createElement('li'), button = document.createElement('button'); button.type = 'button';
  button.addEventListener('click', () => { topic = item; line = -1; nextLine = 0; paint(); });
  entry.append(button); topicList.append(entry);
  return button;
});
const state = { night: false };
function paint() {
  document.documentElement.lang = lang;
  for (const node of document.querySelectorAll('[data-t]')) node.innerHTML = t(node.dataset.t);
  document.getElementById('lang').textContent = lang === 'en' ? '한국어' : 'English';
  canvas.setAttribute('aria-label', t('stage'));
  topicButtons.forEach((button, index) => { button.textContent = TOPICS[index][lang]; button.setAttribute('aria-pressed', String(TOPICS[index] === topic)); });
  for (const link of [document.getElementById('go'), seatLink]) link.href = '/student/search?topic=' + topic.id;
  seatLink.textContent = t('seat') + ' →';
  dots.forEach((dot, index) => { const word = WORDS[index]; dot.setAttribute('aria-label', word.en + ' — ' + word.ko); dot.toggleAttribute('data-lead', word.id === topic.lead && !found.has(word.id)); });
  card.hidden = !open;
  if (open) { card.children[0].textContent = open.ko; card.children[1].textContent = open.say; card.children[2].textContent = open.en; card.children[3].textContent = '🔊 ' + t('hear'); }
  tray.innerHTML = !found.size ? t('tray0') : found.size === WORDS.length ? t('trayAll') : t('tray')(found.size, WORDS.length);
  const now = new Intl.DateTimeFormat(lang === 'ko' ? 'ko-KR' : 'en-US', { timeZone: 'Asia/Seoul', hour: 'numeric', minute: '2-digit' }).format(new Date());
  document.getElementById('seoul').textContent = lang === 'ko' ? t('seoul') + ' ' + now : now + ' ' + t('seoul');
  showLine();
}
document.getElementById('lang').addEventListener('click', () => { lang = lang === 'en' ? 'ko' : 'en'; paint(); });

// ---- day and night: it follows the clock in Seoul until the visitor chooses ----
function mood() {
  hero.toggleAttribute('data-night', state.night); document.getElementById('night').setAttribute('aria-pressed', String(state.night));
  hemi.intensity = state.night ? .36 : 1.05; hemi.color.set(state.night ? 0x8fa0d8 : 0xfff3e4);
  key.intensity = state.night ? .24 : 2.0; key.color.set(state.night ? 0xa9b8ff : 0xfff1dc); fill.intensity = state.night ? .16 : .5;
  for (const [material, day, night] of lit) material.emissiveIntensity = state.night ? night : day;
  pieces.lamp.userData.light.intensity = state.night ? 26 : 0; neonLight.intensity = state.night ? 9 : 0; glowOverTable.intensity = state.night ? 16 : 0;
  sky.material.map = state.night ? skyNight : skyDay;
}
const seoulHour = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', hour: 'numeric', hour12: false }).format(new Date())) % 24;
state.night = seoulHour >= 19 || seoulHour < 6;
document.getElementById('night').addEventListener('click', () => { state.night = !state.night; mood(); });
mood();

// ---- the view: close on the table, with the room behind it ----
const focus = new THREE.Vector3();
let pan = 0, grab = null;
canvas.addEventListener('pointerdown', event => { grab = { x: event.clientX, pan }; canvas.setPointerCapture(event.pointerId); canvas.classList.add('panning'); });
canvas.addEventListener('pointermove', event => { if (!grab) return; pan = Math.max(-4.5, Math.min(4.5, grab.pan - (event.clientX - grab.x) * (camera.right - camera.left) / canvas.clientWidth)); frame(); });
for (const kind of ['pointerup', 'pointercancel']) canvas.addEventListener(kind, () => { grab = null; canvas.classList.remove('panning'); });
function frame() {
  const box = canvas.parentElement.getBoundingClientRect(), wide = box.width / Math.max(1, box.height);
  renderer.setSize(box.width, box.height, false);
  pieces.table.getWorldPosition(focus);
  // A tall, narrow scene shows less of the room, so the people stay large on a phone.
  const phone = box.width < 600, half = phone ? 3.5 / Math.min(1, wide) : Math.max(4.4, 4.6 / wide);
  Object.assign(camera, { left: -half * wide, right: half * wide, top: half, bottom: -half }); camera.updateProjectionMatrix();
  const aim = phone ? new THREE.Vector3(focus.x - .5, 1.35, focus.z - .5) : new THREE.Vector3(focus.x - 1.1, 1.8, focus.z - 1.1);
  // Dragging slides the view sideways along the room.
  aim.x += pan * Math.SQRT1_2; aim.z -= pan * Math.SQRT1_2;
  camera.position.set(aim.x + 30, aim.y + 24.5, aim.z + 30); camera.lookAt(aim);
}
new ResizeObserver(frame).observe(canvas.parentElement); frame();

// ---- the conversation: one line at a time, above whoever says it ----
let line = -1, nextLine = 1.2;
function showLine() {
  bubbles.forEach((bubble, index) => {
    const current = topic.lines[line], on = current && current[0] === index;
    bubble.toggleAttribute('data-on', Boolean(on));
    if (on) bubble.innerHTML = (index === 0 ? '<i>' + t('teacher') + '</i>' : '') + '<span lang="ko"></span><small></small>', bubble.children[index === 0 ? 1 : 0].textContent = current[1], bubble.lastChild.textContent = current[2];
  });
}
const place = (node, point) => { point.project(camera); node.style.visibility = Math.abs(point.x) > .96 || Math.abs(point.y) > .96 ? 'hidden' : ''; node.style.transform = 'translate(' + ((point.x + 1) / 2 * canvas.clientWidth).toFixed(1) + 'px,' + ((1 - point.y) / 2 * canvas.clientHeight).toFixed(1) + 'px)'; };
const at = new THREE.Vector3(), clock = new THREE.Clock(), still = window.matchMedia('(prefers-reduced-motion: reduce)');
let seen = true;
new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; }).observe(hero);
renderer.setAnimationLoop(() => {
  if (!seen) return;   // nothing is drawn while the room is scrolled out of view
  const time = clock.getElapsedTime();
  if (time > nextLine) { line = (line + 1) % topic.lines.length; nextLine = time + (still.matches ? 5 : 3.2); showLine(); }
  people.forEach(body => body.userData.pose('sit', still.matches ? 2 : time));
  renderer.render(scene, camera);
  people.forEach((body, index) => { body.getWorldPosition(at); at.y += 2.55; place(bubbles[index], at); });
  WORDS.forEach((word, index) => { at.set(...word.at); pieces[word.on].localToWorld(at); place(dots[index], at); if (open === word) { at.set(...word.at); pieces[word.on].localToWorld(at); place(card, at); } });
  const free = seats[2]; at.set(free.x, .55, free.z); pieces.table.localToWorld(at); place(seatLink, at);
});
paint();
