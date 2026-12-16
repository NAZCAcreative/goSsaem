// An evening on the porch of a hanok. A teacher has poured two cups of tea and one cushion is empty.
// She asks how your day was; you answer in Korean, and as you talk the dusk turns to night.
import { THREE, CHOICES, makeCharacter, clay, shaped, block, post, ball, puck, painted, canvas, renderer, scene, hemi, key, fill, room as cosyRoom } from './room-kit.js';

cosyRoom.visible = false;   // the shared stage comes with a bedroom; this page builds a porch on it instead
const still = window.matchMedia('(prefers-reduced-motion: reduce)');
const WOOD = clay(0xb07a48), DARK = clay(0x6b4128), DEEP = clay(0x4a2c1b), STONE = clay(0xa9a294), TILE = clay(0x4a5362, { roughness: .6, emissive: 0x1a2436, emissiveIntensity: .7 });
const yard = new THREE.Group(); scene.add(yard);
const DECK = .5;   // the porch floor stands this high off the ground

// ---- the ground, the far wall and the hills ----
const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 48).rotateX(-Math.PI / 2), clay(0xb9a587)); ground.receiveShadow = true; yard.add(ground);
yard.add(shaped(block(44, 1.5, .5, .1), clay(0xd9cdb6), 0, 0, -6.5), shaped(block(44.4, .28, .9, .1), TILE, 0, 1.5, -6.5));
const hills = new THREE.Mesh(new THREE.PlaneGeometry(90, 16), new THREE.MeshBasicMaterial({ transparent: true, fog: false, map: painted(512, 128, (ctx, w, h) => {
  for (const [tone, base, swing, step] of [['#8d83a8', 70, 26, .013], ['#6f6990', 88, 20, .021], ['#544f74', 104, 14, .034]]) {
    ctx.fillStyle = tone; ctx.beginPath(); ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 4) ctx.lineTo(x, base - Math.sin(x * step + base) * swing - Math.sin(x * step * 2.7) * swing * .3);
    ctx.lineTo(w, h); ctx.fill();
  }
}) }));
hills.position.set(0, 6.2, -26); yard.add(hills);

// ---- the house: a porch, a wall with two lit paper doors, pillars and a tiled eave ----
yard.add(shaped(block(9.6, DECK, 4.4, .06), WOOD, 0, 0, 0), shaped(block(9.2, .5, 4, .04), DEEP, 0, -.02, 0));
for (let i = 0; i < 7; i++) yard.add(shaped(block(.03, .012, 4.36, .004), DARK, -3.6 + i * 1.2, DECK, 0));
yard.add(shaped(block(9.6, 4.1, .24, .05), clay(0xf1e6cf), 0, DECK, -2.1), shaped(block(9.6, .9, .3, .04), DARK, 0, DECK, -2.06));
const doorPaper = painted(256, 384, (ctx, w, h) => {
  ctx.fillStyle = '#ffe9b8'; ctx.fillRect(0, 0, w, h);
  const glow = ctx.createRadialGradient(w / 2, h * .62, 10, w / 2, h * .62, h * .7); glow.addColorStop(0, '#fff6d8'); glow.addColorStop(1, '#f3c987'); ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#5a3620'; ctx.lineWidth = 6;
  for (let i = 0; i <= 4; i++) { ctx.beginPath(); ctx.moveTo(i * w / 4, 0); ctx.lineTo(i * w / 4, h); ctx.stroke(); }
  for (let i = 0; i <= 5; i++) for (const lift of [-8, 8]) { ctx.beginPath(); ctx.moveTo(0, i * h / 5 + lift); ctx.lineTo(w, i * h / 5 + lift); ctx.stroke(); }
  ctx.lineWidth = 18; ctx.strokeRect(0, 0, w, h);
});
const doorLight = new THREE.MeshStandardMaterial({ map: doorPaper, emissive: 0xffffff, emissiveMap: doorPaper, emissiveIntensity: .6, roughness: .8 });
for (const x of [-2.75, -1.05, 1.05, 2.75]) { const leaf = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 3), doorLight); leaf.position.set(x, DECK + 1.62, -1.97); yard.add(leaf); }
yard.add(shaped(block(7.6, .2, .2, .04), DARK, 0, DECK + 3.14, -1.95));
for (const x of [-4.55, 4.55]) for (const z of [-2, 1.95]) yard.add(shaped(block(.36, 4.2, .36, .06), DARK, x, DECK, z), shaped(block(.6, .22, .6, .06), STONE, x, DECK - .22, z));
yard.add(shaped(block(9.9, .32, .34, .05), DARK, 0, DECK + 4.1, 1.95));
const roof = new THREE.Group(); roof.position.set(0, DECK + 4.5, -.2); roof.rotation.x = .16;
roof.add(shaped(block(12, .34, 7, .1), TILE));
for (let i = 0; i < 37; i++) roof.add(shaped(post(.1, .1, 7, 14).rotateX(Math.PI / 2), TILE, -5.76 + i * .32, .3, 0), shaped(post(.115, .115, .06, 18).rotateX(Math.PI / 2), clay(0x555a66, { roughness: .5 }), -5.76 + i * .32, .3, 3.5));
roof.add(shaped(block(12, .16, .2, .05), clay(0x555a66, { roughness: .5 }), 0, .1, 3.42));
for (let i = 0; i < 19; i++) roof.add(shaped(post(.055, .055, 2.6, 12).rotateX(Math.PI / 2), WOOD, -4.5 + i * .5, -.09, 2.1));
yard.add(roof);
// a stone step with two pairs of shoes: hers, and a place for yours
yard.add(shaped(block(3, .24, .9, .08), STONE, 0, 0, 2.75));
for (const step of [-.12, .12]) yard.add(shaped(ball(.1, .06, .22), clay(0xfffaf0), -.9 + step, .3, 2.75));
[[.5, 4.2, .62], [1.1, 5.6, .7], [.3, 7.1, .66], [1.2, 8.7, .74]].forEach(([x, z, r]) => yard.add(shaped(puck(r, .1), STONE, x, 0, z)));

