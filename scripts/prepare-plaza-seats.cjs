// Prepare a separate, on-demand atlas for the ground-seated pose.
const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');

const students = path.join(__dirname, '../public/campus/plaza/students');
const width = 224,
  height = 280,
  sole = 278,
  crownDrop = 52;
const defaultStandingCrown = 5,
  lapSeam = 228;
const ramp = (x, a, b) => Math.max(0, Math.min(1, (x - a) / (b - a)));

function components(w, h, matches) {
  const visited = new Uint8Array(w * h),
    found = [];
  for (let offset = 0; offset < visited.length; offset++) {
    if (visited[offset] || !matches(offset)) continue;
    const pixels = [offset];
    let left = w,
      right = 0,
      top = h,
      bottom = 0;
    visited[offset] = 1;
    for (let n = 0; n < pixels.length; n++) {
      const i = pixels[n],
        x = i % w,
        y = Math.floor(i / w);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      for (const next of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (next < 0 || next >= visited.length || visited[next] || !matches(next)) continue;
        visited[next] = 1;
        pixels.push(next);
      }
    }
    found.push({ pixels, left, right, top, bottom, x: (left + right) / 2, y: (top + bottom) / 2 });
  }
  return found;
}

function landmarks(data, w, h) {
  const opaque = components(w, h, (i) => data[4 * i + 3] > 75).sort(
    (a, b) => b.pixels.length - a.pixels.length
  )[0];
  const { left, right, top, bottom } = opaque;
  const across = right - left + 1,
    tall = bottom - top + 1;
  const keep = new Uint8Array(w * h);
  let footLeft = w,
    footRight = 0;
  for (const i of opaque.pixels) {
    const x = i % w,
      y = Math.floor(i / w);
    if (y > bottom - tall * 0.055) {
      footLeft = Math.min(footLeft, x);
      footRight = Math.max(footRight, x);
    }
    for (const n of [i, i - 1, i + 1, i - w, i + w, i - w - 1, i - w + 1, i + w - 1, i + w + 1])
      if (n >= 0 && n < keep.length) keep[n] = 1;
  }
  for (let i = 0; i < keep.length; i++) if (!keep[i]) data[4 * i + 3] = 0;
  const dots = components(w, h, (i) => {
    const x = i % w,
      y = Math.floor(i / w);
    return (
      x > left + across * 0.23 &&
      x < right - across * 0.23 &&
      y > top + tall * 0.22 &&
      y < top + tall * 0.42 &&
      data[4 * i + 3] > 190 &&
      data[4 * i] < 112 &&
      data[4 * i + 1] < 75 &&
      data[4 * i + 2] < 67
    );
  }).filter(
    (dot) =>
      dot.right - dot.left > across * 0.028 &&
      dot.right - dot.left < across * 0.1 &&
      dot.bottom - dot.top > tall * 0.022 &&
      dot.bottom - dot.top < tall * 0.078
  );
  const pairs = [];
  for (const a of dots)
    for (const b of dots) {
      const separation = (b.x - a.x) / across,
        tilt = Math.abs(b.y - a.y) / tall;
      if (separation > 0.17 && separation < 0.36 && tilt < 0.033)
        pairs.push({
          eyes: [a, b],
          score:
            Math.abs(separation - 0.255) + tilt + Math.abs((a.y + b.y) / 2 - top - tall * 0.35) / tall,
        });
    }
  if (!pairs.length) throw new Error('Could not locate the eyes in a seated source cell');
  return {
    left,
    right,
    top,
    bottom,
    center: (footLeft + footRight) / 2,
    eyes: pairs.sort((a, b) => a.score - b.score)[0].eyes,
  };
}

