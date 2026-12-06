// Rebuild the three alternate coats from the original posed WebPs. Each row is one species.
// Usage: node scripts/build-campus-animal-palettes.cjs
const path = require('node:path');
const fs = require('node:fs/promises');
const sharp = require('sharp');

const directory = path.resolve('public/campus/animals/v1');
const cell = 192;
const levels = [0, 65, 120, 178, 232, 255];
const colors = stops => stops.split(' ').map(hex => [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16)));
const coats = [
  { dog: colors('201c16 82735d baa98a e5d8bb fbf2dc fffbeb'),
    cat: colors('44220d 9d561f cc7e33 e99f49 f8c579 ffdda0'),
    bird: colors('162b22 425f3a 72914f a3bd6e d4df9c edebba'), chest: colors('382d16 756335 b6a66b e2d28d f6ecbb fff6db') },
  { dog: colors('160e0c 46271e 714535 976348 b99072 bfa58d'),
    cat: colors('1c232a 576068 85909b aeb9c2 d2dce2 e8edf0'),
    bird: colors('3a272d 975456 d48374 e6a08c f4ccae fce0c5'), chest: colors('4b301c 8d623b c39460 e6bd8a faddb4 ffebc9') },
  { dog: colors('111821 434956 747d89 9aa4ad c7ced1 dee1df'),
    cat: colors('141518 29282c 37393e 444950 5a6067 696e73'),
    bird: colors('28223a 5c5074 9380ac b69ac8 d8bfdc e9d8ea'), chest: colors('3e3042 836a7c b49aa7 dfc5ca f6e3e3 fcedeb') },
];
const ivory = colors('282624 71685b a49b8b d3cabb f1e9dd fff9f0');
const catWhite = colors('242424 6d6962 a6a299 d5d0c6 f5f1e9 fffbf4');
// Coordinates are in the original 192px cells, in atlas order followed by play order.
// The translucent iris rims are amber like the calico coat, so preserve them spatially.
const catEyes = [
  [[144, 82, 8, 10], [168, 74, 4, 7]], [[144, 84, 10, 3], [168, 78, 5, 3]],
  [[148, 86, 8, 10], [172, 78, 4, 7]], [[149, 85, 8, 10], [172, 77, 4, 7]],
  [[126, 72, 8, 10], [152, 63, 5, 7]], [[119, 74, 8, 10], [145, 64, 5, 7]],
  [[147, 149, 8, 9], [169, 144, 5, 7]], [[131, 127, 8, 9], [152, 120, 4, 7]],
  [[134, 74, 8, 9], [153, 65, 4, 6]], [[119, 79, 10, 3], [140, 71, 6, 3]],
];
const catNoses = [[165,83], [167,83], [169,88], [170,85], [148,70],
  [141,71], [165,153], [149,128], [152,70], [138,78]];
const catTongues = {4:[145,82], 5:[139,84], 7:[147,139], 8:[151,82]};