// ---- on the porch: a tea table, two cushions, a sleeping cat ----
const tea = new THREE.Group(); tea.position.set(0, DECK, .75);
tea.add(shaped(puck(.72, .08), DARK, 0, .36, 0), shaped(post(.5, .56, .36, 20), DEEP));
const pot = clay(0xe9e2d0, { roughness: .35 });
tea.add(shaped(ball(.17, .14, .17), pot, 0, .58, -.08), shaped(post(.03, .045, .2, 8).rotateZ(-1), pot, .2, .56, -.08), shaped(ball(.04), pot, 0, .74, -.08));
const CUPS = [[-.36, .16], [.36, .2]];
for (const [x, z] of CUPS) tea.add(shaped(post(.085, .06, .1, 14), pot, x, .44, z), shaped(post(.07, .07, .01, 14), clay(0xb8892f, { roughness: .2 }), x, .535, z));
yard.add(tea);
const steamStuff = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .3, depthWrite: false });
const steam = CUPS.flatMap(([x, z], cup) => [0, 1, 2].map(puff => { const mesh = new THREE.Mesh(new THREE.SphereGeometry(.05, 10, 8), steamStuff.clone()); mesh.userData = { x, z, at: puff / 3 + cup * .17 }; tea.add(mesh); return mesh; }));
yard.add(shaped(puck(.6, .16), clay(0xb5423a), -1.35, DECK, .7));
const yours = shaped(puck(.6, .16), clay(0x3f5f9c, { emissive: 0xffc27a, emissiveIntensity: 0 }), 1.35, DECK, .7); yard.add(yours);
const cat = new THREE.Group(); cat.position.set(3.3, DECK, 1.1); cat.rotation.y = -.5;
const fur = clay(0xf0c38a);
cat.add(shaped(ball(.34, .2, .25), fur, 0, .19, 0), shaped(ball(.15, .14, .14), fur, .3, .2, .12), shaped(post(.045, .03, .5, 8).rotateZ(Math.PI / 2 - .2), fur, -.36, .1, .14));
for (const side of [-.06, .06]) cat.add(shaped(new THREE.ConeGeometry(.05, .09, 4), fur, .3 + side, .34, .12));
yard.add(cat);