async function register(file, row, model, crown) {
  const meta = await sharp(file).metadata();
  const cellWidth = Math.floor(meta.width / 2),
    cellHeight = Math.floor(meta.height / 2);
  const sourceCell = {
    left: (row % 2) * cellWidth,
    top: Math.floor(row / 2) * cellHeight,
    width: cellWidth,
    height: cellHeight,
  };
  const data = await sharp(file).extract(sourceCell).ensureAlpha().raw().toBuffer();
  const mark = landmarks(data, cellWidth, cellHeight),
    eyeY = (mark.eyes[0].y + mark.eyes[1].y) / 2;
  const scale = (model === 'hana' ? 38 : 41) / (mark.eyes[1].x - mark.eyes[0].x);
  const left = Math.max(0, mark.left - 1),
    right = Math.min(cellWidth - 1, mark.right + 1);
  const top = mark.top,
    bottom = mark.bottom;
  // Preserve face scale from the standing character. Register the illustrated bent
  // torso and the actual folded shins separately at neck and lap across the four outfits.
  const neck = Math.round(eyeY + (bottom - top) * 0.145);
  const lap = Math.round(bottom - (bottom - top) * 0.209);
  const neckY = Math.round(crown + (neck - top) * scale);
  const lapY = 233;
  const sourceRows = [top, neck, lap, bottom + 1];
  const targetRows = [crown, neckY, lapY, sole + 1];
  const targetLeft = Math.round(width / 2 + (left - mark.center) * scale);
  const targetWidth = Math.round((right - left + 1) * scale);
  if (targetLeft < 0 || targetLeft + targetWidth > width)
    throw new Error(model + ' seat extends beyond the texture');
  const pieces = [];
  for (let n = 0; n < 3; n++) {
    const piece = await sharp(data, { raw: { width: cellWidth, height: cellHeight, channels: 4 } })
      .extract({
        left,
        top: sourceRows[n],
        width: right - left + 1,
        height: sourceRows[n + 1] - sourceRows[n],
      })
      .resize(targetWidth, targetRows[n + 1] - targetRows[n], { fit: 'fill' })
      .png()
      .toBuffer();
    pieces.push({ input: piece, left: targetLeft, top: targetRows[n] });
  }
  const sprite = await sharp({ create: { width, height, channels: 4, background: '#00000000' } })
    .composite(pieces)
    .raw()
    .toBuffer();
  const eyes = mark.eyes.map((eye) => [
    Math.round(2 * (targetLeft + (eye.x - left) * scale)) / 2,
    Math.round(2 * (crown + (eye.y - top) * scale)) / 2,
  ]);
  return { sprite, eyes, neck: neckY };
}

// Trace the two blond fringes at the edge of the forehead and ears. The original
// highlights resemble skin in RGB, especially when the saved hair colour is ink.
const blondFringes = [
  [
    [36, 140],
    [49, 150],
    [55, 145],
    [59, 145],
    [69, 152],
    [71, 151],
    [73, 134],
    [77, 135],
    [84, 126],
    [94, 115],
    [95, 126],
    [98, 130],
    [104, 130],
    [111, 122],
    [112, 129],
    [115, 131],
    [123, 127],
    [129, 118],
    [131, 107],
    [136, 114],
    [143, 122],
    [148, 131],
    [153, 132],
    [156, 151],
    [160, 147],
    [164, 142],
    [170, 146],
    [178, 137],
  ],
  [
    [36, 145],
    [48, 152],
    [51, 163],
    [56, 156],
    [60, 156],
    [68, 164],
    [71, 152],
    [76, 149],
    [85, 144],
    [96, 136],
    [101, 129],
    [106, 124],
    [113, 121],
    [120, 122],
    [126, 124],
    [131, 131],
    [138, 140],
    [144, 146],
    [151, 151],
    [155, 153],
    [157, 165],
    [161, 160],
    [166, 157],
    [171, 158],
    [179, 151],
  ],
];
function fringeHeight(points, x) {
  for (let i = 1; i < points.length; i++) {
    const [nextX, nextY] = points[i];
    if (x > nextX) continue;
    const [priorX, priorY] = points[i - 1];
    return priorY + (nextY - priorY) * ramp(x, priorX, nextX);
  }
  return points[points.length - 1][1];
}

