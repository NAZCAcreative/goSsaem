// Prototype: an original toy-like student built entirely from code.
// Design rules: a big round head, eyes set low and wide, a tiny smile, round cheeks, a bean body and one bold
// hair silhouette per style. Every part is separate, so skin, hair, clothes and accessories change freely.
// Each body segment is merged into one mesh with vertex colours and all characters share one material.
import * as THREE from 'three';
import { mergeGeometries } from './BufferGeometryUtils.js';

const HEAD = { y: 1.9, rx: 0.84, ry: 0.74, rz: 0.78 };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const noise3 = (x, y, z) => (Math.sin(x * 3.1 + y * 1.7) + Math.sin(y * 4.3 + z * 2.9) + Math.sin(z * 3.7 + x * 2.3)) / 3;

// ---- shared material: soft matte toy with a gentle edge glow ----
let shared, glossy;
function material() {
  if (shared) return shared;
  const size = 256, canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d'), image = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) { const v = 118 + Math.random() * 16 + noise3((i % size) / 14, Math.floor(i / size) / 14, 2) * 12; image.data.set([v, v, v, 255], i * 4); }
  ctx.putImageData(image, 0, 0);
  const grain = new THREE.CanvasTexture(canvas); grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.repeat.set(3, 3);
  shared = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .82, metalness: 0, bumpMap: grain, bumpScale: .7, sheen: .28, sheenRoughness: .6, sheenColor: new THREE.Color(0xfff1e2), side: THREE.DoubleSide });
  return shared;
}
const ink = () => (glossy ??= new THREE.MeshStandardMaterial({ color: 0x2c211f, roughness: .2 }));

// ---- geometry helpers (cached, low-poly where it does not show) ----
const cache = new Map();
const memo = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
const ball = (w = 14, h = 10) => memo('ball' + w + '/' + h, () => new THREE.SphereGeometry(1, w, h));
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
  geometry.computeVertexNormals();
  return geometry;
}
function pleated(profile, pleats, depth) {
  const g = lathe(profile, pleats * 4), p = g.attributes.position, top = profile[profile.length - 1][1], bottom = profile[0][1];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), fall = (top - p.getY(i)) / (top - bottom), k = 1 + Math.sin(Math.atan2(z, x) * pleats) * depth * fall;
    p.setX(i, x * k); p.setZ(i, z * k);
  }
  g.computeVertexNormals();
  return g;
}
/** Collects coloured pieces and bakes them into one mesh. */
class Sculpt {
  constructor() { this.parts = []; }
  add(geometry, color, position = [0, 0, 0], scale = [1, 1, 1], rotation = [0, 0, 0]) {
    const g = geometry.clone();
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...position), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)), new THREE.Vector3(...scale)));
    const c = new THREE.Color(color), count = g.attributes.position.count, colors = new Float32Array(count * 3);
    const shade = g.attributes.shade;                                 // optional light/dark per vertex: ridges catch light, grooves sink
    for (let i = 0; i < count; i++) {
      const s = shade ? shade.getX(i) : 0, lift = s > 0 ? s * .45 : 0, k = 1 + Math.min(0, s);
      colors.set([c.r * k + (1 - c.r) * lift, c.g * k + (1 - c.g) * lift, c.b * k + (1 - c.b) * lift], i * 3);
    }
    if (shade) g.deleteAttribute('shade');
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.parts.push(g);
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
    if (!this.parts.length) return null;
    const merged = mergeGeometries(this.parts.map(g => g.index ? g.toNonIndexed() : g));
    for (const g of this.parts) g.dispose();
    const m = new THREE.Mesh(merged, material()); m.castShadow = true; m.receiveShadow = true;
    return m;
  }
}
/** A point on the head, from a compass angle (0 = front, + = the character's left) and a height from -1 to 1. */
function onHead(angle, height, out = 1) {
  const k = Math.sqrt(Math.max(0, 1 - height * height));
  return [Math.sin(angle) * HEAD.rx * k * out, height * HEAD.ry * out, Math.cos(angle) * HEAD.rz * k * out];
}

