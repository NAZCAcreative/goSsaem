// GPT second edition: a jointed campus doll with enamel eyes and hand-tailored clothes.
// The live campus continues to use the separate clay-proto model.
import * as THREE from 'three';
import { mergeGeometries } from '../clay-proto/BufferGeometryUtils.js';
import { addGptFaceDetails, facePoint, sculptGptHair } from './portrait.js';
import { dressGpt } from './wardrobe.js';
import { makeStudioEye } from './eyes.js';

const HEAD = { y: 1.9, rx: 0.84, ry: 0.74, rz: 0.78 };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const noise3 = (x, y, z) => (Math.sin(x * 3.1 + y * 1.7) + Math.sin(y * 4.3 + z * 2.9) + Math.sin(z * 3.7 + x * 2.3)) / 3;

const finishes = {
  skin: { roughness: .7, sheen: .25, sheenColor: 0xffc2ae },
  hair: { roughness: .43, sheen: .32, clearcoat: .14, clearcoatRoughness: .47 },
  cloth: { roughness: .88, sheen: .39 },
  leather: { roughness: .42, clearcoat: .2, clearcoatRoughness: .36 },
  enamel: { roughness: .3, clearcoat: .45, clearcoatRoughness: .19 },
  metal: { roughness: .28, metalness: .38, clearcoat: .18 },
};
const materials = new Map();
let glossy;
function material(finish) {
  if (!materials.has(finish)) {
    materials.set(finish, new THREE.MeshPhysicalMaterial({
      vertexColors: true, side: THREE.DoubleSide, sheenRoughness: .65, sheenColor: 0xfff2e3, ...finishes[finish],
    }));
  }
  return materials.get(finish);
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
/** Rounds a hand-drawn outline: a curve through its points, so cloth swells and falls without corners. */
const soft = (profile, detail = 5) => new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y))).getPoints((profile.length - 1) * detail).map(v => [Math.max(0, v.x), v.y]);
function pleated(profile, pleats, depth) {
  const g = lathe(soft(profile), pleats * 10), p = g.attributes.position, top = profile[profile.length - 1][1], bottom = profile[0][1];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), fall = (top - p.getY(i)) / (top - bottom), k = 1 + Math.sin(Math.atan2(z, x) * pleats) * depth * fall;
    p.setX(i, x * k); p.setZ(i, z * k);
  }
  g.computeVertexNormals();
  return g;
}
/** Collects coloured pieces and bakes them into one mesh. */
class Sculpt {
  constructor(finish = 'skin') { this.finish = finish; this.parts = new Map(); }
  add(geometry, color, position = [0, 0, 0], scale = [1, 1, 1], rotation = [0, 0, 0], finish = this.finish) {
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
    // Keep smooth vertices connected when bending or resizing a limb. Pieces that
    // were authored with flat normals retain their individual triangle vertices.
    if (!g.index) g.setIndex(Array.from({ length: count }, (_, i) => i));
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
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
    const sections = [], surfaces = [];
    for (const [finish, pieces] of this.parts) {
      sections.push(mergeGeometries(pieces));
      surfaces.push(material(finish));
      for (const piece of pieces) piece.dispose();
    }
    const merged = sections.length === 1 ? sections[0] : mergeGeometries(sections, true);
    if (sections.length > 1) for (const section of sections) section.dispose();
    merged.userData.owned = true;
    this.parts.clear();
    const m = new THREE.Mesh(merged, surfaces.length === 1 ? surfaces[0] : surfaces);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }
}
/** A point on the head, from a compass angle (0 = front, + = the character's left) and a height from -1 to 1. */
function onHead(angle, height, out = 1) {
  const k = Math.sqrt(Math.max(0, 1 - height * height));
  return [Math.sin(angle) * HEAD.rx * k * out, height * HEAD.ry * out, Math.cos(angle) * HEAD.rz * k * out];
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
  const rig = { root, waist, chest, head, skin, faceShape: face, lower: new Sculpt(), upper: new Sculpt(), skull: new Sculpt(), arms: [], legs: [] };
  if (headSculpt) head.add(headSculpt(face, skin));
  else {
    const skull = new THREE.SphereGeometry(1, 32, 22), p = skull.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < 0) { const [kx, kz] = face(-y, Math.sin(-y * Math.PI)); p.setX(i, p.getX(i) * kx); p.setZ(i, p.getZ(i) * kz); } }
    skull.computeVertexNormals();
    rig.skull.add(skull, skin, [0, 0, 0], [HEAD.rx, HEAD.ry, HEAD.rz]);
  }
  for (const s of [-1, 1]) rig.skull.add(ball(), skin, [s * HEAD.rx * .99, -.16, -.04], [.075, .15, .12]);
  rig.upper.add(lathe([[.46, .7], [.47, .82], [.42, 1.08], [.33, 1.26], [.2, 1.36], [0, 1.38]]), skin);
  if (neck) rig.upper.add(memo('neck', () => new THREE.CylinderGeometry(.14, .17, .34, 16)), skin, [0, 1.44, 0]);
  rig.lower.add(lathe([[0, .4], [.3, .42], [.44, .58], [.47, .76]]), skin);
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(s * .38, 1.2, 0); chest.add(arm);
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
  wrist.add(fingers.build()); elbow.add(wrist); arm.group.add(elbow);
  return (bendX, bendZ, wave, time) => {
    elbow.rotation.set(bendX, 0, bendZ, 'ZXY');
    wrist.rotation.set(.15 - .22 * wave, side * (.81 - .68 * wave), side * wave * (.18 + .24 * Math.sin(time * 12 - .46)));
  };
}

