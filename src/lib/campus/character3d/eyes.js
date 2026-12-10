/* eslint-disable */
// Generated from public/dev/avatar-best/eyes.js by scripts/sync-character3d.cjs. Edit that file, then run the script.
import * as THREE from 'three';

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
uniform vec3 tone, honey, white;
uniform vec2 gaze, radius;
uniform float pupil, lash, sparkle, side;
varying vec2 eye;
float filled(float d) { return 1. - smoothstep(1. - fwidth(d), 1. + fwidth(d), d); }
void main() {
  vec2 local = (eye - gaze - vec2(0., .065)) / radius;
  float r = length(local);
  float rim = smoothstep(.86, .99, r);
  float sun = smoothstep(-.23, .77, -local.y);
  vec3 dark = tone * .19 + vec3(.009, .005, .007);
  vec3 iris = mix(tone * .53, honey, sun);
  float crescent = filled(length((local - vec2(-.05,-.80))/vec2(.64,.31)));
  iris = mix(iris, honey + vec3(.11,.085,.10), crescent * .56);
  iris = mix(iris, dark, rim * .9);
  iris = mix(iris, dark * .63, filled(length((local - vec2(0.,.12)) / vec2(pupil,pupil*1.14))));
  vec3 sclera = white * (1. - .16 * smoothstep(.15, .95, eye.y));
  vec3 paint = mix(sclera, iris, filled(r));
  vec2 light = eye - vec2(-.115, .16) - .45*gaze;
  float key = filled(length(light / vec2(.224,.252)));
  float bounce = filled(length((local - vec2(.48, -.39)) / vec2(.096, .105)));
  paint = mix(paint, vec3(1., .985, 1.), max(key, bounce * (.83 + sparkle * .16)));
  float upper = smoothstep(-.16, .57, eye.y) * (lash + .045 * side * eye.x);
  float edge = length(eye);
  float outline = smoothstep(1. - upper - fwidth(edge), 1. - upper + fwidth(edge), edge);
  paint = mix(paint, vec3(.037, .019, .023), outline * smoothstep(-.02, .22, eye.y));
  gl_FragColor = vec4(paint, 1.);
  #include <colorspace_fragment>
}`;

export function makeFinalEye(kind, color, side) {
  const size = kind.iris ?? kind.pupil * 1.30;
  const tone = new THREE.Color(kind.iris ? color : 0x382e2e);
  const material = new THREE.ShaderMaterial({
    vertexShader, fragmentShader,
    uniforms: {
      tone: { value: tone },
      honey: { value: tone.clone().multiplyScalar(2.6).lerp(new THREE.Color(0xe9d6d9), .23) },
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