// ---- lanterns, a wind bell, a persimmon tree and jars ----
function lantern() {
  const group = new THREE.Group(), ink = clay(0x2b2622);
  const red = clay(0xd94b3d, { emissive: 0xff7a4a, emissiveIntensity: .3 }), blue = clay(0x3f6fb5, { emissive: 0x6f9bff, emissiveIntensity: .3 });
  group.add(shaped(post(.012, .012, .7, 6), ink, 0, .7, 0), shaped(post(.1, .2, .1, 16), ink, 0, .6, 0), shaped(post(.2, .2, .32, 16), red, 0, .28, 0), shaped(post(.2, .2, .28, 16), blue, 0, 0, 0), shaped(post(.2, .1, .08, 16), ink, 0, -.08, 0), shaped(post(.02, .02, .3, 6), clay(0xe2b24a), 0, -.38, 0));
  const light = new THREE.PointLight(0xffb070, 0, 9, 1.6); light.position.y = .2; group.add(light);
  group.userData = { red, blue, light };
  return group;
}
const lanterns = [-3.4, 3.4].map(x => { const hung = lantern(); hung.position.set(x, DECK + 2.75, 2.1); yard.add(hung); return hung; });
const bell = new THREE.Group(); bell.position.set(1.9, DECK + 4.05, 2.15);
bell.add(shaped(post(.008, .008, .5, 6), clay(0x2b2622), 0, -.5, 0), shaped(post(.04, .1, .14, 12), clay(0x8fb3a4, { metalness: .6, roughness: .3 }), 0, -.64, 0), shaped(block(.1, .16, .01, .004), clay(0xf6dfa0), 0, -.9, 0));
yard.add(bell);
const tree = new THREE.Group(); tree.position.set(7.2, 0, -1.6);
tree.add(shaped(post(.16, .26, 3.4, 10), DEEP));
for (const [turn, lift, reach] of [[.3, 2.4, 1.9], [2.2, 2.9, 1.6], [3.9, 2.6, 1.7], [5.2, 3.2, 1.3]]) {
  const branch = shaped(post(.05, .1, reach, 8), DEEP, 0, lift, 0); branch.rotation.set(0, turn, 1.05); tree.add(branch);
  for (let i = 0; i < 3; i++) { const out = .5 + i * .5; tree.add(shaped(ball(.17, .15, .17), clay(0xf08a3c, { roughness: .45 }), -Math.sin(1.05) * out * Math.cos(turn), lift + Math.cos(1.05) * out - .2, Math.sin(1.05) * out * Math.sin(turn))); }
}
yard.add(tree);
for (const [x, z, r] of [[-6.3, .2, .62], [-5.4, 1.2, .44], [-7, 1.4, .36]]) yard.add(shaped(ball(r, r * 1.05, r), clay(0x5e3d28, { roughness: .4 }), x, r, z), shaped(puck(r * .62, .12), clay(0x4a2e1d, { roughness: .4 }), x, r * 2 - .04, z));

// ---- the teacher, sitting on her cushion and turned a little toward you ----
const pick = (list, wanted, fallback) => list.includes(wanted) ? wanted : fallback;
const teacher = makeCharacter({ body: 'idol', gender: 'f', face: 'round', skin: CHOICES.skin[0], hair: pick(CHOICES.hair, 'teacherChignon', 'bun'), hairColor: CHOICES.hairColor[1], eyes: 'round', eyeColor: CHOICES.eyeColor[0], brows: 'soft', outfit: pick(CHOICES.outfit, 'modernHanbok', 'hanbokSkirt'), palette: CHOICES.palette[4], hat: null, glasses: pick(CHOICES.glasses, 'round', null), bag: null });
teacher.traverse(part => { if (part.isMesh) { part.castShadow = true; part.receiveShadow = true; } });
teacher.position.set(-1.35, DECK - .42, .7); teacher.rotation.y = .5; yard.add(teacher);