// ---- face: separate small meshes so expressions can change ----
/** Eyes with whites. w, h: size of the white; iris and pupil as a share of it; lid: how much an eyelid covers; tilt: outer corner up (+) or down (-). */
const EYES = {
  round: { w: .125, h: .15, iris: .67, pupil: .36, line: true },
  big: { w: .15, h: .185, iris: .74, pupil: .4, sparkle: true },
  sleepy: { w: .135, h: .15, iris: .76, pupil: .42, lid: .32 },
  lash: { w: .12, h: .15, iris: .7, pupil: .38, line: true, lashes: 3 },
  cat: { w: .135, h: .128, iris: .78, pupil: .44, tilt: .14, line: true, lashes: 1, sparkle: true },
  droopy: { w: .13, h: .14, iris: .76, pupil: .42, tilt: -.14, lid: .18 },
  tiny: { w: .115, h: .14, pupil: .52 },
  oval: { w: .1, h: .165, iris: .82, pupil: .46, line: true },
  wide: { w: .155, h: .125, iris: .8, pupil: .44, sparkle: true },
  ring: { w: .12, h: .14, iris: .8, pupil: .4, dark: true, sparkle: true },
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
    const kind = EYES[rig.eyes];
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
      if (edition.brow && !shape.dot) g.add(edition.brow(shape, s, tone));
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
  const at = facePoint(rig.faceShape, 0, -.43, 1.018);
  const smile = new THREE.Group();
  smile.position.set(...at);
  const smileLine = memo('smile-line', () => tube([[-.082, .022, -.007], [-.047, -.009, .007], [.007, -.019, .015], [.052, -.006, .007], [.081, .027, -.007]], .012, 16));
  smile.add(part(smileLine, lip));
  const lowerLip = memo('lip-light-' + rig.skin, () => new THREE.MeshStandardMaterial({ color: skin.clone().lerp(new THREE.Color(0xd37c76), .46), roughness: .53 }));
  smile.add(part(ball(16, 8), lowerLip, [.004, -.028, .012], [.037, .011, .009]));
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
    let r = (o.radius ?? 1.075) + w * depth * fade;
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
  comma(s, c) {                                                          // swept fringe with one lock curling onto the forehead
    s.add(hairShell({ brow: .5, arch: .1, tilt: .28, drop: .36, grooves: 8, depth: .024, twist: 5, part: -.3, fringe: .09 }), c);
    s.add(tube([onHead(-.36, .6, 1.1), onHead(-.14, .5, 1.14), onHead(.06, .4, 1.14), onHead(.12, .3, 1.11)], .055, 12), c);
  },
  twoBlock(s, c) {                                                       // short darker sides under a fuller top
    s.add(hairShell({ radius: 1.03, brow: .66, arch: .1, drop: .34, grooves: 0, depth: 0, fringe: 0 }), new THREE.Color(c).multiplyScalar(.6));
    s.add(hairShell({ radius: 1.12, brow: .46, arch: .2, tilt: -.22, drop: .03, grooves: 8, depth: .028, twist: 4, fringe: .1 }), c);
  },
  wolf(s, c) { s.add(hairShell({ brow: .4, arch: .14, drop: 1.15, hang: true, flare: .16, wave: .05, grooves: 9, depth: .035, layers: 3, twist: 2 }), c); },
  highPony(s, c, accent, hat) {
    s.add(hairShell({ brow: .6, arch: .3, drop: .36, grooves: 9, depth: .02, twist: -4 }), c); sideLocks(s, c, -.4, [.06, .36, .09]);
    const top = hat ? .1 : .6;
    s.add(tube([[0, top, -.62], [0, top + .2, -.98], [0, top - .3, -1.22], [0, top - 1.0, -1.18], [0, top - 1.5, -1.06]], .15, 20), c).lock(c, [0, top - 1.56, -1.05], [.16, .2, .16]);
    tie(s, accent, [0, top + .06, -.74], [.9, 0, 0], .17);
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
function trousers(rig, color, length = .3, radius = .2) {
  rig.lower.add(lathe([[0, .38], [.34, .4], [.49, .52], [.5, .76]]), color);
  for (const leg of rig.legs) leg.sculpt.add(capsule(radius, length), color, [0, -.02 - length / 2, 0]);
}
// A rounded rectangular last gives the sole, bag and flap soft edges and flat faces.
const padded = () => memo('padded-panel', () => {
  const g = new THREE.SphereGeometry(1, 36, 20), p = g.attributes.position, n = g.attributes.normal;
  const power = value => Math.sign(value) * Math.abs(value) ** .58;
  const normal = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    p.setXYZ(i, power(x), power(y), power(z));
    normal.set(Math.sign(x) * Math.abs(x) ** 1.42, Math.sign(y) * Math.abs(y) ** 1.42, Math.sign(z) * Math.abs(z) ** 1.42).normalize();
    n.setXYZ(i, normal.x, normal.y, normal.z);
  }
  return g;
});
function kicks(rig, c) {
  for (const leg of rig.legs) {
    const foot = leg.sculpt, side = leg.side;
    foot.add(padded(), c.sole, [0, -.474, .082], [.205, .052, .32]);
    foot.add(padded(), c.shoes, [0, -.405, .074], [.193, .10, .308], undefined, 'leather');
    foot.add(ball(18, 12), c.trim, [0, -.33, .096], [.133, .108, .18]);
    for (const [y, z] of [[-.275, .198], [-.297, .235]]) {
      foot.add(tube([[-.082, y - .013, z], [0, y, z + .013], [.082, y - .013, z]], .012, 8), c.sole);
    }
    foot.add(tube([[side * .177, -.430, .256], [side * .201, -.39, .143], [side * .19, -.374, .005], [side * .17, -.346, -.09]], .016, 10), c.accent);
    foot.add(padded(), c.accent, [0, -.354, -.194], [.084, .057, .04], undefined, 'leather');
  }
}
const GOLD = 0xe2b84a;
const chain = rig => rig.upper.add(ring(.3, .024), GOLD, [0, 1.25, .16], [1, 1.2, 1], [1.05, 0, 0]).add(ball(8, 6), GOLD, [0, 1.07, .5], [.055, .065, .03]);
function jeogori(rig, c) {
  torso(rig, c.top, .78, 1.06);
  rig.upper.add(tube([[-.24, 1.38, .1], [-.2, 1.3, .3], [-.02, 1.14, .47], [.14, .98, .52]], .052), c.trim).add(tube([[.24, 1.38, .1], [.2, 1.3, .3], [.08, 1.2, .43]], .052, 10), c.trim);
  const knot = [.1, 1.02, .56];
  rig.upper.add(ball(12, 9), c.accent, knot, [.065, .065, .065]);
  for (const s of [-1, 1]) rig.upper.add(ball(12, 9), c.accent, [knot[0] + s * .12, knot[1] + .015, knot[2] - .02], [.115, .065, .04], [0, 0, s * .3]);
  rig.upper.add(tube([knot, [.06, .86, .6], [.04, .72, .6]], .038, 8), c.accent).add(tube([knot, [.17, .88, .59], [.2, .78, .59]], .038, 8), c.accent);
  sleeves(rig, c.top, c.trim);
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
    rig.upper.add(lathe([[.56, .8], [.58, .94], [.52, 1.18], [.4, 1.33], [.26, 1.36]]), gold).add(ball(14, 10), red, [0, .98, -.52], [.44, .62, .07]).add(ball(10, 8), dark, [0, 1.16, .5], [.09, .09, .04]);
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
    rig.upper.add(tube([[-.78, .7, .2], [-.72, 1.2, -.1], [-.5, 1.6, -.4], [0, 1.78, -.5], [.5, 1.6, -.4], [.72, 1.2, -.1], [.78, .7, .2]], .05, 28), c.accent, [0, 0, 0], [1, 1, .9]);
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
    torso(rig, c.top, .8, .97);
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
  leather(rig, c) {                                                      // a black biker jacket with a slanted zip
    const hide = c.top;
    torso(rig, hide, .8, 1.08);
    rig.upper.add(tube([[-.14, 1.34, .34], [.02, 1.1, .54], [.12, .84, .58]], .018, 8), 0xcfd3d8).add(ring(.55, .04), hide, [0, .82, 0], [1, 1, 1], flat).add(ball(8, 6), 0xcfd3d8, [.1, .82, .57], [.06, .05, .03]).add(ball(12, 8), c.trim, [.04, 1.3, .32], [.1, .07, .08]);
    for (const s of [-1, 1]) rig.upper.add(ball(12, 8), hide, [s * .2, 1.27, .36], [.13, .06, .08], [0, s * -.3, s * .5]).add(ball(6, 5), 0xcfd3d8, [s * .37, 1.3, .06], [.03, .03, .03]);
    sleeves(rig, hide, 0xcfd3d8, .36, .185); trousers(rig, c.bottom, .3, .19); kicks(rig, c);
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
  cardigan(rig, c) {                                                     // an open knit over a tee, a long skirt
    rig.lower.add(pleated([[.8, .2], [.77, .3], [.6, .66], [.5, .9]], 9, .03), c.bottom);
    torso(rig, c.top, .66, 1.1);
    rig.upper.add(ball(14, 10), WHITE, [0, 1.08, .43], [.13, .34, .12]).add(ring(.58, .045), c.trim, [0, .68, 0], [1, 1, 1], flat);
    for (let i = 0; i < 3; i++) rig.upper.add(ball(8, 6), c.accent, [.15, 1.12 - i * .16, .5 + i * .02], [.03, .03, .02]);
    sleeves(rig, c.top, c.trim, .36, .19); socks(rig); shoes(rig, c);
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
  varsity(rig, c) {                                                      // two-tone jacket
    torso(rig, c.top, .7, 1.1);
    rig.upper.add(ring(.56, .055), c.trim, [0, .72, 0], [1, 1, 1], [Math.PI / 2, 0, 0]).add(ring(.24, .07), c.trim, [0, 1.38, .02], [1, 1, 1], [Math.PI / 2, 0, 0])
      .add(tube([[0, 1.32, .34], [0, 1.0, .58], [0, .76, .6]], .02, 8), c.trim).add(ball(10, 8), c.accent, [-.24, 1.08, .46], [.1, .1, .04]);
    sleeves(rig, c.trim, c.top, .36, .19); trousers(rig, c.bottom, .3, .22); kicks(rig, c);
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
const dome = () => memo('dome', () => new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2));
/** A hairband over the top of the head, for ears and muffs. */
const band = (rig, color) => rig.skull.add(ring(1, .035, Math.PI), color, [0, 0, -.03], [HEAD.rx * 1.12, HEAD.ry * 1.17, 1.5]);
/** Headwear that sits on the hair without covering it, so the hairstyle keeps its top. */
const SMALL_HATS = new Set(['headphones', 'foxEars', 'catEars', 'bunnyEars', 'bearEars', 'ribbon', 'flowerCrown', 'crown', 'partyHat', 'jokduri', 'sprout', 'halo', 'earmuffs']);
const ACCESSORIES = {
  hat: {
    beret(rig, c) { rig.skull.lump(c.accent, [.1, HEAD.ry + .1, -.02], [.66, .2, .64], [0, 0, -.2]).add(ring(.5, .05), c.accent, [.03, HEAD.ry - .02, -.02], [1.1, 1.1, 1], [Math.PI / 2 - .05, .2, 0]).add(ball(8, 6), c.accent, [.16, HEAD.ry + .3, -.02], [.04, .08, .04]); },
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
      for (let i = 0; i < 7; i++) { const t = i / 6, a = (t - .5) * 2.2; rig.skull.add(ball(6, 5), i % 2 ? 0xd9a93a : 0xc21f2b, [Math.sin(a) * .82, .1 - Math.cos(a) * .86 + .1, .28 + Math.cos(a) * .2], [.035, .035, .035]); }
    },
    foxEars(rig, c, look) {
      for (const s of [-1, 1]) rig.skull.add(cone(), look.hairColor, [s * .46, HEAD.ry + .16, -.02], [.24, .5, .16], [0, 0, s * -.32]).add(cone(), 0xf7b6b0, [s * .46, HEAD.ry + .13, .05], [.13, .34, .08], [0, 0, s * -.32]);
    },
    catEars(rig, c) { band(rig, INK); for (const s of [-1, 1]) rig.skull.add(cone(), c.accent, [s * .42, HEAD.ry + .2, -.03], [.2, .34, .13], [0, 0, s * -.3]).add(cone(), 0xf7b6b0, [s * .42, HEAD.ry + .17, .03], [.11, .22, .07], [0, 0, s * -.3]); },
    bunnyEars(rig) { band(rig, WHITE); for (const s of [-1, 1]) rig.skull.add(ball(12, 10), WHITE, [s * .3, HEAD.ry + .5, -.03], [.12, .44, .07], [0, 0, s * -.16]).add(ball(10, 8), 0xf7b6b0, [s * .3, HEAD.ry + .5, .02], [.06, .32, .04], [0, 0, s * -.16]); },
    bearEars(rig) { band(rig, 0x9a6a44); for (const s of [-1, 1]) rig.skull.add(ball(12, 10), 0x9a6a44, [s * .52, HEAD.ry + .12, -.03], [.2, .2, .1]).add(ball(10, 8), 0xe2c19a, [s * .52, HEAD.ry + .12, .04], [.11, .11, .05]); },
    ribbon(rig, c) {
      for (const s of [-1, 1]) rig.skull.lump(c.accent, [s * .24, HEAD.ry + .2, 0], [.28, .2, .1], [0, 0, s * .35]);
      rig.skull.add(ball(10, 8), c.accent, [0, HEAD.ry + .16, .03], [.1, .1, .1]);
    },
    flowerCrown(rig) {
      rig.skull.add(ring(1, .03), 0x6fa85a, [0, .44, -.03], [HEAD.rx * 1.02, HEAD.rz * 1.03, 1], flat);
      for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, x = Math.sin(a) * HEAD.rx * 1.04, z = Math.cos(a) * HEAD.rz * 1.05 - .03; rig.skull.add(ball(10, 8), [0xf7a8c0, 0xfdfaf3, 0xf7d56b][i % 3], [x, .46, z], [.11, .09, .11]).add(ball(6, 5), 0xf0a93c, [x * 1.07, .47, z * 1.07], [.04, .04, .04]); }
    },
    strawHat(rig, c) {
      rig.skull.add(dome(), 0xe8cf8a, [0, .3, -.03], [HEAD.rx * 1.1, .5, HEAD.rz * 1.11]).add(lathe([[.9, .36], [1.34, .31], [1.38, .29], [1.34, .27], [.9, .31]]), 0xe8cf8a, [0, 0, -.03])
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
      rig.skull.add(lathe([[0, .66], [1.22, .56], [1.25, .54], [1.22, .52], [0, .6]]), purple, [0, 0, -.03]).add(cone(), purple, [0, 1.06, -.03], [.52, .96, .52]).add(cone(), purple, [.16, 1.56, -.03], [.2, .44, .2], [0, 0, -.9])
        .add(ring(.46, .05), GOLD, [0, .7, -.03], [1, 1, 1], flat).add(ball(8, 6), GOLD, [0, .7, .44], [.09, .08, .04]);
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
    round(rig) { frames(rig, 0x3a2a24, lens => rig.skull.add(ring(.15, .022), 0x3a2a24, lens.at, [1, 1, 1], [0, lens.turn, 0])); },
    sunglasses(rig) { shades(rig, 0x15171f, 0x15171f, [.21, .16], [1.2, .92]); },
    aviator(rig) {
      shades(rig, 0xd9a93a, 0x6a4420, [.19, .185], [1.12, 1.06]);
      rig.skull.add(tube([[-.32, -.05, HEAD.rz + .07], [0, -.03, HEAD.rz + .1], [.32, -.05, HEAD.rz + .07]], .016, 8), 0xd9a93a);
    },
  },
  bag: {
    backpack(rig, c) {
      const leather = new THREE.Color(c.shoes).lerp(new THREE.Color(0x7a4937), .35);
      const flap = new THREE.Color(c.accent).lerp(new THREE.Color(c.trim), .22);
      // Keep the leather shell rigid. Only the shoulder straps follow the waist shaping.
      const pack = new Sculpt('cloth');
      pack.add(padded(), c.accent, [0, .98, -.535], [.367, .333, .207]);
      pack.add(padded(), leather, [0, .686, -.553], [.349, .060, .194], undefined, 'leather');
      pack.add(padded(), c.accent, [0, .869, -.706], [.258, .143, .091]);
      pack.add(padded(), flap, [0, 1.082, -.704], [.337, .153, .080], [-.12, 0, 0], 'leather');
      pack.add(tube([[-.106, 1.27, -.529], [-.086, 1.39, -.535], [0, 1.423, -.551], [.086, 1.39, -.535], [.106, 1.27, -.529]], .027, 14), leather, undefined, undefined, undefined, 'leather');
      for (const s of [-1, 1]) {
        rig.upper.add(tube([[s * .24, 1.29, -.38], [s * .303, 1.36, -.10], [s * .342, 1.29, .23], [s * .365, 1.06, .40], [s * .380, .84, .22], [s * .305, .78, -.35]], .047, 18), leather);
        pack.add(padded(), leather, [s * .179, .929, -.786], [.031, .116, .018], [-.065, 0, 0], 'leather');
        pack.add(padded(), 0xd0a563, [s * .179, .942, -.808], [.043, .034, .012], undefined, 'metal');
        pack.add(padded(), leather, [s * .179, .942, -.819], [.024, .013, .006], undefined, 'leather');
      }
      rig.chest.add(pack.build());
    },
    sword(rig) {                                                         // a sheathed sword slung across the back
      rig.upper.add(bar(), 0x3a2a24, [.06, 1.0, -.56], [.05, 1.0, .05], [0, 0, .7]).add(bar(), 0xd9a93a, [-.36, 1.36, -.56], [.045, .26, .045], [0, 0, .7]).add(ball(8, 6), 0xd9a93a, [-.25, 1.26, -.56], [.12, .04, .08], [0, 0, .7])
        .add(tube([[-.3, 1.3, -.5], [-.26, 1.36, .1], [.1, 1.06, .5], [.4, .84, .2], [.36, .8, -.44]], .028, 20), 0x3a2a24);
    },
    crossbag(rig, c) {
      rig.upper.add(tube([[-.3, 1.34, -.2], [-.24, 1.32, .26], [.1, 1.02, .5], [.44, .78, .3], [.42, .8, -.3], [0, 1.1, -.5], [-.3, 1.34, -.2]], .035, 28), c.trim);
      rig.lower.lump(c.accent, [.52, .68, .16], [.2, .19, .12]).add(ball(8, 6), c.trim, [.6, .7, .26], [.03, .03, .03]);
    },
  },
};

export const CHOICES = {
  skin: [0xffe4cf, 0xfad3b0, 0xf6c6a0, 0xeab584, 0xdba678, 0xc48a5e, 0xb07a52, 0x8f5a3c, 0x74452c, 0x55301f],   // light to dark
  hair: Object.keys(HAIR), face: Object.keys(FACES),
  eyes: ['dot', 'bean', 'twinkle', 'smile', ...Object.keys(EYES)], brows: [...Object.keys(BROWS), 'none'], eyeColor: [0x4a3526, 0x2f2a2a, 0x3d6b8c, 0x4f7a4a, 0x8a5a2b],
  hairColor: [0x5a3a2c, 0x2a2529, 0xe6b45a, 0xb95a3c, 0xef9fb0, 0x8e93cf, 0x6fb7a4, 0xd9d2c8],
  outfit: Object.keys(OUTFITS),
  hat: [null, null, null, null, 'beret', 'cap', 'beanie', 'bucket', 'headphones', 'gat', 'ikseongwan', 'gache', 'sillaHelm', 'jeonrip', 'foxEars', 'catEars', 'bunnyEars', 'bearEars', 'ribbon', 'flowerCrown', 'strawHat', 'pompom', 'frog', 'crown', 'partyHat', 'tigerCap', 'jokduri', 'sprout', 'halo', 'witch', 'santa', 'earmuffs', 'sailorCap', 'strawberry', 'duck'], glasses: [null, null, null, 'round', 'sunglasses', 'aviator'], bag: [null, null, 'backpack', 'crossbag', 'sword'],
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
  ],
};
/** The colours a costume is known for, as a position in CHOICES.palette. Choosing the costume starts from these; any colours can follow. */
export const SIGNATURE = { king: 14, prince: 15, queen: 16, sillaWarrior: 17, joseonWarrior: 18, gumiho: 19, reaper: 20, leather: 10 };

/** Body builds. chibi is the round two-heads-tall doll; idol has long legs, a small head and a slim jaw. */
const BODIES = { idol: { leg: 2.4, arm: 1.5, rise: .42, torso: 1.28, slim: .92, head: .74 } };
/** Lengthens a limb above `pivot` (ankle or wrist) and carries what is below it (shoe or hand) along unchanged. */
function lengthen(mesh, pivot, factor) {
  const p = mesh.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setY(i, y >= pivot ? y * factor : y + pivot * factor - pivot); }
  mesh.geometry.computeVertexNormals();
}
/** Draws the waist in and rounds the hips a little, on everything worn there. */
function cinch(mesh, amount, hip) {
  const p = mesh.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 - amount * Math.exp(-(((y - .92) / .16) ** 2)) + hip * Math.exp(-(((y - .56) / .15) ** 2)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  mesh.geometry.computeVertexNormals();
}
/**
 * Gives a limb a soft joint (a knee or an elbow) at height `at`: everything below it turns, and the clay around it bends
 * gradually so no seam opens. Returns a function that sets the bend: `x` swings forward/back, `z` swings sideways.
 */
function joint(mesh, at, reach) {
  const P = mesh.geometry.attributes.position, N = mesh.geometry.attributes.normal, p0 = P.array.slice(), n0 = N.array.slice();
  const moved = [], weight = [];
  for (let i = 0; i < P.count; i++) { const w = 1 - smooth(at - reach, at + reach, p0[i * 3 + 1]); if (w > 0) { moved.push(i); weight.push(w); } }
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
const hairTools = { hairShell, ball, tube, ring, smooth };

const secondEdition = { eye: makeStudioEye, outfit: dressGpt, hair: sculptGptHair, faceDetails: addGptFaceDetails };

export function makeCharacter(look, edition = secondEdition) {
  // m: broader shoulders, a squarer jaw, a little taller. f: narrower shoulders, a waist, a finer jaw.
  const kind = look.gender === 'm' ? { shoulders: 1.13, size: 1.04, jaw: .2, leg: .96 } : look.gender === 'f' ? { shoulders: .93, size: .97, jaw: .4, leg: .86, waist: true } : { shoulders: 1, size: 1, jaw: .3, leg: .92 };
  const body = BODIES[look.body] ?? null, face = FACES[look.face] ?? FACES.round, c = look.palette;
  const rig = buildRig(look.skin, edition.shape?.(face) ?? face, Boolean(body), edition.headSculpt);
  rig.eyes = look.eyes ?? 'dot'; rig.eyeColor = look.eyeColor ?? 0x4a3526;
  rig.brows = look.brows ?? 'soft'; rig.browColor = new THREE.Color(look.hairColor).multiplyScalar(.6).getHex();
  for (const sculpt of [rig.upper, rig.lower, ...rig.arms.map(a => a.sculpt), ...rig.legs.map(l => l.sculpt)]) sculpt.finish = 'cloth';
  if (!edition.outfit(rig, look, c, garmentTools)) OUTFITS[look.outfit](rig, c);
  rig.skull.finish = 'hair';
  if (!edition.hair(rig.skull, look, hairTools)) HAIR[look.hair](rig.skull, look.hairColor, c.accent, Boolean(look.hat) && !SMALL_HATS.has(look.hat));
  rig.skull.finish = 'cloth';
  if (look.hat) ACCESSORIES.hat[look.hat](rig, c, look);
  if (look.glasses) ACCESSORIES.glasses[look.glasses](rig, c);
  if (look.bag) ACCESSORIES.bag[look.bag](rig, c);
  const express = buildFace(rig, edition);
  const hips = rig.lower.build();
  const chestMesh = rig.upper.build();
  rig.head.add(rig.skull.build()); rig.chest.add(chestMesh); rig.root.add(hips);
  if (look.waist ?? kind.waist) { cinch(chestMesh, .27, 0); cinch(hips, .27, .09); }
  if (kind.shoulders !== 1) {
    const p = chestMesh.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 + (kind.shoulders - 1) * smooth(.95, 1.2, p.getY(i)) * (1 - smooth(1.34, 1.5, p.getY(i)))));
    chestMesh.geometry.computeVertexNormals(); for (const arm of rig.arms) arm.group.position.x *= kind.shoulders;
  }
  for (const limb of [...rig.arms, ...rig.legs]) { limb.mesh = limb.sculpt.build(); limb.group.add(limb.mesh); }
  const drop = body ? body.rise : 0;
  if (body) {
    for (const leg of rig.legs) { lengthen(leg.mesh, -.3, body.leg); leg.group.position.y += body.rise; leg.group.scale.set(kind.leg, 1, kind.leg); }
    for (const arm of rig.arms) lengthen(arm.mesh, -.36, body.arm);
    { const p = hips.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < .34) p.setY(i, .34 - (.34 - y) * (1 + body.rise / .29)); } hips.geometry.computeVertexNormals(); }   // long skirts and robes still reach the ankles
    hips.position.y = body.rise; hips.scale.set(.94, 1, .94); rig.waist.position.y += body.rise; rig.waist.scale.set(body.slim, body.torso, body.slim);
    rig.head.position.y = 1.9; rig.head.scale.set(body.head / body.slim, body.head / body.torso, body.head / body.slim);
  }
  rig.attachOrnament?.(hips);
  // knees and elbows, placed where the limb's length puts them
  for (const leg of rig.legs) { const long = body ? body.leg : 1; leg.bend = joint(leg.mesh, -.19 * long, .07 * Math.sqrt(long)); }
  for (const arm of rig.arms) {
    const long = body ? body.arm : 1;
    arm.bend = joint(arm.mesh, -.21 * long, .07 * Math.sqrt(long));
    arm.poseHand = fitHand(arm, rig.skin, long);
  }
  const stretch = face.head;
  if (stretch) { rig.head.scale.x *= stretch[0]; rig.head.scale.z *= stretch[0]; rig.head.scale.y *= stretch[1]; }
  const { root, waist, head, arms, legs } = rig, offset = Math.random() * 5;
  // joints ease toward their targets, so changing motion never snaps
  const now = { legL: 0, legR: 0, armLx: 0, armRx: 0, armLz: -.3, armRz: .3, waist: 0, y: 0, lean: 0, headX: 0, headY: 0, headZ: 0, squash: 0, legSpread: 0, gx: 0, gy: 0, kneeL: 0, kneeR: 0, elbLx: 0, elbRx: 0, elbLz: 0, elbRz: 0 };
  let last = 0, was = null, started = 0, foot = 0, airborne = false, beat = -1, clapped = false, glance = { x: 0, y: 0, until: 0 }, blinkAt = 1 + Math.random() * 3;
  /** Set to { x, y } (-1..1, in the character's own left/up) to make the eyes and head follow something; null lets them wander. */
  root.userData.lookAt = null;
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
    if (motion === 'run') { const [s, bounce] = stride(time * 14); Object.assign(t, { legL: s * 1.05, legR: -s * 1.05, armLx: -s * 1.1, armRx: s * 1.1, armLz: -.55, armRz: .55, y: bounce * .14, waist: .2, headX: t.headX - .14, lean: s * .05, squash: -(1 - bounce) * .06 }); face = 'happy'; }
    if (motion === 'wave') { Object.assign(t, { armRz: 2.5 + Math.sin(time * 12) * .32, armRx: -.1, headZ: .1, lean: -.04, y: Math.abs(Math.sin(time * 6)) * .03 }); face = 'happy'; }
    if (motion === 'sit') Object.assign(t, { legL: -1.5, legR: -1.5, legSpread: .22, y: -.36 - drop, armLz: -.5, armRz: .5, armLx: -.5, armRx: -.5, squash: local < .25 ? -.08 * Math.sin(local / .25 * Math.PI) : breath * .008 });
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
    edition.pose?.(motion, time, t);
    const k = 1 - Math.exp(-dt * 18), quick = 1 - Math.exp(-dt * 34), slow = 1 - Math.exp(-dt * 7);
    for (const key of Object.keys(now)) now[key] += (t[key] - now[key]) * (key === 'y' || key === 'squash' ? Math.max(k, .6) : key === 'gx' || key === 'gy' ? quick : key === 'headY' ? slow : k);
    legs[0].group.rotation.set(now.legL, 0, -now.legSpread); legs[1].group.rotation.set(now.legR, 0, now.legSpread);
    arms[0].group.rotation.set(now.armLx, 0, now.armLz); arms[1].group.rotation.set(now.armRx, 0, now.armRz);
    legs[0].bend(now.kneeL); legs[1].bend(now.kneeR); arms[0].bend(now.elbLx, now.elbLz); arms[1].bend(now.elbRx, now.elbRz);
    arms[0].poseHand(now.elbLx, now.elbLz, 0, time);
    arms[1].poseHand(now.elbRx, now.elbRz, smooth(.45, 1.6, now.armRz), time);
    waist.rotation.x = now.waist; root.position.y = now.y; root.rotation.z = now.lean;
    root.scale.set((1 - now.squash * .7) * kind.size, (1 + now.squash) * kind.size, (1 - now.squash * .7) * kind.size);
    head.rotation.set(now.headX, now.headY, now.headZ);
    // blinks come at uneven intervals, sometimes twice in a row
    if (blinkAt - time > 8) blinkAt = time + 1;
    const blinkPhase = (time - blinkAt) / .18;
    const blink = blinkPhase >= 0 && blinkPhase <= 1 ? Math.sin(Math.PI * blinkPhase) ** 2 : 0;
    if (time >= blinkAt + .18) blinkAt = time + (Math.random() < .2 ? .16 : 1.6 + Math.random() * 3.6);
    express(face, blink, now.gx, now.gy);
    rig.poseOrnament?.(motion, time);
    return events;
  };
  root.userData.triangles = () => { let n = 0; root.traverse(o => { if (o.isMesh) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; }); return Math.round(n); };
  return root;
}
export { THREE };