// ---- rig: hips and legs below, a waist joint, then chest, arms and head ----
function buildRig(skin) {
  const root = new THREE.Group(), waist = new THREE.Group(), chest = new THREE.Group(), head = new THREE.Group();
  waist.position.y = .72; chest.position.y = -.72; head.position.y = HEAD.y; root.add(waist); waist.add(chest); chest.add(head);
  const rig = { root, waist, chest, head, skin, lower: new Sculpt(), upper: new Sculpt(), skull: new Sculpt(), arms: [], legs: [] };
  const skull = new THREE.SphereGeometry(1, 32, 22), p = skull.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < 0) { p.setX(i, p.getX(i) * (1 + .09 * Math.sin(-y * Math.PI))); p.setZ(i, p.getZ(i) * (1 + .03 * Math.sin(-y * Math.PI))); } }
  skull.computeVertexNormals();
  rig.skull.add(skull, skin, [0, 0, 0], [HEAD.rx, HEAD.ry, HEAD.rz]);
  for (const s of [-1, 1]) rig.skull.add(ball(), skin, [s * HEAD.rx * .99, -.16, -.04], [.075, .15, .12]);
  rig.upper.add(lathe([[.46, .7], [.47, .82], [.42, 1.08], [.33, 1.26], [.2, 1.36], [0, 1.38]]), skin);
  rig.lower.add(lathe([[0, .4], [.3, .42], [.44, .58], [.47, .76]]), skin);
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(s * .38, 1.2, 0); chest.add(arm);
    rig.arms.push({ group: arm, side: s, sculpt: new Sculpt().add(capsule(.13, .28), skin, [0, -.2, 0]).add(ball(), skin, [0, -.46, .01], [.15, .15, .15]) });
    const leg = new THREE.Group(); leg.position.set(s * .2, .5, 0); root.add(leg);
    rig.legs.push({ group: leg, side: s, sculpt: new Sculpt().add(capsule(.16, .2), skin, [0, -.2, 0]).add(ball(), skin, [0, -.42, .08], [.18, .11, .26]) });
  }
  return rig;
}

