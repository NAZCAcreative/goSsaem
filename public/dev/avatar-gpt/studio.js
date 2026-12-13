const stage = document.querySelector('#stage');
const canvas = document.querySelector('#stage-canvas');
const renderStatus = document.querySelector('#render-status');
const lookStatus = document.querySelector('#look-status');
const playback = document.querySelector('#playback');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const editions = {
  claude: () => import('../clay-proto/clay3d.js'),
  gpt: () => import('./clay3d.js'),
  claude2: () => import('../avatar-claude2/clay3d.js'),
  gpt2: () => import('../avatar-gpt2/clay3d.js'),
  gpt3: () => import('../avatar-gpt3/clay3d.js'),
  best: () => import('../avatar-best/clay3d.js'),
};
const comparisons = {
  latest: ['claude2', 'gpt3'],
  merged: ['gpt3', 'best'],
  'merged-claude': ['claude2', 'best'],
  'gpt-history': ['gpt2', 'gpt3'],
  'gpt1-gpt2': ['gpt', 'gpt2'],
  'claude2-gpt2': ['claude2', 'gpt2'],
  compare: Object.keys(editions),
};
const namedAngles = { front: 0, 'three-quarter': Math.PI / 4, back: Math.PI };
const angleButtons = document.querySelectorAll('.angles [aria-pressed]');

const basicLook = {
  v: 1, body: 'cute', gender: 'f', face: 'round', skin: 0, hair: 'bob', hairColor: 0,
  eyes: 'round', eyeColor: 0, brows: 'soft', outfit: 'hanbokSkirt', palette: 0, hat: null, glasses: null, bag: null,
};
const looks = {
  hanbok: basicLook,
  modernHanbok: { ...basicLook, body: 'idol', face: 'peach', skin: 2, hair: 'braids', hairColor: 1,
    eyes: 'dewy', outfit: 'modernHanbok', palette: 3 },
  varsity: { ...basicLook, body: 'idol', gender: 'm', face: 'egg', skin: 3, hair: 'comma', hairColor: 1,
    eyes: 'cat', brows: 'straight', outfit: 'varsity', palette: 7 },
  backpack: { ...basicLook, face: 'heart', skin: 2, hair: 'long', hairColor: 3, eyes: 'dewy', eyeColor: 4,
    outfit: 'cardigan', palette: 4, bag: 'backpack' },
  leather: { ...basicLook, body: 'idol', face: 'diamond', skin: 6, hair: 'wolf', hairColor: 7,
    eyes: 'lash', brows: 'arched', outfit: 'leather', palette: 10 },
};
const tones = ['skin', 'hairColor', 'eyeColor', 'palette'];
const parts = ['face', 'hair', 'eyes', 'brows', 'outfit', 'hat', 'glasses', 'bag'];

function readLookParam(raw, choices) {
  if (raw === null) return null;
  try {
    const look = JSON.parse(raw);
    if (!look || look.v !== 1 || !['cute', 'idol'].includes(look.body) || !['f', 'm'].includes(look.gender)) throw Error();
    if (!choices.every(options =>
      parts.every(part => options[part].includes(look[part])) &&
      tones.every(part => Number.isInteger(look[part]) && look[part] >= 0 && look[part] < options[part].length)
    )) throw Error();
    return Object.fromEntries(Object.keys(basicLook).map(key => [key, look[key]]));
  } catch {
    lookStatus.hidden = false;
    lookStatus.textContent = '링크의 코디를 불러올 수 없어 기본 한복을 표시합니다.';
    return null;
  }
}

function modelLook(look, options) {
  const model = { ...look, body: look.body === 'idol' ? 'idol' : undefined };
  for (const key of tones) model[key] = options[key][look[key]];
  return model;
}

function markChoice(group, value) {
  for (const button of document.querySelectorAll('button[data-' + group + ']')) {
    button.setAttribute('aria-pressed', String(button.dataset[group] === value));
  }
}

function showRenderError(message) {
  stage.removeAttribute('data-ready');
  stage.setAttribute('aria-busy', 'false');
  renderStatus.textContent = message;
  renderStatus.hidden = false;
}