// ---- small living things: fireflies and falling leaves ----
const FLIES = 46, flyAt = new Float32Array(FLIES * 3), flySeed = Array.from({ length: FLIES }, (_, i) => [((i * 7.3) % 17) - 8.5, .5 + (i * 1.7) % 3.4, 2.4 + (i * 2.9) % 7, i * 1.31]);
const flies = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(flyAt, 3)), new THREE.PointsMaterial({ map: painted(32, 32, (ctx, w) => { const dot = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); dot.addColorStop(0, '#fff'); dot.addColorStop(.35, '#fff6'); dot.addColorStop(1, '#fff0'); ctx.fillStyle = dot; ctx.fillRect(0, 0, w, w); }), color: 0xfff0a0, size: .3, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
yard.add(flies);
const leafStuff = new THREE.MeshStandardMaterial({ color: 0xe9843a, side: THREE.DoubleSide, roughness: .8 });
const leaves = Array.from({ length: 12 }, (_, i) => { const leaf = new THREE.Mesh(new THREE.CircleGeometry(.09, 6), leafStuff); leaf.userData = { x: 3 + (i * 1.9) % 6, z: -2 + (i * 2.3) % 6, at: i / 12, spin: 1 + (i % 4) * .6 }; yard.add(leaf); return leaf; });

// ---- light: the sun goes down as the talk goes on ----
key.target.position.set(0, 1, 0); key.position.set(-11, 6.5, 8);
Object.assign(key.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13 }); key.shadow.camera.updateProjectionMatrix();
const inside = new THREE.PointLight(0xffc98a, 1, 12, 1.5); inside.position.set(0, DECK + 1.6, -.9); yard.add(inside);
scene.fog = new THREE.Fog(0xe8a98a, 24, 70);
const shade = (from, to, mix) => new THREE.Color(from).lerp(new THREE.Color(to), mix);
let night = 0, nightGoal = 0;
function light(mix) {
  hemi.color.copy(shade(0xffcfa8, 0x6f7fc4, mix)); hemi.groundColor.copy(shade(0x9a7468, 0x2c2748, mix)); hemi.intensity = .8 - mix * .32;
  key.color.copy(shade(0xff9a5c, 0x9fb6ff, mix)); key.intensity = 2.3 - mix * 1.75;
  fill.color.set(0xbfc8ff); fill.intensity = .18 + mix * .12;
  doorLight.emissiveIntensity = .6 + mix * .75; inside.intensity = 1 + mix * 5;
  lanterns.forEach(hung => { hung.userData.light.intensity = mix * 7; hung.userData.red.emissiveIntensity = .3 + mix * 1.5; hung.userData.blue.emissiveIntensity = .3 + mix * 1.3; });
  scene.fog.color.copy(shade(0xe8a98a, 0x232a52, mix)); hills.material.color.copy(shade(0xffe4d2, 0x5d6aa8, mix)); flies.material.opacity = Math.max(0, mix - .25) * 1.3;
  ground.material.color.copy(shade(0xb9a587, 0x8f8aa0, mix));
  document.body.style.setProperty('--night', mix.toFixed(3));
}

// ---- the view: you stand in the yard, then sit down across from her ----
const eye = new THREE.PerspectiveCamera(30, 1, .1, 200), look = new THREE.Vector3(), pointer = { x: 0, y: 0 };
let seated = 0, seatedGoal = 0, tall = false;
function frame() {
  const box = canvas.getBoundingClientRect(); renderer.setSize(box.width, box.height, false);
  eye.aspect = box.width / Math.max(1, box.height); tall = eye.aspect < .8; eye.fov = tall ? 34 : 30; eye.updateProjectionMatrix();
}
new ResizeObserver(frame).observe(canvas); frame();
window.addEventListener('pointermove', event => { pointer.x = event.clientX / innerWidth - .5; pointer.y = event.clientY / innerHeight - .5; });
function aim(time) {
  const ease = seated * seated * (3 - 2 * seated), drift = still.matches ? 0 : Math.sin(time * .25) * .12;
  // A tall screen stands further back, and looks lower so the porch sits above the words.
  const far = tall ? 25 - ease * 6.5 : 15.5 - ease * 4.1, up = tall ? 3.6 - ease * .8 : 3.5 - ease * 1.1;
  eye.position.set(.5 + pointer.x * .7 + drift, up - pointer.y * .3, far);
  look.set(-.05, tall ? .35 + ease * .5 : 1.75 - ease * 1.05, 0); eye.lookAt(look);
}

