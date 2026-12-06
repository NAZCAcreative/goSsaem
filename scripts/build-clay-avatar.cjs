// Cuts painted clay character sheets into one transparent atlas per character and writes the frame map.
// Usage: node scripts/build-clay-avatar.cjs
// Sheets live in public/campus/avatars/<character>/v1/. Optional sheets are skipped when the file is missing.
const fs = require('node:fs'), path = require('node:path'), sharp = require('sharp');
const CELL = [320, 400], STAND = 310, BASE = 388, COLS = 8;
const FACINGS = ['front', 'front-right', 'right', 'back-right', 'back', 'back-left', 'left', 'front-left'];

async function keyed(file) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info, bg = [data[0], data[1], data[2]], lum = (bg[0] + bg[1] + bg[2]) / 3;
  const isBg = i => { const r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2], l = (r + g + b) / 3;
    return Math.max(r, g, b) - Math.min(r, g, b) < 11 && l > lum - 85 && l < lum + 9; };
  const mask = new Uint8Array(w * h).fill(1), stack = [];
  const push = i => { if (mask[i] && isBg(i)) { mask[i] = 0; stack.push(i); } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (stack.length) { const i = stack.pop(), x = i % w; if (x) push(i - 1); if (x < w - 1) push(i + 1); if (i >= w) push(i - w); if (i < w * (h - 1)) push(i + w); }
  const rgba = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let sum = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h) { sum += mask[Y * w + X]; n++; } }
    const i = y * w + x;
    rgba[i * 4] = data[i * 3]; rgba[i * 4 + 1] = data[i * 3 + 1]; rgba[i * 4 + 2] = data[i * 3 + 2];
    rgba[i * 4 + 3] = mask[i] ? Math.round(255 * Math.min(1, sum / n * 1.35)) : 0;
  }
  return { rgba, w, h, mask };
}
function runs(count, length, min = 4) {
  const out = []; let start = -1, gap = 0;
  for (let i = 0; i <= length; i++) {
    const on = i < length && count(i) > 1;
    if (on) { if (start < 0) start = i; gap = 0; } else if (start >= 0 && (++gap > min || i === length)) { out.push([start, i - gap + 1]); start = -1; }
  }
  return out.filter(([a, b]) => b - a > 30);
}
async function alphaSheet(file) {
  const { data: rgba, info: { width: w, height: h } } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < mask.length; i++) mask[i] = rgba[i * 4 + 3] > 20 ? 1 : 0;
  return { rgba, w, h, mask };
}
/** Finds `rows` × `cols` figures on a sheet and returns them row by row, each with its sheet attached. */
async function sheet(dir, name, rows, cols, transparent = false) {
  const file = path.join(dir, 'source-' + name + (transparent ? '.webp' : '.png'));
  if (!fs.existsSync(file)) return null;
  const image = transparent ? await alphaSheet(file) : await keyed(file), { mask, w, h } = image;
  const bands = runs(y => { let n = 0; for (let x = 0; x < w; x++) n += mask[y * w + x]; return n; }, h, 10);
  if (bands.length !== rows) throw new Error(name + ': expected ' + rows + ' rows, found ' + bands.length);
  return bands.map(([top, bottom]) => {
    const found = runs(x => { let n = 0; for (let y = top; y < bottom; y++) n += mask[y * w + x]; return n; }, w);
    if (found.length !== cols) throw new Error(name + ': expected ' + cols + ' figures in a row, found ' + found.length);
    return found.map(([left, right]) => {
      let t = bottom, b = top;
      for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) if (mask[y * w + x]) { if (y < t) t = y; if (y > b) b = y; }
      function centerX(start, end) {
        let sum = 0, n = 0;
        for (let y = start; y < end; y++) for (let x = left; x < right; x++) if (mask[y * w + x]) { sum += x; n++; }
        return sum / n;
      }
      return { image, left, right, top: t, bottom: b + 1, pivot: centerX(t, t + (b - t) * .42), feet: centerX(Math.floor(b - (b - t) * .08), b + 1), tall: b + 1 - t };
    });
  });
}
const median = list => list.map(f => f.tall).sort((a, b) => a - b)[list.length >> 1];
const side = (frame, flip = false) => ({ frame, flip });

