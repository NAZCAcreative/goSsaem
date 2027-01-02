/* eslint-disable */
// Generated from public/dev/avatar-best/clay3d.js by scripts/sync-character3d.cjs. Edit that file, then run the script.
// The campus character: Claude's and GPT's editions joined.
// From Claude: the materials with a soft edge light, shading painted into the colours, smooth joins, and every
// garment, hat and hairstyle GPT did not rework. From GPT: the sculpted head, painted eyes, brows and mouth,
// the hands, the bob, comma, wolf, long and braided hair, and the hanbok, varsity, leather and cardigan outfits.
// Every part is separate, so skin, hair, clothes and accessories change freely.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { facePoint, hatFit, tuckUnderHat } from './hair-base.js';
import { addTeacherEffect } from './teacher-effects.js';
import { shapeFace, sculptHead, openMouth, pose as easePose } from './face.js';
import { makeFinalEye, makeBrow, makeLid } from './eyes.js';
import { sculptedCuts, sculptFinalHair } from './hair.js';
import { courtOutfits, dressFinal, koreanOutfits, roleHanbok } from './wardrobe.js';
import { paintSurface } from './illustration.js';

const HEAD = { y: 1.9, rx: 0.84, ry: 0.74, rz: 0.78 };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const noise3 = (x, y, z) => (Math.sin(x * 3.1 + y * 1.7) + Math.sin(y * 4.3 + z * 2.9) + Math.sin(z * 3.7 + x * 2.3)) / 3;

// ---- materials: one per finish, so skin glows softly, hair shines, cloth stays matte and shoes are glossy ----
const FINISH = {
  skin: { roughness: .58, sheen: .5, sheenRoughness: .45, sheenColor: 0xffb7a2, rim: [1, .8, .68, .26] },
  hair: { roughness: .4, clearcoat: .2, clearcoatRoughness: .45, sheen: .3, sheenRoughness: .5, sheenColor: 0xfff0dc, rim: [1, .93, .82, .2] },
  cloth: { roughness: .92, sheen: .55, sheenRoughness: .6, sheenColor: 0xfff4e6, rim: [1, .96, .9, .14] },
  silk: { roughness: .61, sheen: .80, sheenRoughness: .43, sheenColor: 0xffeadb },
  leather: { roughness: .38, clearcoat: .35, clearcoatRoughness: .3, rim: [1, 1, 1, .1] },
  gloss: { roughness: .28, clearcoat: .6, clearcoatRoughness: .18, rim: [1, 1, 1, .12] },
  enamel: { roughness: .28, clearcoat: .6, clearcoatRoughness: .18, rim: [1, 1, 1, .12] },
  metal: { roughness: .3, metalness: .55, clearcoat: .35, rim: [1, 1, .9, .12] },
};
const surfaces = new Map();
let glossy, weave;
function grain() {
  if (weave) return weave;
  const size = 256, canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d'), image = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) { const v = 118 + Math.random() * 16 + noise3((i % size) / 14, Math.floor(i / size) / 14, 2) * 12; image.data.set([v, v, v, 255], i * 4); }
  ctx.putImageData(image, 0, 0);
  weave = new THREE.CanvasTexture(canvas); weave.wrapS = weave.wrapT = THREE.RepeatWrapping; weave.repeat.set(14, 14);
  return weave;
}
function material(finish = 'cloth') {
  if (surfaces.has(finish)) return surfaces.get(finish);
  const woven = finish === 'knit' || finish === 'tartan';
  const { rim, grain: bump, ...look } = FINISH[woven ? 'cloth' : finish];
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide, ...look });
  if (finish === 'skin' || finish === 'hair' || finish === 'cloth' || finish === 'silk' || woven) {
    surfaces.set(finish, paintSurface(m, finish));
    return m;
  }
  if (bump) { m.bumpMap = grain(); m.bumpScale = bump; }
  // a soft light along the silhouette, strongest on surfaces that face up: the figure separates from any background
  const f = v => v.toFixed(3);
  m.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',
      'float edgeLight = pow(1.0 - saturate(dot(normal, geometryViewDir)), 2.6) * (0.4 + 0.6 * saturate(normal.y * 0.6 + 0.5));\n' +
      'outgoingLight += vec3(' + f(rim[0]) + ', ' + f(rim[1]) + ', ' + f(rim[2]) + ') * mix(vec3(1.0), diffuseColor.rgb, 0.55) * edgeLight * ' + f(rim[3]) + ';\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'finish-' + finish;
  surfaces.set(finish, m);
  return m;
}
const ink = () => (glossy ??= new THREE.MeshStandardMaterial({ color: 0x2c211f, roughness: .2 }));

/** Smooth normals after a shape has been reworked. Points that share a place share a normal, so seams and poles do not crease. */
function renormal(g) {
  g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, sums = new Map(), keys = new Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const key = Math.round(p.getX(i) * 2000) + '/' + Math.round(p.getY(i) * 2000) + '/' + Math.round(p.getZ(i) * 2000); keys[i] = key;
    const sum = sums.get(key); if (sum) { sum[0] += n.getX(i); sum[1] += n.getY(i); sum[2] += n.getZ(i); } else sums.set(key, [n.getX(i), n.getY(i), n.getZ(i)]);
  }
  for (let i = 0; i < p.count; i++) { const [x, y, z] = sums.get(keys[i]), l = Math.hypot(x, y, z) || 1; n.setXYZ(i, x / l, y / l, z / l); }
  return g;
}
// ---- geometry helpers (cached, low-poly where it does not show) ----
const cache = new Map();
const memo = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
const ball = (w = 14, h = 10) => memo('ball' + w + '/' + h, () => new THREE.SphereGeometry(1, w, h));
// The comparison model's soft rectangular leather panels, with broad faces and rounded seams.
const bagPanel = () => memo('bag-panel', () => {
  const g = new THREE.SphereGeometry(1, 36, 20), p = g.attributes.position, n = g.attributes.normal;
  const power = (v, e) => Math.sign(v) * Math.abs(v) ** e;
  const normal = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    p.setXYZ(i, power(x,.58), power(y,.58), power(z,.58));
    normal.set(power(x,1.42), power(y,1.42), power(z,1.42)).normalize();
    n.setXYZ(i, normal.x, normal.y, normal.z);
  }
  return g;
});
const capsule = (r, l) => memo('cap' + r + '/' + l, () => new THREE.CapsuleGeometry(r, l, 4, 12));
const ring = (r, t, arc = Math.PI * 2) => memo('ring' + r + '/' + t + '/' + arc, () => new THREE.TorusGeometry(r, t, 6, 20, arc));
const lathe = (profile, segments = 24) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments);
const tube = (points, radius, segments = 16) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), segments, radius, 6, false);
function knead(geometry, amount = .008, scale = 2.4) {
  const p = geometry.attributes.position; geometry.computeVertexNormals(); const n = geometry.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const d = noise3(p.getX(i) * scale, p.getY(i) * scale, p.getZ(i) * scale) * amount;
    p.setXYZ(i, p.getX(i) + n.getX(i) * d, p.getY(i) + n.getY(i) * d, p.getZ(i) + n.getZ(i) * d);
  }
  return renormal(geometry);
}
/** Rounds a hand-drawn outline: a curve through its points, so cloth swells and falls without corners. */
const soft = (profile, detail = 5) => new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y))).getPoints((profile.length - 1) * detail).map(v => [Math.max(0, v.x), v.y]);
function pleated(profile, pleats, depth, span) {
  const g = lathe(soft(profile, span ? 2 : 5), pleats * 10), p = g.attributes.position, shade = new Float32Array(p.count), top = span ? span[1] : profile[profile.length - 1][1], bottom = span ? span[0] : profile[0][1];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), fall = (top - p.getY(i)) / (top - bottom), k = 1 + Math.sin(Math.atan2(z, x) * pleats) * depth * fall;
    p.setX(i, x * k); p.setZ(i, z * k);
    // each pleat has a lit ridge and a deep fold, strongest at the hem; a line of shadow sits just above the hem
    shade[i] = Math.sin(Math.atan2(z, x) * pleats) * (.05 + .1 * fall) - .1 * Math.exp(-(((fall - .93) / .03) ** 2)) + .08 * smooth(.965, 1, fall);
  }
  g.setAttribute('shade', new THREE.BufferAttribute(shade, 1));
  return renormal(g);
}
/** Paints soft folds into a garment: light and dark bands that run down it and drift as they fall. */
function folds(g, count = 7, amount = .05, lean = 2.4) {
  const p = g.attributes.position, shade = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), y = p.getY(i); shade[i] = (Math.sin(a * count + y * lean) * .7 + Math.sin(a * count * 2.3 + y * 5 + 1) * .3) * amount; }
  g.setAttribute('shade', new THREE.BufferAttribute(shade, 1));
  return g;
}
/** A flat band laid along a path on the body: a collar, a ribbon or a strap. `shift` slides it sideways, `ends` tapers both ends. */
function strap(points, width, thick = .02, { shift = 0, lift = 0, ends = 0, tail = false, segments = 20 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), around = 8, positions = [], index = [];
  const side = new THREE.Vector3(), out = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const u = i / segments, at = curve.getPoint(u), along = curve.getTangent(u);
    out.set(at.x, 0, at.z); if (out.lengthSq() < 1e-6) out.set(0, 0, 1); out.normalize(); side.crossVectors(along, out).normalize(); out.crossVectors(side, along).normalize();
    const k = ends ? Math.max(.08, Math.min(1, (tail ? 1 - u : Math.min(u, 1 - u)) / ends)) : 1;
    for (let j = 0; j < around; j++) {
      const a = j / around * Math.PI * 2, x = Math.cos(a) * width / 2 * k + shift, z = Math.sin(a) * thick + lift;
      positions.push(at.x + side.x * x + out.x * z, at.y + side.y * x + out.y * z, at.z + side.z * x + out.z * z);
      if (i < segments) { const p = i * around + j, q = i * around + (j + 1) % around; index.push(p, q, p + around, q, q + around, p + around); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); g.setIndex(index); g.computeVertexNormals();
  return g;
}
const tone = (color, other, amount) => new THREE.Color(color).lerp(new THREE.Color(other), amount).getHex();
/** Collects coloured pieces and bakes them into one mesh. */
class Sculpt {
  constructor(finish = 'skin') { this.finish = finish; this.parts = new Map(); }
  add(geometry, color, position = [0, 0, 0], scale = [1, 1, 1], rotation = [0, 0, 0], finish = this.finish) {
    const g = geometry.clone();
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...position), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)), new THREE.Vector3(...scale)));
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
    const c = new THREE.Color(color), count = g.attributes.position.count, colors = new Float32Array(count * 3);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    const shade = g.attributes.shade, normal = g.attributes.normal;   // optional light/dark per vertex: ridges catch light, grooves sink
    for (let i = 0; i < count; i++) {
      // painted shading: whatever faces the ground is a little darker and warmer, whatever faces the sky a little lighter
      const ny = normal.getY(i), under = Math.max(0, -ny), s = (shade ? shade.getX(i) : 0) + Math.max(0, ny) * .05;
      const soft = finish === 'skin' ? .45 : 1, lift = s > 0 ? s * .45 : 0, k = (1 + Math.min(0, s)) * (1 - under * .2 * soft);
      colors.set([c.r * k + (1 - c.r) * lift, (c.g * k + (1 - c.g) * lift) * (1 - under * .05 * soft), (c.b * k + (1 - c.b) * lift) * (1 - under * .03 * soft)], i * 3);
    }
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    if (!this.parts.has(finish)) this.parts.set(finish, []);
    this.parts.get(finish).push(g);
    return this;
  }
  lump(color, position, scale, rotation) { return this.add(memo('lump', () => knead(new THREE.SphereGeometry(1, 16, 11), .012, 3)), color, position, scale, rotation); }
  /** A lock of hair: a lump with strands running down it. */
  lock(color, position, scale, rotation) {
    return this.add(memo('lock', () => {
      const g = new THREE.SphereGeometry(1, 18, 12), p = g.attributes.position, shade = new Float32Array(p.count);
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), w = Math.sin(Math.atan2(z, x) * 5 + y * 1.4), k = 1 + w * .03 * (1 - y * y);
        p.setXYZ(i, x * k, y, z * k); shade[i] = w * .08 + y * .05;
      }
      g.setAttribute('shade', new THREE.BufferAttribute(shade, 1)); g.computeVertexNormals();
      return g;
    }), color, position, scale, rotation);
  }
  build() {
    if (!this.parts.size) return null;
    const sections = [], finishes = [];
    for (const [finish, pieces] of this.parts) {
      sections.push(pieces.length > 1 ? mergeGeometries(pieces) : pieces[0]); finishes.push(material(finish));
      if (pieces.length > 1) for (const g of pieces) g.dispose();
    }
    const merged = sections.length === 1 ? sections[0] : mergeGeometries(sections, true);
    if (sections.length > 1) for (const g of sections) g.dispose();
    merged.userData.owned = true;
    this.parts.clear();
    const m = new THREE.Mesh(merged, finishes.length === 1 ? finishes[0] : finishes); m.castShadow = true; m.receiveShadow = true;
    return m;
  }
}
/** A point on the head, from a compass angle (0 = front, + = the character's left) and a height from -1 to 1. */
function onHead(angle, height, out = 1) {
  const k = Math.sqrt(Math.max(0, 1 - height * height));
  return [Math.sin(angle) * HEAD.rx * k * out, height * HEAD.ry * out, Math.cos(angle) * HEAD.rz * k * out];
}

/** The same, on the skin itself: the lower half of the head follows the face shape, so features sit on every jaw. */
function onFace(face, angle, height, out = 1) {
  const h = Math.max(-1, Math.min(1, height)), k = Math.sqrt(1 - h * h), [kx, kz] = h < 0 && face ? face(-h, Math.sin(-h * Math.PI)) : [1, 1];
  return [Math.sin(angle) * HEAD.rx * k * kx * out, h * HEAD.ry * out, Math.cos(angle) * HEAD.rz * k * kz * out];
}

// ---- rig: hips and legs below, a waist joint, then chest, arms and head ----
/** Face shapes: how wide and deep the lower half of the head is, from the middle (d = 0) to the chin (d = 1); s swells at the cheeks. */
const FACES = {
  round: (d, s) => [1 + .09 * s, 1 + .03 * s],                           // the original round face
  peach: (d, s) => [1 + .15 * s, 1 + .05 * s],                           // fuller cheeks
  soft: (d, s) => [1 + .04 * s - .08 * d ** 1.6, 1 + .02 * s],
  oval: d => [1 - .18 * d ** 1.5, 1],
  heart: (d, s) => [1 + .1 * s - .3 * d ** 2.4, 1],
  square: (d, s) => [1 + .09 * Math.sqrt(s), 1 + .02 * s],
  slim: d => [1 - .34 * d ** 1.4, 1 - .03 * d],
  // taller heads, for the long-legged build: `head` narrows and lengthens the whole head, hair and hat included
  egg: Object.assign((d, s) => [1 + .03 * s - .2 * d ** 1.7, 1], { head: [.9, 1.1] }),
  long: Object.assign((d, s) => [1 + .02 * s - .1 * d ** 1.6, 1], { head: [.86, 1.16] }),
  diamond: Object.assign((d, s) => [1 + .1 * s - .34 * d ** 2, 1], { head: [.9, 1.1] }),
  vline: Object.assign(d => [1 - .3 * d ** 1.5, 1 - .03 * d], { head: [.9, 1.12] }),
  tallRound: Object.assign((d, s) => [1 + .07 * s, 1 + .02 * s], { head: [.9, 1.08] }),
};
function buildRig(skin, face, neck, headSculpt) {
  const root = new THREE.Group(), waist = new THREE.Group(), chest = new THREE.Group(), head = new THREE.Group();
  waist.position.y = .72; chest.position.y = -.72; head.position.y = HEAD.y; root.add(waist); waist.add(chest); chest.add(head);
  const rig = { root, waist, chest, head, skin, face, faceShape: face, lower: new Sculpt(), upper: new Sculpt(), skull: new Sculpt(), arms: [], legs: [] };
  if (headSculpt) head.add(headSculpt(face, skin));
  else {
    const skull = new THREE.SphereGeometry(1, 32, 22), p = skull.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < 0) { const [kx, kz] = face(-y, Math.sin(-y * Math.PI)); p.setX(i, p.getX(i) * kx); p.setZ(i, p.getZ(i) * kz); } }
    renormal(skull);
    rig.skull.add(skull, skin, [0, 0, 0], [HEAD.rx, HEAD.ry, HEAD.rz]);
  }
  for (const s of [-1, 1]) rig.skull.add(ball(), skin, [s * HEAD.rx * .99, -.16, -.04], [.075, .15, .12]);
  rig.upper.add(lathe([[.46, .7], [.47, .82], [.42, 1.08], [.33, 1.26], [.2, 1.36], [0, 1.38]]), skin);
  if (neck) rig.upper.add(memo('neck', () => new THREE.CylinderGeometry(.14, .17, .34, 16)), skin, [0, 1.44, 0]);
  rig.lower.add(lathe([[0, .4], [.3, .42], [.44, .58], [.47, .76]]), skin);
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(s * .395, 1.2, .043); chest.add(arm);
    rig.arms.push({ group: arm, side: s, sculpt: new Sculpt().add(capsule(.122, .28), skin, [0, -.2, 0]) });
    const leg = new THREE.Group(); leg.position.set(s * .2, .5, 0); root.add(leg);
    rig.legs.push({ group: leg, side: s, sculpt: new Sculpt().add(capsule(.16, .2), skin, [0, -.2, 0]).add(ball(), skin, [0, -.42, .08], [.18, .11, .26]) });
  }
  return rig;
}

// The wrist follows the same elbow bend as the sleeve. A separate hinge lets the
// hand turn out and spread its silhouette during a wave without twisting the cuff.
function fitHand(arm, skin, stretch) {
  const fingers = new Sculpt('skin'), side = arm.side;
  fingers.add(ball(20, 14), skin, [0, -.072, .008], [.113, .119, .082]);
  for (const [x, length] of [[-.074, .055], [-.026, .068], [.024, .063], [.070, .047]]) {
    fingers.add(ball(12, 10), skin, [side * x, -.138 - length * .15, .026], [.037, length, .052], [.16, 0, -.11 * side]);
  }
  fingers.add(ball(14, 10), skin, [-side * .087, -.064, .066], [.048, .087, .053], [-.32, 0, -side * .55]);
  const wrist = new THREE.Group(), elbow = new THREE.Group();
  const bendAt = -.21 * stretch;
  elbow.position.y = bendAt;
  wrist.position.set(0, -.38 - .36 * (stretch - 1) - bendAt, .014);
  wrist.add(fingers.build());
  if (arm.handProp) wrist.add(arm.handProp);
  elbow.add(wrist); arm.group.add(elbow);
  return (bendX, bendZ, wave, time) => {
    elbow.rotation.set(bendX, 0, bendZ, 'ZXY');
    wrist.rotation.set(.15 - .22 * wave, side * (.81 - .68 * wave), side * wave * (.18 + .24 * Math.sin(time * 12 - .46)));
  };
}

