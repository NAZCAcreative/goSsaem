/* eslint-disable */
// Generated from public/dev/avatar-best/hair.js by scripts/sync-character3d.cjs. Edit that file, then run the script.
import * as THREE from 'three';
import { addPlaits, hatFit, sculptGptHair, tuckedHairScale } from './hair-base.js';

const { PI, sin, cos, abs, exp } = Math;
const { smoothstep, lerp } = THREE.MathUtils;
const shapes = new Map();

// The cutting line goes from the nape, across the brow, and back to the nape.
// Heights are in head radii. The bob tucks behind one ear, and the wolf has a longer nape.
const cuts = {
  braids: [[-PI,-.64],[-2.87,-.625],[-2.56,-.53],[-2.27,-.47],[-2.01,-.56],[-1.82,-.45],
    [-1.67,-.22],[-1.53,.015],[-1.39,.04],[-1.22,-.015],[-1.09,.09],[-.86,.27],
    [-.59,.43],[-.27,.55],[.025,.61],[.31,.54],[.65,.39],[.90,.24],[1.10,.075],
    [1.23,-.025],[1.40,.035],[1.53,.012],[1.68,-.23],[1.84,-.46],
    [2.03,-.56],[2.29,-.47],[2.59,-.54],[2.87,-.625],[PI,-.64]],
  leafCut: [[-PI,-.69],[-2.64,-.76],[-2.30,-.58],[-2.03,-.65],[-1.67,-.34],[-1.48,-.41],
    [-1.27,-.17],[-1.10,-.27],[-.94,-.02],[-.76,.08],[-.56,.22],[-.34,.44],[-.10,.64],
    [.035,.68],[.25,.35],[.51,.12],[.77,-.02],[.96,-.21],[1.16,-.10],[1.36,-.36],
    [1.54,-.29],[1.82,-.48],[2.04,-.64],[2.36,-.57],[2.70,-.75],[PI,-.69]],
  ivyLeague: [[-PI,-.28],[-2.4,-.25],[-1.85,-.065],[-1.60,.10],[-1.38,.07],[-1.26,-.08],
    [-1.17,.20],[-.94,.39],[-.72,.49],[-.42,.60],[-.08,.70],[.27,.76],[.53,.66],
    [.81,.52],[1.07,.32],[1.23,-.06],[1.38,.08],[1.58,.12],[1.86,-.045],[2.45,-.25],[PI,-.28]],
  frenchCrop: [[-PI,-.36],[-2.45,-.31],[-1.91,-.18],[-1.60,.08],[-1.37,.045],[-1.22,-.12],
    [-1.10,.14],[-.93,.24],[-.74,.26],[-.56,.19],[-.41,.27],[-.23,.205],[-.06,.28],
    [.13,.205],[.33,.24],[.51,.18],[.69,.25],[.85,.22],[1.05,.16],[1.21,-.10],
    [1.39,.06],[1.60,.10],[1.90,-.16],[2.45,-.32],[PI,-.36]],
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
  sheerDandy: [[-PI,-.46],[-2.40,-.46],[-1.90,-.31],[-1.57,-.18],[-1.29,-.31],[-1.10,-.11],
    [-.86,.14],[-.65,.31],[-.36,.44],[-.12,.48],[.15,.46],[.41,.39],[.73,.22],[.96,.03],
    [1.16,-.24],[1.32,-.31],[1.57,-.16],[1.91,-.32],[2.45,-.47],[PI,-.46]],
  stageSweep: [[-PI,-.39],[-2.41,-.37],[-1.79,-.16],[-1.53,.04],[-1.31,-.15],[-1.12,-.25],
    [-.92,-.08],[-.66,.01],[-.40,.15],[-.14,.31],[.12,.51],[.32,.67],[.51,.71],
    [.73,.57],[1.00,.36],[1.20,.11],[1.34,-.11],[1.58,.04],[1.86,-.17],[2.42,-.36],[PI,-.39]],
  layeredMullet: [[-PI,-1.27],[-2.92,-1.17],[-2.73,-1.32],[-2.49,-1.05],[-2.32,-1.21],
    [-2.12,-.89],[-1.94,-.99],[-1.70,-.53],[-1.54,-.12],[-1.32,-.27],[-1.12,.03],
    [-.88,.29],[-.58,.39],[-.31,.35],[-.09,.23],[.13,.31],[.39,.46],[.68,.33],
    [.98,.14],[1.27,-.24],[1.52,-.11],[1.73,-.52],[1.97,-.99],[2.12,-.87],
    [2.34,-1.22],[2.53,-1.04],[2.78,-1.32],[2.96,-1.17],[PI,-1.27]],
};
export const sculptedCuts = Object.keys(cuts);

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
  else if (cut === 'wolf' || cut === 'layeredMullet') radius *= 1 - .27 * Math.min(drop, 1) ** 1.65 + .13 * smoothstep(drop, .49, 1.12);
  else radius *= 1 + .015 * sin(Math.min(drop / .88, 1) * PI) ** 2 - .45 * drop ** 2.15;
  if (cut === 'wolf') radius += .092 * exp(-((abs(a) - 1.61) ** 2) / .13 - ((h + .21) ** 2) / .039);
  if (cut === 'bob' && a < 0) radius += .075 * exp(-((a + 1.64) ** 2) / .14 - ((h + .21) ** 2) / .035);
  const wave = lift * (.008 * sin(count * flow - .45) - .013 * groove ** 3) - .017 * notch;
  const volume = 1.085 + wave + .024 * front * exp(-((h - .50) ** 2) / .085);
  const angle = a - sin(a) * .12 * drop * front;
  let x = .84 * radius * volume * sin(angle);
  let z = .78 * radius * volume * cos(angle) - .014;
  let y = .74 * h * (h > 0 ? 1.103 + wave : 1) + .012;
  // The quiff lifts off the forehead and rolls towards the longer side of the part.
  if (cut === 'ivyLeague') {
    const roll = smoothstep(h, .4, .83) * front;
    y += .13 * roll * (1 - .4 * sin(a)) * sin(latitude);
    z += .075 * roll * sin(latitude);
  }
  if (cut === 'stageSweep') {
    // Lift the longer section at the root and draw its weight across the part.
    const roll = exp(-((a + .28) ** 2) / .69 - ((h - .83) ** 2) / .09) * sin(latitude);
    y += .17 * roll;
    x -= .09 * roll;
  }
  if (tucked) {
    const scale = tuckedHairScale(x, y, z, tucked);
    x *= scale; y *= scale; z *= scale;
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
  braids: [-1,1].flatMap(side=>[
    // Follow the temple around to the roots rather than ending the fringe at the cheek.
    { width: .118, depth: .040, path: [[side*.028,.96,-.040],[side*.27,.80,.004],
      [side*.56,.57,.022],[side*.88,.34,.034],[side*1.17,.18,.043],
      [side*1.45,.11,.039],[side*1.69,-.025,.028],[side*1.86,-.27,-.008]] },
    { width: .122, depth: .030, path: [[side*3.06,.81,-.050],[side*2.85,.60,-.023],
      [side*2.56,.32,-.011],[side*2.34,.10,-.004],[side*2.12,-.09,.003],
      [side*1.99,-.24,.011],[side*1.91,-.40,.006],[side*1.90,-.50,-.018]] },
  ]),
  sheerDandy: [-.84,-.49,-.18,.14,.43,.71].map((a,i) => ({
    width: [.100,.068,.046,.039,.067,.104][i], depth: .036,
    path: [[a+.17,.91,-.047],[a+.07,.72,-.022],[a-.06,.52,.006],[a-.10,.34,.028],
      [a-.055,.18,.039],[a+.015,[.014,.08,.02,.105,.046,-.015][i],.022]],
  })),
  stageSweep: [
    { width: .157, depth: .064, path: [[.56,.88,-.041],[.32,.89,.012],[.12,.76,.047],
      [-.11,.56,.065],[-.38,.32,.062],[-.66,.10,.051],[-.88,-.075,.050],[-1.01,-.17,.032]] },
    { width: .140, depth: .058, path: [[.41,.96,-.039],[.10,.88,.005],[-.17,.74,.035],
      [-.43,.52,.062],[-.69,.32,.064],[-.96,.13,.057],[-1.18,-.09,.029]] },
    { width: .087, depth: .040, path: [[.37,.76,-.042],[.22,.61,.008],[.04,.42,.045],
      [-.20,.215,.052],[-.47,.045,.060],[-.61,-.092,.043],[-.60,-.155,.012]] },
    { width: .108, depth: .048, path: [[.57,.89,-.023],[.69,.76,.015],[.86,.62,.042],
      [1.05,.46,.039],[1.22,.31,.024],[1.40,.18,-.012]] },
  ],
  layeredMullet: [
    ...[-1,1].flatMap(side => [1.89,2.38,2.87].map((a,i) => ({
      width: .110+i*.015, depth: .057,
      path: [[(a-.20)*side,.56,-.045],[(a-.17)*side,.13,-.012],[a*side,-.26,.029],
        [(a+.09)*side,-.58,.063],[(a+.07)*side,-.82,.081],[(a-.04)*side,-.97-i*.10,.108],
        [(a-.23)*side,-1.00-i*.13,.136]],
    }))),
    ...[-.60,-.23,.13,.57].map((a,i) => ({
      width: .107, depth: .046, path: [[a-.29,.89,-.045],[a-.21,.69,.012],[a-.02,.49,.044],
        [a+.11,.33,.048],[a+.14,.18+.045*i,.046],[a+.08,.085+.041*i,.022]],
    })),
  ],
  leafCut: [-1, 1].flatMap(side => [
    { width: .168, depth: .064, path: [[.02,.965,-.052],[.19*side,.85,-.012],[.32*side,.65,.024],
      [.46*side,.41,.047],[.63*side,.20,.061],[.85*side,.016,.062],[1.04*side,-.045,.046],[1.19*side,.012,.015]] },
    { width: .119, depth: .053, path: [[.28*side,.90,-.040],[.54*side,.68,-.015],[.80*side,.40,.019],
      [1.02*side,.12,.044],[1.17*side,-.15,.052],[1.33*side,-.24,.046],[1.49*side,-.18,.024]] },
  ]),
  ivyLeague: [-.62,-.26,.12,.47].map((a,i) => ({
    width: .113, depth: .055, path: [[a,.98,-.045],[a-.13,.91,.015],[a-.13,.82,.043],
      [a-.06,.75,.058],[a+.11,.69+i*.014,.045],[a+.26,.635+i*.021,.008]],
  })),
  frenchCrop: [-.76,-.47,-.15,.16,.49,.77].map((a,i) => ({
    width: .124, depth: .047, path: [[a-.12,.84,-.055],[a-.14,.65,-.004],[a-.08,.47,.028],
      [a+.018,.33,.045],[a+.034,.235,.044],[a+.007,.15+.043*(i%2),.024]],
  })),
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
    const p = hairSurface(cut, v.x, latitude, false);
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
      // Fit the finished lock, including its raised edge, inside the hat.
      if (tucked) v.multiplyScalar(tuckedHairScale(v.x, v.y, v.z, tucked));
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
  if (!cuts[look.hair]) return sculptGptHair(s, look, helpers);
  const fit = hatFit(look.hat);
  // Compress the swept fringe from its roots so the crest stays under a narrow crown.
  const tucked = fit && look.hair === 'stageSweep' ? 'crest' : fit;
  s.add(cutGeometry(look.hair, tucked), look.hairColor, undefined, undefined, undefined, 'hair');
  for (let i = 0; i < strands[look.hair].length; i++) {
    s.add(strandGeometry(look.hair, i, tucked), look.hairColor, undefined, undefined, undefined, 'hair');
  }
  if (look.hair === 'bob' && !look.hat) plumBarrette(s, helpers);
  if (look.hair === 'braids') {
    addPlaits(s, look, helpers);
    const color = new THREE.Color(look.palette.accent);
    const lining = color.clone().lerp(new THREE.Color(0xffd9bb), .24);
    for (const side of [-1, 1]) {
      s.add(ribbonTail(side, false), lining, undefined, undefined, undefined, 'cloth');
      s.add(ribbonTail(side, true), color, undefined, undefined, undefined, 'cloth');
      s.add(helpers.ball(12, 8), color, [.695 * side,-1.33,.321], [.052,.043,.036], [0,0,-.24 * side], 'cloth');
    }
  }
  return true;
}