// ---- words ----
const TEXT = {
  en: { login: 'Log in', sound: 'Sound', sample: 'A sample scene', her: 'Teacher', me: 'You', opening: 'Somewhere, someone has poured you a cup of tea.', note: 'You just told someone how you feel — in Korean.', go: 'Save my seat', again: 'From the start', small: 'Live small-group Korean classes with real Korean teachers.', stage: 'Evening on the porch of a Korean house. A teacher sits by a tea table with two cups; the cushion across from her is empty.' },
  ko: { login: '로그인', sound: '소리', sample: '견본 장면', her: '쌤', me: '나', opening: '어딘가에서, 누군가 당신의 차를 따라 두었어요.', note: '방금, 한국어로 마음을 전했어요.', go: '내 자리 맡아 두기', again: '처음부터', small: '진짜 한국인 쌤과 함께하는 소규모 실시간 한국어 수업.', stage: '한옥 툇마루의 저녁. 쌤이 찻잔 두 개를 놓고 앉아 있고, 맞은편 방석이 비어 있어요.' },
};
// The talk. Each of her lines waits for one of your replies; a reply may carry the answer she gives back.
const TALK = [
  { ko: '어서 와요. 차 한잔해요.', en: 'Come in. Let’s have some tea.', replies: [{ ko: '네, 좋아요.', en: 'Yes, I’d love to.' }] },
  { ko: '오늘 하루 어땠어요?', en: 'How was your day?', replies: [
    { ko: '좋았어요.', en: 'It was good.', back: ['다행이에요. 저도 기뻐요.', 'I’m glad. That makes me happy, too.'] },
    { ko: '피곤했어요.', en: 'I’m tired.', back: ['고생했어요. 오늘은 푹 쉬어요.', 'You worked hard today. Rest well tonight.'] },
    { ko: '설렜어요.', en: 'I was excited.', back: ['와, 무슨 일이에요? 다음에 꼭 들려줘요.', 'Oh, what happened? Tell me all about it next time.'] }] },
  { ko: '', en: '', note: true, replies: [{ ko: '고마워요, 쌤.', en: 'Thank you, teacher.' }] },
  { ko: '내일도 여기서 만나요.', en: 'Let’s meet here again tomorrow.', end: true, replies: [] },
];
let lang = /^ko/i.test(navigator.language || '') ? 'ko' : 'en', step = -1, answer = null, sound = true, busy = false;
const t = id => TEXT[lang][id];
const who = document.getElementById('who'), line = document.getElementById('line'), mean = document.getElementById('mean'), note = document.getElementById('note'), replies = document.getElementById('replies'), ending = document.getElementById('ending'), words = document.getElementById('words');

// ---- sound: a wind bell made here, and the browser's Korean voice ----
let audio = null;
function chime(pitch = 0) {
  if (!sound) return;
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    const now = audio.currentTime, base = 587.33 * 2 ** ([0, 2, 4, 7, 9, 12][pitch % 6] / 12);
    for (const [ratio, level, life] of [[1, .16, 2.6], [2.76, .05, 1.4], [5.4, .02, .7]]) {
      const tone = audio.createOscillator(), volume = audio.createGain();
      tone.frequency.value = base * ratio; volume.gain.setValueAtTime(0, now); volume.gain.linearRampToValueAtTime(level, now + .01); volume.gain.exponentialRampToValueAtTime(.0001, now + life);
      tone.connect(volume).connect(audio.destination); tone.start(now); tone.stop(now + life);
    }
  } catch { /* a browser without sound still shows the scene */ }
}
function speak(text) {
  if (!sound || !text || !('speechSynthesis' in window)) return;
  const voice = new SpeechSynthesisUtterance(text); voice.lang = 'ko-KR'; voice.rate = .82;
  window.speechSynthesis.cancel(); window.speechSynthesis.speak(voice);
}

