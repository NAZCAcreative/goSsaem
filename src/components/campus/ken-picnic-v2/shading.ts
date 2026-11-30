import type { Mesh, Model } from "../avatar-mesh";

// The camera transform, 224-unit framing and foot plane match the campus rig.
// Light coordinates are in camera space so the sun stays over the fountain
// when the character turns. The character itself casts the hat and hair shadows.
const pitch = (6 * Math.PI) / 180;
const cp = Math.cos(pitch),
  sp = Math.sin(pitch);
const lx = -0.525,
  ly = 0.69,
  lz = Math.sqrt(1 - lx * lx - ly * ly);
const horizontal = Math.hypot(lx, lz);
const rx = lz / horizontal,
  rz = -lx / horizontal;
const ux = ly * rz,
  uy = horizontal,
  uz = -ly * rx;
const halfLength = Math.hypot(lx, ly, lz + 1);
const hx = lx / halfLength,
  hy = ly / halfLength,
  hz = (lz + 1) / halfLength;

type Surface = {
  wrap: number;
  gloss: number;
  highlight: number;
  grain: number;
  frequency: number;
};
type Material = NonNullable<Mesh["material"]>;
const finishes: Record<Material | "matte", Surface> = {
  matte: { wrap: 0.12, gloss: 17, highlight: 2, grain: 0, frequency: 0 },
  skin: { wrap: 0.28, gloss: 20, highlight: 7, grain: 0, frequency: 0 },
  eye: { wrap: 0.08, gloss: 58, highlight: 28, grain: 0, frequency: 0 },
  hair: { wrap: 0.15, gloss: 13, highlight: 25, grain: 0, frequency: 0 },
  felt: { wrap: 0.22, gloss: 10, highlight: 4, grain: 1, frequency: 4.4 },
  knit: { wrap: 0.2, gloss: 12, highlight: 4, grain: 1, frequency: 5.2 },
  twill: { wrap: 0.12, gloss: 16, highlight: 3, grain: 1, frequency: 3.6 },
  brass: { wrap: 0.04, gloss: 26, highlight: 55, grain: 0, frequency: 0 },
  leather: { wrap: 0.09, gloss: 21, highlight: 15, grain: 1, frequency: 3.5 },
};

// Periodic material relief in object-space units. Mip levels preserve the broad
// albedo when a knitted stitch or a leather pore falls below one screen pixel.
type Fabric = "felt" | "knit" | "twill" | "leather" | "hair";
const fabrics = {} as Record<Fabric, Float32Array[]>;
let noiseSeed = 127189;
function noise() {
  noiseSeed = (Math.imul(noiseSeed, 1664525) + 1013904223) >>> 0;
  return noiseSeed / 4294967296 - 0.5;
}
for (const name of ["felt", "knit", "twill", "leather", "hair"] as const) {
  const swatch = new Float32Array(64 * 64);
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) {
      const fleck = noise();
      const loop = Math.sin(
        2 * Math.PI * (y / 10.6666667 - Math.abs((x % 8) - 4) / 12),
      );
      const ridge = Math.cos((2 * Math.PI * x) / 8);
      let lift: number;
      if (name === "hair") {
        const u =
          ((x +
            0.85 * Math.sin((y * Math.PI) / 32) +
            0.33 * Math.sin((y * Math.PI) / 16)) *
            Math.PI) /
          32;
        lift =
          0.026 * Math.sin(u * 8) +
          0.055 * Math.sin(u * 18 + 0.7) +
          0.019 * Math.cos(u * 25) +
          0.012 * fleck;
      } else if (name === "knit")
        lift =
          0.018 * ridge +
          0.029 * loop * (0.65 + 0.35 * Math.abs(ridge)) +
          0.021 * fleck;
      else if (name === "felt")
        lift = 0.12 * fleck + 0.012 * Math.sin(((x - 3 * y) * Math.PI) / 4);
      else if (name === "twill")
        lift = 0.033 * Math.sin(((x + 2 * y) * Math.PI) / 4) + 0.041 * fleck;
      else lift = 0.045 * fleck + 0.011 * Math.cos(((x + y) * Math.PI) / 4);
      swatch[y * 64 + x] = lift;
    }
  const levels = [swatch];
  for (let size = 32; size >= 1; size /= 2) {
    const parent = levels[levels.length - 1],
      mip = new Float32Array(size * size);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const i = 2 * y * size * 2 + x * 2;
        mip[y * size + x] =
          (parent[i] +
            parent[i + 1] +
            parent[i + size * 2] +
            parent[i + size * 2 + 1]) *
          0.25;
      }
    levels.push(mip);
  }
  fabrics[name] = levels;
}

