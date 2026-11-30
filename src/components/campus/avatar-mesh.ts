/** Orthographic meshes for the small, transparent characters in the plaza. One depth
 * buffer per render lets portraits, the wardrobe and a full room share the same model. */
export type Point3 = [number, number, number];
export type Transform = number[];
type Material = 'felt' | 'twill' | 'leather' | 'knit' | 'hair' | 'skin' | 'brass' | 'eye';
export type Mesh = {
  vertices: number[];
  indices: number[];
  pigment?: Float32Array;
  fiberUV?: Float32Array;
  material?: Material;
  fillLight?: number;
};
type Part = { mesh: Mesh; frame: Transform; size: Point3; color: number; tint?: number };
export const origin: Transform = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const zero: Point3 = [0, 0, 0];
const radians = Math.PI / 180;

export function mix(a: number, b: number, weight: number) {
  let color = 0;
  for (const shift of [16, 8, 0])
    color |= Math.round(((a >> shift) & 255) * (1 - weight) + ((b >> shift) & 255) * weight) << shift;
  return color;
}

function multiply(a: Transform, b: Transform): Transform {
  const out = [];
  for (let row = 0; row < 12; row += 4) {
    for (let col = 0; col < 4; col++) {
      out.push(a[row] * b[col] + a[row + 1] * b[col + 4] + a[row + 2] * b[col + 8] + (col === 3 ? a[row + 3] : 0));
    }
  }
  return out;
}

export function joint(parent: Transform, at: Point3, rotation: Point3 = zero) {
  const [x, y, z] = rotation.map((angle) => angle * radians);
  const cx = Math.cos(x),
    sx = Math.sin(x),
    cy = Math.cos(y),
    sy = Math.sin(y),
    cz = Math.cos(z),
    sz = Math.sin(z);
  return multiply(parent, [
    cz * cy,
    cz * sy * sx - sz * cx,
    cz * sy * cx + sz * sx,
    at[0],
    sz * cy,
    sz * sy * sx + cz * cx,
    sz * sy * cx - cz * sx,
    at[1],
    -sy,
    cy * sx,
    cy * cx,
    at[2],
  ]);
}

/** Local Y follows the seam or limb from its first attachment to its second. */
export function along(parent: Transform, a: Point3, b: Point3) {
  const y = unit(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const x = Math.abs(y[2]) > 0.98 ? unit(0, -y[2], y[1]) : unit(y[1], -y[0], 0);
  const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
  return multiply(parent, [x[0], y[0], z[0], a[0], x[1], y[1], z[1], a[1], x[2], y[2], z[2], a[2]]);
}

function unit(x: number, y: number, z: number): Point3 {
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
}

/** Closed rings wind from crown to feet. Derivatives keep normals smooth at the seam. */
export function surface(cols: number, rows: number, sample: (angle: number, t: number) => Point3, open = false): Mesh {
  const vertices: number[] = [],
    indices: number[] = [];
  const stride = open ? cols + 1 : cols;
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i < stride; i++) {
      const u = (i / cols) * Math.PI * 2,
        v = j / rows;
      const inner = Math.min(0.9999, Math.max(0.0001, v));
      const a = sample(u - 0.0001, inner),
        b = sample(u + 0.0001, inner);
      const c = sample(u, inner - 0.0001),
        d = sample(u, inner + 0.0001);
      const ux = b[0] - a[0],
        uy = b[1] - a[1],
        uz = b[2] - a[2];
      const vx = d[0] - c[0],
        vy = d[1] - c[1],
        vz = d[2] - c[2];
      vertices.push(...sample(u, v), ...unit(vy * uz - vz * uy, vz * ux - vx * uz, vx * uy - vy * ux));
      if (j === rows || (open && i === cols)) continue;
      const left = j * stride + i,
        right = j * stride + ((i + 1) % stride);
      indices.push(left, left + stride, right, right, left + stride, right + stride);
    }
  return { vertices, indices };
}

export function globe(angle: number, t: number): Point3 {
  const latitude = t * Math.PI,
    ring = Math.sin(latitude);
  return [ring * Math.sin(angle), Math.cos(latitude), ring * Math.cos(angle)];
}
const sphere = surface(28, 18, globe),
  detail = surface(14, 10, globe);
const one: Point3 = [1, 1, 1];