// ---- face: separate small meshes so expressions can change ----
/** Eyes with whites. w, h: size of the white; iris and pupil as a share of it; lid: how much an eyelid covers; tilt: outer corner up (+) or down (-). */
const EYES = {
  round: { w: .166, h: .20, iris: .81, pupil: .43, line: true },
  big: { w: .165, h: .2, iris: .74, pupil: .4, sparkle: true },
  sleepy: { w: .16, h: .175, iris: .76, pupil: .42, lid: .32 },
  lash: { w: .15, h: .185, iris: .7, pupil: .38, line: true, lashes: 3 },
  cat: { w: .165, h: .155, iris: .78, pupil: .44, tilt: .14, line: true, lashes: 1, sparkle: true },
  droopy: { w: .158, h: .17, iris: .76, pupil: .42, tilt: -.14, lid: .18 },
  tiny: { w: .135, h: .165, pupil: .52 },
  oval: { w: .125, h: .2, iris: .82, pupil: .46, line: true },
  wide: { w: .185, h: .15, iris: .8, pupil: .44, sparkle: true },
  ring: { w: .15, h: .175, iris: .8, pupil: .4, dark: true, sparkle: true },
  // big-eyed kinds
  jumbo: { w: .17, h: .2, iris: .8, pupil: .45, sparkle: true, line: true },
  dewy: { w: .165, h: .19, iris: .88, pupil: .5, sparkle: true },
  doll: { w: .16, h: .2, iris: .78, pupil: .42, lashes: 2, line: true, sparkle: true },
  puppy: { w: .17, h: .18, iris: .85, pupil: .5, tilt: -.1, sparkle: true },
  starry: { w: .16, h: .19, iris: .86, pupil: .38, dark: true, sparkle: true },
};
/** Eyebrows. l: half length, t: thickness, a: height of the inner end, the middle and the outer end; y lifts the whole brow. */
const BROWS = {
  soft: { l: .1, t: .016, a: [0, .02, 0] },
  straight: { l: .12, t: .02, a: [0, 0, 0] },
  arched: { l: .12, t: .016, a: [-.012, .042, -.012] },
  thick: { l: .12, t: .03, a: [0, .015, 0] },
  thin: { l: .13, t: .01, a: [0, .02, -.005] },
  bold: { l: .12, t: .022, a: [-.028, 0, .024] },
  gentle: { l: .11, t: .016, a: [.034, .01, -.02] },
  dot: { dot: true },
  high: { l: .1, t: .014, a: [0, .02, 0], y: .07 },
  long: { l: .16, t: .014, a: [0, .022, -.02] },
  bushy: { l: .09, t: .036, a: [0, .01, 0] },
  rainbow: { l: .11, t: .018, a: [-.03, .03, -.03] },
  slit: { l: .12, t: .022, a: [-.01, 0, .016], slit: true },
};
// A girl's eyes gain a lash and a firm upper line; a boy's keep only the lashes their eye shape was drawn with.
const eyeKinds = new Map();
function eyeFor(name, sex) {
  const kind = EYES[name];
  if (!kind || !sex?.lash) return kind;
  const key = name + sex.lash;
  if (!eyeKinds.has(key)) eyeKinds.set(key, sex.lash > 0 ? { ...kind, line: true, lashes: (kind.lashes ?? (kind.line ? 1 : 0)) + 1 } : { ...kind, lashes: kind.lashes ?? 0 });
  return eyeKinds.get(key);
}
function buildFace(rig, edition) {
  const white = memo('eye-glint', () => new THREE.MeshBasicMaterial({ color: 0xfffaf2 }));
  const skin = new THREE.Color(rig.skin), mouthTone = skin.clone().multiplyScalar(.31).lerp(new THREE.Color(0x843e48), .68);
  const lip = memo('lip-' + rig.skin, () => new THREE.MeshStandardMaterial({ color: mouthTone, roughness: .66 }));
  const part = (geometry, mat, position, scale, rotation) => { const m = new THREE.Mesh(geometry, mat); if (position) m.position.set(...position); if (scale) m.scale.set(...scale); if (rotation) m.rotation.set(...rotation); return m; };
  const eyes = [], brows = [];
  for (const s of [-1, 1]) {
    const eye = new THREE.Group(); eye.position.set(...facePoint(rig.faceShape, s * (edition.eyeSpacing ?? .405), edition.eyeHeight ?? -.17, 1.006)); eye.rotation.set(.14, s * .37, 0);
    const open = new THREE.Group(), wide = new THREE.Group();
    const happy = edition.lid?.(s, true) ?? part(ring(.085, .022, Math.PI), ink(), [0, -.03, .02]);
    const closed = edition.lid?.(s, false) ?? part(ring(.085, .02, Math.PI), ink(), [0, .03, .02], null, [0, 0, Math.PI]);
    const kind = eyeFor(rig.eyes, rig.sex);
    let gaze;
    if (kind) {
      const lens = edition.eye(kind, rig.eyeColor, s);
      gaze = lens.gaze;
      open.add(lens.group);
      const startled = lens.group.clone();
      startled.scale.set(1.05, 1.13, 1);
      wide.add(startled);
    } else {
      wide.add(part(ball(20, 14), ink(), null, [.12, .13, .04]), part(ball(10, 8), white, [-.03, .045, .04], [.045, .045, .045]));
      if (rig.eyes === 'smile') {
        open.add(happy.clone());
      } else if (rig.eyes === 'twinkle') {
        open.add(part(ball(20, 14), ink(), null, [.12, .135, .04]), part(ball(10, 8), white, [-.04, .055, .04], [.04, .04, .012]), part(ball(10, 8), white, [.04, -.05, .04], [.026, .026, .012]), part(ball(8, 6), white, [.05, .05, .04], [.014, .014, .01]));
      } else if (rig.eyes === 'bean') {
        open.add(part(ball(20, 14), ink(), null, [.085, .155, .04]), part(ball(10, 8), white, [-.02, .075, .04], [.03, .034, .012]), part(ball(10, 8), white, [.015, -.06, .04], [.04, .05, .012]));
      } else {
        open.add(part(ball(20, 14), ink(), null, [.105, .135, .04]), part(ball(10, 8), white, [-.03, .05, .04], [.036, .036, .036]), part(ball(8, 6), white, [.035, -.045, .04], [.017, .017, .017]));
      }
    }
    eye.add(open, happy, closed, wide); rig.head.add(eye);
    eyes.push({ eye, open, happy, closed, wide, gaze });
    const shape = BROWS[rig.brows];
    if (shape) {
      const g = new THREE.Group(), tone = memo('brow' + rig.browColor, () => new THREE.MeshStandardMaterial({ color: rig.browColor, roughness: .7 }));
      g.position.set(...onHead(s * .4, .13 + (shape.y ?? 0), 1.02)); g.rotation.y = s * .36;
      if (edition.brow && !shape.dot) g.add(edition.brow({ ...shape, t: shape.t * (rig.sex?.brow ?? 1) }, s, tone));
      else if (shape.dot) g.add(part(ball(10, 8), tone, null, [.038, .03, .016]));
      else {
        const [inner, middle, outer] = shape.a, ends = [[-s * shape.l, inner, -.012], [0, middle, .008], [s * shape.l, outer, -.03]];
        g.add(part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ends.map(e => new THREE.Vector3(...e))), 8, shape.t, 6, false), tone, null, [1, 1, .6]));
        for (const e of [ends[0], ends[2]]) g.add(part(ball(8, 6), tone, [e[0], e[1], e[2] * .6], [shape.t, shape.t, shape.t * .6]));
        if (shape.slit) g.add(part(ball(8, 6), memo('lid' + rig.skin, () => new THREE.MeshStandardMaterial({ color: rig.skin, roughness: .85 })), [s * shape.l * .5, (middle + outer) / 2, .004], [.011, shape.t * 1.7, .02], [0, 0, s * -.4]));
      }
      rig.head.add(g); brows.push({ g, y: g.position.y });
    }
  }
  edition.faceDetails?.(rig);
  const at = facePoint(rig.faceShape, 0, -.54, 1.018);
  const smile = new THREE.Group();
  smile.position.set(...at);
  const smileLine = memo('smile-line', () => tube([[-.080, .009, -.005], [-.045, -.003, .004], [.007, -.007, .009], [.052, -.002, .004], [.078, .011, -.005]], .009, 16));
  smile.add(part(smileLine, lip));
  const rouge = rig.sex?.lip ?? .46;
  const lowerLip = memo('lip-light-' + rig.skin + '/' + rouge, () => new THREE.MeshStandardMaterial({ color: skin.clone().lerp(new THREE.Color(0xd37c76), rouge), roughness: .53 }));
  smile.add(part(ball(16, 8), lowerLip, [.004, -.014, .008], [.034, .007, .007]));
  if (edition.smileWidth) smile.scale.x = edition.smileWidth;
  const mouths = {
    smile,
    open: edition.openMouth?.(rig) ?? part(memo('halfball', () => new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)), lip, [at[0], at[1] + .03, at[2] - .01], [.11, .11, .03]),
    o: part(ball(12, 10), lip, [at[0], at[1] - .01, at[2]], [.05, .06, .03]),
  };
  rig.head.add(...Object.values(mouths));
  return (name, blink, gx = 0, gy = 0) => {
    const look = name === 'happy' ? ['happy', 'open'] : name === 'surprised' ? ['wide', 'o'] : name === 'closed' ? ['closed', 'smile'] : [blink > .93 ? 'closed' : 'open', 'smile'];
    for (const e of eyes) {
      e.eye.visible = !rig.eyesHidden;
      if (e.gaze) e.gaze.set(gx * .22, gy * .15);
      e.open.scale.y = 1 - .95 * blink;
      e.open.position.set(e.gaze ? 0 : gx * .023, -.013 * blink, 0);
      for (const key of ['open', 'happy', 'closed', 'wide']) e[key].visible = key === look[0];
    }
    for (const key of Object.keys(mouths)) mouths[key].visible = key === look[1];
    for (const b of brows) b.g.position.y = b.y + (name === 'surprised' ? .04 : name === 'happy' ? .014 : 0);     // brows lift with the mood
  };
}

// ---- hair ----
/**
 * One sculpted shell: grooves follow the flow of the hair, the hairline curves across the forehead and the
 * face stays open. `drop` is how far the hair falls below the middle of the head; with `hang` it leaves the
 * head and falls freely, flaring or curling at the tips.
 */
function hairShell(o) {
  const U = 84, V = 42, open = o.open ?? 1.18, positions = [], uvs = [], hidden = [], shade = [], index = [], grooves = o.grooves ?? 14, depth = o.depth ?? .022;
  for (let iv = 0; iv <= V; iv++) for (let iu = 0; iu <= U; iu++) {
    const v = iv / V, a = (iu / U * 2 - 1) * Math.PI;              // a = 0 is the front, the seam is at the back
    const w = grooves ? Math.sin(a * grooves + v * (o.twist ?? 0) + Math.sin(v * 7) * (o.wobble ?? .25)) : 0;
    let y, h;
    if (v <= .5) { const theta = v / .5 * Math.PI / 2; y = Math.cos(theta); h = Math.sin(theta); }
    else {
      const t = (v - .5) / .5;
      // Close-cropped hair clears the ear but follows the skull farther down at the nape.
      const nape = !o.hang && o.drop >= .3 && o.drop <= .4 ? .31 * smooth(1.47,2.43,Math.abs(a)) : 0;
      y = -t * (o.drop+nape) - (o.hang ? smooth(.72, 1, t) * w * .03 : 0);
      h = o.hang ? 1 + (o.flare ?? 0) * Math.sin(t * Math.PI / 2) + (o.wave ?? 0) * Math.sin(t * 9 + a * 3) * t - (o.curl ?? 0) * smooth(.62, 1, t) + (o.layers && t < .97 ? .05 * ((t * o.layers) % 1) : 0) : Math.sqrt(Math.max(0, 1 - y * y));
    }
    const fade = smooth(.06, .3, v);
    let r = (o.radius ?? 1.075) + w * depth * fade;
    const x0 = Math.sin(a) * h, z0 = Math.cos(a) * h;
    if (o.part !== undefined) { const px = x0 - o.part; r -= .04 * Math.exp(-px * px / .0025) * smooth(-.15, .25, z0) * smooth(.25, .7, y); }
    // the fringe is cut into locks: round ends that hang down, a notch between each pair, and a parting line that runs up from every notch
    const jag = o.jag ?? (o.part !== undefined ? 0 : .05), locks = o.locks ?? 8, cut = Math.abs(Math.sin((a + .07 * Math.sin(a * 3 + 1)) * locks + .45)), notch = Math.exp(-cut * cut / .02);
    const brow = o.brow - (o.arch ?? .12) * (a / open) ** 2 + (o.tilt ?? 0) * a + jag * (.5 - Math.sqrt(cut));
    const parting = notch * Math.exp(-(((y - brow) / .3) ** 2)) * smooth(open + .1, open - .3, Math.abs(a)) * (jag ? 1 : 0) * (y > brow - .05 ? 1 : 0);
    r -= .014 * parting;
    const inFace = Math.abs(a) < open && y < brow;
    // the fringe swells a little above its edge, so it reads as one thick piece of hair resting on the forehead
    if (!inFace && y >= brow) r += (o.fringe ?? .06) * Math.exp(-(((y - brow) / .2) ** 2)) * smooth(open + .2, open - .25, Math.abs(a));
    // the part of the shell inside the face window sinks under the skull, so the hairline comes out as a smooth curve
    // sinking is gradual, so the hairline is where the shell dips under the skin: a smooth curve, not grid steps
    const inside = Math.min(brow - y, (open - Math.abs(a)) * .8), k = r * (1 - .22 * smooth(-.02, .13, inside));
    positions.push(x0 * k * HEAD.rx, (y > 0 ? y * r : y) * HEAD.ry + .015, z0 * k * HEAD.rz - .03);
    uvs.push(iu / U * 3, v * 3);
    hidden.push(inside > .16);
    // ridges lighter, grooves darker, a soft ring of light around the crown, a little darker toward the ends
    shade.push(w * .07 * fade + .12 * Math.exp(-(((v - .26) / .09) ** 2)) + .16 * Math.exp(-(((v - .245 - .014 * w) / .022) ** 2)) * smooth(-.2, .5, Math.cos(a) + .35) - Math.max(0, v - .5) * .14 - parting * .16);
  }
  for (let iv = 0; iv < V; iv++) for (let iu = 0; iu < U; iu++) {
    const a = iv * (U + 1) + iu, b = a + 1, c = a + U + 1, d = c + 1;
    if (!(hidden[a] && hidden[b] && hidden[c] && hidden[d])) index.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('shade', new THREE.Float32BufferAttribute(shade, 1));
  g.setIndex(index); g.computeVertexNormals();
  const n = g.attributes.normal;                                     // close the seam at the back
  for (let iv = 0; iv <= V; iv++) { const a = iv * (U + 1), b = a + U, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); }
  return g;
}
/** Locks across the forehead that cover the hairline. `sweep` leans them to one side; `gap` parts them in the middle. */
function bangs(sculpt, color, { count = 5, height = .44, size = .25, spread = 1.05, sweep = 0, drop = .1, gap = 0 } = {}) {
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : i / (count - 1) * 2 - 1, edge = Math.abs(t), side = Math.sign(t) || 1;
    const at = onHead(t * spread + sweep * .25 + side * gap, height - edge * drop * .6 + (gap ? (1 - edge) * .08 : 0), 1.055);
    sculpt.lock(color, at, [size * (1 - edge * .12), size * (.8 + edge * .2), size * .46], [0, t * spread, sweep * .5 - t * .32 - side * gap * 1.2]);
    // a thin strand on each lock for detail
    sculpt.add(ball(10, 8), color, [at[0] * 1.02, at[1] - size * .2, at[2] * 1.03], [size * .28, size * .62, size * .2], [0, t * spread, sweep * .5 - t * .5]);
  }
}
const sideLocks = (sculpt, color, y = -.3, size = [.13, .3, .16]) => { for (const s of [-1, 1]) sculpt.lock(color, onHead(s * 1.22, y, 1.05), size, [0, s * 1.2, s * -.08]); };
/** Rounded ends along the bottom edge of hanging hair, so it reads as thick locks rather than a thin sheet. */
function tips(sculpt, color, o, count = 9, size = .17) {
  const open = o.open ?? 1.18, rim = 1 + (o.flare ?? 0) - (o.curl ?? 0);
  for (let i = 0; i < count; i++) {
    const a = open + .1 + (i / (count - 1)) * (Math.PI * 2 - 2 * open - .2);
    sculpt.lock(color, [Math.sin(a) * rim * 1.05 * HEAD.rx, -o.drop * HEAD.ry + .05 + (i % 2) * .03, Math.cos(a) * rim * 1.05 * HEAD.rz - .03], [size, size * 1.15, size]);
  }
}
const tie = (sculpt, color, at, rotation, r = .13) => sculpt.add(ring(r, .05), color, at, [1, 1, 1], rotation);
const ahoge = (s, c) => s.add(tube([[0, HEAD.ry + .04, -.02], [.04, HEAD.ry + .22, 0], [.15, HEAD.ry + .3, .02], [.24, HEAD.ry + .22, .03]], .032, 10), c).add(ball(8, 6), c, [.24, HEAD.ry + .22, .03], [.034, .034, .034]);
/** Fine strands in front of the ears. */
const wisps = (s, c) => { for (const k of [-1, 1]) s.lock(c, onHead(k * 1.16, -.22, 1.06), [.085, .3, .12], [0, k * 1.16, k * -.06]); };
const cone = () => memo('tuft', () => new THREE.ConeGeometry(1, 1, 12));
/** The first hairstyles, re-cut for the larger, lower eyes: a fuller fringe that comes down to the brows in thick locks. */
const fringed = o => hairShell(o.part !== undefined || o.fringe === 0 ? o : { ...o, brow: o.brow - .2, jag: o.jag ?? .11, fringe: o.fringe ?? .09, locks: o.locks ?? 6 });
const HAIR = {
  bob(s, c, accent, hat) {
    s.add(fringed({ brow: .34, arch: .1, drop: .9, hang: true, flare: .08, curl: .24, grooves: 8, depth: .02, jag: .07, fringe: .06, locks: 7 }), c);
    for (const k of [-1, 1]) {                                            // a lock down each cheek that turns in at the jaw
      s.add(strap([onHead(k * 1.0, .5, 1.0), onHead(k * 1.0, .2, 1.07), [k * .775, -.1, .485], [k * .765, -.4, .49], [k * .7, -.6, .5], [k * .6, -.66, .51]], .22, .05, { ends: .25, tail: true, segments: 28 }), c);
    }
    if (!hat) {
      ahoge(s, c);
      const at = onHead(1.02, .34, 1.13), turn = [0, 1.02, -.35];           // a ribbon pin over the temple
      for (const k of [-1, 1]) s.add(ball(10, 8), accent, [at[0] + k * .01, at[1] + k * .055, at[2] - k * .04], [.026, .06, .048], turn, 'cloth');
      s.add(ball(8, 6), tone(accent, 0xffffff, .35), at, [.03, .03, .03], turn, 'gloss');
    }
  },
  wave(s, c) { const o = { brow: .44, arch: .1, tilt: .24, drop: 1.3, hang: true, flare: .16, wave: .06, curl: .1, grooves: 6, depth: .03, twist: 3, layers: 2 }; s.add(fringed(o), c); },
  long(s, c) {
    s.add(fringed({ brow: .78, arch: .5, drop: 2.05, hang: true, flare: .04, curl: .12, grooves: 8, depth: .02, part: 0, fringe: .02 }), c);
    for (const k of [-1, 1]) {
      s.add(strap([onHead(k * -.04, .95, 1.07), onHead(k * .3, .76, 1.115), onHead(k * .68, .5, 1.125), onHead(k * .98, .2, 1.115), onHead(k * 1.14, -.12, 1.09)], .34, .05, { ends: .22, segments: 28 }), c)
        .add(strap([onHead(k * 1.0, .16, 1.09), [k * .86, -.32, .36], [k * .8, -.72, .4], [k * .74, -1.05, .43]], .2, .07, { ends: .2, segments: 24 }), c);
    }
  },
  bowl(s, c) { s.add(fringed({ brow: .3, arch: -.02, drop: .34, grooves: 10, depth: .012, open: 1.3 }), c); },
  short(s, c, accent, hat) {
    s.add(fringed({ brow: .5, arch: .16, tilt: -.16, drop: .36, grooves: 8, depth: .024, twist: 4 }), c);
    sideLocks(s, c, -.2, [.1, .2, .13]);
    if (!hat) s.add(cone(), c, [.1, HEAD.ry + .12, -.08], [.12, .34, .12], [0, 0, -.5]).add(cone(), c, [-.06, HEAD.ry + .1, -.12], [.09, .26, .09], [.1, 0, .35]);
  },
  curls(s, c, accent, hat) {
    s.add(fringed({ brow: .58, arch: .2, drop: .38, grooves: 0, depth: 0 }), c);
    let seed = 11; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647, golden = Math.PI * (3 - Math.sqrt(5)), total = 70;
    for (let i = 0; i < total; i++) {
      const y = 1 - (i / (total - 1)) * 1.4, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * golden, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (z > .34 && y < .52 - x * x * .4) continue;
      if (hat && y > .3) continue;
      const tone = new THREE.Color(c).multiplyScalar(.9 + random() * .22);
      const size = .22 + random() * .07, lift = 1.07 + random() * .08;
      s.add(ball(12, 9), tone, [HEAD.rx * lift * x, HEAD.ry * lift * y + .02, HEAD.rz * lift * z - .03], [size, size, size]);
      if (i % 3 === 0) s.add(ball(8, 6), tone, [HEAD.rx * (lift + .2) * x, HEAD.ry * (lift + .2) * y + .02, HEAD.rz * (lift + .2) * z - .03], [size * .5, size * .5, size * .5]);
    }
  },
  pigtails(s, c, accent) {
    s.add(fringed({ brow: .34, arch: .1, drop: .36, grooves: 7, depth: .018 }), c); sideLocks(s, c);
    for (const k of [-1, 1]) {
      s.lock(c, [k * (HEAD.rx + .3), .14, -.1], [.33, .36, .33]).lock(c, [k * (HEAD.rx + .42), -.18, -.12], [.25, .3, .25]).lock(c, [k * (HEAD.rx + .44), -.46, -.12], [.14, .2, .14]);
      tie(s, accent, [k * (HEAD.rx + .06), .16, -.08], [0, Math.PI / 2, 0]);
    }
  },
  bun(s, c, accent, hat) {
    s.add(fringed({ brow: .62, arch: .2, drop: .36, grooves: 9, depth: .02, twist: 5 }), c); sideLocks(s, c, -.34, [.07, .26, .1]);
    if (hat) { s.lock(c, [0, -.2, -HEAD.rz - .16], [.3, .28, .26]); tie(s, accent, [0, -.14, -HEAD.rz - .02], [.2, 0, 0], .16); return; }   // a low bun under a hat
    s.lock(c, [0, HEAD.ry + .26, -.12], [.36, .32, .36]).add(ring(.26, .05, Math.PI * 1.6), c, [0, HEAD.ry + .3, -.12], [1, 1, 1], [Math.PI / 2, 0, .6]);
    tie(s, accent, [0, HEAD.ry + .06, -.1], [Math.PI / 2, 0, 0], .2);
  },
  ponytail(s, c, accent, hat) {
    s.add(fringed({ brow: .42, arch: .1, tilt: -.2, drop: .36, grooves: 7, depth: .02, twist: -3 }), c); sideLocks(s, c); if (!hat) ahoge(s, c);
    tie(s, accent, [0, .3, -HEAD.rz - .02], [.5, 0, 0]);
    s.lock(c, [0, .12, -HEAD.rz - .22], [.26, .34, .26]).lock(c, [0, -.3, -HEAD.rz - .3], [.22, .34, .22]).lock(c, [0, -.66, -HEAD.rz - .26], [.15, .22, .15]);
  },
  twinBuns(s, c, accent, hat) {
    s.add(fringed({ brow: .4, arch: .04, drop: .36, grooves: 7, depth: .018 }), c); sideLocks(s, c, -.3, [.09, .26, .12]);
    for (const k of [-1, 1]) {
      const at = hat ? [k * (HEAD.rx + .08), -.12, -.22] : [k * .5, HEAD.ry + .12, -.06];
      s.lock(c, at, [.27, .26, .27], [0, 0, k * -.4]).add(ring(.2, .04, Math.PI * 1.5), c, [at[0], at[1] + .03, at[2]], [1, 1, 1], [Math.PI / 2, 0, k]);
      if (!hat) tie(s, accent, [k * .4, HEAD.ry - .04, -.05], [Math.PI / 2, k * .5, 0], .15);
    }
  },
  sidePart(s, c) {
    s.add(fringed({ brow: .52, arch: .08, tilt: .3, drop: .4, grooves: 8, depth: .024, twist: 6, part: .34 }), c);
    sideLocks(s, c, -.2, [.09, .2, .12]);
  },
  spiky(s, c, accent, hat) {
    s.add(fringed({ brow: .56, arch: .2, drop: .36, grooves: 7, depth: .03, twist: 2 }), c); sideLocks(s, c, -.2, [.09, .18, .12]);
    if (hat) return;
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2 + .3, out = i % 3 === 0 ? .2 : .5, h = .34 + (i % 2) * .12;
      s.add(cone(), c, [Math.sin(a) * out * HEAD.rx, HEAD.ry + .14 - out * .2, Math.cos(a) * out * HEAD.rz - .05], [.15, h, .15], [Math.cos(a) * out * 1.3, 0, -Math.sin(a) * out * 1.3]);
    }
  },
  comma(s, c) {                                                          // a parted, swept fringe: three locks lie across the brow and one curls onto the forehead
    s.add(fringed({ brow: .56, arch: .1, tilt: .26, drop: .36, grooves: 8, depth: .024, twist: 5, part: -.3, fringe: .05, jag: 0 }), c);
    s.add(strap([onHead(-.42, .86, 1.09), onHead(-.02, .7, 1.14), onHead(.42, .5, 1.14), onHead(.8, .3, 1.12), onHead(1.02, .1, 1.09)], .3, .055, { ends: .2, segments: 26 }), c)
      .add(strap([onHead(-.5, .78, 1.09), onHead(-.2, .58, 1.15), onHead(.14, .42, 1.16), onHead(.46, .32, 1.14)], .22, .05, { ends: .22, segments: 22 }), c)
      .add(strap([onHead(-.5, .8, 1.08), onHead(-.78, .56, 1.12), onHead(-1.0, .3, 1.11), onHead(-1.1, .04, 1.08)], .24, .05, { ends: .22, segments: 22 }), c)
      .add(strap([onHead(-.4, .66, 1.12), onHead(-.2, .46, 1.17), onHead(-.02, .3, 1.16), onHead(.04, .2, 1.1)], .1, .04, { ends: .25, segments: 20 }), c);
  },
  twoBlock(s, c) {                                                       // short darker sides under a fuller top
    s.add(fringed({ radius: 1.03, brow: .66, arch: .1, drop: .34, grooves: 0, depth: 0, fringe: 0 }), new THREE.Color(c).multiplyScalar(.6));
    s.add(fringed({ radius: 1.12, brow: .46, arch: .2, tilt: -.22, drop: .03, grooves: 8, depth: .028, twist: 4, fringe: .1 }), c);
  },
  wolf(s, c) { s.add(fringed({ brow: .4, arch: .14, drop: 1.15, hang: true, flare: .16, wave: .05, grooves: 9, depth: .035, layers: 3, twist: 2 }), c); },
  highPony(s, c, accent, hat) {
    s.add(fringed({ brow: .6, arch: .3, drop: .36, grooves: 9, depth: .02, twist: -4 }), c); sideLocks(s, c, -.4, [.06, .36, .09]);
    const top = hat ? -.07 : .6;
    s.add(tube([[0, top, -.62], [0, top + .2, -.98], [0, top - .3, -1.22], [0, top - 1.0, -1.18], [0, top - 1.5, -1.06]], .15, 20), c).lock(c, [0, top - 1.56, -1.05], [.16, .2, .16]);
    tie(s, accent, [0, top + .06, -.74], [.9, 0, 0], .17);
  },
  braids(s, c, accent) {
    s.add(fringed({ brow: .6, arch: .44, drop: .36, grooves: 7, depth: .018, part: 0 }), c);
    for (const k of [-1, 1]) {
      // each plait: two strands that wind around each other on the way down, a tie, and a brush of loose hair
      const x = k * HEAD.rx * .93, top = -.26, length = 1.2, turns = 5.5;
      for (const phase of [0, Math.PI]) {
        const points = [];
        for (let i = 0; i <= 44; i++) { const t = i / 44, a = t * turns * Math.PI * 2 + phase, r = .07 * (1 - t * .25); points.push([x + Math.cos(a) * r, top - t * length, .08 + Math.sin(a) * r * .8]); }
        s.add(tube(points, .078, 88), c);
      }
      s.add(strap([onHead(k * 1.0, .2, 1.08), [x, -.1, .12], [x, top, .09]], .26, .07, { ends: .15 }), c);
      tie(s, accent, [x, top - length - .03, .08], [Math.PI / 2, 0, 0], .085); s.lock(c, [x, top - length - .18, .08], [.09, .13, .09]);
    }
  },
};

