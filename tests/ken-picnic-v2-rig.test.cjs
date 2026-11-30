const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { pathToFileURL } = require('node:url');
const { source } = require('./helpers/ken-rig-source.cjs');

const root = path.resolve(__dirname, '..');
const dir = path.join(root, 'src/components/campus/ken-picnic-v2');
const { picnicModel, greetingAt } = source(path.join(dir, 'model.ts'));
const { renderPicnicModel } = source(path.join(dir, 'shading.ts'));
const { satchel, footwear } = source(path.join(dir, 'clothes.ts'));
const { picnicKenLook } = source(path.join(root, 'src/lib/campus/plaza-avatar.ts'));
const look = picnicKenLook('ken-picnic-v2');
const clip = require('../public/campus/avatars/ken-picnic/v2/greeting.json');
const report = { model: look.model, waveFrames: clip.frameCount };

function eachVertex(part, visit) {
  const v = part.mesh.vertices,
    s = part.size,
    f = part.frame;
  for (let i = 0; i < v.length; i += 6) {
    const x = v[i] * s[0],
      y = v[i + 1] * s[1],
      z = v[i + 2] * s[2];
    visit(
      f[0] * x + f[1] * y + f[2] * z + f[3],
      f[4] * x + f[5] * y + f[6] * z + f[7],
      f[8] * x + f[9] * y + f[10] * z + f[11],
    );
  }
}

// Transform the rendered sleeve's vertices back into each rigid leather panel.
// These powers come from the signed-power parametric surface in clothes.ts.
function sleevePenetrations(sleeves, panels) {
  let hits = 0;
  for (const sleeve of sleeves)
    eachVertex(sleeve, (x, y, z) => {
      for (const { frame: f, size: s } of panels) {
        const dx = x - f[3],
          dy = y - f[7],
          dz = z - f[11];
        const bx = Math.abs((dx * f[0] + dy * f[4] + dz * f[8]) / s[0]);
        const by = Math.abs((dx * f[1] + dy * f[5] + dz * f[9]) / s[1]);
        const bz = Math.abs((dx * f[2] + dy * f[6] + dz * f[10]) / s[2]);
        if (Math.max(bx, by, bz) >= 1) continue;
        if ((bx ** (2 / 0.52) + bz ** (2 / 0.52)) ** (0.52 / 0.46) + by ** (2 / 0.43) < 0.999) hits++;
      }
    });
  return hits;
}

function markedPart(part) {
  let color = 0x282828;
  if (part.semantic === 'expression') color = 0x00ff00;
  if (part.semantic === 'sleeve') color = 0x0000ff;
  if (part.semantic === 'hand') color = part.frame[3] < 0 ? 0xff0000 : 0x0000ff;
  return { ...part, color, tint: color };
}

function isArm(part) {
  return part.semantic === 'sleeve' || part.semantic === 'hand';
}
function green(p, i) {
  return p[i + 1] > p[i] + 35 && p[i + 1] > p[i + 2] + 35;
}
function red(p, i) {
  return p[i] > p[i + 1] + 35 && p[i] > p[i + 2] + 35;
}
function blue(p, i) {
  return p[i + 2] > p[i] + 35 && p[i + 2] > p[i + 1] + 35;
}