// Match the plaza's 134 × 167.5 CSS-pixel sprite and its downward canvas offset.
function mapViewport(rect) {
  const scale = Math.min(1, rect.width / 134, rect.height / 167.5);
  const width = 134 * scale, height = 167.5 * scale;
  const footFromTop = Math.max(rect.height * .64, 164);
  return { x: rect.x + (rect.width - width) / 2, y: rect.y + rect.height - footFromTop - height * .045, width, height };
}

function createStudio(THREE) {
  const versions = Object.keys(editions);
  const query = new URLSearchParams(location.search);
  function showCustom(look, options) {
    looks.custom = look;
    const custom = document.querySelector('[data-preset=custom]');
    const palette = options.palette[look.palette];
    const hex = value => '#' + value.toString(16).padStart(6, '0');
    custom.style.setProperty('--tone-a', hex(palette.top));
    custom.style.setProperty('--tone-b', hex(palette.bottom));
    custom.hidden = false;
  }
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.autoClear = false;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff6ed, 0xd9bcc1, 1.4));
  const key = new THREE.DirectionalLight(0xfff2e5, 1.85);
  key.position.set(-5.2, 8.5, 10);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 8;
  key.shadow.bias = -.0006;
  key.shadow.normalBias = .03;
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 5, bottom: -4 });
  const fill = new THREE.DirectionalLight(0xe5ecff, .9);
  fill.position.set(5, 4.2, 8);
  const rim = new THREE.DirectionalLight(0xffe2c4, .8);
  rim.position.set(2, 5, -8);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: .11 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(key, fill, rim, floor);

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 100);
  const panes = new Map(versions.map(id => [id, document.querySelector('[data-pane=' + id + ']')]));
  const viewports = new Map(Array.from(panes, ([id, pane]) => [id, pane.querySelector('.viewport')]));
  const cache = new Map();
  let current, preset, mode, selection = 0, checkedLook = false, customOptions;
  let yaw = 0, motion = 'idle', frame = 'full', paused = reducedMotion.matches;
  let clock = 0, previous = 0, request = 0, dirty = true, contextLost = false;
  const rects = new Map();

  function actorFor(version, model, id) {
    const old = cache.get(version);
    if (old?.preset === id) return old;
    const actor = model.makeCharacter(modelLook(looks[id], id === 'custom' ? customOptions : model.CHOICES));
    actor.userData.lookAt = { x: 0, y: 0 };
    actor.userData.pose('idle', 0);
    const entry = { actor, version, preset: id, bounds: new THREE.Box3().setFromObject(actor, true), resources: new Set() };
    actor.traverse(part => {
      if (!part.isMesh) return;
      entry.resources.add(part.geometry);
      for (const material of [].concat(part.material)) {
        entry.resources.add(material);
        for (const value of Object.values(material)) if (value?.isTexture) entry.resources.add(value);
      }
    });
    // One figure per edition. Shared materials and shapes stay resident while another figure uses them.
    cache.set(version, entry);
    if (old) {
      const retained = new Set();
      for (const cached of cache.values()) for (const resource of cached.resources) retained.add(resource);
      for (const resource of old.resources) if (!retained.has(resource)) resource.dispose();
    }
    return entry;
  }

  function resize() {
    const box = stage.getBoundingClientRect();
    renderer.setSize(box.width, box.height, false);
    for (const [id, element] of viewports) {
      const view = element.getBoundingClientRect();
      rects.set(id, { x: view.left - box.left, y: box.bottom - view.bottom, width: view.width, height: view.height });
    }
    redraw();
  }

  function draw() {
    renderer.setScissorTest(false);
    renderer.clear();
    renderer.setScissorTest(true);
    const face = frame === 'face';
    const map = frame === 'map';
    const tall = looks[preset].body === 'idol';
    const centerY = map ? 1.92 : face ? (tall ? 2.68 : 1.9) : current.center.y;
    const pitch = (map ? 22 : face ? 4 : 10) * Math.PI / 180;
    camera.position.set(0, centerY + Math.sin(pitch) * 24, Math.cos(pitch) * 24);
    camera.lookAt(0, centerY, 0);
    current.figures.forEach(({ actor, version }) => {
      const rect = rects.get(version);
      const { x, y, width, height } = map ? mapViewport(rect) : rect;
      if (width < 1 || height < 1) return;
      const aspect = width / height;
      const halfH = map ? 1.98 : face
        ? Math.max(tall ? .81 : 1, (tall ? .77 : 1) / aspect)
        : Math.max(current.size.y * .59, (Math.max(current.size.x, current.size.z) * .57) / aspect);
      Object.assign(camera, { left: -halfH * aspect, right: halfH * aspect, top: halfH, bottom: -halfH });
      camera.updateProjectionMatrix();
      renderer.setViewport(x, y, width, height);
      renderer.setScissor(x, y, width, height);
      actor.rotation.y = yaw;
      scene.add(actor);
      renderer.render(scene, camera);
      scene.remove(actor);
    });
    renderer.setScissorTest(false);
    stage.dataset.ready = 'true';
    stage.setAttribute('aria-busy', 'false');
    renderStatus.hidden = true;
  }

  function tick(now) {
    request = 0;
    if (document.hidden || contextLost || !current) return;
    if (!paused) {
      clock += previous ? Math.min((now - previous) / 1000, .08) : 0;
      for (const { actor } of current.figures) actor.userData.pose(motion, clock);
    }
    previous = now;
    if (dirty || !paused) draw();
    dirty = false;
    if (!paused) request = requestAnimationFrame(tick);
  }

  function redraw() {
    dirty = true;
    if (!request && !document.hidden && !contextLost) request = requestAnimationFrame(tick);
  }

  function settle(time = 1 / 3, figures = current?.figures) {
    if (!current) return;
    clock = time;
    previous = 0;
    // Warm up the joints near the shared playhead, including a model first opened while paused.
    for (let step = 0; step <= 20; step++) {
      const t = Math.max(0, time - (20 - step) / 60);
      for (const { actor } of figures) actor.userData.pose(motion, t);
    }
    redraw();
  }

  async function select(nextMode, nextPreset) {
    const ticket = ++selection;
    const visible = comparisons[nextMode] ?? [nextMode];
    const sameLook = preset === nextPreset;
    const previousMotion = motion;
    const alreadyPosed = new Set(sameLook ? current?.figures : []);
    const time = sameLook ? clock : 1 / 3;
    mode = nextMode;
    preset = nextPreset;
    current = null;
    for (const [id, pane] of panes) pane.hidden = !visible.includes(id);
    stage.dataset.mode = mode;
    stage.toggleAttribute('data-solo', visible.length === 1);
    document.querySelector('.archive-modes').hidden = !['compare', 'gpt1-gpt2', 'claude2-gpt2'].includes(mode);
    markChoice('mode', mode);
    markChoice('preset', preset);
    stage.removeAttribute('data-ready');
    stage.setAttribute('aria-busy', 'true');
    renderStatus.textContent = '아바타를 불러오는 중…';
    renderStatus.hidden = false;
    renderer.setScissorTest(false);
    renderer.clear();
    resize();
    try {
      const models = await Promise.all(visible.map(id => editions[id]()));
      if (ticket !== selection) return;
      if (!checkedLook) {
        if (query.has('look')) {
          customOptions = (await editions.best()).CHOICES;
          if (ticket !== selection) return;
          const custom = readLookParam(query.get('look'), [customOptions]);
          if (custom) showCustom(custom, customOptions);
        }
        checkedLook = true;
      }
      if (!Object.hasOwn(looks, preset)) preset = 'hanbok';
      stage.dataset.preset = preset;
      markChoice('preset', preset);
      const figures = visible.flatMap((version, i) => {
        const model = models[i];
        const supported = parts.every(part => model.CHOICES[part].includes(looks[preset][part]));
        viewports.get(version).textContent = supported ? '' : '이 코디는 합본에서 볼 수 있어요.';
        return supported ? [actorFor(version, model, preset)] : [];
      });
      if (!figures.length) {
        stage.setAttribute('aria-busy','false');
        renderStatus.hidden = true;
        return;
      }
      const bounds = new THREE.Box3();
      for (const figure of figures) bounds.union(figure.bounds);
      current = { figures, center: bounds.getCenter(new THREE.Vector3()), size: bounds.getSize(new THREE.Vector3()) };
      if (previousMotion === motion) settle(time, figures.filter(figure => !alreadyPosed.has(figure)));
      else settle();
    } catch (error) {
      if (ticket !== selection) return;
      console.error('Unable to load the selected avatars.', error);
      showRenderError('아바타를 불러오지 못했습니다. 다른 버전을 선택하거나 새로고침해 주세요.');
    }
  }

  function selectFrame(value) {
    frame = value;
    stage.dataset.frame = frame;
    markChoice('frame', frame);
    resize();
  }

  function setPaused(value) {
    paused = value;
    previous = 0;
    playback.dataset.paused = String(paused);
    playback.setAttribute('aria-label', paused ? '동작 재생' : '동작 일시정지');
    playback.title = playback.getAttribute('aria-label');
    redraw();
  }

  function setYaw(value) {
    yaw = value;
    for (const button of angleButtons) {
      const difference = yaw - namedAngles[button.dataset.turn];
      button.setAttribute('aria-pressed', String(Math.abs(Math.sin(difference / 2)) < .001));
    }
    redraw();
  }

  function turn(direction) {
    if (Object.hasOwn(namedAngles, direction)) setYaw(namedAngles[direction]);
    else setYaw(yaw + (direction === 'left' ? -1 : 1) * Math.PI / 8);
  }

  for (const element of viewports.values()) {
    let drag;
    element.addEventListener('pointerdown', event => {
      if (event.button !== 0 || !event.isPrimary) return;
      element.setPointerCapture(event.pointerId);
      drag = { x: event.clientX, yaw };
    });
    element.addEventListener('pointermove', event => {
      if (!drag || !event.isPrimary) return;
      setYaw(drag.yaw + (event.clientX - drag.x) / 90);
    });
    element.addEventListener('lostpointercapture', () => { drag = undefined; });
    element.addEventListener('keydown', event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      turn(event.key === 'ArrowLeft' ? 'left' : 'right');
    });
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const data = button.dataset;
    if (data.mode) {
      select(data.mode, preset);
      if (button.closest('figcaption')) viewports.get(data.mode).focus({ preventScroll: true });
    } else if (data.preset) select(mode, data.preset);
    else if (data.frame) selectFrame(data.frame);
    else if (data.motion) {
      motion = data.motion;
      markChoice('motion', motion);
      settle();
    } else if (data.turn) turn(data.turn);
    else if (button === playback) setPaused(!paused);
  });

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    contextLost = true;
    showRenderError('그래픽 연결이 끊겼습니다. 복구를 기다리는 중입니다.');
  });
  canvas.addEventListener('webglcontextrestored', () => { contextLost = false; previous = 0; resize(); });
  reducedMotion.addEventListener('change', event => setPaused(event.matches));
  document.addEventListener('visibilitychange', () => { previous = 0; if (!document.hidden) redraw(); });
  new ResizeObserver(resize).observe(stage);
  const initialMode = query.get('mode');
  const initialPreset = query.get('preset');
  const initialMotion = query.get('motion');
  if (['walk', 'wave', 'dance'].includes(initialMotion)) {
    motion = initialMotion;
    markChoice('motion', motion);
  }
  select(Object.hasOwn(editions, initialMode) || Object.hasOwn(comparisons, initialMode) ? initialMode : 'latest',
    query.has('look') ? 'custom' : Object.hasOwn(looks, initialPreset) ? initialPreset : 'hanbok');
  const initialFrame = query.get('frame');
  selectFrame(['face', 'map'].includes(initialFrame) ? initialFrame : 'full');
  const initialAngle = query.get('angle');
  turn(Object.hasOwn(namedAngles, initialAngle) ? initialAngle : 'front');
  setPaused(paused);
}

try {
  createStudio(await import('three'));
} catch (error) {
  console.error('Avatar studio could not open.', error);
  showRenderError('3D 미리보기를 열 수 없습니다. 브라우저의 그래픽 가속 설정을 확인한 뒤 새로고침해 주세요.');
}