// Teacher cuts use the same skull and hat fitting as the campus wardrobe.
const wearableHair = {
  ...HAIR,
  teacherChignon(s, color) {
    s.add(fringed({ brow: .68, arch: .32, drop: .36, part: 0, grooves: 11, twist: -4 }), color);
    wisps(s, color);
    s.lock(color, [.09, -.28, -.77], [.41, .28, .27], [0, 0, -.18]);
    s.add(ring(.215, .056), color, [.10, -.27, -.96], [1.34, .88, .82], [0, .1, -.23]);
    s.add(tube([[-.39, -.42, -.86], [.1, -.26, -.89], [.58, -.10, -.87]], .026, 12), 0xb98b51, undefined, undefined, undefined, 'metal');
    s.add(ball(16, 12), 0x78b8aa, [.60, -.09, -.87], [.085, .062, .062], [0, 0, .32], 'enamel');
  },
  teacherPompadour(s, color, accent, hat) {
    s.add(fringed({ brow: .67, arch: .18, drop: .32, radius: 1.045, part: .36, twist: 6, grooves: 10 }), color);
    sideLocks(s, color, -.07, [.065, .17, .09]);
    for (const a of [-.62, -.28, .06, .40]) {
      const crest = hat ? 1.06 : 1.28;
      s.add(strap([onHead(a, .52, 1.04), onHead(a - .09, .73, crest), onHead(a - .28, .88, crest),
        onHead(a - .66, .95, 1.13), onHead(a - 1.35, .95, 1.03)], .25, .092, { ends: .18, segments: 28 }), color);
    }
  },
  teacherStudioLob(s, color) {
    s.add(fringed({ brow: .61, arch: .26, part: -.24, tilt: .12, drop: 1.08, hang: true,
      grooves: 8, depth: .035, wave: .083, flare: .11, curl: .16, layers: 2, twist: 4 }), color);
    for (const side of [-1, 1]) {
      s.add(strap([onHead(side * .38, .78, 1.08), onHead(side * .76, .49, 1.13),
        onHead(side * 1.05, .12, 1.13), [side * .72, -.23, .49], [side * .82, -.48, .39],
        [side * .73, -.71, .42], [side * .60, -.74, .46]], .24, .075, { ends: .20, tail: true, segments: 32 }), color);
    }
  },
};

