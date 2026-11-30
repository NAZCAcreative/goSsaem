const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { source } = require('./helpers/ken-rig-source.cjs');
const root = path.resolve(__dirname, '..');
const assetPath = path.join(root, 'public/campus/avatars/ken-picnic/v1');

test('issued Ken v1 game files match the release manifest', () => {
  const files = JSON.parse(fs.readFileSync(path.join(assetPath, 'integrity.json'), 'utf8'));
  for (const [name, sha] of Object.entries(files))
    assert.equal(
      createHash('sha256')
        .update(fs.readFileSync(path.join(assetPath, name)))
        .digest('hex'),
      sha,
      name,
    );
});

function sleevePenetrations(sleeves, bags) {
  let count = 0;
  for (const { mesh, frame: f, size: s } of sleeves) {
    const v = mesh.vertices;
    for (let i = 0; i < v.length; i += 6) {
      const x = v[i] * s[0],
        y = v[i + 1] * s[1],
        z = v[i + 2] * s[2];
      const wx = f[0] * x + f[1] * y + f[2] * z + f[3],
        wy = f[4] * x + f[5] * y + f[6] * z + f[7],
        wz = f[8] * x + f[9] * y + f[10] * z + f[11];
      for (const { frame: b, size: q } of bags) {
        const dx = wx - b[3],
          dy = wy - b[7],
          dz = wz - b[11];
        const bx = (b[0] * dx + b[4] * dy + b[8] * dz) / q[0],
          by = (b[1] * dx + b[5] * dy + b[9] * dz) / q[1],
          bz = (b[2] * dx + b[6] * dy + b[10] * dz) / q[2];
        // The bag's rounded solid is a signed-power sphere in its own joint space.
        if (Math.abs(bx) ** (2 / 0.52) + Math.abs(by) ** (2 / 0.48) + Math.abs(bz) ** (2 / 0.52) < 0.999)
          count++;
      }
    }
  }
  return count;
}

test('each greeting frame clears the visible facial expression and keeps sleeves outside the satchel', () => {
  const { studentModel } = source(path.join(root, 'src/components/campus/avatar-student.ts'));
  const { leatherBox } = source(path.join(root, 'src/components/campus/avatar-spring.ts'));
  const { renderModel } = source(path.join(root, 'src/components/campus/avatar-mesh.ts'));
  const { picnicKenLook, avatarTone } = source(path.join(root, 'src/lib/campus/plaza-avatar.ts'));
  const look = picnicKenLook('ken-picnic-v1'),
    skin = avatarTone(look, 'skin');
  const eyesAndMouth = new Set([0x64442f, 0xffe4bf, 0x5b3927, 0x88482f, 0xfff8df]);
  const width = 112,
    height = 140;
  for (let frame = 0; frame < 25; frame++) {
    const { parts } = studentModel(look, 'wave', frame / 24);
    const sleeves = parts.filter((p) => p.mesh.material === 'twill' && p.color === 0xf1d99b);
    const bag = parts.filter((p) => p.mesh === leatherBox && p.frame[7] > 25);
    assert.equal(sleeves.length, 2);
    assert.ok(bag.length >= 5);
    assert.equal(sleevePenetrations(sleeves, bag), 0, 'Sleeve inside bag at frame ' + frame);
    const faceAt = parts.findIndex((p) => p.mesh.fillLight === 0.42);
    const hand = parts
      .slice(0, faceAt)
      .filter((p) => p.color === skin && p.frame[3] < -23 && p.frame[7] > 54);
    const face = parts.slice(faceAt).filter((p) => p.mesh.fillLight === 0.42 || eyesAndMouth.has(p.color));
    const marked = face.map((p) => ({
      ...p,
      color: eyesAndMouth.has(p.color) ? 0x00ee00 : 0x222222,
      tint: undefined,
    }));
    const withHand = [...marked, ...hand.map((p) => ({ ...p, color: 0xee0000 }))];
    for (const yaw of [0, 90, 180, 270]) {
      const base = new Uint8ClampedArray(width * height * 4),
        withPalm = new Uint8ClampedArray(base.length);
      renderModel({ parts: marked }, yaw, width, height, base);
      renderModel({ parts: withHand }, yaw, width, height, withPalm);
      let hits = 0;
      for (let i = 0; i < base.length; i += 4)
        if (base[i + 1] > 100 && base[i] < 10 && withPalm[i] > 100 && withPalm[i + 1] < 10) hits++;
      assert.equal(hits, 0, 'Hand over expression at ' + yaw + '°, frame ' + frame);
    }
  }
});
