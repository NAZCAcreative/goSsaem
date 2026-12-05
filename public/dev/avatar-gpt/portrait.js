import * as THREE from 'three';

const radius = new THREE.Vector3(.84, .74, .78);

/** Angles start at the nose. Height is measured in head radii. */
export function facePoint(faceFn, angle, height, out = 1) {
  const h = Math.max(-1, Math.min(1, height));
  const [width, depth] = h < 0 && faceFn ? faceFn(-h, Math.sin(-h * Math.PI)) : [1, 1];
  const ring = Math.sqrt(1 - h * h) * out;
  return [Math.sin(angle) * radius.x * ring * width, h * radius.y * out, Math.cos(angle) * radius.z * ring * depth];
}

const cheeksMaterial = new THREE.MeshBasicMaterial({
  vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
});
const nose = new THREE.SphereGeometry(1, 20, 12);

function cheekGeometry(face, skin) {
  const ringCount = 6, segments = 24, positions = [], colors = [], indices = [];
  const lightness = skin.r * .213 + skin.g * .715 + skin.b * .072;
  const rose = new THREE.Color(0xc57065).lerp(new THREE.Color(0xe78f88), Math.sqrt(lightness));
  for (const side of [-1, 1]) {
    const first = positions.length / 3;
    for (let row = 0; row <= ringCount; row++) {
      const r = row / ringCount;
      const alpha = .49 * (1 - THREE.MathUtils.smoothstep(r, .08, 1));
      for (let col = 0; col < segments; col++) {
        const a = 2 * Math.PI * col / segments;
        const x = r * Math.cos(a), y = r * Math.sin(a);
        positions.push(...facePoint(face, side * (.70 + .23 * x), -.395 + .107 * y + .023 * x, 1.008));
        colors.push(rose.r, rose.g, rose.b, alpha);
        if (row < ringCount) {
          const i = first + row * segments + col;
          const next = first + row * segments + (col + 1) % segments;
          indices.push(i, next, i + segments, next, next + segments, i + segments);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  g.setIndex(indices);
  g.userData.owned = true;
  return g;
}

export function addGptFaceDetails(rig) {
  const skin = new THREE.Color(rig.skin);
  const blush = new THREE.Mesh(cheekGeometry(rig.faceShape, skin), cheeksMaterial);
  blush.name = 'cheek colour';
  rig.head.add(blush);
  const noseTone = skin.clone().multiplyScalar(.965);
  rig.skull.add(nose, noseTone, facePoint(rig.faceShape, 0, -.29, 1.003), [.061, .046, .044], [0, 0, 0], 'skin');
}

/** A flattened, tapered lock. Its wide face stays tangent to the head as it rounds the temple. */
function clayLock(curve, width, depth) {
  const rows = 24, sides = 12, positions = [], uvs = [], shades = [], indices = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows, p = curve.getPoint(t), tangent = curve.getTangent(t).normalize();
    const outward = new THREE.Vector3(p.x / radius.x, Math.max(-.18, p.y) / radius.y, p.z / radius.z).normalize();
    const across = tangent.clone().cross(outward).normalize();
    const top = across.clone().cross(tangent).normalize();
    const taper = Math.max(.008, Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(t, .84))), .61));
    for (let j = 0; j < sides; j++) {
      const phase = j * Math.PI * 2 / sides;
      const v = p.clone().addScaledVector(across, width * taper * Math.cos(phase))
        .addScaledVector(top, depth * taper * Math.sin(phase));
      positions.push(v.x, v.y, v.z);
      uvs.push(j / sides, t);
      const light = Math.max(0, Math.cos(phase - 1.13));
      shades.push((.026 * light ** 5 - .033 * (1 - light)) * taper);
      if (i < rows) {
        const a = i * sides + j, b = i * sides + (j + 1) % sides;
        indices.push(a, a + sides, b, b, a + sides, b + sides);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('shade', new THREE.Float32BufferAttribute(shades, 1));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

const sculpted = new Map();
function lock(s, name, color, points, width, depth, polar = false) {
  let geometry = sculpted.get(name);
  if (!geometry) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    const path = polar ? {
      getPoint(t) {
        const p = curve.getPoint(t);
        return new THREE.Vector3(...facePoint(null, p.x, p.y, p.z));
      },
      getTangent(t) {
        return this.getPoint(Math.min(1, t + .001)).sub(this.getPoint(Math.max(0, t - .001)));
      },
    } : curve;
    geometry = clayLock(path, width, depth);
    sculpted.set(name, geometry);
  }
  s.add(geometry, color);
}

function backpackNape(g) {
  const pos = g.getAttribute('position'), uv = g.getAttribute('uv');
  const seam = new Map();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const a = Math.atan2(x / radius.x, -z / radius.z);
    const rear = 1 - THREE.MathUtils.smoothstep(Math.abs(a), 1.10, 1.68);
    const fall = THREE.MathUtils.clamp((.12 - y) / .55, 0, 1);
    const ends = THREE.MathUtils.smoothstep(Math.abs(a), .15, .99);
    const length = .225 + .42 * ends + .028 * Math.cos(11 * a + .35);
    pos.setXYZ(i, x * (1 - rear * fall ** 2 * (.28 - .18 * ends)),
      y - rear * fall ** 1.45 * length, z * (1 - rear * fall ** 2 * (.40 - .17 * ends)));
    if (uv.getX(i) === 0) seam.set(uv.getY(i), i);
  }
  g.computeVertexNormals();
  const normal = g.getAttribute('normal'), n = new THREE.Vector3(), other = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    if (uv.getX(i) !== 3) continue;
    const j = seam.get(uv.getY(i));
    n.fromBufferAttribute(normal, i).add(other.fromBufferAttribute(normal, j)).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
    normal.setXYZ(j, n.x, n.y, n.z);
  }
}

function shell(s, name, color, parameters, helpers, shape) {
  let g = sculpted.get(name);
  if (!g) {
    g = helpers.hairShell(parameters);
    if (shape) shape(g);
    const shades = g.getAttribute('shade');
    for (let i = 0; i < shades.count; i++) shades.setX(i, shades.getX(i) * .38);
    sculpted.set(name, g);
  }
  s.add(g, color);
}

function enamelPin(s, helpers, from, to, color) {
  const at = v => facePoint(null, v[0], v[1], 1.119);
  const start = at(from), end = at(to);
  const mid = at([(from[0] + to[0]) * .5, (from[1] + to[1]) * .5]);
  const r = .016;
  s.add(helpers.tube([start, mid, end], r, 7), color, [0, 0, 0], [1, 1, 1], [0, 0, 0], 'enamel');
  for (const p of [start, end]) s.add(helpers.ball(8, 6), color, p, [r, r, r], [0, 0, 0], 'enamel');
}

function sweptBob(s, look, h) {
  const c = look.hairColor;
  shell(s, 'bob-base', c, { brow: .57, arch: .14, tilt: .12, drop: .67, hang: true, flare: .04, curl: .17,
    grooves: 7, depth: .014, twist: 2.3, part: .37, open: 1.12, fringe: .025 }, h);
  lock(s, 'bob-sweep', c, [[.55, .89, 1.07], [.21, .75, 1.105], [-.19, .54, 1.115], [-.59, .34, 1.11], [-.91, .24, 1.075]], .143, .057, true);
  lock(s, 'bob-under', c, [[.30, .89, 1.065], [-.11, .74, 1.08], [-.58, .54, 1.093], [-.96, .31, 1.092], [-1.08, .02, 1.075]], .123, .054, true);
  lock(s, 'bob-short', c, [[.52, .85, 1.065], [.67, .67, 1.102], [.87, .48, 1.11], [1.04, .30, 1.09]], .113, .045, true);
  lock(s, 'bob-left', c, [[-.68, .37, .44], [-.79, .08, .38], [-.82, -.21, .35], [-.75, -.43, .41], [-.65, -.47, .44]], .121, .087);
  lock(s, 'bob-right', c, [[.69, .30, .46], [.80, .06, .37], [.81, -.19, .35], [.74, -.40, .41]], .10, .068);
  if (!look.hat) {
    const lightHair = new THREE.Color(c).getHSL({}).l > .47;
    enamelPin(s, h, [.91, .45], [1.28, .36], lightHair ? 0x9e554c : 0xf1b078);
    enamelPin(s, h, [.95, .32], [1.25, .245], lightHair ? 0x4e716d : 0xffe5bd);
  }
}

function partedLong(s, look, h) {
  const c = look.hairColor, backpack = look.bag === 'backpack';
  shell(s, backpack ? 'long-backpack' : 'long-base', c, { brow: .68, arch: .35, drop: backpack ? .60 : 1.45,
    hang: true, flare: .025, curl: .16, grooves: 8, depth: .019, twist: 1.1, part: -.07, open: 1.08, fringe: .022 },
    h, backpack ? backpackNape : undefined);
  for (const side of [-1, 1]) {
    const name = side < 0 ? 'left' : 'right';
    const fringe = [[-.08, .94, 1.054], [.31 * side, .73, 1.105], [.70 * side, .46, 1.105], [.99 * side, .19, 1.1], [1.13 * side, -.08, 1.07]];
    lock(s, 'curtain-' + name, c, fringe, side < 0 ? .136 : .155, .061, true);
    const points = [[.72 * side, .29, .45], [.82 * side, -.05, .37], [.81 * side, -.41, .38],
      [.72 * side, -.73, .43], [.64 * side, -.96, .47], [.69 * side, side < 0 ? -1.31 : -1.23, .41]];
    lock(s, 'shoulder-' + name, c, points, .164, .097);
    lock(s, 'outer-' + name, c, [[.79 * side, .1, .13], [.87 * side, -.28, .12], [.84 * side, -.56, .18],
      [.77 * side, -.88, .27], [.79 * side, -1.12, .25]], .105, .073);
    if (backpack) {
      lock(s, 'nape-' + name, c, [[.12 * side, .42, -.72], [.32 * side, .17, -.80],
        [.45 * side, -.17, -.72], [.50 * side, -.43, -.60], [.54 * side, -.63, -.49],
        [.53 * side, -.79, -.36]], .164, .058);
      lock(s, 'back-layer-' + name, c, [[.42 * side, .26, -.67], [.60 * side, -.08, -.62],
        [.67 * side, -.40, -.43], [.68 * side, -.69, -.33], [.59 * side, -.93, -.27],
        [.54 * side, -1.10, -.18]], .17, .077);
    }
  }
}

export function sculptGptHair(s, look, helpers) {
  if (look.hair === 'bob') sweptBob(s, look, helpers);
  else if (look.hair === 'long') partedLong(s, look, helpers);
  else return false;
  return true;
}