// ---- clothes ----
const SOCK = 0xf7f1e6, bar = () => memo('stripe', () => new THREE.CylinderGeometry(1, 1, 1, 8));
function shoes(rig, c) { for (const leg of rig.legs) leg.sculpt.add(ball(18, 12), c.shoes, [0, -.4, .09], [.225, .15, .32], undefined, 'gloss').add(ball(14, 8), c.sole, [0, -.475, .09], [.235, .045, .33]).add(ring(.2, .014), tone(c.shoes, 0x000000, .25), [0, -.345, .03], [.82, 1, .86], flat); }
function socks(rig, color = SOCK, height = .16) { for (const leg of rig.legs) leg.sculpt.add(memo('sock', () => new THREE.CylinderGeometry(1, .97, 1, 16)), color, [0, -.36 + height / 2, 0], [.18, height, .18]); }
function sleeves(rig, color, cuff, length = .3, radius = .175, finish) {
  for (const arm of rig.arms) {
    arm.sculpt.add(memo('sleeve' + radius + '/' + length, () => folds(new THREE.CapsuleGeometry(radius, length, 6, 20), 4, .04, 9)), color, [0, -.04 - length / 2, 0], undefined, undefined, finish);
    if (cuff !== undefined) arm.sculpt.add(memo('cuff', () => new THREE.CylinderGeometry(1, 1.04, 1, 20, 1, true)), cuff, [0, -.12 - length, 0], [radius * .93, .075, radius * .93]).add(ring(.155, .02), cuff, [0, -.16 - length, 0], [radius / .165, 1, radius / .165], flat);
  }
}
// the hem turns under, so the garment has an edge with thickness; soft folds are painted down it
function torso(rig, color, hem = .74, girth = 1, finish) {
  const turnedHem = [[.47*girth,hem+.035],[.495*girth,hem+.008],[.515*girth,hem+.02],[.53*girth,hem+.07]];
  const bodice = [[.525*girth,.9],[.51*girth,.98],[.48*girth,1.09],[.44*girth,1.18],[.38,1.27],[.31,1.33],[.2,1.39],[0,1.4]];
  return rig.upper.add(folds(lathe([...turnedHem, ...bodice.filter(([,y])=>y>hem+.07)],40),6,.03),color,undefined,undefined,undefined,finish);
}
function trousers(rig, color, length = .3, radius = .2) {
  // The closed seat replaces the pelvis. Hidden skin can otherwise come through
  // the bent fabric between its more widely spaced rings.
  for (const piece of rig.lower.parts.get('skin') ?? []) piece.dispose();
  rig.lower.parts.delete('skin');
  rig.lower.add(lathe([[0,.38],[.34,.4],[.49,.52],[.50,.76],[.47,.791],[.36,.81],[0,.81]],36),color);
  for (const leg of rig.legs) {
    if (length >= .22) {
      // The foot is a separate piece and can still show below the cuff.
      const thigh=leg.sculpt.parts.get('skin')?.shift();
      thigh?.dispose();
    }
    leg.sculpt.add(memo('trouser' + radius + '/' + length, () => folds(new THREE.CapsuleGeometry(radius, length, 6, 20), 2, .035, 6)), color, [0, -.02 - length / 2, 0]);
  }
}
/** Chunky trainers with a thick sole and a toe cap. */
function kicks(rig, c) { for (const leg of rig.legs) leg.sculpt.add(ball(8, 6), c.sole, [0, -.3, .25], [.1, .016, .03]).add(ball(8, 6), c.sole, [0, -.275, .19], [.105, .016, .03]).add(ball(18, 12), c.shoes, [0, -.38, .1], [.26, .18, .36], undefined, 'gloss').add(ball(14, 8), c.sole, [0, -.475, .1], [.275, .07, .375]).add(ball(12, 8), c.sole, [0, -.41, .37], [.17, .09, .11]).add(ball(10, 6), c.trim, [0, -.29, .17], [.12, .05, .14]); }
const GOLD = 0xe2b84a;
/** A knitted band around the body or a limb: fine ribs, and stripes of a second colour if given. */
function rib(sculpt, color, y, radius, height, stripe) {
  const band = () => memo('rib', () => folds(new THREE.CylinderGeometry(1, 1, 1, 40, 1, true), 20, .09, 0));
  sculpt.add(band(), color, [0, y, 0], [radius, height, radius]);
  if (stripe !== undefined) for (const k of [-.22, .22]) sculpt.add(band(), stripe, [0, y + k * height, 0], [radius * 1.012, height * .16, radius * 1.012]);
}
const chain = rig => rig.upper.add(ring(.3, .024), GOLD, [0, 1.25, .16], [1, 1.2, 1], [1.05, 0, 0]).add(ball(8, 6), GOLD, [0, 1.07, .5], [.055, .065, .03]);
function jeogori(rig, c) {
  torso(rig, c.top, .78, 1.06);
  // the collar: two flat bands that cross left over right, edged in white along the neck
  const left = [[-.27, 1.375, .04], [-.24, 1.3, .29], [-.06, 1.14, .485], [.14, .98, .55]], right = [[.27, 1.375, .04], [.24, 1.3, .29], [.1, 1.19, .445], [.03, 1.12, .49]];
  const band = tone(c.top, c.accent, .82);
  rig.upper.add(strap(right, .13, .016, { lift: .004 }), band).add(strap(right, .046, .012, { shift: -.05, lift: .018 }), WHITE)
    .add(strap(left, .13, .018, { lift: .014 }), band).add(strap(left, .046, .013, { shift: .05, lift: .03 }), WHITE);
  // the ribbon: a knot, one loop and two tails of unequal length
  const knot = [.12, 1.01, .575], ribbon = c.accent, back = tone(c.accent, 0x000000, .18);
  rig.upper.add(strap([knot, [.2, .86, .6], [.24, .7, .6]], .075, .012, { lift: .004, ends: .08 }), back)
    .add(strap([knot, [.07, .84, .615], [.045, .62, .63]], .085, .013, { lift: .014, ends: .06 }), ribbon)
    .add(strap([knot, [0, 1.08, .56], [-.1, 1.05, .535], [-.07, .97, .56], [.08, .99, .58]], .07, .013, { lift: .012, ends: .12 }), ribbon)
    .add(ball(12, 9), ribbon, knot, [.058, .052, .04]);
  // norigae: a cord, a jade ring, a knot and a tassel hanging beside the ribbon
  const jade = 0x8fd3b4, coral = 0xd9584a;
  rig.upper.add(tube([[-.02, .96, .58], [-.07, .88, .6], [-.1, .8, .625]], .01, 8), coral)
    .add(ring(.034, .014), jade, [-.1, .765, .64], [1, 1, 1], [.15, 0, 0], 'gloss')
    .add(ball(10, 8), coral, [-.1, .715, .655], [.028, .03, .024])
    .add(ring(.024, .008), GOLD, [-.1, .69, .665], [1, 1, 1], [1.3, 0, 0], 'metal')
    .add(memo('tassel', () => { const g = new THREE.CylinderGeometry(.55, 1, 1, 14, 4); return folds(g, 7, .12, 0); }), coral, [-.1, .6, .69], [.038, .17, .034], [-.16, 0, 0]);
  sleeves(rig, c.top, band, .3, .19);
}
/** Small five-petalled blossoms set on the ridges of a pleated skirt, alternating in height. */
function blossoms(rig, c, pleats, radius, y, count = 6) {
  const petal = tone(c.trim, 0xffffff, .4), heart = GOLD;
  for (let i = 0; i < count; i++) {
    const a = (Math.PI / 2 + Math.PI * 2 * Math.round(i * pleats / count)) / pleats, height = y + (i % 2) * .05, r = radius - (i % 2) * .028;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, yaw = Math.atan2(x, z), size = .085;
    for (let k = 0; k < 5; k++) { const t = k / 5 * Math.PI * 2; rig.lower.add(ball(8, 6), petal, [x + Math.cos(yaw) * Math.sin(t) * size * .48, height + Math.cos(t) * size * .48, z - Math.sin(yaw) * Math.sin(t) * size * .48], [size * .32, size * .32, size * .1], [0, yaw, 0]); }
    rig.lower.add(ball(8, 6), heart, [x + Math.sin(yaw) * .008, height, z + Math.cos(yaw) * .008], [size * .16, size * .16, size * .1], [0, yaw, 0], 'metal');
  }
}
const INK = 0x1b1a20, WHITE = 0xfdfaf3, flat = [Math.PI / 2, 0, 0];
const belt = (rig, color, y = .8, r = .5, buckle = GOLD) => rig.lower.add(ring(r, .045), color, [0, y, 0], [1, 1, 1], flat).add(ball(8, 6), buckle, [0, y, r + .02], [.07, .055, .03]);
/** A court robe: floor-length, wide sleeves, a white collar, a studded belt and gold roundels on the chest, back and shoulders. */
function courtRobe(rig, color, c) {
  rig.lower.add(lathe(soft([[.8, .07], [.79, .14], [.68, .46], [.56, .76], [.5, .9]]), 40), color).add(ring(.8, .03), GOLD, [0, .12, 0], [1, 1, 1], flat);
  torso(rig, color, .78, 1.1);
  rig.upper.add(ring(.23, .05), WHITE, [0, 1.38, .02], [1, 1, 1], flat).add(ring(.57, .05), c.bottom, [0, .86, 0], [1, 1, 1], flat);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; rig.upper.add(ball(8, 6), GOLD, [Math.sin(a) * .6, .86, Math.cos(a) * .6], [.05, .045, .05]); }
  for (const z of [1, -1]) rig.upper.add(ball(16, 10), GOLD, [0, 1.1, z * .5], [.17, .17, .045]).add(ring(.1, .018), 0xb8862a, [0, 1.1, z * .545], [1, 1, 1]);
  for (const s of [-1, 1]) rig.upper.add(ball(12, 8), GOLD, [s * .37, 1.31, 0], [.13, .045, .13]);
  sleeves(rig, color, WHITE, .36, .215); shoes(rig, c);
}
const OUTFITS = {
  sillaWarrior(rig, c) {                                                 // Silla: gold lamellar armour over red, a cape
    const red = c.top, gold = 0xd9a93a, dark = 0xa9781f;
    rig.lower.add(pleated([[.7, .4], [.66, .5], [.54, .78], [.5, .9]], 8, .03), red).add(pleated([[.64, .56], [.6, .64], [.52, .86], [.5, .92]], 8, .07), gold).add(ring(.52, .05), dark, [0, .9, 0], [1, 1, 1], flat);
    torso(rig, red, .78, 1.04);
    rig.upper.add(lathe([[.56, .8], [.58, .94], [.52, 1.18], [.4, 1.33], [.26, 1.36]]), gold).add(ball(10, 8), dark, [0, 1.16, .5], [.09, .09, .04]);
    const cape = new THREE.PlaneGeometry(1,1,26,18), positions = cape.attributes.position;
    for(let i=0;i<positions.count;i++) {
      const side=positions.getX(i)*2, fall=.5-positions.getY(i);
      const x=side*(.32+.17*fall), y=1.30-.79*fall-.045*(1-side*side);
      // Follow the cuirass at the shoulders and clear the flared armour at the hem.
      const radius=.413+.23*smooth(1.37,.94,y)+.135*smooth(.93,.49,y);
      const folds=.029*Math.cos(3*Math.PI*side)*fall;
      positions.setXYZ(i,x,y,-Math.sqrt(radius*radius-x*x)-.034-folds);
    }
    cape.computeVertexNormals();
    rig.upper.add(cape,red);
    for (const y of [.9, 1.04, 1.18]) rig.upper.add(ring(y > 1.1 ? .5 : .575, .022), dark, [0, y, 0], [1, 1, 1], flat);
    for (const s of [-1, 1]) rig.upper.add(ball(14, 10), gold, [s * .42, 1.28, 0], [.21, .12, .21]).add(ring(.2, .02), dark, [s * .42, 1.25, 0], [1, 1, 1], flat);
    sleeves(rig, red, undefined, .2, .18);
    for (const arm of rig.arms) arm.sculpt.add(capsule(.155, .14), gold, [0, -.29, 0]).add(ring(.155, .02), dark, [0, -.2, 0], [1, 1, 1], flat);
    trousers(rig, red, .3, .22); shoes(rig, c);
  },
  joseonWarrior(rig, c) {                                                // Joseon officer: black vest-coat, red sleeves, blue sash
    const red = c.accent, orange = 0xc9742c, blue = c.bottom, coat = c.top;
    rig.lower.add(lathe(soft([[.74, .26], [.72, .34], [.6, .64], [.52, .82], [.5, .9]]), 40), coat).add(bar(), orange, [0, .56, .64], [.07, .62, .05], [-.2, 0, 0]);
    torso(rig, coat, .78, 1.08);
    rig.upper.add(tube([[-.22, 1.38, .1], [-.16, 1.26, .34], [0, 1.08, .5], [0, .84, .56]], .04), orange).add(tube([[.22, 1.38, .1], [.16, 1.26, .34], [0, 1.08, .5]], .04, 10), orange)
      .add(ring(.57, .07), blue, [0, .9, 0], [1, 1, 1], flat).add(ball(10, 8), blue, [.16, .9, .56], [.09, .08, .05]).add(tube([[.16, .9, .58], [.2, .7, .62], [.18, .5, .62]], .04, 8), blue).add(tube([[.16, .9, .58], [.1, .72, .63], [.06, .56, .63]], .04, 8), blue);
    sleeves(rig, red, WHITE, .36, .2); trousers(rig, WHITE, .3, .21); shoes(rig, c);
  },
  gumiho(rig, c) {                                                       // the fox spirit: white hanbok, red trim; worn with fox ears
    const white = c.top, red = c.accent;
    rig.lower.add(pleated([[.88, .07], [.87, .14], [.74, .46], [.56, .8], [.48, .92]], 10, .03), white).add(ring(.91, .03), red, [0, .13, 0], [1, 1, 1], flat);
    jeogori(rig, { ...c, top: white, trim: red, accent: red }); shoes(rig, { shoes: red, sole: WHITE });
  },
  reaper(rig, c) { OUTFITS.dopo(rig, c); rig.upper.add(ring(.56, .05), c.accent, [0, .86, 0], [1, 1, 1], flat); },    // the messenger of the afterlife: all black, worn with a black gat
  seonnyeo(rig, c) {                                                     // a heavenly maiden: pale hanbok and a floating scarf
    rig.lower.add(pleated([[.88, .07], [.87, .14], [.74, .46], [.56, .8], [.48, .92]], 12, .035), c.bottom).add(ring(.5, .04), c.accent, [0, .9, 0], [1, 1, 1], flat);
    jeogori(rig, c);
    // A silk stole rests on the shoulders and dips across the back below the nape.
    const stole = [[-.48,.61,.51],[-.36,.83,.51],[-.32,1.09,.42],[-.34,1.25,.23],
      [-.38,1.30,.01],[-.39,1.23,-.23],[-.30,1.09,-.44],[0,.99,-.54],
      [.30,1.09,-.44],[.39,1.23,-.23],[.38,1.30,.01],[.34,1.25,.23],
      [.32,1.09,.42],[.40,.88,.49],[.50,.72,.43]];
    rig.upper.add(strap(stole,.178,.015,{segments:48}),tone(c.accent,c.trim,.23),undefined,undefined,undefined,'silk');
    rig.upper.add(strap(stole,.017,.006,{shift:.067,lift:.014,segments:48}),c.accent,undefined,undefined,undefined,'silk');
    shoes(rig, c);
  },
  king(rig, c) { courtRobe(rig, c.top, c); },                         // the red dragon robe of a Joseon king
  prince(rig, c) { courtRobe(rig, c.top, c); rig.upper.add(tube([[-.3, 1.34, .2], [0, 1.0, .58], [.3, .82, .5]], .04, 10), c.accent); },   // the same robe with a sash across the chest
  queen(rig, c) {                                                        // a green court jacket with gold trim over a long red skirt
    const green = c.top, red = c.bottom;
    rig.lower.add(pleated([[.88, .07], [.87, .14], [.74, .46], [.56, .8], [.48, .92]], 10, .03), red).add(ring(.91, .035), GOLD, [0, .15, 0], [1, 1, 1], flat).add(ring(.85, .022), GOLD, [0, .3, 0], [1, 1, 1], flat);
    jeogori(rig, { ...c, top: green, trim: GOLD, accent: red });
    rig.upper.add(lathe([[.6, .6], [.6, .68], [.57, .8]]), green).add(ring(.6, .025), GOLD, [0, .61, 0], [1, 1, 1], flat).add(ball(16, 10), GOLD, [-.2, 1.12, .44], [.12, .12, .04]).add(ring(.2, .04), WHITE, [0, 1.39, .02], [1, 1, 1], flat);
    for (const s of [-1, 1]) rig.upper.add(ball(12, 8), GOLD, [s * .37, 1.31, 0], [.12, .04, .12]);
    shoes(rig, { shoes: red, sole: WHITE });
  },
  dopo(rig, c) {                                                         // a scholar's long coat with a cord at the chest
    rig.lower.add(lathe(soft([[.78, .07], [.77, .14], [.66, .46], [.55, .76], [.5, .9]]), 40), c.top);
    torso(rig, c.top, .78, 1.08);
    rig.upper.add(tube([[-.24, 1.38, .1], [-.2, 1.3, .3], [-.02, 1.14, .47], [.14, .98, .52]], .05), WHITE).add(tube([[.24, 1.38, .1], [.2, 1.3, .3], [.08, 1.2, .43]], .05, 10), WHITE)
      .add(ring(.55, .022), c.accent, [0, 1.0, 0], [1, 1, 1], flat).add(tube([[.1, 1.0, .55], [.12, .8, .6], [.1, .6, .6]], .022, 8), c.accent).add(ball(8, 6), c.accent, [.1, .56, .6], [.04, .07, .04]);
    sleeves(rig, c.top, undefined, .36, .215); shoes(rig, { shoes: INK, sole: INK });
  },
  cropTee(rig, c) {                                                      // a short fitted tee with a print, a high-waisted skirt
    rig.lower.add(pleated([[.64, .5], [.6, .58], [.5, .84], [.47, .9]], 10, .035), c.bottom); belt(rig, c.accent, .88, .485);
    torso(rig, c.top, 1.0, .98);
    rig.upper.add(ring(.22, .035), c.trim, [0, 1.38, .02], [1, 1, 1], flat);
    for (const s of [-1, 1]) rig.upper.add(ball(10, 8), c.accent, [s * .045, 1.2, .43], [.06, .06, .03]); rig.upper.add(ball(10, 8), c.accent, [0, 1.15, .45], [.07, .07, .03]);
    sleeves(rig, c.top, c.trim, .08, .17); socks(rig, WHITE, .22); kicks(rig, c);
  },
  modelTee(rig, c) {                                                     // a plain fitted tee tucked into slim trousers
    torso(rig, c.top, .725, 1.025);
    rig.upper.add(ring(.22, .03), c.top, [0, 1.38, .02], [1, 1, 1], flat);
    sleeves(rig, c.top, undefined, .1, .165); trousers(rig, c.bottom, .3, .19); belt(rig, INK, .8, .5); shoes(rig, c);
  },
  idolShort(rig, c) {                                                    // crop top, shorts, long boots, arm warmers, choker
    torso(rig, c.top, 1.02, 1.0);
    rig.upper.add(ring(.2, .026), INK, [0, 1.4, .02], [1, 1, 1], flat).add(ball(8, 6), GOLD, [0, 1.38, .22], [.035, .04, .02]).add(ring(.5, .035), c.accent, [0, 1.04, 0], [1, 1, 1], flat);
    for (const arm of rig.arms) arm.sculpt.add(capsule(.15, .14), c.accent, [0, -.29, 0]);
    trousers(rig, c.bottom, .02, .2); belt(rig, c.accent, .78, .5);
    for (const leg of rig.legs) leg.sculpt.add(capsule(.185, .22), c.shoes, [0, -.2, 0]).add(ring(.185, .03), c.accent, [0, -.07, 0], [1, 1, 1], flat);
    kicks(rig, c);
  },
  suit(rig, c) {                                                         // a matching jacket and trousers, tie worn loose
    torso(rig, c.top, .68, 1.06);
    rig.upper.add(ball(14, 10), WHITE, [0, 1.14, .4], [.16, .26, .1]).add(tube([[0, 1.26, .46], [.02, 1.06, .53], [.03, .9, .54]], .036, 8), c.accent).add(ball(10, 8), c.accent, [0, 1.27, .46], [.055, .045, .045]);
    for (const s of [-1, 1]) rig.upper.add(ball(14, 10), c.top, [s * .18, 1.12, .44], [.11, .28, .06], [0, 0, s * .34]).add(ball(8, 6), GOLD, [.12, .84 - s * .06, .56], [.028, .028, .02]);
    sleeves(rig, c.top, WHITE, .36); trousers(rig, c.top, .3, .2); shoes(rig, { shoes: INK, sole: INK });
  },
  leather(rig, c) {                                                      // a biker jacket: wide lapels, a slanted zip, a belt at the hem
    const hide = c.top, steel = 0xcfd3d8, edge = tone(hide, 0xffffff, .12);
    torso(rig, hide, .7, 1.08, 'leather');
    rig.upper.add(ball(14, 10), c.trim, [0, 1.22, .36], [.15, .2, .1]);                                                        // the tee under it
    for (const s of [-1, 1]) {
      rig.upper.add(strap([[s * .27, 1.37, .06], [s * .26, 1.29, .3], [s * .17, 1.15, .47], [s * .05, 1.0, .575]], .23, .022, { lift: .014, ends: .12 }), edge, undefined, undefined, undefined, 'leather')
        .add(ball(8, 6), steel, [s * .26, 1.2, .43], [.022, .022, .014], undefined, 'metal').add(ball(8, 6), steel, [s * .39, 1.3, .05], [.03, .03, .03], undefined, 'metal');
    }
    rig.upper.add(strap([[-.1, 1.02, .575], [.02, .93, .6], [.14, .82, .61]], .03, .01, { lift: .012 }), steel, undefined, undefined, undefined, 'metal')
      .add(lathe([[.57, .7], [.592, .715], [.592, .775], [.572, .79]], 40), tone(hide, 0xffffff, .1), undefined, undefined, undefined, 'leather')
      .add(memo('buckle', () => new THREE.BoxGeometry(1, 1, 1)), steel, [.08, .745, .6], [.1, .075, .03], undefined, 'metal').add(memo('buckle', () => new THREE.BoxGeometry(1, 1, 1)), hide, [.08, .745, .61], [.06, .04, .03], undefined, 'leather');
    sleeves(rig, hide, undefined, .36, .185, 'leather');
    for (const arm of rig.arms) arm.sculpt.add(strap([[arm.side * .14, -.36, .12], [arm.side * .15, -.46, .11]], .02, .008, { lift: .006 }), steel, undefined, undefined, undefined, 'metal');
    trousers(rig, c.bottom, .3, .19); kicks(rig, c);
  },
  sailor(rig, c) {                                                       // a sailor-collar top and a pleated skirt
    rig.lower.add(pleated([[.7, .44], [.66, .52], [.52, .8], [.47, .9]], 12, .04), c.bottom);
    torso(rig, WHITE, .76, 1.04);
    for (const s of [-1, 1]) rig.upper.add(ball(14, 10), c.bottom, [s * .2, 1.3, .22], [.2, .06, .2], [.3, s * -.3, s * .3]);
    rig.upper.add(ball(14, 10), c.bottom, [0, 1.22, -.36], [.34, .2, .08]).add(ball(10, 8), c.accent, [0, 1.12, .48], [.07, .06, .04]).add(tube([[0, 1.1, .5], [-.05, .98, .54], [-.06, .88, .54]], .03, 6), c.accent).add(tube([[0, 1.1, .5], [.06, 1.0, .54], [.09, .92, .54]], .03, 6), c.accent);
    sleeves(rig, WHITE, c.bottom, .14); socks(rig, WHITE, .26); shoes(rig, c);
  },
  overalls(rig, c) {                                                     // dungarees over a tee
    torso(rig, c.top, .74, 1.0);
    rig.upper.add(ball(14, 10), c.bottom, [0, 1.0, .45], [.27, .2, .09]).add(ball(10, 8), c.trim, [0, 1.0, .53], [.12, .08, .03]);
    for (const s of [-1, 1]) rig.upper.add(tube([[s * .2, 1.14, .46], [s * .24, 1.36, .16], [s * .22, 1.3, -.3], [s * .14, .9, -.5]], .045, 12), c.bottom).add(ball(8, 6), GOLD, [s * .2, 1.14, .5], [.04, .04, .025]);
    sleeves(rig, c.top, undefined, .1); trousers(rig, c.bottom, .3, .23); kicks(rig, c);
  },
  cardigan(rig, c) {                                                     // an open knit with ribbed edges over a collared shirt, a long skirt with two woven lines
    const knit = tone(c.top, 0x000000, .14);
    rig.lower.add(pleated([[.8, .2], [.77, .3], [.6, .66], [.5, .9]], 9, .03), c.bottom)
      .add(pleated([[.776, .3], [.762, .33]], 9, .03, [.2, .9]), tone(c.bottom, c.trim, .6)).add(pleated([[.72, .42], [.712, .436]], 9, .03, [.2, .9]), tone(c.bottom, c.trim, .4));
    torso(rig, c.top, .68, 1.1);
    rig.upper.add(ball(14, 10), WHITE, [0, 1.06, .4], [.12, .32, .11]);
    rib(rig.upper, knit, .705, .6, .09);
    for (const s of [-1, 1]) {
      rig.upper.add(strap([[s * .2, 1.37, .16], [s * .16, 1.22, .43], [s * .125, 1.0, .575], [s * .12, .76, .64]], .06, .014, { lift: .01 }), knit)      // the ribbed front edge
        .add(strap([[s * .02, 1.31, .4], [s * .1, 1.3, .39], [s * .17, 1.25, .4]], .1, .014, { lift: .012, ends: .3 }), WHITE);                             // a shirt collar point
    }
    for (let i = 0; i < 3; i++) rig.upper.add(ball(10, 8), c.accent, [.125, 1.1 - i * .15, .525 + i * .042], [.03, .03, .018], undefined, 'gloss');
    sleeves(rig, c.top, undefined, .36, .19);
    for (const arm of rig.arms) rib(arm.sculpt, knit, -.46, .185, .09);
    socks(rig); shoes(rig, c);
  },
  jersey(rig, c) {                                                       // a sleeveless team vest with a number, long shorts
    torso(rig, c.top, .6, 1.14);
    rig.upper.add(ring(.62, .035), c.trim, [0, .62, 0], [1, 1, 1], flat).add(ring(.24, .04), c.trim, [0, 1.37, .02], [1, 1, 1], flat).add(bar(), c.trim, [-.07, 1.0, .58], [.03, .22, .03]).add(ring(.07, .028), c.trim, [.1, 1.05, .57]).add(ring(.07, .028), c.trim, [.1, .93, .58]);
    for (const s of [-1, 1]) rig.upper.add(ring(.17, .03), c.trim, [s * .4, 1.2, 0], [1, 1.2, 1], [0, Math.PI / 2, 0]);
    trousers(rig, c.bottom, .13, .25); socks(rig, WHITE, .24); kicks(rig, c); chain(rig);
  },
  modernHanbok(rig, c) {                                                 // an everyday hanbok: short jacket, short wrap skirt, trainers
    rig.lower.add(pleated([[.7, .46], [.66, .54], [.53, .8], [.47, .9]], 8, .03), c.bottom).add(ring(.49, .04), c.accent, [0, .88, 0], [1, 1, 1], flat);
    jeogori(rig, c); socks(rig, WHITE, .22); kicks(rig, c);
  },
  oversize(rig, c) {                                                     // big hoodie, baggy trousers, chain
    torso(rig, c.top, .58, 1.2);
    rig.upper.add(ring(.61, .05), c.trim, [0, .6, 0], [1, 1, 1], [Math.PI / 2, 0, 0]).add(ball(16, 12), c.top, [0, 1.3, -.34], [.5, .3, .32]).add(ball(14, 10), c.trim, [0, .82, .6], [.3, .14, .08]);
    for (const s of [-1, 1]) rig.upper.add(tube([[s * .1, 1.3, .38], [s * .12, 1.12, .54], [s * .11, .96, .6]], .022, 6), c.trim);
    sleeves(rig, c.top, c.trim, .4, .21); trousers(rig, c.bottom, .3, .25); kicks(rig, c); chain(rig);
  },
  crop(rig, c) {                                                         // short top, wide trousers
    torso(rig, c.top, .98, 1.02);
    rig.upper.add(ring(.5, .04), c.trim, [0, 1.0, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
    sleeves(rig, c.top, c.trim, .1); trousers(rig, c.bottom, .3, .26);
    rig.lower.add(ring(.5, .05), c.accent, [0, .76, 0], [1, 1, 1], [Math.PI / 2, 0, 0]).add(ball(8, 6), GOLD, [0, .76, .5], [.06, .05, .03]);
    kicks(rig, c);
  },
  varsity(rig, c) {                                                      // a wool body, pale leather sleeves, knitted ribs, snaps and a felt patch
    const pale = tone(c.trim, 0xf2e8d5, .8), knit = tone(c.top, 0x000000, .2);
    torso(rig, c.top, .74, 1.1);
    rib(rig.upper, knit, .745, .575, .11, pale); rib(rig.upper, knit, 1.385, .245, .07, pale);
    rig.upper.add(strap([[0, 1.33, .33], [0, 1.16, .5], [0, 1.0, .585], [0, .82, .6]], .06, .008, { lift: .004 }), tone(c.top, 0x000000, .12));
    for (const y of [1.2, 1.06, .92]) rig.upper.add(ball(10, 8), 0xe8e2d6, [0, y, y > 1.1 ? .5 : y > 1 ? .575 : .605], [.026, .026, .014], undefined, 'metal');
    rig.upper.add(ball(16, 10), pale, [-.25, 1.09, .47], [.115, .115, .03], [-.15, -.48, 0]).add(ring(.062, .018), c.accent, [-.262, 1.09, .492], [1, 1, .6], [-.15, -.48, 0]).add(ball(8, 6), c.accent, [-.262, 1.09, .5], [.026, .026, .014], [-.15, -.48, 0]);
    for (const s of [-1, 1]) rig.upper.add(strap([[s * .25, .93, .525], [s * .36, .98, .45]], .028, .008, { lift: .006 }), knit);
    sleeves(rig, pale, undefined, .36, .19, 'leather');
    for (const arm of rig.arms) rib(arm.sculpt, knit, -.47, .185, .085, pale);
    trousers(rig, c.bottom, .3, .22); kicks(rig, c);
  },
  stage(rig, c) {                                                        // short jacket, pleated skirt, boots
    rig.lower.add(pleated([[.68, .5], [.64, .58], [.52, .8], [.48, .88]], 10, .04), c.bottom).add(ring(.49, .045), c.accent, [0, .87, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
    torso(rig, c.top, .9, 1.02);
    for (const s of [-1, 1]) rig.upper.add(ball(12, 8), GOLD, [s * .36, 1.3, 0], [.16, .06, .17]).add(ball(8, 6), GOLD, [s * .1, 1.14, .45], [.035, .035, .02]).add(ball(8, 6), GOLD, [s * .1, 1.0, .5], [.035, .035, .02]);
    rig.upper.add(tube([[0, 1.34, .3], [0, 1.1, .5], [0, .92, .52]], .018, 8), c.accent);
    sleeves(rig, c.top, c.accent, .34);
    for (const leg of rig.legs) leg.sculpt.add(capsule(.19, .2), c.shoes, [0, -.2, 0]).add(ring(.19, .03), c.sole, [0, -.08, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
    kicks(rig, c);
  },
  hanbokSkirt(rig, c) {
    rig.lower.add(pleated([[.82, .34], [.78, .42], [.62, .68], [.5, .86], [.47, .9]], 12, .05), c.bottom)
      .add(pleated([[.808, .372], [.799, .39], [.791, .406]], 12, .05, [.34, .9]), tone(c.bottom, c.trim, .72)).add(pleated([[.787, .42], [.782, .431]], 12, .05, [.34, .9]), tone(c.bottom, c.trim, .5));   // a pale band and a fine line above the hem
    blossoms(rig, c, 12, .795, .49);
    jeogori(rig, c); socks(rig); shoes(rig, c);
  },
  hanbokLong(rig, c) {
    rig.lower.add(pleated([[.88, .07], [.87, .14], [.74, .46], [.56, .8], [.48, .92]], 10, .035), c.bottom).add(ring(.5, .04), c.accent, [0, .9, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
    jeogori(rig, c); shoes(rig, c);
  },
  hanbokBaji(rig, c) {
    rig.lower.add(lathe([[0, .38], [.36, .4], [.52, .54], [.53, .76]]), c.bottom); jeogori(rig, c);
    for (const leg of rig.legs) leg.sculpt.add(ball(16, 12), c.bottom, [0, -.14, 0], [.27, .27, .28]).add(ring(.165, .045), c.bottom, [0, -.31, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
    shoes(rig, c);
  },
  hoodie(rig, c) {
    torso(rig, c.top, .7, 1.08);
    rig.upper.add(ring(.52, .05), c.trim, [0, .72, 0], [1, 1, 1], [Math.PI / 2, 0, 0]).add(ball(16, 12), c.top, [0, 1.28, -.3], [.44, .26, .3]).add(ball(14, 10), c.trim, [0, .88, .52], [.26, .13, .08]);
    for (const s of [-1, 1]) rig.upper.add(tube([[s * .1, 1.3, .36], [s * .12, 1.14, .48], [s * .11, 1.0, .52]], .022, 6), c.trim);
    sleeves(rig, c.top, c.trim, .32); trousers(rig, c.bottom, .08); socks(rig); shoes(rig, c);
  },
  dress(rig, c) {
    rig.lower.add(pleated([[.78, .36], [.76, .42], [.6, .7], [.52, .86]], 9, .03), c.top);
    torso(rig, c.top, .74, 1.02);
    for (const s of [-1, 1]) rig.upper.add(ball(14, 10), c.trim, [s * .17, 1.3, .3], [.17, .07, .1], [0, s * -.4, s * .35]);
    rig.upper.add(ball(10, 8), c.accent, [0, 1.2, .43], [.05, .05, .05]).add(ball(10, 8), c.accent, [0, 1.02, .52], [.05, .05, .05]);
    sleeves(rig, c.top, c.trim, .12); socks(rig); shoes(rig, c);
  },
  uniform(rig, c) {
    torso(rig, c.top, .7, 1.05);
    rig.upper.add(ball(14, 10), 0xfdfaf3, [0, 1.16, .4], [.16, .24, .1]);                                                      // shirt front
    for (const s of [-1, 1]) rig.upper.add(ball(14, 10), c.trim, [s * .17, 1.14, .43], [.1, .26, .06], [0, 0, s * .32]);       // lapels
    rig.upper.add(tube([[0, 1.3, .44], [0, 1.1, .52], [0, .96, .53]], .04, 8), c.accent).add(ball(10, 8), c.accent, [0, 1.3, .45], [.06, .05, .05]).add(ball(8, 6), 0xf2c14e, [.1, .86, .54], [.03, .03, .02]);
    sleeves(rig, c.top, undefined, .34); trousers(rig, c.bottom, .1); socks(rig, 0x2b2f45, .2); shoes(rig, c);
  },
  tracksuit(rig, c) {
    torso(rig, c.top, .7, 1.06);
    rig.upper.add(ring(.22, .06), c.top, [0, 1.38, .02], [1, 1, 1], [Math.PI / 2, 0, 0]).add(tube([[0, 1.36, .24], [0, 1.1, .49], [0, .76, .55]], .02, 8), c.trim).add(ring(.52, .045), c.trim, [0, .72, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
    sleeves(rig, c.top, c.trim, .34);
    for (const arm of rig.arms) arm.sculpt.add(bar(), c.trim, [arm.side * .16, -.2, 0], [.03, .34, .05]);
    trousers(rig, c.bottom, .3);
    for (const leg of rig.legs) leg.sculpt.add(bar(), c.trim, [leg.side * .19, -.16, 0], [.03, .3, .05]);
    shoes(rig, c);
  },
  padding(rig, c) {
    for (const [y, r] of [[.82, .56], [1.02, .55], [1.21, .47]]) rig.upper.add(ball(20, 12), c.top, [0, y, 0], [r, .15, r]);
    rig.upper.add(lathe([[.5, .72], [.46, 1.2], [.2, 1.39], [0, 1.4]], 20), c.top).add(ring(.24, .09), c.accent, [0, 1.4, .02], [1, .9, 1], [Math.PI / 2, 0, 0]).add(tube([[0, 1.3, .32], [0, 1.0, .56], [0, .76, .56]], .022, 8), c.trim);
    for (const arm of rig.arms) arm.sculpt.add(ball(14, 10), c.top, [0, -.1, 0], [.2, .16, .2]).add(ball(14, 10), c.top, [0, -.3, 0], [.19, .15, .19]).add(ring(.14, .04), c.trim, [0, -.42, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
    trousers(rig, c.bottom, .3); shoes(rig, c);
  },
};

// ---- accessories ----
function frames(rig, color, lens, offset = 0, wire = .02) {
  // Glasses sit where this edition puts the eyes: just under their centre, as they did on the first face.
  const drop = (edition.eyeHeight ?? -.186) + .186 + offset;
  [-1, 1].map(s => { const at = onHead(s * .4, -.2 + drop, 1.0); return { at: [at[0], at[1], at[2] + .075], turn: s * .36, side: s }; }).forEach(lens);
  rig.skull.add(tube([[-.14, -.13 + drop, HEAD.rz + .04], [0, -.1 + drop, HEAD.rz + .07], [.14, -.13 + drop, HEAD.rz + .04]], wire, 6), color);
  for (const s of [-1, 1]) rig.skull.add(tube([[s * .5, -.13 + drop, HEAD.rz * .86], [s * HEAD.rx * 1.0, -.1 + drop * .5, .3], [s * HEAD.rx * 1.04, -.12, -.06]], wire*.9, 8), color);
}
const lensMaterial = color => memo('lens' + color, () => new THREE.MeshStandardMaterial({ color, roughness: .12, metalness: .35 }));
const glint = () => memo('glint', () => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .55 }));
/** Dark glasses: the lenses are their own shiny meshes and the eyes behind them are not drawn. */
function shades(rig, frame, lens, [w, h], rim) {
  frames(rig, frame, at => {
    const m = new THREE.Mesh(ball(18, 12), lensMaterial(lens)); m.position.set(...at.at); m.scale.set(w, h, .045); m.rotation.y = at.turn; rig.head.add(m);
    const shine = new THREE.Mesh(ball(8, 6), glint()); shine.position.set(at.at[0] - .06, at.at[1] + .05, at.at[2] + .045); shine.scale.set(.055, .022, .01); shine.rotation.set(0, at.turn, .5); rig.head.add(shine);
    rig.skull.add(ring(.17, .026), frame, at.at, [rim[0], rim[1], 1], [0, at.turn, 0]);
  });
  rig.eyesHidden = true;
}
const dome = () => memo('dome', () => new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2));
/** A hairband over the top of the head, for ears and muffs. */
const band = (rig, color) => rig.skull.add(ring(1, .035, Math.PI), color, [0, 0, -.03], [HEAD.rx * 1.12, HEAD.ry * 1.17, 1.5]);
/** Headwear that sits on the hair without covering it, so the hairstyle keeps its top. */
const SMALL_HATS = new Set(['headphones', 'foxEars', 'catEars', 'bunnyEars', 'bearEars', 'ribbon', 'flowerCrown', 'crown', 'partyHat', 'jokduri', 'sprout', 'halo', 'earmuffs','hwagwan']);
const ACCESSORIES = {
  hat: {
    yugeon(rig) {
      const ink=0x25282b, fold=0x363a3a;
      rig.skull.add(lathe([[.78,.39],[.79,.45],[.74,.65],[.66,.77],[.50,.87],[0,.92]],48),ink,[0,0,-.02],[1,1,.96]);
      // Two folded cloth panels form the peaked crown above the close-fitting band.
      for(const side of [-1,1]) {
        const flap=new THREE.Shape();
        flap.moveTo(-.56,.50); flap.lineTo(.54,.52); flap.lineTo(.38,.94);
        flap.lineTo(-.10,1.32); flap.lineTo(-.43,1.09); flap.closePath();
        rig.skull.add(new THREE.ExtrudeGeometry(flap,{depth:.045,bevelEnabled:true,bevelSize:.024,bevelThickness:.016,bevelSegments:2}),
          side>0 ? ink : fold,[side*.025,0,side*.23-.12],undefined,[side*.12,side*.12,side*.065]);
      }
      rig.skull.add(lathe([[.783,.395],[.797,.414],[.797,.484],[.779,.498]],48),fold,[0,0,-.02],[1,1,.96]);
    },
    sangmo(rig) {
      rig.skull.add(lathe([[.79,.35],[.83,.38],[.83,.45],[.76,.54],[.66,.72],[.48,.85],[.21,.92],[0,.93]],44),INK);
      rig.skull.add(lathe([[.834,.40],[.832,.444]],44),0xb3463c);
      rig.skull.add(ball(16,10),GOLD,[0,.94,0],[.092,.073,.092]);
      const streamer=new Sculpt('cloth');
      const curve=new THREE.CatmullRomCurve3([[0,0,0],[.18,.20,0],[.56,.32,-.05],[.94,.24,-.10],
        [1.12,.028,-.11],[1.02,-.17,-.08],[.83,-.31,-.01]].map(p=>new THREE.Vector3(...p)));
      const ribbon=new THREE.PlaneGeometry(1,1,36,1), p=ribbon.attributes.position;
      for(let i=0;i<p.count;i++) {
        const t=p.getX(i)+.5, side=p.getY(i), at=curve.getPoint(t), along=curve.getTangent(t);
        const width=.040+.061*t;
        p.setXYZ(i,at.x-side*along.y*width,at.y+side*along.x*width,at.z+side*.021);
      }
      ribbon.computeVertexNormals();
      streamer.add(ribbon,WHITE);
      rig.streamer=streamer.build();
      rig.streamer.position.y=.95;
      rig.head.add(rig.streamer);
    },
    mulsugeon(rig) {
      const linen=0xe6dfcd;
      rig.skull.add(lathe([[.917,.193],[.928,.225],[.898,.37],[.812,.51],[.66,.69],[.45,.82],[.19,.88],[0,.885]],48),
        linen,[0,.014,-.022],[1,1,.97]);
      rig.skull.add(lathe([[.93,.224],[.931,.231],[.922,.270]],48),0x576d79,[0,.014,-.022],[1,1,.97]);
      for(const s of [-1,1]) rig.skull.add(ball(18,10),linen,[s*.143,.18,-.811],[.108,.232,.059],[.23,0,s*-.48]);
      rig.skull.add(ball(16,10),linen,[0,.282,-.813],[.109,.078,.076]);
    },
    chorip(rig) {
      const straw=0xd4ae69;
      rig.skull.add(lathe([[0,.43],[.78,.42],[1.058,.396],[1.074,.419],[1.04,.45],[.708,.54],
        [.676,.57],[.509,.87],[.416,1.015],[.334,1.037],[0,1.04]],56),straw);
      rig.skull.add(lathe([[.689,.563],[.657,.617]],56),0x66533c);
      for(const s of [-1,1]) rig.skull.add(tube([[s*.76,.43,.09],[s*.79,-.09,.17],[s*.49,-.57,.31],[0,-.76,.36]],.014,16),0x735646);
    },
    gokkal(rig) {
      const cloth=0xfff6e7;
      rig.skull.add(lathe([[.785,.37],[.807,.394],[.766,.51],[.644,.69],[.38,.94],[.045,1.24],[0,1.27]],4),
        cloth,[0,.05,-.035],[1.32,1,1.32],[0,Math.PI/4,0]);
      rig.skull.add(tube([[-.69,.47,.32],[-.44,.72,.29],[-.18,1.05,.12],[0,1.31,-.036]],.012,16),0xd1c7b6);
    },
    bokdu(rig) {
      const black=0x302d38;
      rig.skull.add(lathe([[.741,.43],[.766,.46],[.728,.65],[.63,.75],[.48,.78],[0,.78]],40),black);
      rig.skull.add(lathe([[.51,.70],[.52,.74],[.47,.95],[.40,.99],[0,1.0]],32),black,[0,0,-.23],[1,1,.83]);
      for (const s of [-1,1]) {
        rig.skull.add(strap([[s*.45,.61,-.33],[s*.73,.61,-.36],[s*.87,.65,-.38],[s*.90,.80,-.40],[s*.91,.92,-.41]],.095,.022),black);
      }
    },
    hwagwan(rig) {
      rig.skull.add(lathe([[.239,0],[.270,.039],[.241,.16],[.157,.230],[0,.241]],32),INK,[0,.76,.13]);
      rig.skull.add(ring(.255,.014),GOLD,[0,.809,.13],undefined,flat);
      for (const [cx,cy,cz,size,petals] of [[0,1.075,.21,.097,0xc94960],[-.189,.993,.24,.071,0xedc9a5],[.188,.994,.24,.071,0xe39599]]) {
        for(let i=0;i<5;i++){
          const a=i*2*Math.PI/5;
          rig.skull.add(ball(10,8),petals,[cx+.54*size*Math.sin(a),cy+.54*size*Math.cos(a),cz],[size*.37,size*.50,size*.19],[0,0,-a]);
        }
        rig.skull.add(ball(10,8),GOLD,[cx,cy,cz+.018],[size*.24,size*.24,size*.22]);
      }
      for(const s of [-1,1]){
        rig.skull.add(tube([[s*.15,.89,.29],[s*.223,.843,.33],[s*.239,.79,.38]],.010,10),GOLD);
        rig.skull.add(ball(12,8),0x94bca4,[s*.239,.777,.382],[.026,.042,.026]);
      }
    },
    samo(rig) {
      const silk = 0x302f39, binding = 0x22232c;
      rig.skull.add(lathe([[.714,.40],[.754,.42],[.754,.48],[.733,.50]],48), binding);
      rig.skull.add(lathe([[.738,.48],[.714,.60],[.642,.76],[.523,.843],[.32,.897],[0,.911]],48),
        silk, [0,0,-.018], [1,1,.97]);
      rig.skull.add(ball(32,18),silk,[0,.73,-.31],[.536,.313,.392]);
      for (const side of [-1,1]) {
        rig.skull.add(ball(24,12),binding,[side*.774,.594,-.39],[.338,.080,.029],[0,side*-.23,side*.12]);
        rig.skull.add(tube([[side*.52,.555,-.36],[side*.75,.59,-.36],[side*1.04,.633,-.312]],.009,12),silk);
      }
    },
    beret(rig, c) {
      const base = [.012, .387, -.069], tilt = [-.29, 0, -.11];
      const band = tone(c.accent, 0x332630, .32);
      rig.skull.add(lathe([[.756,-.016],[.786,.002],[.787,.059],[.774,.078]],64), band, base, [1,1,.96], tilt);
      const crown = memo('seamed-beret', () => {
        const g = lathe([[.769,.035],[.826,.054],[.878,.095],[.91,.155],[.902,.205],
          [.859,.264],[.78,.327],[.64,.393],[.43,.445],[.20,.481],[0,.49]],96);
        const p = g.attributes.position, shade = new Float32Array(p.count);
        for (let i=0; i<p.count; i++) {
          const x=p.getX(i), y=p.getY(i), z=p.getZ(i), t=y/.49;
          const seam = Math.max(0,Math.cos(8*Math.atan2(x,z)+.6))**12 * Math.sin(Math.PI*t);
          p.setXYZ(i, x*(1-.013*seam)-.077*t, y-.010*seam, z*(1-.013*seam)-.045*t);
          shade[i] = -.14*seam;
        }
        g.setAttribute('shade',new THREE.BufferAttribute(shade,1));
        renormal(g);
        return g;
      });
      rig.skull.add(crown, c.accent, base, [1,1,.96], tilt);
      rig.skull.add(ball(12,8), band, [-.009,.851,-.25], [.031,.036,.030], tilt);
    },
    beanie(rig, c) {
      rig.skull.add(memo('dome', () => new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2)), c.accent, [0, .14, -.03], [HEAD.rx * 1.13, .7, HEAD.rz * 1.14])
        .add(ring(1, .1), c.trim, [0, .2, -.03], [HEAD.rx * 1.14, HEAD.rz * 1.15, 1], [Math.PI / 2, 0, 0]);
    },
    bucket(rig, c) {
      rig.skull.add(memo('dome', () => new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2)), c.accent, [0, .3, -.03], [HEAD.rx * 1.12, .56, HEAD.rz * 1.13])
        .add(lathe([[.92, .36], [1.04, .22], [1.16, .12], [1.14, .09], [1.0, .18]]), c.accent, [0, 0, -.03]).add(ring(1, .03), c.trim, [0, .36, -.03], [HEAD.rx * 1.13, HEAD.rz * 1.14, 1], [Math.PI / 2, 0, 0]);
    },
    gat(rig) {                                                           // the traditional black horsehair hat, worn as a statement piece
      const black = 0x1b1a20;
      rig.skull.add(lathe([[0, .7], [1.22, .64], [1.26, .62], [1.22, .6], [0, .64]]), black, [0, 0, -.03]).add(memo('crown', () => new THREE.CylinderGeometry(.46, .54, 1, 24)), black, [0, .92, -.03], [1, .58, 1])
        .add(ring(.54, .03), 0x7a2f2a, [0, .68, -.03], [1, 1, 1], [Math.PI / 2, 0, 0]);
      for (const s of [-1, 1]) rig.skull.add(tube([[s * .5, .64, .1], [s * .86, .1, .12], [s * .7, -.5, .2], [s * .28, -.82, .34]], .014, 12), black);
    },
    headphones(rig, c) {
      rig.skull.add(ring(1, .05, Math.PI), c.accent, [0, 0, -.03], [HEAD.rx * 1.17, HEAD.ry * 1.22, 1.6]);
      for (const s of [-1, 1]) rig.skull.add(ball(14, 10), c.accent, [s * HEAD.rx * 1.14, -.12, -.03], [.11, .22, .22]).add(ball(10, 8), c.trim, [s * HEAD.rx * 1.22, -.12, -.03], [.05, .13, .13]);
    },
    sillaHelm(rig) {                                                     // a gold helmet with cheek guards and two tall feathers
      const gold = 0xd9a93a, dark = 0xa9781f;
      rig.skull.add(memo('dome', () => new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2)), gold, [0, .24, -.03], [HEAD.rx * 1.13, .66, HEAD.rz * 1.14]).add(ring(1, .04), dark, [0, .26, -.03], [HEAD.rx * 1.14, HEAD.rz * 1.15, 1], [Math.PI / 2, 0, 0])
        .add(ball(8, 6), dark, [0, .94, -.03], [.08, .12, .08]).add(bar(), dark, [0, .58, HEAD.rz * 1.02], [.04, .5, .04], [-.5, 0, 0]);
      for (const s of [-1, 1]) rig.skull.add(ball(12, 8), gold, [s * HEAD.rx * 1.06, -.06, .08], [.06, .32, .2]).add(ball(12, 8), 0xf4efe6, [s * .22, 1.34, -.1], [.09, .42, .03], [0, 0, s * -.3]).add(ball(8, 6), 0xc21f2b, [s * .34, 1.66, -.1], [.06, .12, .03], [0, 0, s * -.3]);
    },
    jeonrip(rig) {                                                       // the officer's black felt hat with a red tassel and a feather
      rig.skull.add(lathe([[0, .68], [1.12, .6], [1.16, .58], [1.12, .56], [0, .62]]), INK, [0, 0, -.03]).add(ball(20, 12), INK, [0, .66, -.03], [.52, .46, .52]).add(ring(.5, .03), 0xc21f2b, [0, .7, -.03], [1, 1, 1], [Math.PI / 2, 0, 0])
        .add(ball(8, 6), 0xd9a93a, [0, 1.13, -.03], [.07, .07, .07]).add(ball(10, 8), 0xc21f2b, [.2, 1.02, -.2], [.1, .2, .1], [0, 0, -.6]).add(ball(10, 8), 0x2c7a58, [-.3, 1.2, -.3], [.07, .4, .03], [.3, 0, .5]);
      const cord=new THREE.CatmullRomCurve3([[-.87,.58,.14],[-.91,-.04,.17],[-.70,-.47,.29],
        [0,-.80,.37],[.70,-.47,.29],[.91,-.04,.17],[.87,.58,.14]].map(p=>new THREE.Vector3(...p)));
      rig.skull.add(new THREE.TubeGeometry(cord,40,.015,8,false),0x594239);
      for(let i=0;i<9;i++) rig.skull.add(ball(10,7),i%2 ? GOLD : 0xbb4840,cord.getPointAt(.18+.64*i/8).toArray(),[.036,.036,.036]);
    },
    foxEars(rig, c, look) {
      for (const s of [-1, 1]) rig.skull.add(cone(), look.hairColor, [s * .46, HEAD.ry + .16, -.02], [.24, .5, .16], [0, 0, s * -.32]).add(cone(), 0xf7b6b0, [s * .46, HEAD.ry + .13, .05], [.13, .34, .08], [0, 0, s * -.32]);
    },
    catEars(rig, c) { band(rig, INK); for (const s of [-1, 1]) rig.skull.add(cone(), c.accent, [s * .42, HEAD.ry + .2, -.03], [.2, .34, .13], [0, 0, s * -.3]).add(cone(), 0xf7b6b0, [s * .42, HEAD.ry + .17, .03], [.11, .22, .07], [0, 0, s * -.3]); },
    bunnyEars(rig) { band(rig, WHITE); for (const s of [-1, 1]) rig.skull.add(ball(12, 10), WHITE, [s * .3, HEAD.ry + .5, -.03], [.12, .44, .07], [0, 0, s * -.16]).add(ball(10, 8), 0xf7b6b0, [s * .3, HEAD.ry + .5, .02], [.06, .32, .04], [0, 0, s * -.16]); },
    bearEars(rig) { band(rig, 0x9a6a44); for (const s of [-1, 1]) rig.skull.add(ball(12, 10), 0x9a6a44, [s * .52, HEAD.ry + .12, -.03], [.2, .2, .1]).add(ball(10, 8), 0xe2c19a, [s * .52, HEAD.ry + .12, .04], [.11, .11, .05]); },
    ribbon(rig, c) {
      const arc = Array.from({length: 17}, (_, i) => {
        const a = (i/16-.5)*Math.PI;
        return [.89*Math.sin(a),.817*Math.cos(a),.20+.016*Math.cos(a)];
      });
      rig.skull.add(strap(arc,.10,.023),c.top);
      const knot = [.43,.707,.236];
      for (const side of [-1,1]) {
        const loop = [[0,0,0],[.10,.09,.037],[.22,.113,.014],[.24,.050,-.009],[.13,.01,-.010],[0,0,0]]
          .map(([x,y,z])=>[knot[0]+side*x,knot[1]+y-side*x*.37,knot[2]+z]);
        rig.skull.add(strap(loop,.078,.018,{ends:.18}),c.accent);
      }
      rig.skull.add(ball(14,10),c.trim,knot,[.059,.047,.038]);
    },
    flowerCrown(rig) {
      rig.skull.add(ring(1, .03), 0x6fa85a, [0, .44, -.03], [HEAD.rx * 1.02, HEAD.rz * 1.03, 1], flat);
      for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, x = Math.sin(a) * HEAD.rx * 1.04, z = Math.cos(a) * HEAD.rz * 1.05 - .03; rig.skull.add(ball(10, 8), [0xf7a8c0, 0xfdfaf3, 0xf7d56b][i % 3], [x, .46, z], [.11, .09, .11]).add(ball(6, 5), 0xf0a93c, [x * 1.07, .47, z * 1.07], [.04, .04, .04]); }
    },
    strawHat(rig, c) {
      rig.skull.add(dome(), 0xe8cf8a, [0, .3, -.03], [HEAD.rx * 1.1, .60, HEAD.rz * 1.11]).add(lathe([[.9, .36], [1.34, .31], [1.38, .29], [1.34, .27], [.9, .31]]), 0xe8cf8a, [0, 0, -.03])
        .add(ring(1, .05), c.accent, [0, .38, -.03], [HEAD.rx * 1.1, HEAD.rz * 1.11, 1], flat);
    },
    pompom(rig, c) {
      rig.skull.add(dome(), c.top, [0, .14, -.03], [HEAD.rx * 1.13, .7, HEAD.rz * 1.14]).add(ring(1, .1), c.trim, [0, .2, -.03], [HEAD.rx * 1.14, HEAD.rz * 1.15, 1], flat).lump(WHITE, [0, .96, -.03], [.2, .2, .2]);
    },
    frog(rig) {
      const green = 0x7cc36a;
      rig.skull.add(dome(), green, [0, .14, -.03], [HEAD.rx * 1.13, .72, HEAD.rz * 1.14]);
      for (const s of [-1, 1]) rig.skull.add(ball(14, 10), green, [s * .36, .86, .22], [.2, .2, .2]).add(ball(12, 8), WHITE, [s * .36, .88, .36], [.13, .13, .08]).add(ball(8, 6), INK, [s * .36, .88, .43], [.06, .07, .03]).add(ball(8, 6), 0xf7a8c0, [s * .56, .4, .6], [.08, .05, .03]);
    },
    crown(rig) {
      const at = [.14, HEAD.ry + .04, 0];
      rig.skull.add(lathe([[.24, 0], [.28, .02], [.3, .16], [.26, .16]], 16), GOLD, at, [1, 1, 1], [0, 0, -.18]);
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; rig.skull.add(cone(), GOLD, [at[0] + Math.sin(a) * .26 + .05, at[1] + .24, Math.cos(a) * .26], [.07, .16, .07], [0, 0, -.18]).add(ball(6, 5), [0xc21f2b, 0x2f6fd0, 0x2c7a58][i % 3], [at[0] + Math.sin(a) * .3 + .02, at[1] + .1, Math.cos(a) * .3], [.035, .035, .035]); }
    },
    partyHat(rig, c) {
      rig.skull.add(cone(), c.accent, [.16, HEAD.ry + .36, 0], [.3, .74, .3], [0, 0, -.2]).add(ring(.2, .03), c.trim, [.14, HEAD.ry + .28, 0], [1, 1, 1], [Math.PI / 2, 0, -.2]).add(ring(.3, .035), c.trim, [.08, HEAD.ry + .02, 0], [1, 1, 1], [Math.PI / 2, 0, -.2]).lump(c.trim, [.24, HEAD.ry + .76, 0], [.1, .1, .1]);
    },
    tigerCap(rig) {                                                      // hogeon: the tiger cap small children wore
      rig.skull.add(dome(), INK, [0, .2, -.03], [HEAD.rx * 1.12, .64, HEAD.rz * 1.13]).add(ring(1, .04), GOLD, [0, .22, -.03], [HEAD.rx * 1.13, HEAD.rz * 1.14, 1], flat).add(ball(10, 8), 0xc21f2b, [0, .88, -.03], [.1, .1, .1])
        .add(ball(12, 8), INK, [0, -.1, -HEAD.rz - .1], [.5, .6, .08]).add(ball(8, 6), GOLD, [0, .52, .7], [.06, .04, .03]);
      for (const s of [-1, 1]) rig.skull.add(ball(12, 10), INK, [s * .44, .8, -.03], [.17, .17, .09]).add(ball(10, 8), GOLD, [s * .44, .8, .03], [.09, .09, .05]).add(ball(8, 6), GOLD, [s * .22, .6, .62], [.06, .045, .03]).add(tube([[s * .1, .5, .72], [s * .3, .48, .68]], .012, 4), GOLD);
    },
    jokduri(rig) {                                                       // the small jewelled coronet worn with ceremonial dress
      const at = [0, HEAD.ry + .02, .12];
      rig.skull.add(lathe([[0, .3], [.17, .28], [.25, .14], [.22, 0], [0, 0]], 16), INK, at).add(ball(8, 6), GOLD, [at[0], at[1] + .34, at[2]], [.07, .07, .07]).add(ball(6, 5), 0xc21f2b, [at[0], at[1] + .43, at[2]], [.04, .04, .04]);
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; rig.skull.add(ball(6, 5), i % 2 ? 0x2c7a58 : 0xc21f2b, [Math.sin(a) * .23, at[1] + .12, at[2] + Math.cos(a) * .23], [.035, .035, .035]); }
    },
    sprout(rig) {
      rig.skull.add(tube([[0, HEAD.ry, 0], [.02, HEAD.ry + .2, 0], [0, HEAD.ry + .36, 0]], .028, 8), 0x6fa85a);
      for (const s of [-1, 1]) rig.skull.add(ball(10, 8), 0x7cc36a, [s * .15, HEAD.ry + .42, 0], [.17, .05, .1], [0, 0, s * .5]);
    },
    halo(rig) { rig.skull.add(ring(.42, .045), 0xf7d56b, [0, HEAD.ry + .46, -.03], [1, 1, 1], [Math.PI / 2 - .12, 0, 0]); },
    witch(rig) {
      const purple = 0x57437f;
      const crown=lathe([[.68,.58],[.556,.74],[.38,1.02],[.23,1.27],[.12,1.43],[.049,1.50],[0,1.53]],36);
      const p=crown.attributes.position;
      for(let i=0;i<p.count;i++) p.setX(i,p.getX(i)+.32*smooth(1.05,1.54,p.getY(i))**2);
      crown.computeVertexNormals();
      rig.skull.add(lathe([[0,.66],[1.22,.56],[1.25,.54],[1.22,.52],[0,.6]]),purple,[0,0,-.03]).add(crown,purple,[0,0,-.03])
        .add(lathe([[.626,.663],[.581,.728]],36),GOLD,[0,0,-.03]).add(ball(10,8),GOLD,[0,.7,.575],[.09,.08,.04]);
    },
    santa(rig) {
      const red = 0xd63a3a;
      rig.skull.add(dome(), red, [0, .16, -.03], [HEAD.rx * 1.12, .66, HEAD.rz * 1.13]).add(ring(1, .11), WHITE, [0, .2, -.03], [HEAD.rx * 1.14, HEAD.rz * 1.15, 1], flat)
        .add(tube([[0, .72, -.03], [.36, .98, -.03], [.76, .78, -.03], [.9, .4, -.03]], .17, 14), red).lump(WHITE, [.92, .3, -.03], [.17, .17, .17]);
    },
    earmuffs(rig, c) { band(rig, c.trim); for (const s of [-1, 1]) rig.skull.lump(c.accent, [s * HEAD.rx * 1.13, -.12, -.03], [.16, .25, .25]); },
    sailorCap(rig) {
      rig.skull.add(lathe([[0, .3], [.58, .3], [.72, .18], [.6, .03], [.5, 0], [0, 0]], 20), WHITE, [0, HEAD.ry - .06, -.03]).add(ring(.52, .045), 0x24356e, [0, HEAD.ry - .01, -.03], [1, 1, 1], flat);
      for (const s of [-1, 1]) rig.skull.add(tube([[0, HEAD.ry, -.56], [s * .1, HEAD.ry - .2, -.76], [s * .16, HEAD.ry - .46, -.8]], .035, 6), 0x24356e);
    },
    strawberry(rig) {
      rig.skull.add(dome(), 0xe5484d, [0, .14, -.03], [HEAD.rx * 1.13, .72, HEAD.rz * 1.14]);
      for (let i = 0; i < 16; i++) { const a = i * 2.4, h = .25 + (i % 4) * .13, k = Math.sqrt(1 - h * h * .9); rig.skull.add(ball(6, 5), 0xf7d56b, [Math.sin(a) * HEAD.rx * 1.14 * k, .14 + h * .72, Math.cos(a) * HEAD.rz * 1.15 * k - .03], [.03, .04, .03]); }
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; rig.skull.add(ball(8, 6), 0x5aa24e, [Math.sin(a) * .16, .86, Math.cos(a) * .16 - .03], [.16, .04, .08], [0, a + Math.PI / 2, 0]); }
      rig.skull.add(tube([[0, .86, -.03], [.03, 1.02, -.03]], .03, 4), 0x5aa24e);
    },
    duck(rig) {
      const yellow = 0xf7d54a;
      rig.skull.add(dome(), yellow, [0, .14, -.03], [HEAD.rx * 1.13, .72, HEAD.rz * 1.14]).add(ball(12, 8), 0xf0923c, [0, .36, HEAD.rz + .16], [.26, .07, .2]).add(cone(), yellow, [0, .96, -.03], [.08, .2, .08], [0, 0, .4]);
      for (const s of [-1, 1]) rig.skull.add(ball(8, 6), INK, [s * .3, .6, .66], [.05, .06, .03]);
    },
    ikseongwan(rig) {                                                    // the king's black cap, two wings standing up at the back
      rig.skull.add(memo('dome', () => new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2)), INK, [0, .3, -.03], [HEAD.rx * 1.12, .5, HEAD.rz * 1.13])
        .add(ball(16, 12), INK, [0, .78, -.28], [.5, .34, .4]).add(ring(1, .03), 0x3a3842, [0, .32, -.03], [HEAD.rx * 1.13, HEAD.rz * 1.14, 1], [Math.PI / 2, 0, 0]);
      for (const s of [-1, 1]) rig.skull.add(ball(14, 10), INK, [s * .2, 1.16, -.5], [.13, .26, .03], [0, 0, s * -.16]);
    },
    gache(rig, c, look) {                                                // the queen's great braided wig with a gold hairpin and ornaments
      const hair = look.hairColor;
      rig.skull.add(ring(.62, .2), hair, [0, .62, -.08], [1.05, .9, 1], [Math.PI / 2 - .12, 0, 0]).lock(hair, [0, .72, -.1], [.5, .3, .46]);
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; rig.skull.add(ball(8, 6), new THREE.Color(hair).multiplyScalar(.75), [Math.sin(a) * .66, .62 + Math.cos(a) * .07, Math.cos(a) * .58 - .08], [.05, .2, .05], [0, 0, .5]); }
      rig.skull.add(bar(), GOLD, [0, .7, -.5], [.03, 1.7, .03], [0, 0, Math.PI / 2]).add(ball(8, 6), 0xc21f2b, [.86, .7, -.5], [.07, .07, .07]).add(ball(8, 6), 0x2c7a58, [-.86, .7, -.5], [.07, .07, .07]);
      for (const [x, y, z] of [[0, 1.02, .2], [-.34, .9, .3], [.34, .9, .3]]) rig.skull.add(ball(10, 8), GOLD, [x, y, z], [.09, .09, .06]).add(ball(6, 5), 0xc21f2b, [x, y + .02, z + .06], [.035, .035, .03]);
    },
    cap(rig, c) {
      const y = .3, rx = HEAD.rx * 1.13, rz = HEAD.rz * 1.14;
      rig.skull.add(memo('dome', () => new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2)), c.top, [0, y, -.03], [rx, .6, rz])
        .add(ball(18, 10), c.trim, [0, y + .03, HEAD.rz + .26], [.5, .045, .38], [.14, 0, 0])
        .add(ball(8, 6), c.trim, [0, y + .6, -.03], [.07, .04, .07]).add(ring(1, .03), c.trim, [0, y + .01, -.03], [rx, rz, 1], [Math.PI / 2, 0, 0]);
      for (const k of [-1, 1]) rig.skull.add(tube([[k * .03, y + .58, -.03], [k * rx * .55, y + .5, rz * .5], [k * rx * .72, y + .06, rz * .7]], .014, 8), c.trim);   // panel seams
    },
  },
  glasses: {
    round(rig, c, look) {
      const reading = look.outfit === 'teacherBrushTutor' || look.outfit === 'teacherIntellectual', metal = reading ? 0x816547 : 0x3a2a24;
      frames(rig,metal,lens=>rig.skull.add(ring(.185,reading ? .013 : .022),metal,lens.at,[1,reading ? .87 : 1,1],[0,lens.turn,0]),
        reading ? -.11 : 0,reading ? .012 : .02);
    },
    sunglasses(rig) { shades(rig, 0x15171f, 0x15171f, [.21, .16], [1.2, .92]); },
    aviator(rig) {
      shades(rig, 0xd9a93a, 0x6a4420, [.19, .185], [1.12, 1.06]);
      rig.skull.add(tube([[-.32, -.099, HEAD.rz + .07], [0, -.079, HEAD.rz + .1], [.32, -.099, HEAD.rz + .07]], .016, 8), 0xd9a93a);
    },
  },
  bag: {
    backpack(rig, c, body) {
      const pack = new Sculpt('leather'), leather = tone(0x794832,c.shoes,.16);
      const flap = tone(c.accent,0xffe0a4,.40);
      pack.add(bagPanel(), c.accent, [0,0,0], [.387,.325,.180]);
      pack.add(bagPanel(), leather, [0,-.282,-.014], [.369,.051,.181]);
      pack.add(bagPanel(), c.accent, [0,-.105,-.163], [.316,.144,.078]);
      pack.add(bagPanel(), leather, [0,.089,-.178], [.360,.151,.072], [-.10,0,0]);
      pack.add(bagPanel(), flap, [0,.103,-.184], [.360,.152,.077], [-.10,0,0]);
      pack.add(tube([[-.115,.285,0],[-.086,.374,0],[0,.395,0],[.086,.374,0],[.115,.285,0]],.024,16), leather);
      for (const s of [-1,1]) {
        const x = s*.187;
        pack.add(bagPanel(), leather, [x,-.051,-.251], [.032,.112,.015]);
        pack.add(bagPanel(), 0xe1b770, [x,-.051,-.269], [.044,.030,.011], undefined,'metal');
        pack.add(bagPanel(), leather, [x,-.051,-.281], [.024,.012,.005]);
        rig.upper.add(strap([[s*.23,1.24,-.46],[s*.28,1.34,-.20],[s*.30,1.34,.10],
          [s*.32,1.19,.34],[s*.36,1.03,.42],[s*.417,.87,.28],[s*.46,.82,-.02],[s*.32,.85,-.42]],
          .097,.016),leather,undefined,undefined,undefined,'leather');
      }
      const mesh=pack.build();
      // Attach at the back, keeping the bag's proportions when the torso is lengthened.
      mesh.position.set(0,.963,-.541);
      mesh.scale.y=body.slim/body.torso;
      rig.chest.add(mesh);
    },
    sword(rig) {                                                         // a sheathed sword slung across the back
      rig.upper.add(bar(), 0x3a2a24, [.06, 1.0, -.56], [.05, 1.0, .05], [0, 0, .7]).add(bar(), 0xd9a93a, [-.36, 1.36, -.56], [.045, .26, .045], [0, 0, .7]).add(ball(8, 6), 0xd9a93a, [-.25, 1.26, -.56], [.12, .04, .08], [0, 0, .7])
        .add(tube([[-.3, 1.3, -.5], [-.26, 1.36, .1], [.1, 1.06, .5], [.4, .84, .2], [.36, .8, -.44]], .028, 20), 0x3a2a24);
    },
    crossbag(rig, c, body) {
      const bag = new Sculpt('leather'), leather=tone(0x694433,c.shoes,.20);
      rig.upper.add(strap([[.38,.84,.43],[.29,.90,.55],[.04,1.06,.596],[-.19,1.23,.46],[-.28,1.35,.21],
        [-.28,1.35,-.18],[-.12,1.17,-.50],[.16,.97,-.57],[.46,.84,-.34],[.64,.84,.10]],.082,.014,{segments:32}),
        leather,undefined,undefined,undefined,'leather');
      bag.add(bagPanel(), leather, [0,0,0], [.244,.169,.105]);
      bag.add(bagPanel(), c.accent, [0,-.012,.034], [.237,.155,.090]);
      bag.add(bagPanel(), tone(c.accent,c.trim,.40), [0,.047,.099], [.229,.103,.049]);
      bag.add(bagPanel(), leather, [0,-.041,.145], [.042,.055,.014]);
      bag.add(ball(14,10),0xe1b770,[0,-.044,.162],[.026,.026,.009],undefined,'metal');
      for (const s of [-1,1]) bag.add(ring(.032,.009),0xe1b770,[s*.212,.134,0],undefined,undefined,'metal');
      const mesh=bag.build();
      mesh.position.set(.49,.733,.265);
      mesh.rotation.set(0,.79,-.10);
      mesh.scale.y=body.slim/body.torso;
      rig.chest.add(mesh);
    },
  },
};

export const CHOICES = {
  skin: [0xffe4cf, 0xfad3b0, 0xf6c6a0, 0xeab584, 0xdba678, 0xc48a5e, 0xb07a52, 0x8f5a3c, 0x74452c, 0x55301f],   // light to dark
  hair: [...new Set([...Object.keys(HAIR), ...sculptedCuts])], face: Object.keys(FACES),
  eyes: ['dot', 'bean', 'twinkle', 'smile', ...Object.keys(EYES)], brows: [...Object.keys(BROWS), 'none'], eyeColor: [0x4a3526, 0x2f2a2a, 0x3d6b8c, 0x4f7a4a, 0x8a5a2b],
  hairColor: [0x5a3a2c, 0x2a2529, 0xe6b45a, 0xb95a3c, 0xef9fb0, 0x8e93cf, 0x6fb7a4, 0xd9d2c8],
  outfit: [...Object.keys(OUTFITS), ...courtOutfits, ...Object.keys(roleHanbok), ...koreanOutfits],
hat: [null, null, null, null, 'beret', 'cap', 'beanie', 'bucket', 'headphones', 'gat', 'ikseongwan', 'gache', 'sillaHelm', 'jeonrip', 'foxEars', 'catEars', 'bunnyEars', 'bearEars', 'ribbon', 'flowerCrown', 'strawHat', 'pompom', 'frog', 'crown', 'partyHat', 'tigerCap', 'jokduri', 'sprout', 'halo', 'witch', 'santa', 'earmuffs', 'sailorCap', 'strawberry', 'duck', 'samo', 'bokdu', 'hwagwan', 'sangmo', 'mulsugeon', 'chorip', 'gokkal'], glasses: [null, null, null, 'round', 'sunglasses', 'aviator'], bag: [null, null, 'backpack', 'crossbag', 'sword'],
  palette: [
    { top: 0xf2dfc0, trim: 0xfbf1df, bottom: 0x3f5a3c, accent: 0x5f8048, shoes: 0x7a4a31, sole: 0x4a2c1d },
    { top: 0xf6b98f, trim: 0xfdecd8, bottom: 0x2f5560, accent: 0x2f5560, shoes: 0xf6ecdb, sole: 0xd8c8ae },
    { top: 0xfaf4ea, trim: 0xffffff, bottom: 0x2f3f73, accent: 0xd84b42, shoes: 0x2c2c36, sole: 0xf2efe8 },
    { top: 0xf7c7d2, trim: 0xfff0f3, bottom: 0x8a4f78, accent: 0x8a4f78, shoes: 0xfaf4ea, sole: 0xe6b8c4 },
    { top: 0xbfe0cb, trim: 0xf2fbf4, bottom: 0x3f6b55, accent: 0xf0a93c, shoes: 0x8a5a3a, sole: 0x55351f },
    { top: 0xf7d56b, trim: 0xfff6d2, bottom: 0x4a5d8c, accent: 0x4a5d8c, shoes: 0xe9584c, sole: 0xffffff },
    { top: 0xb9c9f2, trim: 0xf1f4ff, bottom: 0x50467e, accent: 0xf2c14e, shoes: 0x50467e, sole: 0xf1f4ff },
    { top: 0x2f3a5e, trim: 0x25304f, bottom: 0x8d8f9c, accent: 0xc8483f, shoes: 0x5a3a2a, sole: 0x2e1d14 },
    { top: 0xe9584c, trim: 0xffffff, bottom: 0x2b2f45, accent: 0xffffff, shoes: 0xffffff, sole: 0xd8d8d8 },
    { top: 0xfa9fb5, trim: 0xfff3f6, bottom: 0x3b2f66, accent: 0xf7d56b, shoes: 0xfff3f6, sole: 0xf0c7d1 },
    { top: 0x1e1e25, trim: 0xf2f2f2, bottom: 0x2c2c35, accent: 0xe2b84a, shoes: 0xf5f5f5, sole: 0xdcdcdc },
    { top: 0xf5f5f5, trim: 0x1e1e25, bottom: 0x8a97ad, accent: 0xd84b42, shoes: 0x1e1e25, sole: 0xf5f5f5 },
    { top: 0xbdf04e, trim: 0x1e1e25, bottom: 0x1e1e25, accent: 0xff5fa2, shoes: 0xffffff, sole: 0xff5fa2 },
    { top: 0x9d7bea, trim: 0xffffff, bottom: 0x3f6ea6, accent: 0xffd84a, shoes: 0xffffff, sole: 0x9d7bea },
    // the traditional colours of the costumes (see SIGNATURE)
    { top: 0xc21f2b, trim: 0xfdfaf3, bottom: 0x2f4a3a, accent: 0xe2b84a, shoes: 0x1b1a20, sole: 0x1b1a20 },   // 14 royal red
    { top: 0x24356e, trim: 0xfdfaf3, bottom: 0x7a1f2b, accent: 0xe2b84a, shoes: 0x1b1a20, sole: 0x1b1a20 },   // 15 royal navy
    { top: 0x2c7a58, trim: 0xe2b84a, bottom: 0xb8242f, accent: 0xb8242f, shoes: 0xb8242f, sole: 0xfdfaf3 },   // 16 court green and red
    { top: 0x9a2a2a, trim: 0xd9a93a, bottom: 0x6b4a2a, accent: 0xd9a93a, shoes: 0x4a3222, sole: 0x2e1d14 },   // 17 Silla red and gold
    { top: 0x1b1a20, trim: 0xfdfaf3, bottom: 0x2f4f9a, accent: 0xc21f2b, shoes: 0x1b1a20, sole: 0x1b1a20 },   // 18 officer black, red and blue
    { top: 0xfbf7f0, trim: 0xc21f2b, bottom: 0xfbf7f0, accent: 0xc21f2b, shoes: 0xc21f2b, sole: 0xfdfaf3 },   // 19 white and red
    { top: 0x1b1a20, trim: 0x2a2a33, bottom: 0x2c2c35, accent: 0x8a8f9c, shoes: 0x1b1a20, sole: 0x1b1a20 },   // 20 all black
    { top: 0xb3bf82, trim: 0xfff8ed, bottom: 0x566552, accent: 0x4e4044, shoes: 0x544340, sole: 0x39313a },
    { top: 0x83b5e3, trim: 0xfff7ee, bottom: 0xd0e4f5, accent: 0xe7a3bd, shoes: 0x7197c2, sole: 0x495771 },
    { top: 0xb63e4a, trim: 0xffecd6, bottom: 0x36556c, accent: 0xe3ad51, shoes: 0x943744, sole: 0x533d43 },
    { top: 0x87b69a, trim: 0xfff1dd, bottom: 0xe8bac2, accent: 0x773956, shoes: 0xb77d89, sole: 0x5b4655 },
    { top: 0x325b79, trim: 0xe4e2c8, bottom: 0x869ba5, accent: 0x393443, shoes: 0x302e38, sole: 0x22232a },
    { top: 0x9bbca5, trim: 0xfff1d5, bottom: 0x374e51, accent: 0x986c4d, shoes: 0x574a41, sole: 0x363b39 },
    { top: 0xf2c465, trim: 0xffe4ca, bottom: 0xc84f64, accent: 0x773955, shoes: 0x557864, sole: 0x434453 },
    { top: 0x36715a, trim: 0xeadfc1, bottom: 0x44374d, accent: 0x72384e, shoes: 0x373443, sole: 0x292732 },
    { top: 0x62a085, trim: 0xffe5bc, bottom: 0xc85d58, accent: 0x344f82, shoes: 0x843d44, sole: 0x45373b },
    { top: 0xeee4ca, trim: 0xfff6e1, bottom: 0x869da1, accent: 0x454955, shoes: 0x5d5049, sole: 0x3d3938 },
    { top: 0xbe955e, trim: 0xe8d7b6, bottom: 0x575245, accent: 0x6b718a, shoes: 0xab885b, sole: 0x594d41 },
    { top: 0xc5929b, trim: 0xffecd9, bottom: 0x677b8b, accent: 0xae5d73, shoes: 0x8e625c, sole: 0x4c4046 },
    { top: 0x799cb3, trim: 0xf4ebd8, bottom: 0x4a5868, accent: 0x395369, shoes: 0x41454d, sole: 0x30343b },
    { top: 0xd99466, trim: 0xf7e4c3, bottom: 0x3c6d71, accent: 0x824c49, shoes: 0x70534a, sole: 0x48403d },
    { top: 0xd5c8a5, trim: 0xeee3c9, bottom: 0x566862, accent: 0x996247, shoes: 0x705540, sole: 0x443b35 },
    { top: 0xf9f7ed, trim: 0x30313b, bottom: 0xeeede5, accent: 0x26252c, shoes: 0xf4eee3, sole: 0x746e69 },
    { top: 0xf1cf78, trim: 0xfff0db, bottom: 0xc25971, accent: 0x558d82, shoes: 0x994953, sole: 0x563e42 },
    { top: 0xafceb4, trim: 0xffefcf, bottom: 0x526d88, accent: 0xbb5b5c, shoes: 0x566071, sole: 0x453d3f },
    { top: 0xfff2dc, trim: 0xf2deba, bottom: 0xeee4cf, accent: 0xcf4543, shoes: 0xa37552, sole: 0x56483d },
    { top: 0xe0d5bc, trim: 0xf4eedf, bottom: 0x354651, accent: 0x665b4e, shoes: 0x383c3d, sole: 0x37383a },
    { top: 0xe6af42, trim: 0xffead1, bottom: 0xf2e7cc, accent: 0x304c71, shoes: 0x473c3d, sole: 0x382f31 },
    { top: 0xfff6e6, trim: 0xded8cc, bottom: 0x435472, accent: 0xbd4547, shoes: 0xe5dccd, sole: 0xa79d94 },
  ],
};
/** The colours a costume is known for, as a position in CHOICES.palette. Choosing the costume starts from these; any colours can follow. */
export const SIGNATURE = { king: 14, prince: 15, queen: 16, sillaWarrior: 17, joseonWarrior: 18, gumiho: 19, reaper: 20, leather: 10, cardigan: 21, dress: 22, lotusHwarot: 23, jadeDangui: 24, craneDallyeong: 25,
  apothecary: 26, banquetGisaeng: 27, courtConductor: 28, courtMudong: 29, villageTutor: 30,
  packMerchant: 31, needleworker: 32, courtPainter: 33, tavernKeeper: 34, porcelainPotter: 35,
  dobok:36, saekdongChima:37, saekdongBaji:38, pungmul:39, haenyeo:40, chwita:41, seungmu:42 };

/** Body builds. chibi is the round two-heads-tall doll; idol has long legs, a small head and a slim jaw. */
// rise is how far the hips go up for the longer legs: .3 for each whole leg length added.
// limb: how thick arms and legs are; oval: the face drawn narrower and longer; ankle: where the leg ends and the shoe, which keeps its shape, begins.
const SLENDER = { cute: { leg: 1.90, arm: 1.35, rise: .27, torso: 1.16, slim: .85, head: 1.0 }, idol: { leg: 3.3, arm: 1.68, rise: .69, torso: 1.22, slim: .79, head: .645, limb: .85, oval: [.9, 1.03], ankle: -.2 } };
const BODIES = {
  cute: { leg: 1.68, arm: 1.25, rise: .204, torso: 1.12, slim: .9, head: 1.03 },
  idol: { leg: 3.16, arm: 1.66, rise: .648, torso: 1.25, slim: .82, head: .655, limb: .87, oval: [.9, 1.03], ankle: -.2 },
};
/** Lengthens a limb above `pivot` (ankle or wrist) and carries what is below it (shoe or hand) along unchanged. */
function lengthen(mesh, pivot, factor) {
  const p = mesh.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setY(i, y >= pivot ? y * factor : y + pivot * factor - pivot); }
  renormal(mesh.geometry);
}
/** Draws the waist in and rounds the hips a little, on everything worn there. */
function cinch(mesh, amount, hip) {
  const p = mesh.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 - amount * Math.exp(-(((y - .92) / .16) ** 2)) + hip * Math.exp(-(((y - .56) / .15) ** 2)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  renormal(mesh.geometry);
}
/**
 * Gives a limb a soft joint (a knee or an elbow) at height `at`: everything below it turns, and the clay around it bends
 * gradually so no seam opens. Returns a function that sets the bend: `x` swings forward/back, `z` swings sideways.
 */
function joint(mesh, at, reach, above = false) {
  const P = mesh.geometry.attributes.position, N = mesh.geometry.attributes.normal, p0 = P.array.slice(), n0 = N.array.slice();
  const moved = [], weight = [];
  for (let i = 0; i < P.count; i++) {
    const height = p0[i * 3 + 1];
    const w = above ? smooth(at-reach,at,height) : 1-smooth(at-reach,at+reach,height);
    if (w > 0) { moved.push(i); weight.push(w); }
  }
  let ax = 0, az = 0;
  return (x, z = 0) => {
    if (Math.abs(x - ax) < .003 && Math.abs(z - az) < .003) return;
    ax = x; az = z;
    const p = P.array, n = N.array, cx = Math.cos(x), sx = Math.sin(x), cz = Math.cos(z), sz = Math.sin(z);
    for (let k = 0; k < moved.length; k++) {
      const i = moved[k] * 3, w = weight[k];
      let ca = cx, sa = sx, cb = cz, sb = sz;
      if (w < 1) { ca = Math.cos(x * w); sa = Math.sin(x * w); cb = Math.cos(z * w); sb = Math.sin(z * w); }
      let px = p0[i], py = p0[i + 1] - at, pz = p0[i + 2], nx = n0[i], ny = n0[i + 1], nz = n0[i + 2], q;
      q = py * ca - pz * sa; pz = py * sa + pz * ca; py = q; q = ny * ca - nz * sa; nz = ny * sa + nz * ca; ny = q;
      q = px * cb - py * sb; py = px * sb + py * cb; px = q; q = nx * cb - ny * sb; ny = nx * sb + ny * cb; nx = q;
      p[i] = px; p[i + 1] = py + at; p[i + 2] = pz; n[i] = nx; n[i + 1] = ny; n[i + 2] = nz;
    }
    P.needsUpdate = true; N.needsUpdate = true;
  };
}
/** World units travelled in one full walk cycle; move the character by this much so the feet do not slide. */
export const STRIDE = 1.5;

const garmentTools = { Sculpt, torso, sleeves, trousers, socks, shoes, kicks, jeogori, pleated, ball, ring, tube, lathe, flat };
const hairTools = { hairShell: o => hairShell({ jag: 0, ...o }), ball, tube, ring, smooth };
/** Outfits where Claude's version is kept over GPT's. */
const OWN_OUTFITS = new Set(['modernHanbok']);
const edition = {
  shape: shapeFace, headSculpt: sculptHead, eyeSpacing: .40, eyeHeight: -.235, smileWidth: 1,
  eye: makeFinalEye, brow: makeBrow, lid: makeLid, openMouth, pose: easePose,
  hair(skull, look) {
    const done = sculptFinalHair(skull, look, hairTools);
    if (done && look.hair === 'bob' && !look.hat) ahoge(skull, look.hairColor);   // the one loose hair on top stays
    return done;
  },
  outfit: (rig, look, c) => !OWN_OUTFITS.has(look.outfit) && dressFinal(rig, look, c, garmentTools),
};

export function makeCharacter(look) {
  if (look.outfit === 'teacherGreyMaster') look = { ...look, hairColor: tone(look.hairColor,0xd3cdc2,.77) };
  // m: broader shoulders, a squarer jaw, a little taller. f: narrower shoulders, a waist, a finer jaw.
  // jaw: how much the face narrows to the chin; lash: +1 adds lashes, -1 leaves them off; brow: weight; lip and rosy: colour on the mouth and cheeks.
  const kind = look.gender === 'm' ? { shoulders: 1.2, size: 1.04, leg: 1.02, arm: 1.07, jaw: .09, lash: -1, brow: 1.3, lip: .3, rosy: .55 }
    : look.gender === 'f' ? { shoulders: .88, size: .97, leg: .86, arm: .9, waist: true, jaw: .18, lash: 1, brow: .85, lip: .62, rosy: 1.2 }
    : { shoulders: 1, size: 1, leg: .92, arm: 1, jaw: .15, lash: 0, brow: 1, lip: .46, rosy: 1 };
  // A girl is drawn longer and finer in both builds: longer legs and arms, a slimmer trunk, a slightly smaller head.
  const frame = look.body === 'idol' ? 'idol' : 'cute';
  const body = look.gender === 'f' ? { ...BODIES[frame], ...SLENDER[frame] } : BODIES[frame];
  const face = FACES[look.face] ?? FACES.round, c = look.palette;
  const rig = buildRig(look.skin, edition.shape(face, kind.jaw), Boolean(body), (shape, skin) => edition.headSculpt(shape, skin, kind.rosy));
  rig.sex = kind;
  rig.eyes = look.eyes ?? 'dot'; rig.eyeColor = look.eyeColor ?? 0x4a3526;
  rig.brows = look.brows ?? 'soft'; rig.browColor = new THREE.Color(look.hairColor).multiplyScalar(.6).getHex();
  for (const sculpt of [rig.upper, rig.lower, ...rig.arms.map(a => a.sculpt), ...rig.legs.map(l => l.sculpt)]) sculpt.finish = 'cloth';
  if (!edition.outfit(rig, look, c)) OUTFITS[look.outfit](rig, c);
  rig.skull.finish = 'hair';
  if (!edition.hair(rig.skull, look)) {
    wearableHair[look.hair](rig.skull, look.hairColor, c.accent, Boolean(look.hat) && !SMALL_HATS.has(look.hat));
    const fit=hatFit(look.hat);
    if(fit) tuckUnderHat(rig.skull,fit);
  }
  rig.skull.finish = 'cloth';
  if (look.hat) ACCESSORIES.hat[look.hat](rig, c, look);
  if (look.glasses) ACCESSORIES.glasses[look.glasses](rig, c, look);
  if (look.bag) ACCESSORIES.bag[look.bag](rig, c, body);
  const express = buildFace(rig, edition);
  const hips = rig.lower.build();
  const chestMesh = rig.upper.build();
  rig.head.add(rig.skull.build()); rig.chest.add(chestMesh); rig.root.add(hips);
  if (look.waist ?? kind.waist) { cinch(chestMesh, .27, 0); cinch(hips, .27, .09); }
  if (kind.shoulders !== 1) {
    const p = chestMesh.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 + (kind.shoulders - 1) * smooth(.95, 1.2, p.getY(i)) * (1 - smooth(1.34, 1.5, p.getY(i)))));
    renormal(chestMesh.geometry); for (const arm of rig.arms) arm.group.position.x *= kind.shoulders;
  }
  for (const limb of [...rig.arms, ...rig.legs]) { limb.mesh = limb.sculpt.build(); limb.group.add(limb.mesh); }
  // A full skirt or robe needs the arms held further out, or the hands sink into it.
  hips.geometry.computeBoundingBox();
  const skirted = smooth(.50, .74, hips.geometry.boundingBox.max.x);
  const drop = body ? body.rise : 0;
  if (body) {
    for (const leg of rig.legs) { const at = body.ankle ?? -.3, thick = kind.leg * (body.limb ?? 1); lengthen(leg.mesh, at, 1 + body.rise / -at); leg.group.position.y += body.rise; leg.group.position.x *= body.limb ?? 1; leg.group.scale.set(thick, 1, thick); }
    for (const arm of rig.arms) lengthen(arm.mesh, -.36, body.arm);
    { const p = hips.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < .34) p.setY(i, .34 - (.34 - y) * (1 + body.rise / .29)); } renormal(hips.geometry); }   // long skirts and robes still reach the ankles
    hips.position.y = body.rise; hips.scale.set(body.limb ? .85 : .94, 1, body.limb ? .85 : .94); rig.waist.position.y += body.rise; rig.waist.scale.set(body.slim, body.torso, body.slim);
    rig.head.position.y = frame === 'cute' ? 2.01 : 1.9; rig.head.scale.set(body.head / body.slim, body.head / body.torso, body.head / body.slim);
  }
  rig.attachOrnament?.(hips);
  // The waistband follows the chest through a bow while the hem stays on the hips.
  const bendWaist=joint(hips,.72,.52,true);
  // knees and elbows, placed where the limb's length puts them
  for (const leg of rig.legs) { const long = body ? body.leg : 1; leg.bend = joint(leg.mesh, -.19 * long, .07 * Math.sqrt(long)); }
  for (const arm of rig.arms) { const long = body ? body.arm : 1; arm.bend = joint(arm.mesh, -.21 * long, .07 * Math.sqrt(long)); arm.poseHand = fitHand(arm, rig.skin, long); arm.group.scale.set(kind.arm, 1, kind.arm); }
  if (body.oval) { rig.head.scale.x *= body.oval[0]; rig.head.scale.y *= body.oval[1]; }
  const stretch = face.head;
  if (stretch) { rig.head.scale.x *= stretch[0]; rig.head.scale.z *= stretch[0]; rig.head.scale.y *= stretch[1]; }
  const { root, waist, head, arms, legs } = rig, offset = Math.random() * 5;
  // joints ease toward their targets, so changing motion never snaps
  const now = { legL: 0, legR: 0, armLx: 0, armRx: 0, armLz: -.3, armRz: .3, waist: 0, y: 0, lean: 0, headX: 0, headY: 0, headZ: 0, squash: 0, legSpread: 0, gx: 0, gy: 0, kneeL: 0, kneeR: 0, elbLx: 0, elbRx: 0, elbLz: 0, elbRz: 0 };
  const holdingBook = look.outfit === 'teacherPracticum';
  const inward = kind.shoulders > 1 ? .88 : .56;
  const bookGrip = { armLx: -.91, armLz: 0, elbLx: -.76, elbLz: inward };
  const bookRightGrip = { armRx: -.91, armRz: 0, elbRx: -.76, elbRz: -inward };
  if (holdingBook) Object.assign(now, bookGrip, bookRightGrip);
  let last = 0, was = null, started = 0, foot = 0, airborne = false, beat = -1, clapped = false, glance = { x: 0, y: 0, until: 0 }, blinkAt = 1 + Math.random() * 3;
  /** Set to { x, y } (-1..1, in the character's own left/up) to make the eyes and head follow something; null lets them wander. */
  root.userData.lookAt = null;
  /** How high the middle of the head is when standing, for aiming a camera at the face. */
  root.userData.head = (rig.waist.position.y + (rig.head.position.y - .72) * (body ? body.torso : 1)) * kind.size;
  const animateEffect = look.effect && look.outfit.startsWith('teacher')
    ? addTeacherEffect(root,look.effect,root.userData.head/kind.size) : undefined;
  /** Moves the character and returns what just happened this frame (step, jump, land, beat, clap, wave, sit, bow, shock) for sounds and effects. */
  root.userData.pose = (motion, time) => {
    const events = [], dt = Math.min(.1, Math.max(0, time - last)) || .016; last = time;
    if (motion !== was) { was = motion; started = time; airborne = false; clapped = false; if (['wave', 'sit', 'bow', 'shock'].includes(motion)) events.push(motion); }
    const local = time - started, p = time * 9.5, breath = Math.sin(time * 2.2);
    const t = { legL: 0, legR: 0, armLx: 0, armRx: 0, armLz: -.3 - breath * .02, armRz: .3 + breath * .02, waist: 0, y: 0, lean: Math.sin(time * .7 + offset) * .012, headX: 0, headY: 0, headZ: Math.sin(time * .9 + offset) * .03, squash: breath * .008, legSpread: body ? .07 : 0, gx: 0, gy: 0 };
    // eyes: follow what they were told to look at, otherwise glance around and come back to the front
    const target = root.userData.lookAt;
    if (target) { t.gx = target.x; t.gy = target.y; }
    else {
      if (time > glance.until || glance.until - time > 6) glance = { ...(Math.random() < .4 ? { x: 0, y: 0 } : { x: Math.random() * 2 - 1, y: Math.random() * .9 - .3 }), until: time + .7 + Math.random() * 2.2 };
      t.gx = glance.x; t.gy = glance.y;
    }
    t.headY = t.gx * .24; t.headX = -t.gy * .09;
    let face = 'smile';
    const stride = (phase, swing) => { const s = Math.sin(phase), side = s >= 0 ? 1 : -1; if (side !== foot) { foot = side; events.push('step'); } return [s, Math.abs(Math.cos(phase)), swing]; };
    if (motion === 'walk') { const [s, bounce] = stride(p); Object.assign(t, { legL: s * .7, legR: -s * .7, armLx: -s * .7, armRx: s * .7, armLz: -.38, armRz: .38, y: bounce * .07, lean: s * .045, headZ: -s * .05, squash: -(1 - bounce) * .04 }); }
    if (motion === 'run') { const [s, bounce] = stride(time * 14); Object.assign(t, { legL: s * 1.05, legR: -s * 1.05, armLx: -s * 1.1, armRx: s * 1.1, armLz: -.55, armRz: .55, y: bounce * .14, waist: .08, headX: t.headX - .05, lean: s * .05, squash: -(1 - bounce) * .06 }); face = 'happy'; }
    if (motion === 'wave') { Object.assign(t, { armRz: 2.5 + Math.sin(time * 12) * .32, armRx: -.1, headZ: .1, lean: -.04, y: Math.abs(Math.sin(time * 6)) * .03 }); face = 'happy'; }
    if (motion === 'sit') Object.assign(t, { legL: -1.5, legR: -1.5, legSpread: .22, y: -.36 - drop * (body?.limb ? .86 : 1), armLz: -.5, armRz: .5, armLx: -.5, armRx: -.5, squash: local < .25 ? -.08 * Math.sin(local / .25 * Math.PI) : breath * .008 });
    if (motion === 'bow') { Object.assign(t, { waist: .78, headX: .25, headY: 0, armLz: -.12, armRz: .12, armLx: -.25, armRx: -.25, gx: 0, gy: -.6 }); face = 'closed'; }
    if (motion === 'dance') {
      const s = Math.sin(time * 7), hop = Math.abs(s), index = Math.floor(time * 7 / Math.PI); if (index !== beat) { beat = index; events.push('beat'); }
      Object.assign(t, { lean: s * .13, y: hop * .1, armLz: -1.3 - s * 1.0, armRz: 1.3 - s * 1.0, legL: Math.max(0, s) * .35, legR: Math.max(0, -s) * .35, headZ: -s * .12, headY: s * .2, squash: -(1 - hop) * .03 }); face = 'happy';
    }
    if (motion === 'jump') {
      const phase = (time * 1.5) % 1, up = phase < .62, air = Math.sin(Math.min(1, phase / .62) * Math.PI), crouch = up ? 0 : Math.sin((phase - .62) / .38 * Math.PI);
      if (up !== airborne) { airborne = up; events.push(up ? 'jump' : 'land'); }
      Object.assign(t, { y: air * .85, armLz: -.3 - air * 2.1, armRz: .3 + air * 2.1, legL: air * .5, legR: -air * .25, squash: -crouch * .1 + air * .04, gy: air * .6 }); face = air > .25 ? 'surprised' : 'smile';
    }
    if (motion === 'clap') {
      const open = Math.abs(Math.sin(time * 9)), hit = open < .3; if (hit && !clapped) events.push('clap'); clapped = hit;
      Object.assign(t, { armLx: -1.15, armRx: -1.15, armLz: .44 - open * .42, armRz: -.44 + open * .42, y: (1 - open) * .03, headZ: Math.sin(time * 4.5) * .06 }); face = 'happy';
    }
    if (motion === 'groove') {                                            // hip-hop bounce: knees dip on the beat, arms pump in turn
      const s = Math.sin(time * 6.5), dip = Math.abs(s), index = Math.floor(time * 6.5 / Math.PI); if (index !== beat) { beat = index; events.push('beat'); }
      Object.assign(t, { y: -dip * .1, waist: .12 + dip * .07, lean: s * .07, armLx: -.5 - Math.max(0, s) * 1.0, armRx: -.5 - Math.max(0, -s) * 1.0, armLz: -.55, armRz: .55, headX: t.headX + dip * .12, headZ: s * .09, legSpread: .13, squash: -dip * .03 });
    }
    if (motion === 'pose') {                                              // one arm high, weight on one leg
      Object.assign(t, { armRz: 2.75, armRx: -.1, armLz: -.8, armLx: .15, lean: -.09, headZ: .14, legSpread: .15, legL: .12, y: Math.abs(Math.sin(time * 3)) * .02 }); face = 'happy';
      if (local < .05 && !clapped) { clapped = true; events.push('wave'); }
    }
    if (motion === 'shock') {
      const hop = local < .36 ? Math.sin(local / .36 * Math.PI) : 0, shake = local < .7 ? Math.sin(local * 60) * .02 * (1 - local / .7) : 0;
      Object.assign(t, { y: hop * .32, armLz: -1.35, armRz: 1.35, waist: -.14, legSpread: .12, squash: hop * .07, lean: shake, gx: 0, gy: .2, headY: 0 }); face = 'surprised';
    }
    // knees and elbows: a knee folds the shin back, an elbow folds the forearm forward (x) or across the body (z)
    const j = { kneeL: 0, kneeR: 0, elbLx: -.14, elbRx: -.14, elbLz: 0, elbRz: 0 };
    if (motion === 'walk') { const s = Math.sin(p), c = Math.cos(p); Object.assign(j, { kneeL: Math.max(0, -c) * .95 + .06, kneeR: Math.max(0, c) * .95 + .06, elbLx: -.3 - Math.max(0, s) * .5, elbRx: -.3 - Math.max(0, -s) * .5 }); }
    if (motion === 'run') { const s = Math.sin(time * 14), c = Math.cos(time * 14); Object.assign(j, { kneeL: Math.max(0, -c) * 1.6 + .15, kneeR: Math.max(0, c) * 1.6 + .15, elbLx: -1.25 - Math.max(0, s) * .25, elbRx: -1.25 - Math.max(0, -s) * .25 }); }
    if (motion === 'wave') { t.armRz = 1.7; Object.assign(j, { elbRz: .7 + Math.sin(time * 12) * .42 }); }
    if (motion === 'sit') { t.legL = t.legR = body ? -2.15 : -1.9; t.armLx = t.armRx = -.8; Object.assign(j, { kneeL: 1.55, kneeR: 1.55, elbLx: -.4, elbRx: -.4 }); }
    if (motion === 'bow') Object.assign(j, { elbLx: -.75, elbRx: -.75, elbLz: .45, elbRz: -.45 });
    if (motion === 'dance') { const s = Math.sin(time * 7); Object.assign(j, { kneeL: Math.max(0, s) * .8, kneeR: Math.max(0, -s) * .8, elbLz: -.55 + s * .25, elbRz: .55 + s * .25 }); }
    if (motion === 'jump') { const phase = (time * 1.5) % 1, air = phase < .62 ? Math.sin(Math.min(1, phase / .62) * Math.PI) : 0, crouch = phase < .62 ? 0 : Math.sin((phase - .62) / .38 * Math.PI); t.legL -= crouch * .5; t.legR -= crouch * .5; Object.assign(j, { kneeL: air * .9 + crouch, kneeR: air * 1.25 + crouch, elbLz: -air * .3, elbRz: air * .3 }); }
    if (motion === 'clap') Object.assign(j, { elbLx: -.7, elbRx: -.7 });
    if (motion === 'groove') { const s = Math.sin(time * 6.5), dip = Math.abs(s); t.legL = t.legR = -dip * .42; Object.assign(j, { kneeL: dip * .84, kneeR: dip * .84, elbLx: -1.0 - Math.max(0, s) * .5, elbRx: -1.0 - Math.max(0, -s) * .5 }); }
    if (motion === 'pose') { t.armRz = 2.2; t.armLz = -.75; Object.assign(j, { elbRz: .7, elbLz: 1.5, elbLx: -.2, kneeL: .25 }); }
    if (motion === 'shock') Object.assign(j, { elbLz: -.7, elbRz: .7, kneeL: .2, kneeR: .2 });
    Object.assign(t, j);
    edition.pose(motion, time, t, frame === 'idol', skirted);
    if (holdingBook) {
      Object.assign(t, bookGrip);
      if (motion !== 'wave') Object.assign(t, bookRightGrip);
    }
    // Sitting down is slow and soft: the body lowers over about half a second instead of dropping.
    const settling = motion === 'sit' && local < 1;
    const k = 1 - Math.exp(-dt * (settling ? 6 : 18)), quick = 1 - Math.exp(-dt * 34), slow = 1 - Math.exp(-dt * 7);
    for (const key of Object.keys(now)) now[key] += (t[key] - now[key]) * (key === 'y' || key === 'squash' ? (settling ? k : Math.max(k, .6)) : key === 'gx' || key === 'gy' ? quick : key === 'headY' ? slow : k);
    legs[0].group.rotation.set(now.legL, 0, -now.legSpread); legs[1].group.rotation.set(now.legR, 0, now.legSpread);
    arms[0].group.rotation.set(now.armLx, 0, now.armLz); arms[1].group.rotation.set(now.armRx, 0, now.armRz);
    legs[0].bend(now.kneeL); legs[1].bend(now.kneeR); arms[0].bend(now.elbLx, now.elbLz); arms[1].bend(now.elbRx, now.elbRz);
    arms[0].poseHand(now.elbLx, now.elbLz, 0, time);
    arms[1].poseHand(now.elbRx, now.elbRz, smooth(.45, 1.6, now.armRz), time);
    waist.rotation.x = now.waist; bendWaist(now.waist); root.position.y = now.y; root.rotation.z = now.lean;
    root.scale.set((1 - now.squash * .7) * kind.size, (1 + now.squash) * kind.size, (1 - now.squash * .7) * kind.size);
    head.rotation.set(now.headX, now.headY, now.headZ);
    // blinks come at uneven intervals, sometimes twice in a row
    if (blinkAt - time > 8) blinkAt = time + 1;
    const blinkPhase = (time - blinkAt) / .18;
    const blink = blinkPhase >= 0 && blinkPhase <= 1 ? Math.sin(Math.PI * blinkPhase) ** 2 : 0;
    if (time >= blinkAt + .18) blinkAt = time + (Math.random() < .2 ? .16 : 1.6 + Math.random() * 3.6);
    express(face, blink, now.gx, now.gy);
    rig.poseOrnament?.(motion, time);
    animateEffect?.(time);
    if(rig.streamer) rig.streamer.rotation.y = motion==='dance' || motion==='groove' ? time*6 : .28*Math.sin(time*2);
    return events;
  };
  root.userData.triangles = () => { let n = 0; root.traverse(o => { if (o.isMesh) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; }); return Math.round(n); };
  return root;
}
export { THREE };
export { atmosphere } from './illustration.js';