function smooth(lo, hi, x) {
  const t = Math.max(0, Math.min(1, (x - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
}
function mix(a, b, t) { return a.map((v, i) => v + (b[i] - v) * t); }
function shade(value, palette) {
  let i = 1;
  while (i < levels.length - 1 && value > levels[i]) i++;
  return mix(palette[i - 1], palette[i], (value - levels[i - 1]) / (levels[i] - levels[i - 1]));
}
function ellipse(x, y, [cx, cy, rx, ry]) {
  return 1 - smooth(.85, 1.12, Math.hypot((x - cx) / rx, (y - cy) / ry));
}

function recolor(rgb, material, species, pose, x, y, palette) {
  const [r, g, b] = rgb;
  const [mr, mg, mb] = material;
  const tone = .299 * r + .587 * g + .114 * b;
  if (species === 'bird') {
    // The source uses cool blue/teal wings and cap, yellow breast, orange feet and ivory cheeks.
    if (r < 128 && Math.abs(r - g) < 13 && Math.abs(b - r) < 16) return rgb;
    const blue = smooth(1, 20, mb - mr);
    if (blue) return mix(rgb, shade(tone, palette.bird), blue);
    const honey = smooth(14, 34, g - b) * smooth(.505, .65, (g - b) / Math.max(1, r - b));
    return honey ? mix(rgb, shade(tone, palette.chest), honey) : rgb;
  }
  const hue = 60 * (mg - mb) / Math.max(1, mr - mb);
  const saturation = (mr - mb) / Math.max(1, mr);
  // Isolate the warm clay body from the olive neckerchief, paw pads, nose and mouth.
  let fur;
  if (species === 'dog') {
    fur = smooth(12, 22, hue) * (1 - smooth(38, 48, hue)) * smooth(15, 40, mr - mb) * smooth(48, 82, r);
    if (pose === 8) fur *= 1 - ellipse(x, y, [155, 81, 16, 16]);
    if (pose === 9) fur *= 1 - ellipse(x, y, [146, 166, 16, 16]);
  } else {
    const pink = (1 - smooth(10, 19, hue)) * smooth(92, 145, mr);
    fur = (1 - pink) * smooth(23, 63, tone);
    for (const eye of catEyes[pose]) fur *= 1 - ellipse(x, y, eye);
    fur *= 1 - ellipse(x, y, [...catNoses[pose], 4.5, 4.5]);
    if (catTongues[pose]) fur *= 1 - ellipse(x, y, [...catTongues[pose], 6, 5.5]);
    if (pose === 9) {
      // The feather has a round gold bead at its base and an angled tip above the paws.
      fur *= 1 - ellipse(x, y, [141, 116, 5.5, 5.5]);
      if (x >= 139 && y >= 72 && y <= 116 && x + y >= 238 && (hue < 23 || x > 150)) return rgb;
    }
  }
  if (!fur) return rgb;
  const pale = species === 'dog' ? smooth(.55, .33, saturation) * smooth(120, 196, mr)
    : smooth(.63, .40, saturation) * Math.max(smooth(20, 28, hue), smooth(130, 182, mr));
  const target = mix(shade(tone, palette[species]), shade(tone, species === 'dog' ? ivory : catWhite), pale);
  return mix(rgb, target, fur);
}

async function build(file) {
  const image = sharp(path.join(directory, file + '.webp')).ensureAlpha();
  const { data, info } = await image.clone().raw().toBuffer({ resolveWithObject: true });
  // Smooth compressed source chroma for material selection while shading with the unfiltered texture.
  const material = await image.blur(1.4).raw().toBuffer();
  for (const [index, palette] of coats.entries()) {
    const output = Buffer.from(data);
    for (let y = 0; y < info.height; y++) {
      const species = file === 'bird-flight' ? 'bird' : ['dog', 'cat', 'bird'][Math.floor(y / cell)];
      for (let x = 0; x < info.width; x++) {
        const i = (y * info.width + x) * 4;
        if (!data[i + 3]) continue;
        const pose = Math.floor(x / cell) + (file === 'play' ? 6 : 0);
        const rgb = recolor([data[i], data[i + 1], data[i + 2]], [material[i], material[i + 1], material[i + 2]], species, pose, x % cell, y % cell, palette);
        for (let c = 0; c < 3; c++) output[i + c] = Math.round(rgb[c]);
      }
    }
    const destination = path.join(directory, 'variant-' + (index + 1));
    await fs.mkdir(destination, { recursive: true });
    await sharp(output, { raw: { width: info.width, height: info.height, channels: 4 } })
      .webp({ quality: 90, alphaQuality: 100, effort: 5 }).toFile(path.join(destination, file + '.webp'));
  }
}
Promise.all(['atlas', 'play', 'bird-flight'].map(build)).catch(error => { console.error(error); process.exitCode = 1; });
