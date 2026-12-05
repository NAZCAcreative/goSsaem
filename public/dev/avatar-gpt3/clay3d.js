import { makeCharacter as buildCharacter, THREE } from '../avatar-gpt2/clay3d.js';
import { facePoint } from '../avatar-gpt2/portrait.js';
import { makeFinalEye, makeBrow, makeLid } from './eyes.js';
import { sculptFinalHair } from './portrait.js';
import { dressFinal } from './wardrobe.js';

export { CHOICES, SIGNATURE, STRIDE, THREE } from '../avatar-gpt2/clay3d.js';

const cheeks = new WeakMap();
function shapeFace(face) {
  if (!cheeks.has(face)) cheeks.set(face, (drop, swell) => {
    const [width, depth] = face(drop, swell);
    const apple = Math.exp(-((drop - .36) ** 2) / .015) * swell;
    return [width * (1 + .032 * apple - .15 * drop ** 1.8), depth * (1 + .011 * apple)];
  });
  return cheeks.get(face);
}

// The bridge, nose tip and apple of each cheek belong to the skin surface.
// Concentrate the longitude rings near the centre of the face for the small relief.
const heads = new WeakMap(), complexions = new Map();
function sculptHead(face, skin) {
  if (!heads.has(face)) {
    const mesh = new THREE.SphereGeometry(1, 104, 82);
    const points = mesh.attributes.position;
    const colors = new Float32Array(points.count * 3);
    const falloff = (x, y) => Math.exp(-x*x - y*y);
    for (let i = 0; i < points.count; i++) {
      const h = points.getY(i);
      const meridian = Math.atan2(points.getX(i), points.getZ(i));
      const a = meridian * (.56 + .44 * Math.abs(meridian) / Math.PI);
      const [x, y, z] = facePoint(face, a, h);
      const cheek = falloff((Math.abs(a)-.66)/.30, (h+.37)/.155);
      const bridge = falloff(a/.077, (h+.181)/.166);
      const tip = falloff(a/.080, (h+.284)/.068);
      const wing = falloff((Math.abs(a)-.075)/.042, (h+.301)/.040);
      points.setXYZ(i, x, y, z + .035*bridge + .049*tip + .012*wing + .011*cheek);
      const blush = .77*cheek + .24*tip;
      colors.set([1 + .045*blush, 1 - .50*blush, 1 - .37*blush], i*3);
    }
    mesh.deleteAttribute('uv');
    mesh.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    mesh.computeVertexNormals();
    heads.set(face, mesh);
  }
  if (!complexions.has(skin)) {
    complexions.set(skin, new THREE.MeshPhysicalMaterial({
      color: skin, vertexColors: true, roughness: .72, sheen: .18, sheenColor: 0xffcbb7,
      emissive: new THREE.Color(skin).multiplyScalar(.070),
    }));
  }
  const head = new THREE.Mesh(heads.get(face), complexions.get(skin));
  head.name = 'Face';
  head.castShadow = true;
  head.receiveShadow = true;
  return head;
}

const smiles = new WeakMap();
const lipPaint = new THREE.MeshBasicMaterial({ vertexColors: true });
function openMouth(rig) {
  const face = rig.faceShape;
  if (!smiles.has(face)) {
    const positions = [], colors = [], indices = [];
    const inside = new THREE.Color(0x713e43), tongue = new THREE.Color(0xd88b87), paint = new THREE.Color();
    const columns = 28, rows = 12;
    for (let row = 0; row <= rows; row++) {
      const v = row / rows;
      for (let col = 0; col <= columns; col++) {
        const u = 2 * col / columns - 1;
        const opening = (1 - u*u) ** .82;
        const height = -.413 + .022 * u*u + (.012 - .092*v) * opening;
        positions.push(...facePoint(face, .138*u, height, 1.010));
        const pink = THREE.MathUtils.smoothstep(v - .45*u*u, .55, .79);
        colors.push(...paint.copy(inside).lerp(tongue, pink).toArray());
        if (row && col) {
          const i = row*(columns + 1) + col;
          indices.push(i-columns-2, i-1, i, i-columns-2, i, i-columns-1);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    smiles.set(face, geometry);
  }
  return new THREE.Mesh(smiles.get(face), lipPaint);
}

function pose(motion, time, target) {
  if (motion === 'idle') {
    target.lean += .023;
    target.headZ -= .057;
    target.headX -= .022;
    target.armRx -= .085;
    target.elbLx -= .20;
    target.elbRz -= .08;
  } else if (motion === 'wave') {
    // The eyes meet the viewer while the elbow lifts and the wrist catches up.
    const swing = Math.sin(time * 9);
    target.headZ += .092 + swing * .020;
    target.headY -= .07;
    target.armRz = 1.99 + swing * .045;
    target.elbRz = .46 + Math.sin(time * 9 - .42) * .31;
    target.armRx -= .20;
    target.lean -= .033;
  }
}

const finalEdition = {
  shape: shapeFace, headSculpt: sculptHead, eyeSpacing: .407, eyeHeight: -.186, smileWidth: 1.17,
  eye: makeFinalEye, brow: makeBrow, lid: makeLid, openMouth,
  hair: sculptFinalHair, outfit: dressFinal, pose,
};

export function makeCharacter(look) {
  return buildCharacter(look, finalEdition);
}