async function build(id, collect) {
  const dir = path.resolve('public/campus/avatars/' + id + '/v1');
  const plan = [], add = (figures, scale) => { const start = plan.length; for (const f of figures) plan.push([f, scale]); return start; };
  const map = await collect(dir, add);
  if (!map) { console.log(id, 'skipped: no sheets yet'); return null; }
  const tops = [], layers = [];
  for (const [index, [f, scale]] of plan.entries()) {
    const width = Math.round((f.right - f.left) * scale), tall = Math.round(f.tall * scale);
    const cut = await sharp(f.image.rgba, { raw: { width: f.image.w, height: f.image.h, channels: 4 } })
      .extract({ left: f.left, top: f.top, width: f.right - f.left, height: f.tall }).resize(width, tall, { kernel: 'lanczos3' }).png().toBuffer();
    const x = Math.round(CELL[0] / 2 - (f.pivot - f.left) * scale), y = BASE - tall;
    if (x < 0 || y < 0 || x + width > CELL[0]) throw new Error(id + ' frame ' + index + ' leaves its cell: ' + [x, y, width, tall]);
    tops.push(+(y / CELL[1]).toFixed(3));
    layers.push({ input: cut, left: (index % COLS) * CELL[0] + x, top: Math.floor(index / COLS) * CELL[1] + y });
  }
  const rows = Math.ceil(plan.length / COLS);
  await sharp({ create: { width: COLS * CELL[0], height: rows * CELL[1], channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(layers).webp({ quality: 90, alphaQuality: 95 }).toFile(path.join(dir, 'atlas.webp'));
  console.log(id, plan.length, 'frames', COLS * CELL[0] + 'x' + rows * CELL[1]);
  return { image: '/campus/avatars/' + id + '/v1/atlas.webp', cols: COLS, rows, tops, ...map };
}
/** Walk and stand tables for every facing; diagonals fall back to the side and back views until they are painted. */
function directions(front, right, back, diagonal = {}) {
  const table = { front: side(front), right: side(right), left: side(right, true), back: side(back),
    'front-right': side(right), 'front-left': side(right, true), 'back-right': side(back), 'back-left': side(back, true) };
  for (const [facing, frame] of Object.entries(diagonal)) table[facing] = side(frame);
  return Object.fromEntries(FACINGS.map(facing => [facing, table[facing]]));
}

(async () => {
  // The girl student: walk sheet (front, side, back, wave), emotes, eight standing turns, diagonal walks.
  const girl = await build('clay-student', async (dir, add) => {
    const walk = await sheet(dir, 'walk', 4, 4), emote = await sheet(dir, 'emotes', 1, 6), idle = await sheet(dir, 'idle', 2, 4), diag = await sheet(dir, 'diagonal', 4, 4);
    const scale = STAND / median(walk[3]);
    const [front, right, back, wave] = walk.map(row => add(row, scale));
    const e = add(emote[0], STAND / emote[0][0].tall);
    const stand = idle ? add(idle.flat(), STAND / median(idle.flat())) : -1;
    // Diagonal strides are painted at the same size as the other walks, so they share the walk sheet's scale by stride height.
    const d = diag ? diag.map(row => add(row, scale * median(walk.slice(0, 3).flat()) / median(diag.flat()))) : null;
    const poses = await sheet(dir, 'actions', 6, 4, true);
    // Columns are front-right, right, back-right and back. Mirror the first three for leftward poses.
    // Keep the planted feet aligned through gestures, and the hips in place when sitting.
    const actionNames = ['wave', 'bow', 'dance', 'sit', 'waveOut', 'danceStep'];
    const actionHeights = [310, 284, 310, 262, 310, 310];
    const actions = Object.fromEntries(poses.map((row, i) => [
      actionNames[i], add(row.map(f => ({ ...f, pivot: actionNames[i] === 'sit' ? f.pivot : f.feet })), actionHeights[i] / median(row)),
    ]));
    return { actions, walk: directions(front, right, back, d ? { 'front-right': d[0], 'front-left': d[1], 'back-right': d[2], 'back-left': d[3] } : {}),
      stand: stand < 0 ? directions(e, right + 1, back + 1) : Object.fromEntries(FACINGS.map((facing, index) => [facing, side(stand + index)])),
      wave, front: e, happy: e + 1, bow: e + 2, dance: e + 3, sit: e + 4 };
  });
  // One-sheet characters: 5 rows × 4 — walk front, walk side, walk back, wave, then stand / happy / bow / sit.
  const simple = id => build(id, async (dir, add) => {
    const all = await sheet(dir, 'sheet', 5, 4);
    if (!all) return null;
    const scale = STAND / median(all[3]);
    const [front, right, back, wave, pose] = all.map(row => add(row, scale));
    return { walk: directions(front, right, back), stand: directions(pose, right + 1, back + 1), wave, front: pose, happy: pose + 1, bow: pose + 2, dance: -1, sit: pose + 3 };
  });
  const cast = { girl, boy: await simple('clay-boy') };
  for (const key of Object.keys(cast)) if (!cast[key]) delete cast[key];
  fs.writeFileSync('src/components/campus/clay-student-atlas.ts',
    "// Generated by scripts/build-clay-avatar.cjs. Do not edit by hand.\nimport type { Facing } from '@/lib/campus/plaza-avatar';\n" +
    'type View = Record<Facing, { frame: number; flip: boolean }>;\n' +
    "export type ClayCharacter = { image: string; cols: number; rows: number; tops: number[]; walk: View; stand: View; actions?: Record<'wave' | 'bow' | 'dance' | 'sit' | 'waveOut' | 'danceStep', number>; wave: number; front: number; happy: number; bow: number; dance: number; sit: number };\n" +
    'export const CLAY_CAST: { girl: ClayCharacter; boy?: ClayCharacter } = ' + JSON.stringify(cast, null, 1) + ';\n');
})();