const stride = 13;
let projected = new Float32Array(0),
  depth = new Float32Array(0);
let keyLight = new Float32Array(0),
  shadow = new Float32Array(0);
const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

export function renderPicnicModel(
  model: Pick<Model, "parts">,
  yaw: number,
  width: number,
  height: number,
  pixels: Uint8ClampedArray,
) {
  const count = model.parts.reduce(
    (sum, part) => sum + part.mesh.vertices.length / 6,
    0,
  );
  if (projected.length < count * stride)
    projected = new Float32Array(Math.ceil(count * 1.12) * stride);
  const v = projected,
    area = width * height;
  if (depth.length < area) {
    depth = new Float32Array(area);
    keyLight = new Float32Array(area);
  }
  depth.fill(-Infinity, 0, area);
  pixels.fill(0);
  const shadowSize = width < 280 ? 192 : 320;
  if (shadow.length < shadowSize * shadowSize)
    shadow = new Float32Array(shadowSize * shadowSize);
  shadow.fill(-Infinity, 0, shadowSize * shadowSize);
  const shadowScale = shadowSize / 266,
    center = shadowSize / 2;
  const scale = height / 224,
    ground = height * 0.982,
    mid = width * 0.5;
  const cy = Math.cos((yaw * Math.PI) / 180),
    sy = Math.sin((yaw * Math.PI) / 180);
  let start = 0;
  for (const part of model.parts) {
    const {
      mesh,
      frame: f,
      size: [sx, syScale, sz],
    } = part;
    const finish = finishes[mesh.material ?? "matte"];
    const src = mesh.vertices;
    // Each joint's transform followed by the yaw and six-degree camera pitch.
    const m = new Array<number>(12);
    for (let i = 0; i < 4; i++) {
      m[i] = cy * f[i] + sy * f[8 + i];
      const z = cy * f[8 + i] - sy * f[i];
      m[i + 4] = cp * f[4 + i] - sp * z;
      m[i + 8] = sp * f[4 + i] + cp * z;
    }
    for (let i = 0, k = start; i < src.length; i += 6, k += stride) {
      const x = src[i] * sx,
        y = src[i + 1] * syScale,
        z = src[i + 2] * sz;
      const cx = m[0] * x + m[1] * y + m[2] * z + m[3];
      const wy = m[4] * x + m[5] * y + m[6] * z + m[7];
      const cz = m[8] * x + m[9] * y + m[10] * z + m[11];
      const nx = src[i + 3] / sx,
        ny = src[i + 4] / syScale,
        nz = src[i + 5] / sz;
      const inv = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
      const a = (m[0] * nx + m[1] * ny + m[2] * nz) * inv;
      const b = (m[4] * nx + m[5] * ny + m[6] * nz) * inv;
      const c = (m[8] * nx + m[9] * ny + m[10] * nz) * inv;
      const facingSun = a * lx + b * ly + c * lz;
      const diffuse = clamp01((facingSun + finish.wrap) / (1 + finish.wrap));
      const spec = Math.max(0, a * hx + b * hy + c * hz) ** finish.gloss;
      v[k] = mid + cx * scale;
      v[k + 1] = ground - wy * scale;
      v[k + 2] = cz;
      v[k + 3] = center + (rx * cx + rz * cz) * shadowScale;
      v[k + 4] = center - (ux * cx + uy * (wy - 108) + uz * cz) * shadowScale;
      v[k + 5] = lx * cx + ly * (wy - 108) + lz * cz;
      const ambient = 0.675 + 0.07 * b + 0.025 * c;
      v[k + 6] =
        ambient + (mesh.fillLight ?? 0) * (1 - ambient) + diffuse * 0.31;
      v[k + 7] = diffuse;
      v[k + 8] = spec * finish.highlight;
      v[k + 9] = mesh.pigment?.[i / 6] ?? 0;
      v[k + 10] = x;
      v[k + 11] = y;
      v[k + 12] = z;
    }
    // Orthographic shadow pass. Depth is measured toward the sun.
    const indices = mesh.indices;
    for (let i = 0; i < indices.length; i += 3) {
      const a = start + indices[i] * stride,
        b = start + indices[i + 1] * stride,
        c = start + indices[i + 2] * stride;
      const ax = v[a + 3],
        ay = v[a + 4],
        bx = v[b + 3],
        by = v[b + 4],
        cx = v[c + 3],
        cy = v[c + 4];
      const cross = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (cross >= -0.00001) continue;
      const minX = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)),
        maxX = Math.min(shadowSize - 1, Math.floor(Math.max(ax, bx, cx) - 0.5));
      const minY = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)),
        maxY = Math.min(shadowSize - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
      const dxB = (cy - ay) / cross,
        dyB = (ax - cx) / cross,
        dxC = (ay - by) / cross,
        dyC = (bx - ax) / cross;
      const z0 = v[a + 5],
        zb = v[b + 5] - z0,
        zc = v[c + 5] - z0;
      for (let y = minY; y <= maxY; y++) {
        let wb = (minX + 0.5 - ax) * dxB + (y + 0.5 - ay) * dyB,
          wc = (minX + 0.5 - ax) * dxC + (y + 0.5 - ay) * dyC;
        for (
          let x = minX, p = y * shadowSize + x;
          x <= maxX;
          x++, p++, wb += dxB, wc += dxC
        ) {
          if (wb < 0 || wc < 0 || wb + wc > 1) continue;
          const z = z0 + wb * zb + wc * zc;
          if (z > shadow[p]) shadow[p] = z;
        }
      }
    }
    start += (src.length / 6) * stride;
  }

  start = 0;
  for (const part of model.parts) {
    const { mesh, color, tint = color } = part;
    const red = color >> 16,
      green = (color >> 8) & 255,
      blue = color & 255;
    const dr = (tint >> 16) - red,
      dg = ((tint >> 8) & 255) - green,
      db = (tint & 255) - blue;
    const finish = finishes[mesh.material ?? "matte"];
    const fiber = mesh.fiberUV;
    const swatch = fiber
      ? fabrics.hair
      : finish.grain
        ? fabrics[mesh.material as Fabric]
        : null;
    const indices = mesh.indices,
      skin = mesh.material === "skin";
    for (let i = 0; i < indices.length; i += 3) {
      const a = start + indices[i] * stride,
        b = start + indices[i + 1] * stride,
        c = start + indices[i + 2] * stride;
      const ax = v[a],
        ay = v[a + 1],
        bx = v[b],
        by = v[b + 1],
        cx = v[c],
        cy = v[c + 1];
      const cross = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (cross >= -0.00001) continue;
      const minX = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)),
        maxX = Math.min(width - 1, Math.floor(Math.max(ax, bx, cx) - 0.5));
      const minY = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)),
        maxY = Math.min(height - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
      if (minX > maxX || minY > maxY) continue;
      const dxB = (cy - ay) / cross,
        dyB = (ax - cx) / cross,
        dxC = (ay - by) / cross,
        dyC = (bx - ax) / cross;
      const z0 = v[a + 2],
        zb = v[b + 2] - z0,
        zc = v[c + 2] - z0;
      let u0 = 0,
        ub = 0,
        uc = 0,
        t0 = 0,
        tb = 0,
        tc = 0,
        side = 0,
        mask = 0;
      let mip: Float32Array | undefined;
      if (swatch && fiber) {
        // Strand coordinates curl with the hair mesh, including the seam around
        // the final ring. Prefilter fine highlights when they recede in a profile.
        const ka = indices[i] * 2,
          kb = indices[i + 1] * 2,
          kc = indices[i + 2] * 2;
        u0 = fiber[ka];
        ub = fiber[kb] - u0;
        uc = fiber[kc] - u0;
        ub -= Math.round(ub);
        uc -= Math.round(uc);
        t0 = fiber[ka + 1];
        tb = fiber[kb + 1] - t0;
        tc = fiber[kc + 1] - t0;
        const footprint =
          64 *
          Math.max(
            Math.abs(ub * dxB + uc * dxC),
            Math.abs(ub * dyB + uc * dyC),
            Math.abs(tb * dxB + tc * dxC),
            Math.abs(tb * dyB + tc * dyC),
          );
        const level = Math.min(
          6,
          Math.floor(Math.log2(Math.max(1, footprint))),
        );
        side = 64 >> level;
        mask = side - 1;
        mip = swatch[level];
        u0 *= side;
        ub *= side;
        uc *= side;
        t0 *= side;
        tb *= side;
        tc *= side;
      } else if (swatch) {
        const vx = v[b + 10] - v[a + 10],
          vy = v[b + 11] - v[a + 11],
          vz = v[b + 12] - v[a + 12];
        const wx = v[c + 10] - v[a + 10],
          wy = v[c + 11] - v[a + 11],
          wz = v[c + 12] - v[a + 12];
        const nx = Math.abs(vy * wz - vz * wy),
          ny = Math.abs(vz * wx - vx * wz),
          nz = Math.abs(vx * wy - vy * wx);
        const u = nx > ny && nx > nz ? 12 : 10,
          t = ny > nx && ny > nz ? 12 : 11;
        const freq = finish.frequency,
          footprint = Math.max(
            1,
            freq / scale,
            Math.abs(
              ((v[b + u] - v[a + u]) * dxB + (v[c + u] - v[a + u]) * dxC) *
                freq,
            ),
            Math.abs(
              ((v[b + t] - v[a + t]) * dyB + (v[c + t] - v[a + t]) * dyC) *
                freq,
            ),
          );
        const level = Math.min(6, Math.floor(Math.log2(footprint)));
        const rate = freq / (1 << level);
        mip = swatch[level];
        side = 64 >> level;
        mask = side - 1;
        u0 = v[a + u] * rate;
        ub = (v[b + u] - v[a + u]) * rate;
        uc = (v[c + u] - v[a + u]) * rate;
        t0 = v[a + t] * rate;
        tb = (v[b + t] - v[a + t]) * rate;
        tc = (v[c + t] - v[a + t]) * rate;
      }
      for (let y = minY; y <= maxY; y++) {
        let wb = (minX + 0.5 - ax) * dxB + (y + 0.5 - ay) * dyB,
          wc = (minX + 0.5 - ax) * dxC + (y + 0.5 - ay) * dyC;
        for (
          let x = minX, p = y * width + x;
          x <= maxX;
          x++, p++, wb += dxB, wc += dxC
        ) {
          if (wb < 0 || wc < 0 || wb + wc > 1) continue;
          const z = z0 + wb * zb + wc * zc;
          if (z <= depth[p]) continue;
          depth[p] = z;
          const wa = 1 - wb - wc;
          let light = v[a + 6] * wa + v[b + 6] * wb + v[c + 6] * wc;
          const direct = v[a + 7] * wa + v[b + 7] * wb + v[c + 7] * wc;
          const spec = v[a + 8] * wa + v[b + 8] * wb + v[c + 8] * wc;
          const pigment = v[a + 9] * wa + v[b + 9] * wb + v[c + 9] * wc;
          if (mip) {
            const u = u0 + wb * ub + wc * uc,
              t = t0 + wb * tb + wc * tc,
              ix = Math.floor(u),
              iy = Math.floor(t);
            const f = u - ix,
              g = t - iy,
              j = (iy & mask) * side,
              k = ((iy + 1) & mask) * side;
            light +=
              (mip[j + (ix & mask)] * (1 - f) +
                mip[j + ((ix + 1) & mask)] * f) *
                (1 - g) +
              (mip[k + (ix & mask)] * (1 - f) +
                mip[k + ((ix + 1) & mask)] * f) *
                g;
          }
          const q = p * 4;
          pixels[q] =
            (red + dr * pigment) * (light + 0.032 * direct) +
            (skin ? 7 : 2) +
            spec;
          pixels[q + 1] = (green + dg * pigment) * light + 1 + spec * 0.91;
          pixels[q + 2] =
            (blue + db * pigment) * (light + 0.018 - 0.045 * direct) +
            2 +
            spec * 0.75;
          pixels[q + 3] = 255;
          keyLight[p] = (skin ? 0.15 : 0.21) * direct + 0.032;
        }
      }
    }
    start += (mesh.vertices.length / 6) * stride;
  }
  const contactStep = Math.max(1, Math.round(scale * 2.2));
  for (let y = 0; y < height; y++)
    for (let x = 0, p = y * width; x < width; x++, p++) {
      const z = depth[p];
      if (z === -Infinity) continue;
      const wx = (x + 0.5 - mid) / scale,
        wy = (ground - y - 0.5) / scale - 108;
      const u = center + (rx * wx + rz * z) * shadowScale - 0.5,
        t = center - (ux * wx + uy * wy + uz * z) * shadowScale - 0.5;
      const ix = Math.floor(u),
        iy = Math.floor(t);
      if (ix < 0 || iy < 0 || ix >= shadowSize - 1 || iy >= shadowSize - 1)
        continue;
      const receiver = lx * wx + ly * wy + lz * z + 1.8,
        j = iy * shadowSize + ix;
      const f = u - ix,
        g = t - iy;
      let coverage = 0;
      // An area of penumbra around the brim, nose and fingers avoids a jagged
      // painted stripe across the cheek when the wardrobe camera is magnified.
      const radius = Math.max(1, Math.round(shadowScale * 1.5));
      for (let tap = 0; tap < 4; tap++) {
        const offset =
          tap === 0
            ? -radius
            : tap === 1
              ? radius
              : tap === 2
                ? -radius * shadowSize
                : radius * shadowSize;
        const i = j + offset;
        if (i < 0 || i + shadowSize + 1 >= shadowSize * shadowSize) continue;
        coverage +=
          (clamp01((shadow[i] - receiver) * 0.19) * (1 - f) +
            clamp01((shadow[i + 1] - receiver) * 0.19) * f) *
            (1 - g) +
          (clamp01((shadow[i + shadowSize] - receiver) * 0.19) * (1 - f) +
            clamp01((shadow[i + shadowSize + 1] - receiver) * 0.19) * f) *
            g;
      }
      coverage *= 0.25;
      // Nearby folds, the strap on the chest and hair against the skin receive
      // contact shade. Paired samples cancel slopes on a smooth exposed cheek.
      let contact = 0;
      if (
        x >= contactStep &&
        x < width - contactStep &&
        y >= contactStep &&
        y < height - contactStep
      ) {
        const row = contactStep * width;
        contact =
          0.041 *
            clamp01(
              (depth[p - contactStep] + depth[p + contactStep] - 2 * z - 1.6) /
                7,
            ) +
          0.041 * clamp01((depth[p - row] + depth[p + row] - 2 * z - 1.6) / 7);
      }
      const shade = keyLight[p] * coverage + contact,
        q = p * 4;
      pixels[q] *= 1 - shade * 0.92;
      pixels[q + 1] *= 1 - shade;
      pixels[q + 2] *= 1 - shade * 0.94;
    }
}
