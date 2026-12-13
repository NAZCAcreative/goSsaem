/* eslint-disable */
// Generated from public/dev/avatar-best/hair-base.js by scripts/sync-character3d.cjs. Edit that file, then run the script.
import * as THREE from 'three';

const radius = new THREE.Vector3(.84, .74, .78);

/** Angles start at the nose. Height is measured in head radii. */
export function facePoint(faceFn, angle, height, out = 1) {
  const h = Math.max(-1, Math.min(1, height));
  const [width, depth] = h < 0 && faceFn ? faceFn(-h, Math.sin(-h * Math.PI)) : [1, 1];
  const ring = Math.sqrt(1 - h * h) * out;
  return [Math.sin(angle) * radius.x * ring * width, h * radius.y * out, Math.cos(angle) * radius.z * ring * depth];
}

const cheeksMaterial = new THREE.MeshPhysicalMaterial({
  vertexColors: true, transparent: true, depthWrite: false, roughness: .7,
  sheen: .25, sheenRoughness: .65, sheenColor: 0xffc2ae,
});

const noses = new Map();
function noseGeometry(face) {
  if (noses.has(face)) return noses.get(face);
  const steps = 16, positions = [], surfaceNormals = [], blends = [], indices = [];
  for (let row = 0; row <= steps; row++) for (let col = 0; col <= steps; col++) {
    const u = col / steps * 2 - 1, v = row / steps * 2 - 1;
    const width = .105 - Math.max(0, v) * .03;
    const angle = width * u, height = -.282 + .118 * v;
    const [x, y, z] = facePoint(face, angle, height);
    // The bridge and wings grow out of the cheek plane; the patch sinks into it
    // around the edges, so the tip reads as part of the sculpt in profile too.
    const falloff = Math.max(0, 1 - u * u - v * v);
    positions.push(x, y, z - .009 + .031 * falloff ** 2 * (1 - .55 * v));
    surfaceNormals.push(skinNormal(face, angle, height));
    blends.push(.66 * THREE.MathUtils.smoothstep(falloff, .05, .65));
    if (row < steps && col < steps) {
      const i = row * (steps + 1) + col, up = i + steps + 1;
      indices.push(i, i + 1, up, i + 1, up + 1, up);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const normals = geometry.attributes.normal, relief = new THREE.Vector3();
  for (let i = 0; i < normals.count; i++) {
    const blended = surfaceNormals[i].lerp(relief.fromBufferAttribute(normals, i), blends[i]).normalize();
    normals.setXYZ(i, blended.x, blended.y, blended.z);
  }
  noses.set(face, geometry);
  return geometry;
}

function skinNormal(face, angle, height) {
  const tangent = (a, h, b, j) => new THREE.Vector3(...facePoint(face, a, h))
    .sub(new THREE.Vector3(...facePoint(face, b, j)));
  return tangent(angle + .002, height, angle - .002, height)
    .cross(tangent(angle, height + .002, angle, height - .002)).normalize();
}

function cheekGeometry(face, skin) {
  const ringCount = 6, segments = 24, positions = [], normals = [], colors = [], indices = [];
  const deep = 1 - THREE.MathUtils.smoothstep(skin.r, .12, .75);
  const rose = new THREE.Color().setRGB(Math.min(1, skin.r * (1.22 + .22 * deep) + .03 * deep),
    skin.g * .50 + .014 * deep, skin.b * .62 + .012 * deep);
  for (const side of [-1, 1]) {
    const first = positions.length / 3;
    for (let row = 0; row <= ringCount; row++) {
      const r = row / ringCount;
      const alpha = .69 * (1 - THREE.MathUtils.smoothstep(r, .05, 1));
      for (let col = 0; col < segments; col++) {
        const a = 2 * Math.PI * col / segments;
        const x = r * Math.cos(a), y = r * Math.sin(a);
        const angle = side * (.73 + .255 * x), height = -.39 + .112 * y + .029 * x;
        positions.push(...facePoint(face, angle, height, 1.008));
        normals.push(...skinNormal(face, angle, height).toArray());
        colors.push(rose.r, rose.g, rose.b, alpha);
        if (row < ringCount) {
          const i = first + row * segments + col;
          const next = first + row * segments + (col + 1) % segments;
          if (side < 0) indices.push(i, next, i + segments, next, next + segments, i + segments);
          else indices.push(i, i + segments, next, next, i + segments, next + segments);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  g.setIndex(indices);
  g.userData.owned = true;
  return g;
}

export function addGptFaceDetails(rig) {
  const skin = new THREE.Color(rig.skin);
  const blush = new THREE.Mesh(cheekGeometry(rig.faceShape, skin), cheeksMaterial);
  blush.name = 'cheek colour';
  blush.receiveShadow = true;
  rig.head.add(blush);
  rig.skull.add(noseGeometry(rig.faceShape), skin, undefined, undefined, undefined, 'skin');
}

/** A flattened, tapered lock. Its wide face stays tangent to the head as it rounds the temple. */
function clayLock(curve, width, depth, taperAt) {
  const rows = 24, sides = 18, positions = [], uvs = [], shades = [], indices = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows, p = curve.getPoint(t), tangent = curve.getTangent(t).normalize();
    const outward = new THREE.Vector3(p.x / radius.x, Math.max(-.18, p.y) / radius.y, p.z / radius.z).normalize();
    const across = tangent.clone().cross(outward).normalize();
    const top = across.clone().cross(tangent).normalize();
    const taper = taperAt ? taperAt(t) : Math.max(.008, Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(t, .84))), .61));
    for (let j = 0; j < sides; j++) {
      const phase = j * Math.PI * 2 / sides;
      const flank = Math.cos(phase);
      const ridge = Math.cos(13 * flank + .46 * Math.sin(t * 5)) * Math.sin(phase) ** 2;
      const v = p.clone().addScaledVector(across, width * taper * flank)
        .addScaledVector(top, depth * taper * Math.sin(phase) * (1 + .12 * ridge));
      positions.push(v.x, v.y, v.z);
      uvs.push(j / sides, t);
      const topLight = Math.max(0, Math.sin(phase));
      shades.push((.04 * topLight ** 4 - .11 * (1 - topLight) + .042 * ridge) * taper);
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
    const shades = g.getAttribute('shade'), uv = g.getAttribute('uv');
    for (let i = 0; i < shades.count; i++) {
      const a = (uv.getX(i) / 3 - .5) * 2 * Math.PI, t = uv.getY(i) / 3;
      const flow = a + (parameters.tilt ?? 0) + .38 * Math.sin(a + .3) * (1 - t) + .19 * t * t;
      const valley = Math.max(0, Math.cos(flow * 14)) ** 5;
      const sheen = Math.max(0, Math.cos(flow * 14 - 1.18)) ** 3;
      const visible = THREE.MathUtils.smoothstep(t, .06, .29);
      shades.setX(i, shades.getX(i) * .5 + visible * (.032 * sheen - .12 * valley));
    }
    sculpted.set(name, g);
  }
  s.add(g, color);
}

function blossomPin(s, look, h) {
  const metal = 0xc79a58, porcelain = 0xffe9d6;
  const jade = new THREE.Color(look.palette.accent).lerp(new THREE.Color(0x538b80), .5);
  const at = (a, y, lift = 1.126) => facePoint(null, a, y, lift);
  const stem = [at(.865, .35), at(1.055, .395), at(1.25, .47)];
  s.add(h.tube(stem, .015, 10), metal, undefined, undefined, undefined, 'metal');
  const a = 1.015, y = .39;
  for (let petal = 0; petal < 5; petal++) {
    const theta = petal * Math.PI * 2 / 5;
    const x = .046 * Math.sin(theta), up = .046 * Math.cos(theta);
    const position = at(a + x / .70, y + up / .74, 1.139);
    const rotation = new THREE.Euler(-.27, a, -theta, 'YXZ');
    s.add(h.ball(14, 9), porcelain, position, [.031, .048, .019], rotation.toArray(), 'enamel');
  }
  s.add(h.ball(12, 8), metal, at(a, y, 1.159), [.032, .032, .032], undefined, 'metal');
  s.add(h.ball(14, 9), jade, at(1.23, .448, 1.133), [.034, .067, .018], [-.18, 1.20, -.8], 'enamel');
}

function sweptBob(s, look, h) {
  const c = look.hairColor;
  const under = new THREE.Color(c).multiplyScalar(.87);
  shell(s, 'bob-base', under, { brow: .59, arch: .16, tilt: .14, drop: .74, hang: true, flare: .055, curl: .20,
    grooves: 9, depth: .019, twist: 2.2, part: .37, open: 1.12, fringe: .016 }, h);
  // A shell sets the silhouette; the edges of these overlapping leaves make the side part legible in profile.
  lock(s, 'bob-under', under, [[1.12, .96, 1.086], [.36, .871, 1.111], [-.20, .70, 1.12], [-.77, .54, 1.115], [-1.17, .2, 1.096], [-1.29, -.05, 1.06]], .148, .041, true);
  lock(s, 'bob-sweep', c, [[.72, .955, 1.10], [.31, .80, 1.13], [-.09, .59, 1.13], [-.51, .38, 1.14], [-.93, .24, 1.12], [-1.10, .08, 1.10]], .184, .068, true);
  lock(s, 'bob-short', c, [[.63, .93, 1.085], [.55, .80, 1.12], [.64, .65, 1.125], [.86, .48, 1.12], [1.08, .34, 1.1]], .141, .047, true);
  lock(s, 'bob-outer', c, [[.92, .93, 1.09], [1.24, .78, 1.11], [1.39, .48, 1.10], [1.54, .15, 1.08], [1.53, -.17, 1.09]], .158, .035, true);
  // The cut graduates towards the face. The turned-under tips sit forward of the jaw
  // and give the bob its crescent silhouette when the student turns around.
  lock(s, 'bob-left', c, [[-.70,.41,.43],[-.81,.13,.47],[-.84,-.14,.45],[-.78,-.37,.49],
    [-.62,-.52,.50],[-.53,-.48,.47]], .164, .095);
  lock(s, 'bob-right', c, [[.74,.30,.42],[.83,.06,.43],[.84,-.18,.40],[.76,-.38,.47],
    [.63,-.43,.49]], .139, .085);
  lock(s, 'bob-wisp', c, [[-.24,.59,1.125],[-.39,.45,1.15],[-.57,.33,1.151],[-.71,.22,1.12],[-.73,.13,1.07]], .061, .037, true);
  if (!look.hat) blossomPin(s, look, h);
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

function commaFringe(s, look, h) {
  const c = look.hairColor;
  const under = new THREE.Color(c).multiplyScalar(.83);
  shell(s, 'comma-base', under, { brow: .52, arch: .14, tilt: .16, drop: .61,
    grooves: 11, depth: .021, twist: -2.4, part: -.34, fringe: .035 }, h);
  // The long lock changes direction at the brow; the lower pointed end forms the comma.
  lock(s, 'comma-hook', c, [[-1.02,.89,1.09],[-.89,.72,1.138],[-.74,.54,1.145],[-.54,.414,1.148],
    [-.28,.345,1.149],[-.095,.278,1.153],[-.018,.197,1.142],[-.055,.127,1.127],[-.14,.132,1.096]], .132, .055, true);
  lock(s, 'comma-crown', c, [[-.68,.96,1.08],[-.23,.84,1.15],[.30,.69,1.165],[.75,.56,1.15],
    [1.16,.37,1.10],[1.34,.12,1.07]], .193, .08, true);
  lock(s, 'comma-temple', c, [[-.38,.97,1.08],[.32,.91,1.12],[.82,.78,1.135],[1.22,.53,1.12],
    [1.55,.18,1.09]], .153, .044, true);
}

export function addPlaits(s, look, h) {
  const c = look.hairColor;
  for (const side of [-1, 1]) {
    const key = side < 0 ? 'left' : 'right';
    // A plait alternates over and under at each crossing. A figure-eight path and three
    // offset phases give both sides a herringbone pattern instead of a stack of beads.
    for (let strand = 0; strand < 3; strand++) {
      const id = 'plait-' + key + strand;
      let shape = sculpted.get(id);
      if (!shape) {
        const curve = {
          getPoint(t) {
            const phase = t * Math.PI * 4.3 + strand * 2 * Math.PI / 3;
            // All three roots start together beneath the hair behind the ear.
            // Let the first crossing open gradually as it clears the nape.
            const taper = (1 - .4 * t) * THREE.MathUtils.smoothstep(t, 0, .26);
            return new THREE.Vector3(
              side * (.79 + .082 * Math.sin(Math.PI * t) - .095 * t + .092 * taper * Math.sin(phase)),
              -.055 - 1.295 * t,
              -.25 + .526 * THREE.MathUtils.smoothstep(t, .05, .92) + .053 * taper * Math.sin(2 * phase));
          },
          getTangent(t) {
            return this.getPoint(Math.min(1, t + .001)).sub(this.getPoint(Math.max(0, t - .001)));
          },
        };
        shape = clayLock(curve, .079, .071, t => (1 - .36 * t) * (1 - .45 * THREE.MathUtils.smoothstep(t, .92, 1)));
        sculpted.set(id, shape);
      }
      s.add(shape, new THREE.Color(c).multiplyScalar([.76, 1.04, .91][strand]));
    }
    const end = [.695 * side, -1.34, .274];
    s.add(h.ring(.084, .031), look.palette.accent, end, [1, .83, 1], [Math.PI / 2, 0, 0], 'cloth');
    lock(s, 'braid-tail-' + key, c, [[.70 * side,-1.33,.275],[.69 * side,-1.40,.285],
      [.70 * side,-1.48,.295],[.75 * side,-1.55,.285]], .067, .056);
  }
}

const lowHats = new Set(['beanie', 'pompom', 'frog', 'duck', 'strawberry', 'tigerCap', 'santa', 'mulsugeon','strawHat']);
const highHats = new Set(['beret', 'bucket', 'cap', 'sailorCap', 'ikseongwan', 'sillaHelm',
  'gat', 'jeonrip', 'samo', 'bokdu', 'yugeon', 'witch', 'sangmo', 'chorip', 'gokkal']);

export function hatFit(hat) {
  return lowHats.has(hat) ? 'low' : highHats.has(hat) ? 'high' : '';
}

// Compress only the volume outside the scalp ellipsoid. The radial mapping stays
// increasing, so bangs remain above their base and the cutout around the face stays open.
export function tuckedHairScale(x, y, z, fit) {
  const fold = fit === 'high' ? THREE.MathUtils.smoothstep(y, .42, .68) :
    fit === 'low' ? THREE.MathUtils.smoothstep(y,-.035,.14) : THREE.MathUtils.smoothstep(y,.09,.32);
  if (!fold) return 1;
  const distance = Math.hypot(x / radius.x, y / radius.y, z / radius.z);
  if (fit === 'crest' || fit === 'low') return 1 - .97 * fold * Math.max(0, 1 - 1.027 / distance);
  return 1 - .76 * fold * Math.max(0, 1 - 1.035 / distance);
}

export function tuckUnderHat(sculpt, fit) {
  // Sculpt owns a transformed clone of each piece. Tuck only the volume above the
  // brim, leaving loose side locks, plaits and the reusable sculpt templates intact.
  for (const piece of sculpt.parts.get('hair') ?? []) {
    const p = piece.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const scale = tuckedHairScale(x, y, z, fit);
      if (scale !== 1) p.setXYZ(i, x * scale, y * scale, z * scale);
    }
    piece.computeVertexNormals();
  }
}

export function sculptGptHair(s, look, helpers) {
  if (look.hair === 'bob') sweptBob(s, look, helpers);
  else if (look.hair === 'long') partedLong(s, look, helpers);
  else if (look.hair === 'comma') commaFringe(s, look, helpers);
  else return false;
  const fit = hatFit(look.hat);
  if (fit) tuckUnderHat(s, fit);
  return true;
}