// A small repeating swatch is sampled in local model coordinates. The weave rotates
// with the garment and fades below a pixel at the ordinary map scale.
const swatches: Partial<Record<Material, Float32Array>> & Record<'felt' | 'twill' | 'leather', Float32Array> = {
  felt: new Float32Array(4096),
  twill: new Float32Array(4096),
  leather: new Float32Array(4096),
};
let seed = 93851;
for (let y = 0; y < 64; y++)
  for (let x = 0; x < 64; x++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const fleck = seed / 4294967296 - 0.5,
      i = y * 64 + x;
    swatches.felt[i] = fleck * 0.103 + 0.016 * Math.sin(((x + 2 * y) * Math.PI) / 4);
    swatches.twill[i] = fleck * 0.042 + 0.022 * Math.cos(((x + y * 2) * Math.PI) / 3);
    swatches.leather[i] = fleck * 0.032 + 0.009 * Math.cos(((x - y) * Math.PI) / 4);
  }

export class Model {
  parts: Part[] = [];
  add(mesh: Mesh, frame: Transform, color: number, size: Point3 = one, tint?: number) {
    this.parts.push({ mesh, frame, color, size, tint });
  }
  oval(parent: Transform, at: Point3, size: Point3, color: number, rotation: Point3 = zero) {
    this.add(Math.max(...size) > 17 ? sphere : detail, joint(parent, at, rotation), color, size);
  }
  stroke(parent: Transform, points: Point3[], radius: number, color: number) {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i];
      const delta: Point3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const mid: Point3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
      const bone = along(parent, mid, b);
      this.add(detail, bone, color, [radius, Math.hypot(...delta) / 2 + radius, radius]);
    }
    for (const point of points.slice(1, -1)) this.oval(parent, point, [radius, radius, radius], color);
  }
}

// Reuse scratch memory while painting successive angles. The caller owns the RGBA output.
let depth = new Float32Array(0),
  screen = new Float32Array(0),
  coordinates = new Float32Array(0);
