/* eslint-disable */
// Generated from public/dev/avatar-best/face.js by scripts/sync-character3d.cjs. Edit that file, then run the script.
// The sculpted head, the open mouth and the idle and wave poses.
import * as THREE from 'three';
import { facePoint } from './hair-base.js';
import { paintSurface } from './illustration.js';

const cheeks = new WeakMap();
/** `taper` is how much the face narrows toward the chin: less gives a squarer jaw. */
export function shapeFace(face, taper = .15) {
  if (!cheeks.has(face)) cheeks.set(face, new Map());
  const shapes = cheeks.get(face);
  if (!shapes.has(taper)) shapes.set(taper, (drop, swell) => {
    const [width, depth] = face(drop, swell);
    const apple = Math.exp(-((drop - .36) ** 2) / .015) * swell;
    return [width * (1 + .032 * apple - taper * drop ** 1.8), depth * (1 + .011 * apple)];
  });
  return shapes.get(taper);
}

// The bridge, nose tip and apple of each cheek belong to the skin surface.
// Concentrate the longitude rings near the centre of the face for the small relief.
const heads = new WeakMap(), complexions = new Map();
export function sculptHead(face, skin, rosy = 1) {
  if (!heads.has(face)) heads.set(face, new Map());
  const tinted = heads.get(face);
  if (!tinted.has(rosy)) {
    const mesh = new THREE.SphereGeometry(1, 76, 60);
    const points = mesh.attributes.position;
    const colors = new Float32Array(points.count * 3);
    const falloff = (x, y) => Math.exp(-x*x - y*y);
    for (let i = 0; i < points.count; i++) {
      const h = points.getY(i);
      const meridian = Math.atan2(points.getX(i), points.getZ(i));
      const a = meridian * (.56 + .44 * Math.abs(meridian) / Math.PI);
      const [x, y, z] = facePoint(face, a, h);
      const cheek = falloff((Math.abs(a)-.68)/.33, (h+.48)/.17);
      const bridge = falloff(a/.077, (h+.181)/.166);
      const tip = falloff(a/.080, (h+.284)/.068);
      const wing = falloff((Math.abs(a)-.075)/.042, (h+.301)/.040);
      points.setXYZ(i, x, y, z + .017*bridge + .029*tip + .007*wing + .009*cheek);
      const blush = (.44*cheek + .19*tip) * rosy;
      const noseShadow = .075 * falloff(a/.075, (h+.335)/.038);
      colors.set([1 + .045*blush - noseShadow*.44, 1 - .50*blush - noseShadow, 1 - .37*blush - noseShadow*.86], i*3);
    }
    mesh.deleteAttribute('uv');
    mesh.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    mesh.computeVertexNormals();
    tinted.set(rosy, mesh);
  }
  if (!complexions.has(skin)) {
    complexions.set(skin, paintSurface(new THREE.MeshPhysicalMaterial({
      color: skin, vertexColors: true, roughness: .72, sheen: .18, sheenColor: 0xffcbb7,
      emissive: new THREE.Color(skin).multiplyScalar(.070),
    }), 'skin'));
  }
  const head = new THREE.Mesh(tinted.get(rosy), complexions.get(skin));
  head.name = 'Face';
  head.castShadow = true;
  head.receiveShadow = true;
  return head;
}

const smiles = new WeakMap();
const lipPaint = new THREE.MeshBasicMaterial({ vertexColors: true });
export function openMouth(rig) {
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
        const height = -.526 + .018 * u*u + (.012 - .090*v) * opening;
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

export function pose(motion, time, target, tall = false, skirted = 0) {
  if (motion === 'idle' && tall) {
    // The long figure stands easy: arms near the body, its weight on one leg and the other knee loose.
    target.lean += .016;
    target.headZ -= .05;
    target.headX -= .02;
    target.armLz += .10 - .36 * skirted;
    target.armRz -= .07 - .36 * skirted;
    target.armLx += .05;
    target.armRx -= .12;
    target.elbLx -= .10;
    target.elbRx -= .24;
    target.elbRz -= .10;
    target.legR -= .10;
    target.kneeR += .20;
    target.legSpread += .012;
  } else if (motion === 'idle') {
    target.lean += .023;
    target.headZ -= .057;
    target.headX -= .022;
    target.armLz -= .23;
    target.armRz += .29;
    target.armRx -= .18;
    target.elbLx -= .20;
    target.elbRx -= .22;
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