test('all greeting frames preserve the visible eyes and mouth from four plaza cameras', () => {
  const width = 144,
    height = 180;
  const full = new Uint8ClampedArray(width * height * 4);
  const withoutArms = new Uint8ClampedArray(full.length);
  const yaws = [0, 90, 180, -90];
  const turns = [undefined, -1, 0, 1];
  const views = yaws.map((yaw) => ({ yaw, peakVisibleExpression: 0, peakRaisedPalm: 0, blockedExpression: 0 }));
  const bagBox = satchel(false).parts[0].mesh;
  let sleeveHits = 0;
  for (const direction of turns)
    for (let frame = 0; frame < clip.frameCount; frame++) {
      const phase = frame / (clip.frameCount - 1);
      const { parts } = picnicModel(look, 'wave', phase, undefined, direction);
      const sleeves = parts.filter((p) => p.semantic === 'sleeve');
      const panels = parts.filter((p) => p.semantic === 'bag' && p.mesh === bagBox);
      assert.ok(
        sleeves.length >= 4 && panels.length >= 4 && parts.some((p) => p.semantic === 'hand'),
        'Missing animated body groups',
      );
      assert.ok(
        parts.some((p) => p.semantic === 'expression' && p.mesh.material === 'eye') &&
          parts.some((p) => p.semantic === 'expression' && p.mesh.material === 'skin'),
        'Missing eye or mouth group',
      );
      sleeveHits += sleevePenetrations(sleeves, panels);
      const marked = parts.map(markedPart);
      const background = marked.filter((p) => !isArm(p));
      for (const view of views) {
        renderPicnicModel({ parts: background }, view.yaw, width, height, withoutArms);
        renderPicnicModel({ parts: marked }, view.yaw, width, height, full);
        let expression = 0,
          palm = 0,
          blocked = 0;
        for (let i = 0; i < full.length; i += 4) {
          if (green(withoutArms, i)) {
            expression++;
            if (red(full, i) || blue(full, i)) blocked++;
          }
          if (red(full, i)) palm++;
        }
        view.peakVisibleExpression = Math.max(view.peakVisibleExpression, expression);
        if (greetingAt(phase).arm > 0.95) view.peakRaisedPalm = Math.max(view.peakRaisedPalm, palm);
        view.blockedExpression += blocked;
        assert.equal(
          blocked,
          0,
          'Hand or sleeve covered eyes/mouth at ' + view.yaw + '°, frame ' + frame + ', turn ' + direction,
        );
      }
    }
  assert.equal(sleeveHits, 0, 'Sleeve vertices inside satchel panels');
  assert.ok(
    views[0].peakVisibleExpression > 20 && views[0].peakRaisedPalm > 12,
    'The front camera must actually see both expression and lifted palm',
  );
  assert.ok(
    views[1].peakVisibleExpression > 5 && views[3].peakVisibleExpression > 5,
    'Both side cameras must resolve a visible eye',
  );
  assert.ok(
    views.filter((v) => v.peakRaisedPalm > 12).length >= 3,
    'The greeting must read from the front, back and near side',
  );
  const firstGlance = 3 / (clip.frameCount - 1);
  const initialHands = picnicModel(look, 'wave', 0)
    .parts.filter((p) => p.semantic === 'hand')
    .map((p) => p.frame);
  const eyeCenters = [-1, 1].map((direction) => {
    const { parts } = picnicModel(look, 'wave', firstGlance, undefined, direction);
    assert.deepEqual(
      parts.filter((p) => p.semantic === 'hand').map((p) => p.frame),
      initialHands,
      'The eyes should move before the arms',
    );
    const eyes = parts.filter((p) => p.semantic === 'expression' && p.mesh.material === 'eye');
    return eyes.reduce((sum, p) => sum + p.frame[3], 0) / eyes.length;
  });
  assert.ok(
    Math.abs(eyeCenters[1] - eyeCenters[0]) > 1,
    'Glancing left and right must displace the eyes in opposite directions',
  );
  Object.assign(report, {
    maskResolution: [width, height],
    turns: ['preview', -1, 0, 1],
    verifiedProjections: turns.length * views.length * clip.frameCount,
    firstGlanceBeforeHandLift: firstGlance * clip.durationMs,
    views,
    sleeveVerticesInsideSatchel: sleeveHits,
  });
});

// Measure the actual lower sole vertices, including orientation, in player space.
// Compare the centroids of contact patches so a foot cannot skate forward while
// still passing a height-only ground check.
function contacts(parts) {
  const sole = footwear(look.shoes).parts[0].mesh;
  const shoes = parts
    .filter((p) => p.semantic === 'shoe' && p.mesh === sole)
    .sort((a, b) => a.frame[3] - b.frame[3]);
  assert.equal(shoes.length, 2);
  return shoes.map((shoe) => {
    const vertices = [];
    eachVertex(shoe, (x, y, z) => vertices.push([x, y, z]));
    const y = Math.min(...vertices.map((v) => v[1]));
    const patch = vertices.filter((v) => v[1] < y + 0.3);
    assert.ok(patch.length > 10, 'Each shoe must have a measurable ground contact area');
    return [
      patch.reduce((sum, v) => sum + v[0], 0) / patch.length,
      y,
      patch.reduce((sum, v) => sum + v[2], 0) / patch.length,
    ];
  });
}

