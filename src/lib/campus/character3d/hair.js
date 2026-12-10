/* eslint-disable */
// Generated from public/dev/avatar-best/hair.js by scripts/sync-character3d.cjs. Edit that file, then run the script.
import * as THREE from 'three';
import { sculptGptHair } from './hair-base.js';

const { PI, sin, cos, abs, exp } = Math;
const { smoothstep, lerp } = THREE.MathUtils;
const shapes = new Map();
const brimmed = new Set(['beret', 'beanie', 'bucket', 'cap', 'ikseongwan', 'sillaHelm',
  'jeonrip', 'pompom', 'frog', 'duck', 'strawberry', 'tigerCap', 'strawHat', 'witch', 'santa']);
const lowCuff = new Set(['beanie', 'pompom', 'frog', 'duck', 'strawberry', 'tigerCap', 'santa']);

// The cutting line goes from the nape, across the brow, and back to the nape.
// Heights are in head radii. The bob tucks behind one ear, and the wolf has a longer nape.
const cuts = {
  bob: [[-PI,-.82],[-2.70,-.91],[-2.49,-.78],[-2.17,-.94],[-1.83,-.80],[-1.44,-.86],
    [-1.13,-.67],[-.93,-.48],[-.77,-.16],[-.62,.03],[-.44,.18],[-.30,.34],
    [-.22,.27],[-.11,.12],[.005,.025],[.13,.04],[.28,.22],[.40,.27],
    [.59,.10],[.79,-.04],[.95,-.43],[1.16,-.66],[1.40,-.79],[1.69,-.85],
    [1.96,-.74],[2.26,-.93],[2.51,-.79],[2.77,-.92],[PI,-.82]],
  comma: [[-PI,-.43],[-2.32,-.46],[-1.78,-.36],[-1.46,-.13],[-1.28,-.24],[-1.12,.17],
    [-.80,.45],[-.59,.54],[-.44,.58],[-.28,.40],[-.12,.27],[.02,.23],[.13,.28],
    [.23,.60],[.35,.66],[.56,.52],[.86,.38],[1.16,.20],[1.36,-.17],[1.61,-.04],[2.05,-.38],[PI,-.43]],
  wolf: [[-PI,-1.12],[-2.83,-1.02],[-2.55,-1.18],[-2.24,-.88],[-2.00,-1.08],[-1.70,-.65],[-1.50,-.83],
    [-1.29,-.35],[-1.13,-.49],[-.94,.04],[-.77,.18],[-.65,.15],[-.40,.38],[-.28,.31],
    [-.08,.48],[.09,.63],[.28,.44],[.45,.35],[.55,.40],[.82,.14],[1.02,-.34],
    [1.17,-.20],[1.42,-.71],[1.59,-.54],[1.87,-.98],[2.08,-.77],[2.44,-1.12],[2.78,-.98],[PI,-1.12]],
};

function rimHeight(cut, angle) {
  const knots = cuts[cut];
  let i = 0;
  while (i < knots.length - 2 && angle > knots[i + 1][0]) i++;
  const [a, y] = knots[i], [b, z] = knots[i + 1];
  const slope = (z - y) / (b - a);
  // A monotone Hermite interpolant rounds a change of direction without overshooting a point.
  const tangent = (m, n) => m * n > 0 ? 2 * m * n / (m + n) : 0;
  const before = i ? (y - knots[i - 1][1]) / (a - knots[i - 1][0]) : 0;
  const after = i + 2 < knots.length ? (knots[i + 2][1] - z) / (knots[i + 2][0] - b) : 0;
  const t = (angle - a) / (b - a);
  return lerp(y, z, t * t * (3 - 2 * t))
    + (b - a) * t * (1 - t) * ((1 - t) * tangent(before, slope) - t * tangent(slope, after));
}