/** Fades the words out, changes them, and fades them back in. */
function turn(change) {
  words.dataset.away = '';
  setTimeout(() => { change(); delete words.dataset.away; }, still.matches ? 0 : 520);
}
function show() {
  const now = TALK[step], hers = answer?.back ?? [now.ko, now.en];
  who.textContent = t('her'); line.textContent = hers[0]; mean.textContent = lang === 'en' ? hers[1] : '';
  note.textContent = now.note ? t('note') : ''; note.hidden = !now.note;
  replies.replaceChildren(...now.replies.map(reply => {
    const button = document.createElement('button'); button.type = 'button'; button.innerHTML = '<span lang="ko"></span><small></small>';
    button.firstChild.textContent = reply.ko; button.lastChild.textContent = lang === 'en' ? reply.en : '';
    button.addEventListener('click', () => say(reply));
    return button;
  }));
  ending.hidden = !now.end; document.getElementById('go').textContent = t('go'); document.getElementById('again').textContent = t('again'); document.getElementById('small').textContent = t('small');
}
/** You say a line; it stays a moment, then she answers. */
function say(reply) {
  if (busy) return; busy = true;
  chime(step + 1); speak(reply.ko);
  if (step === 0) seatedGoal = 1;
  turn(() => { who.textContent = t('me'); line.textContent = reply.ko; mean.textContent = lang === 'en' ? reply.en : ''; note.hidden = true; replies.replaceChildren(); });
  setTimeout(() => {
    step += 1; answer = reply.back ? reply : null; nightGoal = Math.min(1, step / 3);
    turn(() => { show(); busy = false; speak(answer ? answer.back[0] : TALK[step].ko); });
  }, still.matches ? 1200 : 2100);
}
function begin() {
  step = 0; answer = null; seatedGoal = 0; nightGoal = 0; busy = false;
  turn(show);
}
function paint() {
  document.documentElement.lang = lang;
  document.getElementById('lang').textContent = lang === 'en' ? '한국어' : 'English'; document.getElementById('login').textContent = t('login');
  document.getElementById('sound').textContent = t('sound') + (sound ? ' ♪' : ' ·'); document.getElementById('sound').setAttribute('aria-pressed', String(sound));
  document.getElementById('sample').textContent = t('sample'); document.getElementById('opening').textContent = t('opening'); canvas.setAttribute('aria-label', t('stage'));
  if (step >= 0) show();
}
document.getElementById('lang').addEventListener('click', () => { lang = lang === 'en' ? 'ko' : 'en'; paint(); });
document.getElementById('sound').addEventListener('click', () => { sound = !sound; if (!sound) window.speechSynthesis?.cancel(); else chime(2); paint(); });
document.getElementById('again').addEventListener('click', () => { chime(0); begin(); });
paint();
// The scene is alone for a moment, with one line; then she speaks.
setTimeout(() => { document.body.dataset.open = ''; begin(); }, still.matches ? 600 : 3400);

// ---- every frame ----
const clock = new THREE.Clock(); let last = 0;
renderer.setAnimationLoop(() => {
  const time = clock.getElapsedTime(), passed = Math.min(.5, time - last); last = time;
  // Paced by the clock, not the frame, so a slow machine sees the same dusk.
  night += (nightGoal - night) * (still.matches ? 1 : 1 - Math.exp(-passed * .8)); seated += (seatedGoal - seated) * (still.matches ? 1 : 1 - Math.exp(-passed * 1.4));
  light(night); aim(time);
  teacher.userData.pose('sit', still.matches ? 2 : time);
  yours.material.emissiveIntensity = step === 0 ? .25 + Math.sin(time * 2.2) * .18 : 0;
  if (!still.matches) {
    steam.forEach(puff => { const rise = (time * .22 + puff.userData.at) % 1; puff.position.set(puff.userData.x + Math.sin(rise * 5 + puff.userData.at * 9) * .04, .56 + rise * .7, puff.userData.z); puff.scale.setScalar(.7 + rise * 1.8); puff.material.opacity = .34 * Math.sin(rise * Math.PI); });
    bell.rotation.z = Math.sin(time * 1.3) * .09; lanterns.forEach((hung, index) => { hung.rotation.z = Math.sin(time * .9 + index * 2) * .035; });
    cat.children[0].scale.y = 1 + Math.sin(time * 1.6) * .04;
    leaves.forEach(leaf => { const fall = (time * .05 * leaf.userData.spin + leaf.userData.at) % 1; leaf.position.set(leaf.userData.x + Math.sin(fall * 9 + leaf.userData.at * 20) * .7, 4.6 - fall * 4.6, leaf.userData.z + fall * 2); leaf.rotation.set(fall * 9 * leaf.userData.spin, fall * 5, fall * 7); });
    flySeed.forEach(([x, y, z, seed], i) => { flyAt[i * 3] = x + Math.sin(time * .35 + seed) * 1.3; flyAt[i * 3 + 1] = y + Math.sin(time * .6 + seed * 2) * .5; flyAt[i * 3 + 2] = z + Math.cos(time * .3 + seed) * 1.1; });
    flies.geometry.attributes.position.needsUpdate = true; flies.material.size = .3 + Math.sin(time * 3) * .05;
  } else flySeed.forEach(([x, y, z], i) => { flyAt.set([x, y, z], i * 3); flies.geometry.attributes.position.needsUpdate = true; });
  renderer.render(scene, eye);
});