// ---- face: separate small meshes so expressions can change ----
/** Eyes with whites. w, h: size of the white; iris and pupil as a share of it; lid: how much an eyelid covers; tilt: outer corner up (+) or down (-). */
const EYES = {
  round: { w: .125, h: .15, iris: .67, pupil: .36, line: true },
  big: { w: .15, h: .185, iris: .74, pupil: .4, sparkle: true },
  sleepy: { w: .135, h: .145, iris: .7, pupil: .38, lid: .4 },
  lash: { w: .12, h: .15, iris: .7, pupil: .38, line: true, lashes: 3 },
  cat: { w: .145, h: .115, iris: .62, pupil: .3, tilt: .3, line: true, lashes: 1 },
  droopy: { w: .13, h: .135, iris: .7, pupil: .38, tilt: -.26, lid: .24 },
  tiny: { w: .115, h: .14, pupil: .4 },
};
function buildFace(rig) {
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff }), lip = new THREE.MeshStandardMaterial({ color: 0xa3463d, roughness: .5 });
  const part = (geometry, mat, position, scale, rotation) => { const m = new THREE.Mesh(geometry, mat); if (position) m.position.set(...position); if (scale) m.scale.set(...scale); if (rotation) m.rotation.set(...rotation); return m; };
  const eyes = [];
  for (const s of [-1, 1]) {
    const eye = new THREE.Group(); eye.position.set(...onHead(s * .4, -.2, 1.0)); eye.rotation.y = s * .36;
    const open = new THREE.Group();
    open.add(part(ball(20, 14), ink(), null, [.105, .135, .04]), part(ball(10, 8), white, [-.03, .05, .04], [.036, .036, .036]), part(ball(8, 6), white, [.035, -.045, .04], [.017, .017, .017]));
    const happy = part(ring(.085, .022, Math.PI), ink(), [0, -.03, .02]);                        // ^ ^
    const closed = part(ring(.085, .02, Math.PI), ink(), [0, .03, .02], null, [0, 0, Math.PI]);  // lowered lids
    const wide = new THREE.Group();
    wide.add(part(ball(20, 14), ink(), null, [.12, .13, .04]), part(ball(10, 8), white, [-.03, .045, .04], [.045, .045, .045]));
    let look = open;                                                     // the part that moves when the eyes look around
    const kind = EYES[rig.eyes];
    if (rig.eyes === 'bean') {                                           // tall glossy bean with a big lower shine
      open.clear(); open.add(part(ball(20, 14), ink(), null, [.085, .155, .04]), part(ball(10, 8), white, [-.02, .075, .04], [.03, .034, .012]), part(ball(10, 8), white, [.015, -.06, .04], [.04, .05, .012]));
    } else if (kind) {
      const { w, h } = kind, sclera = memo('sclera', () => new THREE.MeshBasicMaterial({ color: 0xfffdf8 })), iris = memo('iris' + rig.eyeColor, () => new THREE.MeshStandardMaterial({ color: rig.eyeColor, roughness: .3 }));
      open.clear(); wide.clear(); look = new THREE.Group();
      if (kind.iris) look.add(part(ball(16, 12), iris, [0, 0, .026], [w * kind.iris, h * kind.iris, .02]));
      look.add(part(ball(12, 10), ink(), [0, 0, .04], [w * kind.pupil, h * kind.pupil, .012]), part(ball(10, 8), white, [-w * .24, h * .27, .05], [w * .21, w * .21, .012]));
      if (kind.sparkle) look.add(part(ball(8, 6), white, [w * .24, -h * .26, .05], [w * .12, w * .12, .01]));
      open.add(part(ball(20, 14), sclera, null, [w, h, .035]), look);
      wide.add(part(ball(20, 14), sclera, null, [w * 1.12, h * 1.1, .035]), part(ball(12, 10), ink(), [0, 0, .03], [w * .4, h * .4, .02]));
      const brow = () => part(ring(1, .16, Math.PI), ink(), [0, h * .23, .03], [w, h * .88, .22]);
      if (kind.line) { open.add(brow()); wide.add(brow()); }
      if (kind.lid) {                                                      // an eyelid in the skin colour, with a dark edge
        const y = 1 - 2 * kind.lid, skin = memo('lid' + rig.skin, () => new THREE.MeshStandardMaterial({ color: rig.skin, roughness: .85 }));
        open.add(part(memo('lidcap' + kind.lid, () => new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.acos(y))), skin, [0, 0, .004], [w * 1.08, h * 1.08, .075]), part(ball(10, 6), ink(), [0, h * y, .066], [w * Math.sqrt(1 - y * y) * 1.1, .015, .014]));
      }
      for (let i = 0; i < (kind.lashes ?? 0); i++) open.add(part(ball(8, 6), ink(), [s * w * (.78 + i * .13), h * (.66 - i * .3), .02], [.04, .012, .01], [0, 0, s * (.95 - i * .4)]));
      open.rotation.z = wide.rotation.z = s * (kind.tilt ?? 0);
    }
    eye.add(open, happy, closed, wide); rig.head.add(eye); eyes.push({ eye, open, happy, closed, wide, look });
    rig.head.add(part(new THREE.CircleGeometry(.13, 20), new THREE.MeshBasicMaterial({ color: 0xff8d85, transparent: true, opacity: .42, depthWrite: false }), onHead(s * .68, -.4, 1.012), [1, .72, 1], [.2, s * .68, 0]));
  }
  const at = onHead(0, -.42, 1.004);
  const mouths = {
    smile: part(ring(.075, .017, Math.PI * .9), lip, at, null, [.3, 0, Math.PI * 1.05]),
    open: part(memo('halfball', () => new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)), lip, [at[0], at[1] + .03, at[2] - .01], [.11, .11, .03]),
    o: part(ball(12, 10), lip, [at[0], at[1] - .01, at[2]], [.05, .06, .03]),
  };
  rig.head.add(...Object.values(mouths));
  return (name, blink, gx = 0, gy = 0) => {
    const look = name === 'happy' ? ['happy', 'open'] : name === 'surprised' ? ['wide', 'o'] : name === 'closed' ? ['closed', 'smile'] : [blink ? 'closed' : 'open', 'smile'];
    for (const e of eyes) { e.eye.visible = !rig.eyesHidden; e.look.position.set(gx * .038, gy * .03, 0); for (const key of ['open', 'happy', 'closed', 'wide']) e[key].visible = key === look[0]; }
    for (const key of Object.keys(mouths)) mouths[key].visible = key === look[1];
  };
}

// ---- hair ----
/**
 * One sculpted shell: grooves follow the flow of the hair, the hairline curves across the forehead and the
 * face stays open. `drop` is how far the hair falls below the middle of the head; with `hang` it leaves the
 * head and falls freely, flaring or curling at the tips.
 */
