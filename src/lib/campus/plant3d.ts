import { PLANT_STAGES } from './my-room';

type Kit = typeof import('./character3d/clay3d');
type Keep = <T extends { dispose(): void }>(thing: T) => T;

/**
 * The plant of a room at one of its stages, built into `group` with its pot standing on y = .5. Stage 0 is the sprout a
 * new student finds on their first day: two bright seed leaves. 1 to 12 it grows up a green stem and puts out leaves,
 * 13 to 20 it is a young tree whose crown fills out, 21 to 25 the tree is in blossom, 26 to 29 it bears fruit, 30 is
 * full grown. Returns the height of its top. What it makes is handed to `keep`, to be freed by whoever asked.
 */
export function buildPlant(THREE: Kit['THREE'], group: { add(...things: unknown[]): unknown }, grown: number, keep: Keep): number {
  const clay = (color: number, more: Record<string, unknown> = {}) => keep(new THREE.MeshStandardMaterial({ color, roughness: .86, ...more }));
  const post = (top: number, bottom: number, h: number, sides = 16) => keep(new THREE.CylinderGeometry(top, bottom, h, sides).translate(0, h / 2, 0));
  const ball = (rx: number, ry = rx, rz = rx) => keep(new THREE.SphereGeometry(1, 16, 12).scale(rx, ry, rz));
  const shaped = (geometry: unknown, material: unknown, x = 0, y = 0, z = 0) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; return mesh; };

  const stage = Math.max(0, Math.min(PLANT_STAGES, Math.round(grown))), base = .5, tree = stage >= 13, LEAF = clay(0x6f9a63), YOUNG = clay(0x8fc46a);
  // The pot: a rim, a band of glaze, and dark soil.
  group.add(shaped(post(.3, .22, .42, 18), clay(0xc97b4a), 0, base, 0), shaped(post(.325, .31, .07, 18), clay(0xd68a58), 0, base + .36, 0), shaped(post(.27, .27, .04, 18), clay(0x6b4a2f), 0, base + .4, 0));
  const tall = tree ? .9 + (stage - 13) * .034 : .15 + stage * .068, foot = base + .42, crown = tree ? .26 + (stage - 13) * .03 : 0;
  const thick = tree ? .045 + (stage - 13) * .0055 : .022 + stage * .0015;
  group.add(shaped(post(thick * .7, thick, tall, 8), clay(tree ? 0x8a5a34 : 0x5d8a52), 0, foot, 0));
  if (!tree) {
    // A sprout always opens two bright seed leaves at its tip, lifted like hands.
    for (const side of [-1, 1]) { const tip = shaped(ball(.115 + stage * .003, .03, .075 + stage * .002), YOUNG, side * (.1 + stage * .003), foot + tall + .025, 0); tip.rotation.z = side * .5; group.add(tip); }
    group.add(shaped(ball(.03), YOUNG, 0, foot + tall + .01, 0));
  }
  // Leaves up the stem: more of them and larger as the sprout grows; a young tree keeps a few low ones for a while.
  const leaves = tree ? Math.max(0, 16 - stage) : stage, size = .1 + Math.min(stage, 12) * .007;
  for (let i = 0; i < leaves; i++) {
    const turn = i * 2.4, reach = thick + size * .8, leaf = shaped(ball(size, .035, size * .58), LEAF, Math.cos(turn) * reach, foot + tall * (tree ? .25 + .3 * i / Math.max(1, leaves) : .18 + .68 * (i + 1) / (leaves + 1)), Math.sin(turn) * reach);
    leaf.rotation.set(0, -turn, .45); group.add(leaf);
  }
  if (!tree) return base + .5 + tall;
  // The crown: one round mass with smaller ones about it, more of them as it fills out.
  const top = foot + tall + crown * .55, DEEP = clay(0x5f8f58), puffs = Math.min(6, 2 + Math.floor((stage - 13) / 2));
  group.add(shaped(ball(crown), LEAF, 0, top, 0));
  for (let i = 0; i < puffs; i++) { const turn = i * (Math.PI * 2 / puffs) + .4; group.add(shaped(ball(crown * .68), i % 2 ? DEEP : LEAF, Math.cos(turn) * crown * .72, top - crown * (.28 + (i % 2) * .14), Math.sin(turn) * crown * .72)); }
  // Blossom from stage 21, fruit from 26: set evenly over the crown, blossom high and fruit low.
  const over = (count: number, low: number, high: number, add: (x: number, y: number, z: number, index: number) => void) => {
    for (let i = 0; i < count; i++) { const lift = low + (high - low) * (i + .5) / count, turn = i * 2.39996, wide = Math.sqrt(Math.max(0, 1 - lift * lift)) * crown * 1.08; add(Math.cos(turn) * wide, top + lift * crown * 1.04, Math.sin(turn) * wide, i); }
  };
  if (stage >= 21) { const PINK = clay(0xf6a9bd), PALE_PINK = clay(0xfbd0da); over(Math.min(40, (stage - 20) * 5), -.1, .95, (x, y, z, i) => group.add(shaped(ball(.065), i % 2 ? PINK : PALE_PINK, x, y, z))); }
  if (stage >= 26) { const FRUIT = clay(0xe8843a, { roughness: .45 }), RIPE = clay(0xd8483a, { roughness: .45 }); over((stage - 25) * 3, -.75, -.05, (x, y, z, i) => group.add(shaped(ball(.085), stage === PLANT_STAGES && i % 2 ? RIPE : FRUIT, x * 1.02, y, z * 1.02))); }
  return base + .46 + tall + crown;
}

/** A picture of the plant at every stage, 0 to 30, each framed to fill its picture: the pot looks smaller as the plant outgrows it. One renderer makes them and is let go. */
export function plantPictures(kit: Kit, size = 320, /** Draw only these stages; the others are left as empty strings. */ only?: number[]): string[] {
  const { THREE } = kit, canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(size, size, false); renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 50);
  const key = new THREE.DirectionalLight(0xffe4bd, 2.1); key.position.set(4, 8, 5);
  const fill = new THREE.DirectionalLight(0xdfe9ff, .55); fill.position.set(-4, 3, 4);
  scene.add(new THREE.HemisphereLight(0xfff1dc, 0xc9a67e, .8), key, fill);
  const pictures: string[] = [];
  for (let stage = 0; stage <= PLANT_STAGES; stage++) {
    if (only && !only.includes(stage)) { pictures.push(''); continue; }
    const bin: { dispose(): void }[] = [], group = new THREE.Group();
    const top = buildPlant(THREE, group, stage, thing => { bin.push(thing); return thing; });
    // From a little above, as in the room; the frame takes in the pot and the top with some air round them.
    const middle = (.5 + top) / 2, half = Math.max(.62, (top - .5) / 2 + .3);
    camera.left = -half; camera.right = half; camera.top = half; camera.bottom = -half;
    camera.position.set(3.2, middle + 3, 6); camera.lookAt(0, middle, 0); camera.updateProjectionMatrix();
    scene.add(group); renderer.render(scene, camera); pictures.push(canvas.toDataURL('image/png'));
    scene.remove(group); for (const thing of bin) thing.dispose();
  }
  renderer.dispose(); renderer.forceContextLoss?.();
  return pictures;
}