function hairSurface(cut, a, latitude, tucked) {
  const h = latitude < PI / 2 ? cos(latitude) : PI / 2 - latitude;
  const drop = Math.max(0, -h), front = .5 + .5 * cos(a);
  const lift = smoothstep(latitude, .25, 1.04);
  const sweep = cut === 'comma' ? -.91 : .88;
  const flow = a + sweep * Math.max(h, 0) ** 1.25 * (.84 + .36 * cos(a)) + .12 * sin(2 * a + .5) + .11 * drop;
  const count = cut === 'wolf' ? 12 : 9;
  const groove = .5 + .5 * cos(count * flow + .3 * sin(3 * flow));
  const notch = exp(-((a - (cut === 'wolf' ? .09 : .29) - .48 * (h - .7)) ** 2) / .008)
    * smoothstep(h, .36, .70) * (1 - smoothstep(h, .91, .997));
  let radius = h > 0 ? sin(latitude) : 1;
  if (cut === 'comma') radius *= 1 - .35 * drop ** 1.65;
  else if (cut === 'wolf') radius *= 1 - .27 * Math.min(drop, 1) ** 1.65 + .13 * smoothstep(drop, .49, 1.12);
  else radius *= 1 + .015 * sin(Math.min(drop / .88, 1) * PI) ** 2 - .45 * drop ** 2.15;
  if (cut === 'wolf') radius += .092 * exp(-((abs(a) - 1.61) ** 2) / .13 - ((h + .21) ** 2) / .039);
  if (cut === 'bob' && a < 0) radius += .075 * exp(-((a + 1.64) ** 2) / .14 - ((h + .21) ** 2) / .035);
  const wave = lift * (.008 * sin(count * flow - .45) - .013 * groove ** 3) - .017 * notch;
  const volume = 1.085 + wave + .024 * front * exp(-((h - .50) ** 2) / .085);
  const angle = a - sin(a) * .12 * drop * front;
  let x = .84 * radius * volume * sin(angle);
  let z = .78 * radius * volume * cos(angle) - .014;
  let y = .74 * h * (h > 0 ? 1.103 + wave : 1) + .012;
  if (tucked) {
    const fold = tucked === 'low' ? smoothstep(y, .09, .32) : smoothstep(y, .42, .78);
    x *= 1 - .14 * fold;
    z = (z + .03) * (1 - .14 * fold) - .03;
    y -= .057 * fold;
  }
  const shade = lift * (.024 * (1 - groove) ** 2 - .145 * groove ** 4)
    + .027 * exp(-((h - .61 + .08 * sin(a + .25)) ** 2) / .023) - .045 * drop - .10 * notch;
  return { x, y, z, shade };
}

