type Kit = typeof import('./character3d/clay3d');
type Keep = <T extends { dispose(): void }>(thing: T) => T;
type Group = { add(...parts: unknown[]): void };

/**
 * The finer handiwork of the student's room: wood with a grain, a boarded floor, a tiled roof edge, leaves on the trees and
 * grass on the lawn. Everything is drawn in code and repeated with instancing, so it adds few draw calls. It never touches a character.
 * `lean` halves what is drawn for a phone; `eye` is the way to the viewer, which never changes: leaves on the far side are not made at all.
 */
export function roomCraft(kit: Kit, renderer: unknown, keep: Keep, rnd: () => number, lean: boolean, eye: { x: number; y: number; z: number }) {
  const { THREE } = kit;

  function paper(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void, color = true) {
    const sheet = document.createElement('canvas'); sheet.width = w; sheet.height = h; draw(sheet.getContext('2d')!);
    const texture = keep(new THREE.CanvasTexture(sheet)); texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.anisotropy = 8;
    if (color) texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  /** What polished things mirror: a pale sky, a warm floor and two bright windows. Only given to the room's own materials. */
  const reflections = (() => {
    const sky = new THREE.Scene(), bits: { dispose(): void }[] = [];
    const wall = (color: number, strength: number, w: number, h: number, x: number, y: number, z: number) => {
      const shape = new THREE.PlaneGeometry(w, h), paint = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), side: THREE.DoubleSide }), panel = new THREE.Mesh(shape, paint);
      panel.position.set(x, y, z); panel.lookAt(0, 0, 0); bits.push(shape, paint); sky.add(panel);
    };
    const dome = new THREE.SphereGeometry(30, 24, 16), air = new THREE.MeshBasicMaterial({ color: 0xcfc4b4, side: THREE.BackSide }); bits.push(dome, air); sky.add(new THREE.Mesh(dome, air));
    wall(0xfff6e6, 5, 16, 9, 9, 14, 12); wall(0xdbe9ff, 3, 12, 10, -16, 9, 6); wall(0xffffff, 2.2, 22, 22, 0, 24, 0); wall(0x8a6a48, .8, 50, 50, 0, -14, 0);
    const maker = new THREE.PMREMGenerator(renderer), made = keep(maker.fromScene(sky, .035)) as { texture: unknown } & { dispose(): void };
    maker.dispose(); bits.forEach(bit => bit.dispose());
    return made.texture;
  })();

  /** What mirrors the sky, and how strongly: after dark there is less of it to mirror. */
  const polished: { material: { envMapIntensity: number }; by: number }[] = [];
  const shiny = (by: number) => ({ envMap: reflections, envMapIntensity: by });
  const polish = (material: { envMapIntensity: number }, by: number) => { polished.push({ material, by }); };

  // ---- wood: long fibres, a few darker rings and now and then a knot. The grain runs along u. ----
  const fibres = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, strength: number) => {
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    for (let i = 0; i < h * 1.1; i++) {
      const at = y + rnd() * h, sway = (rnd() - .5) * h * .12, dark = rnd() < .62, from = x + rnd() * w * .6 - w * .2, long = w * (.3 + rnd() * .9);
      ctx.strokeStyle = (dark ? 'rgba(62,34,16,' : 'rgba(255,240,214,') + (strength * (.25 + rnd() * .75)).toFixed(3) + ')'; ctx.lineWidth = .5 + rnd() * 1.5;
      ctx.beginPath(); ctx.moveTo(from, at); ctx.bezierCurveTo(from + long * .3, at + sway, from + long * .7, at - sway, from + long, at); ctx.stroke();
    }
    ctx.restore();
  };
  const grain = paper(1024, 512, ctx => {
    ctx.fillStyle = '#efe6dc'; ctx.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 9; i++) { const y = rnd() * 512, tall = 30 + rnd() * 80, band = ctx.createLinearGradient(0, y, 0, y + tall); band.addColorStop(0, 'rgba(90,50,24,0)'); band.addColorStop(.5, 'rgba(90,50,24,' + (.08 + rnd() * .1).toFixed(3) + ')'); band.addColorStop(1, 'rgba(90,50,24,0)'); ctx.fillStyle = band; ctx.fillRect(0, y, 1024, tall); }
    fibres(ctx, 0, 0, 1024, 512, .24);
  });
  /** Lays the grain along the longest side of a piece, each piece cut from another part of the plank. */
  function along(geometry: { type: string; attributes: Record<string, { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number; setXY(i: number, x: number, y: number): void }>; parameters?: { height?: number; radiusTop?: number }; boundingBox: { min: Record<string, number>; max: Record<string, number> }; computeBoundingBox(): void; userData: { laid?: boolean } }) {
    if (geometry.userData.laid) return;
    geometry.userData.laid = true;
    const { position, normal, uv } = geometry.attributes, cut = rnd(), slip = rnd();
    if (geometry.type === 'CylinderGeometry') {
      const tall = geometry.parameters?.height ?? 1, round = Math.max(.3, (geometry.parameters?.radiusTop ?? .1) * 6.28);
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * tall * .4 + cut, uv.getX(i) * round * .5 + slip);
      return;
    }
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox, sides = (['x', 'y', 'z'] as const).map(axis => max[axis] - min[axis]), long = sides.indexOf(Math.max(...sides));
    for (let i = 0; i < uv.count; i++) {
      const at = [position.getX(i), position.getY(i), position.getZ(i)], face = [normal.getX(i), normal.getY(i), normal.getZ(i)].map(Math.abs), out = face.indexOf(Math.max(...face));
      const rest = [0, 1, 2].filter(axis => axis !== out), run = rest.includes(long) ? long : rest[0], over = rest.find(axis => axis !== run)!;
      uv.setXY(i, at[run] * .4 + cut, at[over] * .62 + slip);
    }
  }

  /** Floor boards of pale oak, oiled: a picture of two metres of boards by three, laid along the room. */
  function boards(w: number, d: number) {
    const rows = 10, tones = ['#d6b694', '#dcbf9f', '#cfad8a', '#dfc4a6', '#d2b190', '#d8b998'], rough = document.createElement('canvas'); rough.width = 1024; rough.height = 1024;
    const shine = rough.getContext('2d')!; shine.fillStyle = '#8a8a8a'; shine.fillRect(0, 0, 1024, 1024);
    const map = paper(2048, 2048, ctx => {
      const tall = 2048 / rows;
      for (let row = 0; row < rows; row++) {
        const shift = (row * 683) % 2048, cuts = [0, 1020];
        for (const cut of cuts) for (const wrap of [0, -2048]) {
          const x = (cut + shift) % 2048 + wrap, long = 1024, tone = tones[(row * 2 + (cut ? 1 : 0) + (row % 3)) % tones.length];
          if (x > 2048 || x + long < 0) continue;
          ctx.fillStyle = tone; ctx.fillRect(x, row * tall, long, tall); fibres(ctx, x, row * tall, long, tall, .15);
          const grey = Math.round(104 + ((row * 37 + cut) % 40)); shine.fillStyle = 'rgb(' + grey + ',' + grey + ',' + grey + ')'; shine.fillRect(x / 2, row * tall / 2, long / 2, tall / 2);
          ctx.fillStyle = 'rgba(70,38,16,.55)'; ctx.fillRect(x, row * tall, 3, tall); ctx.fillStyle = 'rgba(255,244,220,.35)'; ctx.fillRect(x + 3, row * tall, 2, tall);
        }
        ctx.fillStyle = 'rgba(70,38,16,.6)'; ctx.fillRect(0, row * tall, 2048, 3); ctx.fillStyle = 'rgba(255,244,220,.35)'; ctx.fillRect(0, row * tall + 3, 2048, 2);
      }
    });
    const roughness = keep(new THREE.CanvasTexture(rough)); roughness.wrapS = roughness.wrapT = THREE.RepeatWrapping;
    for (const sheet of [map, roughness]) sheet.repeat.set(w / 5, d / 3.6);
    return { map, roughnessMap: roughness, roughness: .95 };
  }

  // ---- many of one thing, drawn at once ----
  const matrix = new THREE.Matrix4(), place = new THREE.Vector3(), turn = new THREE.Quaternion(), size = new THREE.Vector3(), tint = new THREE.Color(), up = new THREE.Vector3(0, 0, 1), way = new THREE.Vector3(), spin = new THREE.Quaternion(), euler = new THREE.Euler();
  type Copy = { x: number; y: number; z: number; rx?: number; ry?: number; rz?: number; sx?: number; sy?: number; sz?: number; color?: number };
  function copies(shape: unknown, material: unknown, list: Copy[], shadow = false) {
    const mesh = new THREE.InstancedMesh(shape, material, list.length); keep(mesh);
    list.forEach((copy, i) => {
      turn.setFromEuler(euler.set(copy.rx ?? 0, copy.ry ?? 0, copy.rz ?? 0)); mesh.setMatrixAt(i, matrix.compose(place.set(copy.x, copy.y, copy.z), turn, size.set(copy.sx ?? 1, copy.sy ?? 1, copy.sz ?? 1)));
      if (copy.color !== undefined) mesh.setColorAt(i, tint.setHex(copy.color));
    });
    mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.computeBoundingSphere();
    return mesh;
  }

  /** The edge of a tiled roof: rows of round tiles running down to the room, a dark bed under them and a ridge at the back. It is built along x; the caller turns it. Only between `from` and `to` is the lower edge finished: past them it runs into another roof. */
  function eaves(length: number, from = 0, to = length) {
    const group = new THREE.Group(), step = .37, count = Math.floor(length / step), SLOPE = .34, clay = (color: number, roughness = .55) => { const made = keep(new THREE.MeshStandardMaterial({ color, roughness, ...shiny(.5) })); polish(made, .5); return made; };
    const tile = keep(new THREE.CylinderGeometry(.118, .15, .56, lean ? 10 : 16, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2)), cap = keep(new THREE.CylinderGeometry(.155, .155, .07, 22).rotateX(Math.PI / 2)), boss = keep(new THREE.SphereGeometry(.05, 12, 8).scale(1, 1, .5)), pan = keep(new THREE.BoxGeometry(.2, .035, 1.62));
    const shades = [0x4b5f7a, 0x3c4f69, 0x5a7090, 0x445873], rows: Copy[] = [], ends: Copy[] = [], bosses: Copy[] = [], pans: Copy[] = [], start = (length - (count - 1) * step) / 2;
    for (let i = 0; i < count; i++) {
      const x = start + i * step;
      for (let row = 0; row < 3; row++) { const z = .68 - row * .5; rows.push({ x, y: -z * SLOPE + .36 + row * .012, z, rx: Math.atan(SLOPE), rz: 0, color: shades[Math.floor(rnd() * shades.length)] }); }
      if (x >= from && x <= to) { ends.push({ x, y: -.97 * SLOPE + .37, z: .97, rx: Math.atan(SLOPE) }); bosses.push({ x, y: -1 * SLOPE + .372, z: 1, rx: Math.atan(SLOPE) }); }
      if (i < count - 1) pans.push({ x: x + step / 2, y: -.16 * SLOPE + .33, z: .16, rx: Math.atan(SLOPE) });
    }
    const white = clay(0xffffff), dark = clay(0x18212e, .8);
    group.add(copies(tile, white, rows), copies(cap, clay(0x4a5d76, .42), ends), copies(boss, clay(0x62768f, .4), bosses), copies(pan, dark, pans));
    const bed = new THREE.Mesh(keep(new THREE.BoxGeometry(length, .05, 1.66)), dark); bed.position.set(length / 2, -.15 * SLOPE + .3, .15); bed.rotation.x = Math.atan(SLOPE);
    const back = new THREE.Mesh(keep(new THREE.CapsuleGeometry(.15, length, 6, 16).rotateZ(Math.PI / 2)), clay(0x33435a, .42)); back.position.set(length / 2, .66, -.68);
    const under = new THREE.Mesh(keep(new THREE.BoxGeometry(length + .1, .24, .22)), clay(0x2a384c)); under.position.set(length / 2, .5, -.68);
    bed.castShadow = true; // keeps the sun off the top of the wall
    group.add(bed, back, under);
    group.traverse((piece: { isMesh?: boolean; receiveShadow?: boolean }) => { if (piece.isMesh) piece.receiveShadow = true; });
    return group;
  }

  // ---- leaves: small cards standing out from a crown, each a little different ----
  const leaf = (() => {
    const shape = new THREE.BufferGeometry();
    // Four triangles: its light is painted, so a leaf can lie flat.
    shape.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, .5, -.4, 0, .5, .35, 0, 0, 1, 0, -.5, .35, 0, -.5, -.4, 0], 3)); shape.setIndex([0, 1, 5, 1, 2, 5, 2, 4, 5, 2, 3, 4]);
    return keep(shape);
  })();
  const FOLIAGE = [[0x7fa556, 0x6b9148, 0x97b968, 0x5a8040], [0x4f8560, 0x3f7350, 0x649a70, 0x336244], [0xec8fab, 0xdd6f92, 0xf6b3c6, 0xfbd0da], [0x93ac55, 0x7f9a48, 0xabc26c, 0x6c873c]];
  // The garden is a backdrop: its light is painted into the leaves, so the lamps and the sun need not be reckoned for them.
  const leafPaint = keep(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const hearts = FOLIAGE.map(colors => { const paint = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(colors[1]).multiplyScalar(.5) })); return { paint, day: paint.color.clone() }; });
  const DUSK = new THREE.Color(0x5f7199);
  /** Turns the painted light of the garden down for the night, and up again. */
  function gardenLight(night: boolean) {
    if (night) leafPaint.color.copy(DUSK); else leafPaint.color.setHex(0xffffff);
    for (const heart of hearts) { heart.paint.color.copy(heart.day); if (night) heart.paint.color.multiply(DUSK); }
  }
  const crowns: { x: number; y: number; z: number; r: number; flat: number; kind: number; leaf: number }[] = [];
  /** Notes a crown to be covered in leaves; they are all drawn together by `leaves()`. */
  const crown = (x: number, y: number, z: number, r: number, kind: number, flat = 1, leafSize = .17) => { crowns.push({ x, y, z, r, flat, kind, leaf: leafSize }); };
  function leaves() {
    const poses: number[] = [], shades: number[] = [];
    for (const one of crowns) {
      const colors = FOLIAGE[one.kind], count = Math.round((lean ? 10 : 15) * one.r * one.r / (one.leaf * one.leaf * 1.5)), others = crowns.filter(other => other !== one && Math.hypot(other.x - one.x, other.y - one.y, other.z - one.z) < other.r + one.r);
      for (let n = 0; n < count; n++) {
        const high = rnd() * 2 - 1, round = rnd() * Math.PI * 2, wide = Math.sqrt(1 - high * high);
        way.set(Math.cos(round) * wide, high, Math.sin(round) * wide);
        // The crown is lumpy: what stands out catches the light, what lies in a hollow or underneath is dark.
        const lump = Math.sin(way.x * 4.1 + one.x * 3) * Math.sin(way.y * 4.7 + one.z) + Math.sin(way.z * 5.3 + one.x) * .5, far = one.r * (.95 + lump * .07 + rnd() * .12), sunny = way.x * .5 + way.y * .62 + way.z * .6, light = Math.max(.4, Math.min(1.1, .56 + sunny * .4 + lump * .2));
        if (way.x * eye.x + way.y * eye.y + way.z * eye.z < -.12) continue;
        place.set(one.x + way.x * far, one.y + way.y * far * one.flat, one.z + way.z * far);
        // Leaves buried in the crown beside it would never be seen either.
        if (others.some(other => Math.hypot(place.x - other.x, (place.y - other.y) / other.flat, place.z - other.z) < other.r * .9)) continue;
        way.x += (rnd() - .5) * .8; way.y += (rnd() - .5) * .8 + .3; way.z += (rnd() - .5) * .8; way.normalize();
        turn.setFromUnitVectors(up, way).multiply(spin.setFromAxisAngle(up, rnd() * 6.283)); const s = one.leaf * (.7 + rnd() * .6);
        matrix.compose(place, turn, size.set(s, s, s)).toArray(poses, poses.length); tint.setHex(colors[Math.floor(rnd() * rnd() * colors.length * 1.3) % colors.length]).multiplyScalar(light).toArray(shades, shades.length);
      }
    }
    const mesh = keep(new THREE.InstancedMesh(leaf, leafPaint, poses.length / 16));
    mesh.instanceMatrix.array.set(poses); mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(shades), 3);
    mesh.frustumCulled = false; mesh.receiveShadow = false; mesh.castShadow = false;
    return mesh;
  }

  /** Blades of grass and a few small flowers over a piece of ground; `free` says where they may grow. */
  function grass(group: Group, area: { x: number; z: number; w: number; d: number }, free: (x: number, z: number) => boolean) {
    const blade = new THREE.BufferGeometry();
    // One tuft: three blades leaning apart.
    const points: number[] = []; for (const [turnBy, leanBy] of [[0, .05], [2.1, .09], [4.2, .07]]) { const c = Math.cos(turnBy), s = Math.sin(turnBy); points.push(-c * .028, 0, -s * .028, c * .028, 0, s * .028, s * leanBy * 1.6, .2, -c * leanBy * 1.6); }
    blade.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); blade.setAttribute('normal', new THREE.Float32BufferAttribute(points.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); blade.setIndex([0, 1, 2, 0, 2, 1, 3, 4, 5, 3, 5, 4, 6, 7, 8, 6, 8, 7]); keep(blade);
    const greens = [0x7d9b47, 0x71903e, 0x8aa653, 0x658436], tufts: Copy[] = [], flowers: Copy[] = [], want = lean ? 6000 : 17000;
    for (let i = 0; i < want; i++) { const x = area.x + rnd() * area.w, z = area.z + rnd() * area.d; if (!free(x, z)) continue; const s = .55 + rnd() * .65; tufts.push({ x, y: 0, z, ry: rnd() * 6.28, sx: s, sy: s, sz: s, color: greens[Math.floor(rnd() * 4)] }); if (i % 40 === 0) flowers.push({ x, y: .12, z, sx: .8 + rnd() * .5, sz: .8 + rnd() * .5, color: [0xffffff, 0xffc4d0, 0xffe07a][Math.floor(rnd() * 3)] }); }
    const petal = keep(new THREE.SphereGeometry(.055, 8, 5).scale(1, .4, 1));
    group.add(copies(blade, keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 })), tufts), copies(petal, keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .8 })), flowers));
  }

  /** Something stuffed: a box whose sides belly out and whose edges are drawn in, standing on y = 0. */
  function stuffed(w: number, h: number, d: number, soft = .55, creases = .012) {
    const shape = keep(new THREE.BoxGeometry(2, 2, 2, 20, 8, 20)), at = shape.attributes.position, seedA = rnd() * 9, seedB = rnd() * 9;
    for (let i = 0; i < at.count; i++) {
      let x = at.getX(i), y = at.getY(i), z = at.getZ(i);
      const edge = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x), 5)) * Math.max(0, 1 - Math.pow(Math.abs(z), 5)), .42), round = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(y), 3) * .3));
      x *= .965 + .035 * round; z *= .965 + .035 * round;
      const fold = (Math.sin(x * 5.2 + seedA + z * 2.1) * Math.cos(z * 4.3 + seedB) + Math.sin(x * 2.3 - z * 6.1 + seedB) * .6) * creases;
      y = y * (1 - soft + soft * edge) + (y > 0 ? fold / h * 2 : 0);
      at.setXYZ(i, x * w / 2, (y + 1) * h / 2, z * d / 2);
    }
    shape.computeVertexNormals();
    return shape;
  }
  /** A round floor cushion, full in the middle and drawn in at the button. */
  const cushion = (r: number, h: number) => keep(new THREE.LatheGeometry([[0, 0], [r * .82, 0], [r * .97, h * .18], [r, h * .45], [r * .93, h * .8], [r * .7, h * .98], [r * .35, h * 1.02], [r * .12, h * .96], [0, h * .88]].map(([x, y]) => new THREE.Vector2(x, y)), lean ? 32 : 48));

  /** The dark that gathers under a thing standing on the floor. */
  const underneath = paper(128, 128, ctx => { ctx.clearRect(0, 0, 128, 128); ctx.shadowColor = '#2a1608'; ctx.shadowBlur = 18; ctx.fillStyle = '#2a1608'; ctx.fillRect(28, 28, 72, 72); });
  function footing(w: number, d: number, strength = .5) {
    const mesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(w * 1.78, d * 1.78).rotateX(-Math.PI / 2)), keep(new THREE.MeshBasicMaterial({ map: underneath, transparent: true, opacity: strength, depthWrite: false })));
    mesh.position.y = .015; mesh.renderOrder = 1; mesh.raycast = () => {}; // a shadow is not a handle
    return mesh;
  }

  type Nook = { /** The middle of its dark edge. */ x: number; y: number; z: number; /** Along the dark edge, and how far it reaches. */ w: number; d: number; face: 'back' | 'side' | 'floor'; /** Which way it fades, in quarter turns: 0 downwards (or towards the viewer on a floor). */ turn: number; deep?: boolean };
  /** Shade where things meet: strips that fade from a dark edge, all of one strength drawn at once. */
  function nooks(list: Nook[], fade: unknown) {
    const strip = keep(new THREE.PlaneGeometry(1, 1).translate(0, -.5, 0)), base = new THREE.Quaternion(), at = strip.attributes.uv;
    for (let i = 0; i < at.count; i++) at.setY(i, .03 + at.getY(i) * .94); // clear of the picture's own edge
    return [false, true].map(deep => {
      const some = list.filter(one => Boolean(one.deep) === deep), mesh = keep(new THREE.InstancedMesh(strip, keep(new THREE.MeshBasicMaterial({ map: fade, color: 0x2e1a0c, transparent: true, depthWrite: false, opacity: deep ? .8 : .46 })), some.length));
      some.forEach((one, i) => {
        base.setFromEuler(euler.set(one.face === 'floor' ? -Math.PI / 2 : 0, one.face === 'side' ? Math.PI / 2 : 0, 0));
        mesh.setMatrixAt(i, matrix.compose(place.set(one.x, one.y, one.z), base.multiply(spin.setFromAxisAngle(up, one.turn * Math.PI / 2)), size.set(one.w, one.d, 1)));
      });
      mesh.renderOrder = 1; mesh.raycast = () => {};
      return mesh;
    });
  }
  /** The round shadow under someone standing. */
  function underfoot(wide: number) {
    const soft = paper(64, 64, ctx => { const dark = ctx.createRadialGradient(32, 32, 0, 32, 32, 32); dark.addColorStop(0, '#24140aff'); dark.addColorStop(.45, '#24140aaa'); dark.addColorStop(1, '#24140a00'); ctx.fillStyle = dark; ctx.fillRect(0, 0, 64, 64); });
    const mesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(wide, wide * .8).rotateX(-Math.PI / 2)), keep(new THREE.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false })));
    mesh.renderOrder = 1; mesh.raycast = () => {};
    return mesh;
  }
  /** Thin bars of wood, all drawn at once; each is given by its middle and its size. */
  function sticks(list: { x: number; y: number; z: number; w: number; h: number; d: number }[], material: unknown) {
    return copies(keep(new THREE.BoxGeometry(1, 1, 1)), material, list.map(one => ({ x: one.x, y: one.y, z: one.z, sx: one.w, sy: one.h, sz: one.d })));
  }

  /** A lawn without a pattern: patches of lighter and darker green run into one another. */
  const lawn = () => { const map = paper(512, 512, ctx => {
    ctx.fillStyle = '#7f9d47'; ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 150; i++) { const x = rnd() * 512, y = rnd() * 512, r = 26 + rnd() * 70, hue = ['rgba(104,134,54,', 'rgba(152,178,88,', 'rgba(92,122,50,'][i % 3]; for (const [ox, oy] of [[0, 0], [512, 0], [-512, 0], [0, 512], [0, -512]]) { const spot = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); spot.addColorStop(0, hue + '.28)'); spot.addColorStop(1, hue + '0)'); ctx.fillStyle = spot; ctx.fillRect(0, 0, 512, 512); } }
  }); map.repeat.set(16, 16); return map; };

  return { reflections, polished, shiny, polish, grain, along, boards, eaves, crown, leaves, hearts, gardenLight, grass, stuffed, cushion, footing, underfoot, nooks, sticks, lawn };
}