function materials({ sprite, eyes, neck }, model, row) {
  const out = Buffer.alloc(width * height * 3),
    tied = row % 2 === 1,
    jacket = row >= 2;
  const mid = (eyes[0][0] + eyes[1][0]) / 2,
    eyeY = (eyes[0][1] + eyes[1][1]) / 2;
  const fringe =
    model === 'ken'
      ? Array.from(
          { length: width },
          (_, x) => fringeHeight(blondFringes[Number(tied)], x - mid + 114) + eyeY - (tied ? 159 : 143)
        )
      : null;
  for (let i = 0; i < width * height; i++) {
    const r = sprite[4 * i],
      g = sprite[4 * i + 1],
      b = sprite[4 * i + 2],
      x = i % width,
      y = Math.floor(i / width);
    if (sprite[4 * i + 3] < 12) continue;
    const rg = r - g,
      gb = g - b;
    const pupil = eyes.some(([a, b]) => Math.abs(x - a) < 8 && Math.abs(y - b) < 10 && r < 130 && g < 86);
    const mouth = Math.abs(x - mid) < 13 && y > eyeY + 5 && y < eyeY + 25 && rg > 75;
    const hairBounds = y < neck + 6 || (tied && model === 'hana' && x > mid + 32 && y < 225);
    let hair = 0;
    if (hairBounds && !pupil && !mouth) {
      hair =
        model === 'hana'
          ? ramp(rg, 14, 32) * ramp(180 - r, 0, 23) * ramp(76 - rg, 0, 16)
          : ramp(gb - rg * 0.77, 0, 12) * ramp(rg, 18, 34) * ramp(gb, 20, 36);
      if (fringe) {
        const delta = fringe[x] - y,
          solid = ramp(Math.abs(delta), 1, 6);
        hair = hair * (1 - solid) + (delta > 0 ? solid : 0);
      }
    }
    const fabricColour = model === 'hana' ? ramp(rg, 53, 78) * ramp(rg - gb, 24, 49) : ramp(b - r, 1, 15);
    const cloth = !jacket && y > neck - 4 && y < 237 ? fabricColour : 0;
    const face = y > eyeY - 44 && y < neck + 3 && Math.abs(x - mid) < (model === 'ken' ? 68 : 55);
    const hands = Math.abs(x - mid) < 28 && y > 208 && y < 233;
    const knees = y >= 229 && y < 270;
    const tone = ramp(r, 140, 169) * ramp(rg, 16, 30) * ramp(gb, 9, 17) * ramp(rg - gb * 0.96, -3, 7);
    const skin =
      (face || hands || knees) && !pupil && !mouth
        ? tone * (1 - hair) * (1 - cloth) * (face ? 1 : ramp(rg, 29, 40) * ramp(rg - gb, 5, 14))
        : 0;
    out[i * 3] = Math.round(255 * skin);
    out[i * 3 + 1] = Math.round(255 * hair);
    out[i * 3 + 2] = Math.round(255 * cloth);
  }
  return out;
}

async function build(model) {
  const art = [],
    masks = [],
    marks = [];
  for (let row = 0; row < 4; row++) {
    marks[row] = [];
    const standing = await sharp(path.join(students, 'rig', model + '.webp'))
      .extract({ left: 0, top: row * height, width, height })
      .raw()
      .toBuffer();
    const crown =
      Math.floor(standing.findIndex((alpha, i) => i % 4 === 3 && alpha > 128) / 4 / width) + crownDrop;
    for (let col = 0; col < 2; col++) {
      const sheet = path.join(
        students,
        'sources',
        model + '-sit' + (col ? '-shoes' : '') + '-sheet.webp'
      );
      const item = await register(sheet, row, model, crown),
        place = { left: col * width, top: row * height };
      const tile = await sharp(item.sprite, { raw: { width, height, channels: 4 } })
        .png()
        .toBuffer();
      art.push({ ...place, input: tile });
      masks.push({
        ...place,
        input: await sharp(materials(item, model, row), { raw: { width, height, channels: 3 } })
          .png()
          .toBuffer(),
      });
      marks[row][col] = { eyes: item.eyes, waist: lapSeam };
      if (col === 0 && (row === 0 || row === 2)) {
        const defaultCrown = defaultStandingCrown + crownDrop;
        const fallback = crown === defaultCrown ? item : await register(sheet, row, model, defaultCrown);
        await sharp(fallback.sprite, { raw: { width, height, channels: 4 } })
          .webp({ quality: 94, alphaQuality: 100, effort: 6 })
          .toFile(path.join(students, model + '-sit' + (row ? '-jacket' : '') + '.webp'));
      }
    }
  }
  const prefix = path.join(students, 'rig', model + '-sit'),
    size = { width: width * 2, height: height * 4 };
  await sharp({ create: { ...size, channels: 4, background: '#00000000' } })
    .composite(art)
    .webp({ quality: 94, alphaQuality: 100, effort: 6 })
    .toFile(prefix + '.webp');
  await sharp({ create: { ...size, channels: 3, background: '#000' } })
    .composite(masks)
    .removeAlpha()
    .png({ palette: true, colours: 128, dither: 0, compressionLevel: 9 })
    .toFile(prefix + '-materials.png');
  await fs.writeFile(prefix + '.json', JSON.stringify(marks) + '\n');
}
Promise.all(['hana', 'ken'].map(build)).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