export function renderModel(model: Model, yaw: number, width: number, height: number, pixels: Uint8ClampedArray) {
  const camera = multiply(joint(origin, zero, [6, 0, 0]), joint(origin, zero, [0, yaw, 0]));
  const scale = height / 224,
    ground = height * 0.982;
  if (depth.length < width * height) depth = new Float32Array(width * height);
  depth.fill(-Infinity, 0, width * height);
  pixels.fill(0);
  for (const {
    mesh,
    frame,
    size: [sx, sy, sz],
    color,
    tint,
  } of model.parts) {
    const m = multiply(camera, frame),
      verts = mesh.vertices;
    const count = verts.length / 6;
    if (screen.length < count * 5) screen = new Float32Array(count * 5);
    const swatch = mesh.material && swatches[mesh.material];
    if (swatch && coordinates.length < count * 2) coordinates = new Float32Array(count * 2);
    for (let i = 0, k = 0; i < verts.length; i += 6, k += 5) {
      const x = verts[i] * sx,
        y = verts[i + 1] * sy,
        z = verts[i + 2] * sz;
      const nx = verts[i + 3] / sx,
        ny = verts[i + 4] / sy,
        nz = verts[i + 5] / sz;
      const inv = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
      const vx = (m[0] * nx + m[1] * ny + m[2] * nz) * inv;
      const vy = (m[4] * nx + m[5] * ny + m[6] * nz) * inv;
      const vz = (m[8] * nx + m[9] * ny + m[10] * nz) * inv;
      const key = -0.49 * vx + 0.72 * vy + 0.49 * vz;
      screen[k] = width / 2 + (m[0] * x + m[1] * y + m[2] * z + m[3]) * scale;
      screen[k + 1] = ground - (m[4] * x + m[5] * y + m[6] * z + m[7]) * scale;
      screen[k + 2] = m[8] * x + m[9] * y + m[10] * z + m[11];
      const sheen = Math.max(0, -0.28 * vx + 0.43 * vy + 0.85 * vz);
      const diffuse = 0.72 + 0.35 * Math.max(0, key) + 0.058 * vy + 0.045 * Math.max(0, vx) + 0.04 * sheen ** 12;
      screen[k + 3] = diffuse + (mesh.fillLight ?? 0) * Math.max(0, 1 - diffuse);
      screen[k + 4] = mesh.pigment?.[i / 6] ?? 0;
      if (swatch) {
        const uv = i / 3;
        coordinates[uv] = 1.4 * x + 0.87 * z;
        coordinates[uv + 1] = 1.6 * y + 0.47 * z;
      }
    }
    const red = color >> 16,
      green = (color >> 8) & 255,
      blue = color & 255;
    const tintR = ((tint ?? color) >> 16) - red,
      tintG = (((tint ?? color) >> 8) & 255) - green,
      tintB = ((tint ?? color) & 255) - blue;
    for (let f = 0; f < mesh.indices.length; f += 3) {
      const a = mesh.indices[f] * 5,
        b = mesh.indices[f + 1] * 5,
        c = mesh.indices[f + 2] * 5;
      const ax = screen[a],
        ay = screen[a + 1],
        bx = screen[b],
        by = screen[b + 1],
        cx = screen[c],
        cy = screen[c + 1];
      const cross = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (cross >= -0.00001) continue;
      const minX = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)),
        maxX = Math.min(width - 1, Math.floor(Math.max(ax, bx, cx) - 0.5));
      const minY = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)),
        maxY = Math.min(height - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
      const dxB = (cy - ay) / cross,
        dyB = (ax - cx) / cross,
        dxC = (ay - by) / cross,
        dyC = (bx - ax) / cross;
      const zB = screen[b + 2] - screen[a + 2],
        zC = screen[c + 2] - screen[a + 2];
      const lightB = screen[b + 3] - screen[a + 3],
        lightC = screen[c + 3] - screen[a + 3];
      const uv = mesh.indices[f] * 2,
        ub = mesh.indices[f + 1] * 2,
        uc = mesh.indices[f + 2] * 2;
      for (let py = minY; py <= maxY; py++) {
        let wb = (minX + 0.5 - ax) * dxB + (py + 0.5 - ay) * dyB,
          wc = (minX + 0.5 - ax) * dxC + (py + 0.5 - ay) * dyC;
        for (let px = minX, p = py * width + minX; px <= maxX; px++, p++, wb += dxB, wc += dxC) {
          if (wb < -0.00001 || wc < -0.00001 || wb + wc > 1.00001) continue;
          const z = screen[a + 2] + wb * zB + wc * zC;
          if (z <= depth[p]) continue;
          depth[p] = z;
          let light = screen[a + 3] + wb * lightB + wc * lightC;
          if (swatch) {
            const u = coordinates[uv] + wb * (coordinates[ub] - coordinates[uv]) + wc * (coordinates[uc] - coordinates[uv]);
            const v =
              coordinates[uv + 1] +
              wb * (coordinates[ub + 1] - coordinates[uv + 1]) +
              wc * (coordinates[uc + 1] - coordinates[uv + 1]);
            light += swatch[(Math.floor(v) & 63) * 64 + (Math.floor(u) & 63)] * Math.min(1, scale * 0.55);
          }
          const idx = p * 4;
          const pigment =
            tint === undefined
              ? 0
              : screen[a + 4] + wb * (screen[b + 4] - screen[a + 4]) + wc * (screen[c + 4] - screen[a + 4]);
          pixels[idx] = (red + tintR * pigment) * light + 3;
          pixels[idx + 1] = (green + tintG * pigment) * light + 1.5;
          pixels[idx + 2] = (blue + tintB * pigment) * light + 2;
          pixels[idx + 3] = 255;
        }
      }
    }
  }
  // Contact shade under the fringe, collar and layered clothing. The distance is in model units.
  const step = Math.max(1, Math.round(scale * 1.5)),
    stride = width * step;
  for (let y = step * 2; y < height; y++)
    for (let x = step * 2; x < width - step; x++) {
      const p = y * width + x,
        z = depth[p];
      if (z === -Infinity) continue;
      const near = depth[p - stride - step] - z,
        far = depth[p - 2 * stride - 2 * step] - z;
      const shade = 1 - 0.08 * Math.min(1, Math.max(0, (near - 2) / 5)) - 0.06 * Math.min(1, Math.max(0, (far - 4) / 8));
      const i = p * 4;
      pixels[i] *= shade;
      pixels[i + 1] *= shade;
      pixels[i + 2] *= shade;
    }
}