function cutGeometry(cut, tucked) {
  const key = cut + tucked;
  if (shapes.has(key)) return shapes.get(key);
  const columns = 108, rows = 34, positions = [], shades = [], indices = [], outerNormals = [];
  const top = hairSurface(cut, 0, 0, tucked);
  positions.push(top.x, top.y, top.z); shades.push(top.shade);
  const ring = (row, column) => 1 + row * columns + column % columns;
  const rolledEdge = [[.992,-.007], [.977,-.012], [.955,-.012], [.928,-.006], [.869,.009], [.811,.031]];
  for (let j = 0; j < columns; j++) {
    const a = 2 * PI * j / columns - PI;
    const height = rimHeight(cut, a);
    const end = Math.acos(Math.max(0, height)) + Math.max(0, -height);
    for (let i = 0; i < rows + rolledEdge.length; i++) {
      const t = Math.min(1, (i + 1) / rows);
      const latitude = t < .43 ? .68 * t / .43 : lerp(.68, end, (t - .43) / .57);
      const p = hairSurface(cut, a, latitude, tucked);
      if (i >= rows) {
        const [scale, offset] = rolledEdge[i - rows];
        p.x *= scale; p.z *= scale; p.y += offset; p.shade -= .22;
      }
      // Store complete rings contiguously so neighbours share a normal around the back.
      const k = ring(i, j);
      positions[k * 3] = p.x; positions[k * 3 + 1] = p.y; positions[k * 3 + 2] = p.z;
      shades[k] = p.shade;
      // Using the surface derivatives keeps the highlight continuous across the rapidly
      // changing number of vertices per centimetre adjacent to the forehead opening.
      if (i < rows - 1) {
        const l = hairSurface(cut, a, latitude - .002, tucked), r = hairSurface(cut, a, latitude + .002, tucked);
        const u = hairSurface(cut, a - .002, latitude, tucked), v = hairSurface(cut, a + .002, latitude, tucked);
        const normal = new THREE.Vector3(r.x-l.x, r.y-l.y, r.z-l.z)
          .cross(new THREE.Vector3(v.x-u.x, v.y-u.y, v.z-u.z)).normalize();
        outerNormals[k] = normal;
      }
      const next = j + 1;
      if (i === 0) indices.push(0, k, ring(i, next));
      else {
        const prev = ring(i - 1, j), prevNext = ring(i - 1, next);
        indices.push(prev, k, prevNext, prevNext, k, ring(i, next));
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('shade', new THREE.Float32BufferAttribute(shades, 1));
  g.setIndex(indices);
  g.computeVertexNormals();
  g.attributes.normal.setXYZ(0,0,1,0);
  outerNormals.forEach((n,k) => g.attributes.normal.setXYZ(k,n.x,n.y,n.z));
  shapes.set(key, g);
  return g;
}

// The roots begin inside the shell. The strand follows the head in angle and height,
// then leaves the cutting line so a wisp can curl back over the cheek in profile.
const strands = {
  bob: [
    { width: .191, depth: .052, path: [[-.26,.95,-.052],[-.24,.76,-.025],[-.17,.52,-.010],
      [-.06,.29,.016],[.04,.09,.035],[.055,-.05,.036],[-.005,-.155,.033],[-.14,-.207,.018]] },
    { width: .145, depth: .044, path: [[-.26,.92,-.056],[-.41,.70,-.025],[-.52,.44,.004],
      [-.63,.23,.018],[-.79,.035,.024],[-.87,-.22,.018],[-.82,-.36,.009]] },
    { width: .125, depth: .068, path: [[-1.24,.48,-.072],[-1.11,.22,-.009],[-1.04,-.03,.015],
      [-1.04,-.32,.030],[-1.00,-.51,.046],[-.92,-.61,.052],[-.79,-.65,.044],[-.67,-.62,.021]] },
    { width: .142, depth: .055, path: [[1.33,.49,-.066],[1.21,.21,-.014],[1.12,-.02,.018],
      [1.10,-.27,.034],[1.04,-.49,.047],[.91,-.62,.043],[.75,-.64,.024]] },
    { width: .145, depth: .049, path: [[.14,.91,-.055],[.27,.71,-.025],[.40,.48,-.010],
      [.55,.29,.013],[.72,.12,.027],[.88,.02,.023],[1.00,-.045,.010]] },
    ...[-1,1].flatMap(side => [1.63,2.34,2.92].map(angle => ({
      width: .155, depth: .049, path: [
        [side*(angle-.30),.69,-.047],[side*(angle-.20),.37,-.025],[side*angle,.06,-.006],
        [side*(angle+.08),-.30,.017],[side*(angle+.07),-.58,.025],
        [side*(angle-.04),-.75,.035],[side*(angle-.27),-.82-.09*Math.cos(2*angle),.045],
      ],
    }))),
  ],
  comma: [
    { width: .135, depth: .041, path: [[-.86,.88,-.043],[-.67,.70,-.012],[-.52,.56,.006],
      [-.36,.42,.024],[-.14,.31,.036],[.013,.225,.040],[.058,.145,.023],[-.013,.102,.010],[-.095,.129,-.001]] },
    { width: .101, depth: .027, path: [[.18,.90,-.048],[.39,.77,-.028],[.59,.63,-.015],
      [.83,.48,.005],[1.02,.36,.005],[1.15,.22,-.015]] },
  ],
  wolf: [
    { width: .082, depth: .042, path: [[.02,.86,-.038],[-.12,.66,-.016],[-.30,.49,.006],
      [-.48,.39,.017],[-.59,.27,.021],[-.61,.17,-.008]] },
    { width: .118, depth: .065, path: [[-1.25,.48,-.057],[-1.17,.19,-.017],[-1.11,-.06,.012],
      [-1.13,-.26,.036],[-1.18,-.43,.061],[-1.35,-.55,.080],[-1.47,-.55,.105]] },
    { width: .113, depth: .060, path: [[1.25,.42,-.058],[1.15,.13,-.012],[1.10,-.11,.026],
      [1.13,-.30,.042],[1.24,-.43,.070],[1.38,-.45,.093]] },
  ],
};

function strandGeometry(cut, number, tucked) {
  const key = cut + '-strand-' + number + tucked;
  if (shapes.has(key)) return shapes.get(key);
  const { width, depth, path } = strands[cut][number];
  const curve = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p)));
  function point(t) {
    const v = curve.getPoint(t);
    const latitude = Math.acos(Math.max(0, v.y)) + Math.max(0, -v.y);
    const p = hairSurface(cut, v.x, latitude, tucked);
    const normal = new THREE.Vector3(sin(v.x), Math.max(-.19, v.y), cos(v.x)).normalize();
    return new THREE.Vector3(p.x, p.y, p.z).addScaledVector(normal, v.z);
  }
  const positions = [], shades = [], indices = [], rows = 32, sides = 14;
  for (let i = 0; i <= rows; i++) {
    const t = i / rows, p = point(t);
    const tangent = point(Math.min(1,t+.001)).sub(point(Math.max(0,t-.001))).normalize();
    const side = tangent.clone().cross(new THREE.Vector3(p.x, Math.max(-.17,p.y), p.z)).normalize();
    const outward = side.clone().cross(tangent);
    const taper = Math.max(.009, sin(PI * t ** .88) ** .73);
    for (let j = 0; j < sides; j++) {
      const phi = 2 * PI * j / sides;
      const v = p.clone().addScaledVector(side, width * taper * cos(phi))
        .addScaledVector(outward, depth * taper * sin(phi));
      positions.push(v.x,v.y,v.z);
      shades.push((.023 * Math.max(0,sin(phi)) - .089 * abs(cos(phi)) ** 3) * taper);
      if (i < rows) {
        const a = i * sides + j, b = i * sides + (j + 1) % sides;
        indices.push(a, a + sides, b, b, a + sides, b + sides);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('shade', new THREE.Float32BufferAttribute(shades,1));
  g.setIndex(indices); g.computeVertexNormals();
  shapes.set(key,g);
  return g;
}

function plumBarrette(s, helpers) {
  const a = .91, h = .52;
  const { x, y, z } = hairSurface('bob', a, Math.acos(h), false);
  const center = new THREE.Vector3(x, y, z);
  const normal = new THREE.Vector3(sin(a) / .84, h / (.74 * Math.sqrt(1 - h * h)), cos(a) / .78).normalize();
  const across = new THREE.Vector3(cos(a), 0, -sin(a)).normalize();
  const up = normal.clone().cross(across).normalize();
  across.crossVectors(up, normal).normalize();
  const plane = new THREE.Matrix4().makeBasis(across, up, normal);
  const at = (u, v, d) => center.clone().addScaledVector(across, u).addScaledVector(up, v).addScaledVector(normal, d).toArray();
  const turn = angle => new THREE.Euler().setFromRotationMatrix(plane.clone().multiply(new THREE.Matrix4().makeRotationZ(angle))).toArray();
  const gold = 0xb98b51;
  s.add(helpers.tube([at(-.12,-.052,.008), at(0,0,.026), at(.146,.073,.006)], .014, 10), gold, undefined, undefined, undefined, 'metal');
  for (let i = 0; i < 5; i++) {
    const t = i * PI * .4 + .20;
    s.add(helpers.ball(14, 10), 0xffe9d7, at(-.025 - .043 * sin(t), -.009 + .043 * cos(t), .033),
      [.034,.051,.019], turn(t), 'enamel');
  }
  s.add(helpers.ball(12, 8), gold, at(-.025,-.008,.053), [.027,.027,.021], turn(0), 'metal');
  s.add(helpers.ball(14, 10), 0x77b4a4, at(.088,.053,.025), [.030,.063,.017], turn(-1.10), 'enamel');
}

// A doubled strip has a soft central fold and a notched end. Its knot follows the existing plait tie.
function ribbonTail(side, outside) {
  const key = 'daenggi' + side + outside;
  if (shapes.has(key)) return shapes.get(key);
  const pos = [], indices = [], shades = [], rows = 13, columns = 8;
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    for (let j = 0; j < columns; j++) {
      const phi = 2 * PI * j / columns, w = cos(phi);
      const fall = (outside ? .32 : .27) * t - (1 - abs(w)) * .044 * t ** 8;
      const width = .021 + .025 * smoothstep(t, 0, .55);
      const drift = outside ? .17 : -.061;
      const x = side * (.695 + drift * t + (outside ? .028 : -.025) * sin(PI * t)) + width * w;
      const y = -1.325 - fall;
      const z = .303 + (outside ? .075 : .091) * sin(t * 2.23) + .023 * w * sin(t * 3)
        + .012 * sin(phi) + .011 * (1 - abs(w));
      pos.push(x,y,z); shades.push(.045 * (1 - abs(w)) - .12 * Math.max(0,-sin(phi)));
      if (i < rows) {
        const v = i * columns + j, n = i * columns + (j + 1) % columns;
        indices.push(v, n, v + columns, n, n + columns, v + columns);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('shade', new THREE.Float32BufferAttribute(shades,1));
  g.setIndex(indices); g.computeVertexNormals();
  shapes.set(key,g);
  return g;
}

export function sculptFinalHair(s, look, helpers) {
  if (cuts[look.hair]) {
    const tucked = lowCuff.has(look.hat) ? 'low' : brimmed.has(look.hat) ? 'high' : '';
    s.add(cutGeometry(look.hair, tucked), look.hairColor, undefined, undefined, undefined, 'hair');
    for (let i = 0; i < strands[look.hair].length; i++) {
      s.add(strandGeometry(look.hair, i, tucked), look.hairColor, undefined, undefined, undefined, 'hair');
    }
    if (look.hair === 'bob' && !look.hat) plumBarrette(s, helpers);
    return true;
  }
  const built = sculptGptHair(s, look, helpers);
  if (look.hair === 'braids') {
    const color = new THREE.Color(look.palette.accent);
    const lining = color.clone().lerp(new THREE.Color(0xffd9bb), .24);
    for (const side of [-1, 1]) {
      s.add(ribbonTail(side, false), lining, undefined, undefined, undefined, 'cloth');
      s.add(ribbonTail(side, true), color, undefined, undefined, undefined, 'cloth');
      s.add(helpers.ball(12, 8), color, [.695 * side,-1.33,.321], [.052,.043,.036], [0,0,-.24 * side], 'cloth');
    }
  }
  return built;
}