test('both feet land at idle contact positions and remain planted through the greeting', () => {
  const planted = contacts(picnicModel(look, 'idle', 0).parts);
  const maxShift = (points) =>
    Math.max(...points.map((p, foot) => Math.hypot(...p.map((v, i) => v - planted[foot][i]))));
  let idleShift = 0,
    greetingShift = 0,
    stopShift = 0,
    swingClearance = 0,
    keyReleaseSlide = 0;
  for (let frame = 0; frame < clip.frameCount; frame++) {
    const phase = frame / (clip.frameCount - 1);
    idleShift = Math.max(idleShift, maxShift(contacts(picnicModel(look, 'idle', phase).parts)));
    greetingShift = Math.max(greetingShift, maxShift(contacts(picnicModel(look, 'wave', phase).parts)));
  }
  for (let frame = 0; frame < 12; frame++) {
    const feet = contacts(picnicModel(look, 'walk', frame / 12).parts);
    if (frame === 0 || frame === 6) stopShift = Math.max(stopShift, maxShift(feet));
    const lifts = feet.map((p, i) => p[1] - planted[i][1]);
    assert.ok(Math.abs(Math.min(...lifts)) < 0.01, 'A support foot must touch the lawn each walking frame');
    swingClearance = Math.max(swingClearance, ...lifts);
    // Releasing a movement key can interrupt any of the twelve walking poses.
    // The airborne foot may lower to the grass, but neither shoe may move across it.
    for (const motion of ['idle', 'wave']) {
      const released = contacts(picnicModel(look, motion, 0.5, frame / 12).parts);
      for (let i = 0; i < feet.length; i++) {
        assert.ok(Math.abs(released[i][1] - planted[i][1]) < 0.01, 'Released shoe must settle on the lawn');
        keyReleaseSlide = Math.max(
          keyReleaseSlide,
          Math.hypot(released[i][0] - feet[i][0], released[i][2] - feet[i][2]),
        );
      }
    }
  }
  assert.ok(
    planted.every(([, height]) => Math.abs(height) < 1),
    'Idle sole should lie on the ground plane',
  );
  assert.ok(swingClearance > 2, 'The swing foot must clear the lawn');
  assert.ok(stopShift < 0.05, 'Walk-stop displaced a sole by ' + stopShift + ' rig units');
  assert.ok(
    keyReleaseSlide < 0.01,
    'Mid-stride stop slid a shoe ' + keyReleaseSlide + ' rig units across the lawn',
  );
  assert.ok(idleShift < 0.01 && greetingShift < 0.01, 'Idle or waving moved a planted shoe');
  Object.assign(report, {
    idleSoleCenters: planted,
    maxIdleSoleShift: idleShift,
    maxWaveSoleShift: greetingShift,
    maxWalkStopSoleShift: stopShift,
    maxKeyReleaseHorizontalSlide: keyReleaseSlide,
    peakSwingClearance: swingClearance,
  });
});

test('released game art matches its checksums and the editable rig for default and saved outfits', async () => {
  const assets = path.join(root, 'public/campus/avatars/ken-picnic/v2');
  const checksums = JSON.parse(fs.readFileSync(path.join(assets, 'integrity.r2.json'), 'utf8'));
  for (const name of ['renderer.r2.mjs', 'model.r2.json', 'materials.json', 'greeting.json', 'portrait.webp']) {
    assert.equal(
      createHash('sha256')
        .update(fs.readFileSync(path.join(assets, name)))
        .digest('hex'),
      checksums[name],
      name,
    );
  }
  const descriptor = JSON.parse(fs.readFileSync(path.join(assets, 'model.r2.json'), 'utf8'));
  assert.equal(descriptor.rig, 'renderer.r2.mjs');
  const { renderPicnic } = await import(pathToFileURL(path.join(assets, descriptor.rig)).href);
  const samples = [
    [look, 0, 'idle', 0],
    [look, 90, 'walk', 4 / 12],
    [{ ...look, hat: 'none', accessory: 'bookbag', hairColor: 'chestnut' }, 180, 'wave', 11 / 24, 3 / 12, -1],
    [look, 0, 'wave', 3 / 24, 8 / 12, 1],
  ];
  const width = 144,
    height = 180;
  for (const [outfit, yaw, motion, phase, planted, turn] of samples) {
    const expected = new Uint8ClampedArray(width * height * 4),
      issued = new Uint8ClampedArray(expected.length);
    renderPicnicModel(picnicModel(outfit, motion, phase, planted, turn), yaw, width, height, expected);
    renderPicnic(outfit, yaw, motion, phase, width, height, issued, planted, turn);
    assert.ok(
      Buffer.from(expected).equals(Buffer.from(issued)),
      'Release differs from source at ' + yaw + '°, ' + motion,
    );
  }
  report.bundleIdentity = {
    asset: descriptor.rig,
    sha256: checksums[descriptor.rig],
    identicalRenders: samples.length,
  };
});

test.after(() => {
  const file = process.env.KEN_RIG_EVIDENCE;
  if (file && report.views && report.idleSoleCenters && report.bundleIdentity) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(report, null, 2) + '\n');
  }
});