function hairShell(o) {
  const U = 52, V = 34, open = o.open ?? 1.18, positions = [], uvs = [], hidden = [], shade = [], index = [], grooves = o.grooves ?? 14, depth = o.depth ?? .022;
  for (let iv = 0; iv <= V; iv++) for (let iu = 0; iu <= U; iu++) {
    const v = iv / V, a = (iu / U * 2 - 1) * Math.PI;              // a = 0 is the front, the seam is at the back
    const w = grooves ? Math.sin(a * grooves + v * (o.twist ?? 0) + Math.sin(v * 7) * (o.wobble ?? .25)) : 0;
    let y, h;
    if (v <= .5) { const theta = v / .5 * Math.PI / 2; y = Math.cos(theta); h = Math.sin(theta); }
    else {
      const t = (v - .5) / .5; y = -t * o.drop - (o.hang ? smooth(.72, 1, t) * w * .03 : 0);
      h = o.hang ? 1 + (o.flare ?? 0) * Math.sin(t * Math.PI / 2) + (o.wave ?? 0) * Math.sin(t * 9 + a * 3) * t - (o.curl ?? 0) * smooth(.62, 1, t) + (o.layers && t < .97 ? .05 * ((t * o.layers) % 1) : 0) : Math.sqrt(Math.max(0, 1 - y * y));
    }
    const fade = smooth(.06, .3, v);
    let r = 1.075 + w * depth * fade;
    const x0 = Math.sin(a) * h, z0 = Math.cos(a) * h;
    if (o.part !== undefined) { const px = x0 - o.part; r -= .04 * Math.exp(-px * px / .0025) * smooth(-.15, .25, z0) * smooth(.25, .7, y); }
    const brow = o.brow - (o.arch ?? .12) * (a / open) ** 2 + (o.tilt ?? 0) * a;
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
    shade.push(w * .09 * fade + .15 * Math.exp(-(((v - .27) / .07) ** 2)) * (.65 + .35 * w) - Math.max(0, v - .5) * .16);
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
const HAIR = {
  bob(s, c, accent, hat) { const o = { brow: .3, arch: .05, drop: .9, hang: true, flare: .08, curl: .2, grooves: 7, depth: .02 }; s.add(hairShell(o), c); if (!hat) ahoge(s, c); },
  wave(s, c) { const o = { brow: .44, arch: .1, tilt: .24, drop: 1.3, hang: true, flare: .16, wave: .06, curl: .1, grooves: 6, depth: .03, twist: 3, layers: 2 }; s.add(hairShell(o), c); },
  long(s, c) { const o = { brow: .62, arch: .46, drop: 2.05, hang: true, flare: .04, curl: .12, grooves: 8, depth: .02, part: 0 }; s.add(hairShell(o), c); },
  bowl(s, c) { s.add(hairShell({ brow: .3, arch: -.02, drop: .34, grooves: 10, depth: .012, open: 1.3 }), c); },
  short(s, c, accent, hat) {
    s.add(hairShell({ brow: .5, arch: .16, tilt: -.16, drop: .36, grooves: 8, depth: .024, twist: 4 }), c);
    sideLocks(s, c, -.2, [.1, .2, .13]);
    if (!hat) s.add(cone(), c, [.1, HEAD.ry + .12, -.08], [.12, .34, .12], [0, 0, -.5]).add(cone(), c, [-.06, HEAD.ry + .1, -.12], [.09, .26, .09], [.1, 0, .35]);
  },
  curls(s, c, accent, hat) {
    s.add(hairShell({ brow: .58, arch: .2, drop: .38, grooves: 0, depth: 0 }), c);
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
    s.add(hairShell({ brow: .34, arch: .1, drop: .36, grooves: 7, depth: .018 }), c); sideLocks(s, c);
    for (const k of [-1, 1]) {
      s.lock(c, [k * (HEAD.rx + .3), .14, -.1], [.33, .36, .33]).lock(c, [k * (HEAD.rx + .42), -.18, -.12], [.25, .3, .25]).lock(c, [k * (HEAD.rx + .44), -.46, -.12], [.14, .2, .14]);
      tie(s, accent, [k * (HEAD.rx + .06), .16, -.08], [0, Math.PI / 2, 0]);
    }
  },
  bun(s, c, accent, hat) {
    s.add(hairShell({ brow: .62, arch: .2, drop: .36, grooves: 9, depth: .02, twist: 5 }), c); sideLocks(s, c, -.34, [.07, .26, .1]);
    if (hat) { s.lock(c, [0, -.2, -HEAD.rz - .16], [.3, .28, .26]); tie(s, accent, [0, -.14, -HEAD.rz - .02], [.2, 0, 0], .16); return; }   // a low bun under a hat
    s.lock(c, [0, HEAD.ry + .26, -.12], [.36, .32, .36]).add(ring(.26, .05, Math.PI * 1.6), c, [0, HEAD.ry + .3, -.12], [1, 1, 1], [Math.PI / 2, 0, .6]);
    tie(s, accent, [0, HEAD.ry + .06, -.1], [Math.PI / 2, 0, 0], .2);
  },
  ponytail(s, c, accent, hat) {
    s.add(hairShell({ brow: .42, arch: .1, tilt: -.2, drop: .36, grooves: 7, depth: .02, twist: -3 }), c); sideLocks(s, c); if (!hat) ahoge(s, c);
    tie(s, accent, [0, .3, -HEAD.rz - .02], [.5, 0, 0]);
    s.lock(c, [0, .12, -HEAD.rz - .22], [.26, .34, .26]).lock(c, [0, -.3, -HEAD.rz - .3], [.22, .34, .22]).lock(c, [0, -.66, -HEAD.rz - .26], [.15, .22, .15]);
  },
  twinBuns(s, c, accent, hat) {
    s.add(hairShell({ brow: .4, arch: .04, drop: .36, grooves: 7, depth: .018 }), c); sideLocks(s, c, -.3, [.09, .26, .12]);
    for (const k of [-1, 1]) {
      const at = hat ? [k * (HEAD.rx + .08), -.12, -.22] : [k * .5, HEAD.ry + .12, -.06];
      s.lock(c, at, [.27, .26, .27], [0, 0, k * -.4]).add(ring(.2, .04, Math.PI * 1.5), c, [at[0], at[1] + .03, at[2]], [1, 1, 1], [Math.PI / 2, 0, k]);
      if (!hat) tie(s, accent, [k * .4, HEAD.ry - .04, -.05], [Math.PI / 2, k * .5, 0], .15);
    }
  },
  sidePart(s, c) {
    s.add(hairShell({ brow: .52, arch: .08, tilt: .3, drop: .4, grooves: 8, depth: .024, twist: 6, part: .34 }), c);
    sideLocks(s, c, -.2, [.09, .2, .12]);
  },
  spiky(s, c, accent, hat) {
    s.add(hairShell({ brow: .56, arch: .2, drop: .36, grooves: 7, depth: .03, twist: 2 }), c); sideLocks(s, c, -.2, [.09, .18, .12]);
    if (hat) return;
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2 + .3, out = i % 3 === 0 ? .2 : .5, h = .34 + (i % 2) * .12;
      s.add(cone(), c, [Math.sin(a) * out * HEAD.rx, HEAD.ry + .14 - out * .2, Math.cos(a) * out * HEAD.rz - .05], [.15, h, .15], [Math.cos(a) * out * 1.3, 0, -Math.sin(a) * out * 1.3]);
    }
  },
  braids(s, c, accent) {
    s.add(hairShell({ brow: .6, arch: .44, drop: .36, grooves: 7, depth: .018, part: 0 }), c);
    for (const k of [-1, 1]) {
      for (let i = 0; i < 6; i++) s.lock(c, [k * (HEAD.rx * .92 + (i % 2 ? .05 : -.03)), -.34 - i * .2, .1 - i * .01], [.15 - i * .008, .14, .15 - i * .008]);
      tie(s, accent, [k * HEAD.rx * .93, -1.5, .06], [Math.PI / 2, 0, 0], .08); s.lock(c, [k * HEAD.rx * .93, -1.64, .06], [.09, .12, .09]);
    }
  },
};

// ---- clothes ----
const SOCK = 0xf7f1e6, bar = () => memo('stripe', () => new THREE.CylinderGeometry(1, 1, 1, 8));
function shoes(rig, c) { for (const leg of rig.legs) leg.sculpt.add(ball(18, 12), c.shoes, [0, -.4, .09], [.225, .15, .32]).add(ball(14, 8), c.sole, [0, -.475, .09], [.23, .045, .325]); }
function socks(rig, color = SOCK, height = .16) { for (const leg of rig.legs) leg.sculpt.add(memo('sock', () => new THREE.CylinderGeometry(1, .97, 1, 16)), color, [0, -.36 + height / 2, 0], [.18, height, .18]); }
function sleeves(rig, color, cuff, length = .3, radius = .175) {
  for (const arm of rig.arms) {
    arm.sculpt.add(capsule(radius, length), color, [0, -.04 - length / 2, 0]);
    if (cuff !== undefined) arm.sculpt.add(ring(.155, .042), cuff, [0, -.13 - length, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
  }
}
const torso = (rig, color, hem = .74, girth = 1) => rig.upper.add(lathe([[.5 * girth, hem], [.53 * girth, hem + .06], [.51 * girth, .98], [.44 * girth, 1.18], [.31, 1.33], [.2, 1.39], [0, 1.4]]), color);
function trousers(rig, color, length = .3) {
  rig.lower.add(lathe([[0, .38], [.34, .4], [.49, .52], [.5, .76]]), color);
  for (const leg of rig.legs) leg.sculpt.add(capsule(.2, length), color, [0, -.02 - length / 2, 0]);
}
function jeogori(rig, c) {
  torso(rig, c.top, .78, 1.06);
  rig.upper.add(tube([[-.24, 1.38, .1], [-.2, 1.3, .3], [-.02, 1.14, .47], [.14, .98, .52]], .052), c.trim).add(tube([[.24, 1.38, .1], [.2, 1.3, .3], [.08, 1.2, .43]], .052, 10), c.trim);
  const knot = [.1, 1.02, .56];
  rig.upper.add(ball(12, 9), c.accent, knot, [.065, .065, .065]);
  for (const s of [-1, 1]) rig.upper.add(ball(12, 9), c.accent, [knot[0] + s * .12, knot[1] + .015, knot[2] - .02], [.115, .065, .04], [0, 0, s * .3]);
  rig.upper.add(tube([knot, [.06, .86, .6], [.04, .72, .6]], .038, 8), c.accent).add(tube([knot, [.17, .88, .59], [.2, .78, .59]], .038, 8), c.accent);
  sleeves(rig, c.top, c.trim);
}
const OUTFITS = {
  hanbokSkirt(rig, c) { rig.lower.add(pleated([[.82, .34], [.78, .42], [.62, .68], [.5, .86], [.47, .9]], 12, .05), c.bottom); jeogori(rig, c); socks(rig); shoes(rig, c); },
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
function frames(rig, color, lens) {
  [-1, 1].map(s => { const at = onHead(s * .4, -.2, 1.0); return { at: [at[0], at[1], at[2] + .075], turn: s * .36, side: s }; }).forEach(lens);
  rig.skull.add(tube([[-.14, -.13, HEAD.rz + .04], [0, -.1, HEAD.rz + .07], [.14, -.13, HEAD.rz + .04]], .02, 6), color);
  for (const s of [-1, 1]) rig.skull.add(tube([[s * .5, -.13, HEAD.rz * .86], [s * HEAD.rx * 1.0, -.1, .3], [s * HEAD.rx * 1.04, -.12, -.06]], .018, 8), color);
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
const ACCESSORIES = {
  hat: {
    beret(rig, c) { rig.skull.lump(c.accent, [.1, HEAD.ry + .1, -.02], [.66, .2, .64], [0, 0, -.2]).add(ring(.5, .05), c.accent, [.03, HEAD.ry - .02, -.02], [1.1, 1.1, 1], [Math.PI / 2 - .05, .2, 0]).add(ball(8, 6), c.accent, [.16, HEAD.ry + .3, -.02], [.04, .08, .04]); },
    cap(rig, c) {
      const y = .3, rx = HEAD.rx * 1.13, rz = HEAD.rz * 1.14;
      rig.skull.add(memo('dome', () => new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2)), c.top, [0, y, -.03], [rx, .6, rz])
        .add(ball(18, 10), c.trim, [0, y + .03, HEAD.rz + .26], [.5, .045, .38], [.14, 0, 0])
        .add(ball(8, 6), c.trim, [0, y + .6, -.03], [.07, .04, .07]).add(ring(1, .03), c.trim, [0, y + .01, -.03], [rx, rz, 1], [Math.PI / 2, 0, 0]);
      for (const k of [-1, 1]) rig.skull.add(tube([[k * .03, y + .58, -.03], [k * rx * .55, y + .5, rz * .5], [k * rx * .72, y + .06, rz * .7]], .014, 8), c.trim);   // panel seams
    },
  },
  glasses: {
    round(rig) { frames(rig, 0x3a2a24, lens => rig.skull.add(ring(.15, .022), 0x3a2a24, lens.at, [1, 1, 1], [0, lens.turn, 0])); },
    sunglasses(rig) { shades(rig, 0x15171f, 0x15171f, [.21, .16], [1.2, .92]); },
    aviator(rig) {
      shades(rig, 0xd9a93a, 0x6a4420, [.19, .185], [1.12, 1.06]);
      rig.skull.add(tube([[-.32, -.05, HEAD.rz + .07], [0, -.03, HEAD.rz + .1], [.32, -.05, HEAD.rz + .07]], .016, 8), 0xd9a93a);
    },
  },
  bag: {
    backpack(rig, c) {
      rig.upper.lump(c.accent, [0, 1.0, -.5], [.4, .42, .22]).lump(c.trim, [0, .88, -.7], [.26, .18, .08]);
      for (const s of [-1, 1]) rig.upper.add(tube([[s * .26, 1.34, -.3], [s * .34, 1.3, .12], [s * .36, 1.02, .34], [s * .34, .82, .1], [s * .3, .8, -.34]], .04, 14), c.trim);
    },
    crossbag(rig, c) {
      rig.upper.add(tube([[-.3, 1.34, -.2], [-.24, 1.32, .26], [.1, 1.02, .5], [.44, .78, .3], [.42, .8, -.3], [0, 1.1, -.5], [-.3, 1.34, -.2]], .035, 28), c.trim);
      rig.lower.lump(c.accent, [.52, .68, .16], [.2, .19, .12]).add(ball(8, 6), c.trim, [.6, .7, .26], [.03, .03, .03]);
    },
  },
};

export const CHOICES = {
  skin: [0xfad3b0, 0xeab584, 0xc48a5e, 0x8f5a3c],
  hair: Object.keys(HAIR),
  eyes: ['dot', 'bean', ...Object.keys(EYES)], eyeColor: [0x4a3526, 0x2f2a2a, 0x3d6b8c, 0x4f7a4a, 0x8a5a2b],
  hairColor: [0x5a3a2c, 0x2a2529, 0xe6b45a, 0xb95a3c, 0xef9fb0, 0x8e93cf, 0x6fb7a4, 0xd9d2c8],
  outfit: Object.keys(OUTFITS),
  hat: [null, null, null, 'beret', 'cap'], glasses: [null, null, null, 'round', 'sunglasses', 'aviator'], bag: [null, null, 'backpack', 'crossbag'],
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
  ],
};

/** World units travelled in one full walk cycle; move the character by this much so the feet do not slide. */
export const STRIDE = 1.5;

export function makeCharacter(look) {
  const rig = buildRig(look.skin), c = look.palette;
  rig.eyes = look.eyes ?? 'dot'; rig.eyeColor = look.eyeColor ?? 0x4a3526;
  OUTFITS[look.outfit](rig, c);
  HAIR[look.hair](rig.skull, look.hairColor, c.accent, Boolean(look.hat));
  if (look.hat) ACCESSORIES.hat[look.hat](rig, c);
  if (look.glasses) ACCESSORIES.glasses[look.glasses](rig, c);
  if (look.bag) ACCESSORIES.bag[look.bag](rig, c);
  const express = buildFace(rig);
  rig.head.add(rig.skull.build()); rig.chest.add(rig.upper.build()); rig.root.add(rig.lower.build());
  for (const limb of [...rig.arms, ...rig.legs]) limb.group.add(limb.sculpt.build());
  const { root, waist, head, arms, legs } = rig, offset = Math.random() * 5;
  // joints ease toward their targets, so changing motion never snaps
  const now = { legL: 0, legR: 0, armLx: 0, armRx: 0, armLz: -.3, armRz: .3, waist: 0, y: 0, lean: 0, headX: 0, headY: 0, headZ: 0, squash: 0, legSpread: 0, gx: 0, gy: 0 };
  let last = 0, was = null, started = 0, foot = 0, airborne = false, beat = -1, clapped = false, glance = { x: 0, y: 0, until: 0 }, blinkAt = 1 + Math.random() * 3;
  /** Set to { x, y } (-1..1, in the character's own left/up) to make the eyes and head follow something; null lets them wander. */
  root.userData.lookAt = null;
  /** Moves the character and returns what just happened this frame (step, jump, land, beat, clap, wave, sit, bow, shock) for sounds and effects. */
  root.userData.pose = (motion, time) => {
    const events = [], dt = Math.min(.1, Math.max(0, time - last)) || .016; last = time;
    if (motion !== was) { was = motion; started = time; airborne = false; clapped = false; if (['wave', 'sit', 'bow', 'shock'].includes(motion)) events.push(motion); }
    const local = time - started, p = time * 9.5, breath = Math.sin(time * 2.2);
    const t = { legL: 0, legR: 0, armLx: 0, armRx: 0, armLz: -.3 - breath * .02, armRz: .3 + breath * .02, waist: 0, y: 0, lean: Math.sin(time * .7 + offset) * .012, headX: 0, headY: 0, headZ: Math.sin(time * .9 + offset) * .03, squash: breath * .008, legSpread: 0, gx: 0, gy: 0 };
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
    if (motion === 'run') { const [s, bounce] = stride(time * 14); Object.assign(t, { legL: s * 1.05, legR: -s * 1.05, armLx: -s * 1.1, armRx: s * 1.1, armLz: -.55, armRz: .55, y: bounce * .14, waist: .2, headX: t.headX - .14, lean: s * .05, squash: -(1 - bounce) * .06 }); face = 'happy'; }
    if (motion === 'wave') { Object.assign(t, { armRz: 2.5 + Math.sin(time * 12) * .32, armRx: -.1, headZ: .1, lean: -.04, y: Math.abs(Math.sin(time * 6)) * .03 }); face = 'happy'; }
    if (motion === 'sit') Object.assign(t, { legL: -1.5, legR: -1.5, legSpread: .22, y: -.36, armLz: -.5, armRz: .5, armLx: -.5, armRx: -.5, squash: local < .25 ? -.08 * Math.sin(local / .25 * Math.PI) : breath * .008 });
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
    if (motion === 'shock') {
      const hop = local < .36 ? Math.sin(local / .36 * Math.PI) : 0, shake = local < .7 ? Math.sin(local * 60) * .02 * (1 - local / .7) : 0;
      Object.assign(t, { y: hop * .32, armLz: -1.35, armRz: 1.35, waist: -.14, legSpread: .12, squash: hop * .07, lean: shake, gx: 0, gy: .2, headY: 0 }); face = 'surprised';
    }
    const k = 1 - Math.exp(-dt * 18), quick = 1 - Math.exp(-dt * 34), slow = 1 - Math.exp(-dt * 7);
    for (const key of Object.keys(now)) now[key] += (t[key] - now[key]) * (key === 'y' || key === 'squash' ? Math.max(k, .6) : key === 'gx' || key === 'gy' ? quick : key === 'headY' ? slow : k);
    legs[0].group.rotation.set(now.legL, 0, -now.legSpread); legs[1].group.rotation.set(now.legR, 0, now.legSpread);
    arms[0].group.rotation.set(now.armLx, 0, now.armLz); arms[1].group.rotation.set(now.armRx, 0, now.armRz);
    waist.rotation.x = now.waist; root.position.y = now.y; root.rotation.z = now.lean;
    root.scale.set(1 - now.squash * .7, 1 + now.squash, 1 - now.squash * .7);
    head.rotation.set(now.headX, now.headY, now.headZ);
    // blinks come at uneven intervals, sometimes twice in a row
    if (blinkAt - time > 8) blinkAt = time + 1;
    const blink = time >= blinkAt && time < blinkAt + .11;
    if (time >= blinkAt + .11) blinkAt = time + (Math.random() < .2 ? .16 : 1.6 + Math.random() * 3.6);
    express(face, blink, now.gx, now.gy);
    return events;
  };
  root.userData.triangles = () => { let n = 0; root.traverse(o => { if (o.isMesh) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; }); return Math.round(n); };
  return root;
}
export { THREE };
