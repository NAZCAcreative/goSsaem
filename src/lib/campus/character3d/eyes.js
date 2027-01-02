/* eslint-disable */
// Generated from public/dev/avatar-best/eyes.js by scripts/sync-character3d.cjs. Edit that file, then run the script.
import * as THREE from 'three';
import { atmosphere } from './illustration.js';

// The lens, upper lash and its outer tip share one surface so the outline
// stays attached even when seen from the side or compressed during a blink.
const lenses = new Map();
function paintedLens(kind, side) {
  let pair = lenses.get(kind);
  if (!pair) lenses.set(kind, pair = new Map());
  if (pair.has(side)) return pair.get(side);
  const positions = [], uv = [], indices = [];
  const point = (x, y, radius) => {
    const arch = y > 0 ? 1 - (kind.lid || 0) : .94;
    return [x * kind.w * 1.29, kind.h * (y * arch * (1 - x*x*.14) + side*x*.095),
      .026 + .060 * (1 - radius*radius) - .021*x*x];
  };
  const steps = 48, rings = 7;
  for (let j = 0; j <= rings; j++) {
    const r = j / rings;
    for (let i = 0; i <= steps; i++) {
      const a = i / steps * 2 * Math.PI, x = Math.cos(a) * r, y = Math.sin(a) * r;
      positions.push(...point(x, y, r));
      uv.push(x, y);
      if (i && j) {
        const k = j * (steps + 1) + i;
        indices.push(k - steps - 2, k - 1, k, k - steps - 2, k, k - steps - 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  let lashes;
  const count = kind.lashes ?? (kind.line ? 1 : 0);
  if (count) {
    const ends = [];
    for (let i = 0; i < count; i++) {
      const a = .36 + i * .22;
      const start = point(side*Math.cos(a), Math.sin(a), 1);
      const root = point(.95*side*Math.cos(a + .16), .95*Math.sin(a + .16), .95);
      ends.push(...start, start[0] + side*(.035 - i*.004), start[1] + .022 + i*.002, start[2], ...root);
    }
    lashes = new THREE.BufferGeometry();
    lashes.setAttribute('position', new THREE.Float32BufferAttribute(ends, 3));
  }
  const lens = { geometry, lashes };
  pair.set(side, lens);
  return lens;
}

const vertexShader = `
varying vec2 eye;
void main() {
  eye = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`;
const fragmentShader = `
uniform vec3 tone, honey, white, airTint;
uniform vec2 gaze, radius;
uniform float pupil, lash, sparkle, side;
varying vec2 eye;
float filled(float d) { return 1. - smoothstep(1. - fwidth(d), 1. + fwidth(d), d); }
void main() {
  vec2 local = (eye - gaze - vec2(0., .065)) / radius;
  float r = length(local);
  float outer = side * eye.x;                       // -1 at the nose, 1 at the temple
  vec3 dark = tone * .19 + vec3(.009, .005, .007);

  // The iris: deep under the lid, luminous at the bottom, with fine fibres and a glow round the pupil.
  float sun = smoothstep(-.30, .72, -local.y);
  vec3 iris = mix(tone * .50, honey, sun);
  float fibre = .5 + .5 * sin(atan(local.y, local.x) * 30.);
  iris *= 1. + .13 * (fibre - .5) * smoothstep(.30, .80, r) * (.35 + sun);
  float glow = smoothstep(pupil * 2.05, pupil * 1.02, r) * smoothstep(.34, -.55, local.y);
  iris = mix(iris, honey * 1.10 + vec3(.07, .06, .07), glow * .50);
  float crescent = filled(length((local - vec2(-.05, -.80)) / vec2(.66, .33)));
  iris = mix(iris, honey + vec3(.15, .12, .14), crescent * .64);
  iris = mix(iris, dark, smoothstep(.80, .99, r) * .92);                       // the dark ring at its edge
  iris = mix(iris, dark * .63, filled(length((local - vec2(0., .12)) / vec2(pupil, pupil * 1.14))));
  iris = mix(iris, dark * .80, smoothstep(.10, 1.0, local.y) * .58);           // the lid's shadow on it

  // The white, shaded under the lid and slightly towards the corners.
  vec3 sclera = white * (1. - .24 * smoothstep(.05, .92, eye.y)) * (1. - .07 * eye.x * eye.x);
  vec3 paint = mix(sclera, iris, filled(r));

  // Lights: the large one, a small companion beside it, and the bounce low on the far side.
  vec2 light = eye - vec2(-.115, .16) - .45 * gaze;
  float key = filled(length(light / vec2(.224, .252)));
  float mate = filled(length((light - vec2(.295, -.215)) / vec2(.078, .086)));
  float bounce = filled(length((local - vec2(.48, -.39)) / vec2(.096, .105)));
  paint = mix(paint, vec3(1., .985, 1.), max(key, max(mate * .92, bounce * (.83 + sparkle * .16))));

  // The upper lash: a line that swells towards the temple and ends in a wing, with its shadow beneath.
  float edge = length(eye);
  float swell = lash * (1. + .55 * smoothstep(-.2, .9, outer)) + .05 * smoothstep(.45, .95, outer);
  float upper = smoothstep(-.16, .57, eye.y) * swell;
  float above = smoothstep(-.02, .22, eye.y);
  float soft = smoothstep(1. - upper - .20, 1. - upper, edge) * above;
  paint = mix(paint, paint * vec3(.62, .56, .60), soft * .62);
  float outline = smoothstep(1. - upper - fwidth(edge), 1. - upper + fwidth(edge), edge);
  vec3 ink = vec3(.037, .019, .023);
  paint = mix(paint, ink, outline * above);
  // The lower lash: a fine line along the outer half only.
  float lower = .052 * smoothstep(-.05, .75, outer) * smoothstep(.02, -.30, eye.y);
  paint = mix(paint, mix(ink, tone * .30, .35), smoothstep(1. - lower - fwidth(edge), 1. - lower + fwidth(edge), edge) * step(.004, lower));
  // In dim light the eyes darken less than the face, so they stay the liveliest part of it.
  gl_FragColor = vec4(paint * mix(vec3(1.), airTint, .6), 1.);
  #include <colorspace_fragment>
}`;

export function makeFinalEye(kind, color, side) {
  const size = kind.iris ?? kind.pupil * 1.30;
  const tone = new THREE.Color(kind.iris ? color : 0x382e2e);
  const material = new THREE.ShaderMaterial({
    vertexShader, fragmentShader,
    uniforms: {
      tone: { value: tone },
      honey: { value: tone.clone().multiplyScalar(3.0).lerp(new THREE.Color(0xffc98a), .2) },
      airTint: atmosphere.tint,
      white: { value: new THREE.Color(kind.dark ? 0x4a3841 : 0xfff5ed) },
      gaze: { value: new THREE.Vector2() },
      radius: { value: new THREE.Vector2(Math.min(.87, size * 1.015), Math.min(1.08, size * 1.27)) },
      pupil: { value: Math.min(.78, kind.pupil / size * 1.04) },
      lash: { value: kind.line || kind.lashes ? .17 : .115 },
      sparkle: { value: kind.sparkle ? 1 : 0 }, side: { value: side },
    },
  });
  material.userData.owned = true;
  const group = new THREE.Group();
  const { geometry, lashes } = paintedLens(kind, side);
  group.add(new THREE.Mesh(geometry, material));
  if (lashes) group.add(new THREE.Mesh(lashes, lashInk));
  group.rotation.z = side * (kind.tilt || 0);
  return { group, gaze: material.uniforms.gaze.value };
}

// A pressure-tapered stroke follows the curved face from the nose to the temple.
const strokes = new Map();
function stroke(key, side, span, thickness, height, split) {
  if (strokes.has(key)) return strokes.get(key);
  const positions = [], indices = [];
  const sections = 32, facets = 8;
  for (let i = 0; i <= sections; i++) {
    const u = i / sections, x = 2*u - 1;
    const press = Math.sin(u * Math.PI) ** .46 * (1.22 - .46*u);
    for (let j = 0; j < facets; j++) {
      const a = j * Math.PI*2 / facets;
      positions.push(side * x * span, height(u) + Math.cos(a) * thickness * press,
        .012 - .024*x*x + Math.sin(a) * thickness * press * .64);
      if (i && !(split && i >= 22 && i <= 24)) {
        const k = i*facets + j, n = i*facets + (j+1)%facets;
        if (side > 0) indices.push(k-facets, n, k, k-facets, n-facets, n);
        else indices.push(k-facets, k, n, k-facets, n, n-facets);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  strokes.set(key, geometry);
  return geometry;
}
export function makeBrow(shape, side, tone) {
  const [inner, middle, outer] = shape.a;
  const curve = u => (1-u)*inner + u*outer + 4*u*(1-u)*(middle - (inner+outer)/2);
  const key = [side, shape.l, shape.t, ...shape.a, Boolean(shape.slit)].join('/');
  return new THREE.Mesh(stroke(key, side, shape.l * 1.08, shape.t * .96, curve, shape.slit), tone);
}

const lashInk = new THREE.MeshBasicMaterial({ color: 0x462e31, side: THREE.DoubleSide });
export function makeLid(side, happy) {
  // Sized for the large eyes: a smiling eye is a full, bold arc.
  const arch = happy ? .072 : -.026;
  const line = stroke('lid/' + side + '/' + happy, side, happy ? .168 : .16, happy ? .022 : .014,
    u => arch * Math.sin(u*Math.PI) + .007*u, false);
  const lid = new THREE.Mesh(line, lashInk);
  lid.position.set(0, happy ? -.008 : .012, .032);
  return lid;
}
