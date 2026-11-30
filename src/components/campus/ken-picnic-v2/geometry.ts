import { globe, joint, Model, origin, surface, type Mesh, type Point3, type Transform } from '../avatar-mesh';

export { joint, Model, origin, surface };
export type { Mesh, Point3, Transform };
export type Finish = NonNullable<Mesh['material']>;
export type Section = [height: number, radiusX: number, radiusZ: number, z: number];
export type Station = [x: number, y: number, z: number, halfWidth: number, halfDepth: number];
const tau = 2 * Math.PI;
export const unitScale: Point3 = [1, 1, 1];
export const clamp = (n: number, low = 0, high = 1) => Math.max(low, Math.min(high, n));
const signed = (n: number, exp: number) => Math.sign(n) * Math.abs(n) ** exp;

// Interpolate authored cross sections without faceted changes in their tangents.
export function sampleCurve<T extends number[]>(points: T[], t: number): T {
  const x = clamp(t) * (points.length - 1);
  const i = Math.min(Math.floor(x), points.length - 2),
    f = x - i;
  const a = points[Math.max(i - 1, 0)],
    b = points[i],
    c = points[i + 1],
    d = points[Math.min(i + 2, points.length - 1)];
  return b.map((v, k) => {
    const first = (c[k] - a[k]) * 0.5,
      last = (d[k] - v) * 0.5,
      delta = c[k] - v;
    return v + f * (first + f * (3 * delta - 2 * first - last + f * (first + last - 2 * delta)));
  }) as T;
}
export function sculpt(
  cols: number,
  rows: number,
  sample: (u: number, t: number) => Point3,
  finish: Finish,
  tint?: (u: number, t: number, point: Point3) => number,
) {
  const mesh = surface(cols, rows, sample);
  mesh.material = finish;
  if (tint) {
    mesh.pigment = Float32Array.from({ length: mesh.vertices.length / 6 }, (_, i) => {
      const u = (tau * (i % cols)) / cols,
        t = Math.floor(i / cols) / rows;
      return clamp(tint(u, t, mesh.vertices.slice(i * 6, i * 6 + 3) as Point3));
    });
  }
  return mesh;
}
export function loft(
  sections: Section[],
  finish: Finish,
  modify?: (u: number, t: number, p: Point3) => Point3,
  pigment?: (u: number, t: number, point: Point3) => number,
  exponent = 1,
  cols = 40,
) {
  return sculpt(
    cols,
    Math.max(18, 3 * sections.length),
    (u, t) => {
      const [y, rx, rz, z] = sampleCurve(sections, t);
      const p: Point3 = [
        Math.max(rx, 0.008) * signed(Math.sin(u), exponent),
        y,
        z + Math.max(rz, 0.008) * signed(Math.cos(u), exponent),
      ];
      return modify ? modify(u, t, p) : p;
    },
    finish,
    pigment,
  );
}

function unit(x: number, y: number, z: number): Point3 {
  const d = Math.hypot(x, y, z) || 1;
  return [x / d, y / d, z / d];
}
function cross(a: Point3, b: Point3): Point3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

// A lock or seam is a swept volume with a stable outward-facing ribbon surface.
// The strand grooves follow its length through bends and across the silhouette.
export function sweep(points: Station[], outward: Point3, finish: Finish, strand = false) {
  const cols = strand ? 30 : 10,
    rows = strand ? 22 : Math.max(8, points.length * 2);
  const mesh = sculpt(
    cols,
    rows,
    (u, t) => {
      const [x, y, z, w, d] = sampleCurve(points, t);
      const a = sampleCurve(points, t - 0.0003),
        b = sampleCurve(points, t + 0.0003);
      const tangent = unit(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      let width = cross(outward, tangent);
      if (Math.hypot(...width) < 0.015) width = cross([0, 1, 0], tangent);
      width = unit(...width);
      const normal = cross(tangent, width);
      const su = Math.sin(u),
        cu = Math.cos(u);
      const flow = strand ? 1 + 0.016 * Math.sin(su * 20 + 1.3 * t) * Math.max(0, cu) : 1;
      const side = Math.max(0.018, w) * su,
        depth = Math.max(0.018, d) * cu * flow;
      return [
        x + width[0] * side + normal[0] * depth,
        y + width[1] * side + normal[1] * depth,
        z + width[2] * side + normal[2] * depth,
      ];
    },
    finish,
    strand
      ? (u, t) =>
          0.07 +
          0.21 * (1 - Math.cos(u)) +
          0.27 * (1 - t) ** 3 +
          0.13 * (0.5 + 0.5 * Math.cos(Math.sin(u) * 14 + 1.3 * t))
      : undefined,
  );
  if (strand)
    Object.assign(mesh, {
      fiberUV: Float32Array.from({ length: cols * (rows + 1) * 2 }, (_, i) =>
        i % 2 ? Math.floor(i / (cols * 2)) / rows : ((i / 2) % cols) / cols,
      ),
    });
  return mesh;
}
const globes = new Map<Finish, Mesh>();
export function oval(
  m: Model,
  p: Transform,
  at: Point3,
  size: Point3,
  color: number,
  finish: Finish,
  rotation: Point3 = [0, 0, 0],
) {
  if (!globes.has(finish)) globes.set(finish, sculpt(24, 16, globe, finish));
  m.add(globes.get(finish)!, joint(p, at, rotation), color, size);
}
export function seam(
  m: Model,
  p: Transform,
  path: Point3[],
  radius: number,
  color: number,
  finish: Finish,
  out: Point3 = [0, 0, 1],
) {
  const points: Station[] = path.map(([x, y, z], i) => [
    x,
    y,
    z,
    radius * (i === 0 || i === path.length - 1 ? 0.48 : 1),
    radius,
  ]);
  m.add(sweep(points, out, finish), p, color);
}
export function compose(a: Transform, b: Transform) {
  const f: number[] = [];
  for (let i = 0; i < 12; i += 4)
    for (let j = 0; j < 4; j++)
      f.push(a[i] * b[j] + a[i + 1] * b[j + 4] + a[i + 2] * b[j + 8] + (j === 3 ? a[i + 3] : 0));
  return f;
}
export type Region = 'face' | 'expression' | 'hand' | 'sleeve' | 'shoe' | 'bag';
export function attach(m: Model, p: Transform, group: Model, semantic?: Region) {
  for (const part of group.parts) {
    const attached = { ...part, frame: compose(p, part.frame), semantic };
    m.parts.push(attached);
  }
}
export function cached<P extends unknown[]>(make: (...args: P) => Model) {
  const groups = new Map<string, Model>();
  return (...args: P) => {
    const key = JSON.stringify(args);
    const existing = groups.get(key);
    if (existing) return existing;
    if (groups.size > 120) groups.clear();
    const value = make(...args);
    groups.set(key, value);
    return value;
  };
}
