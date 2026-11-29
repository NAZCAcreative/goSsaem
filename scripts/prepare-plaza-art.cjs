// Rebuild the web textures from the original artwork. Coordinates use the 1536 × 1024 plate.
const path = require('node:path');
const sharp = require('sharp');
const source = name => path.resolve(__dirname, '../docs/campus-art', name);
const texture = name => path.resolve(__dirname, '../public/campus/plaza', name);

async function maskedRegion(file, rect, outline) {
  const mask = Buffer.from('<svg width="' + rect.width + '" height="' + rect.height +
    '" xmlns="http://www.w3.org/2000/svg"><path fill="white" d="' + outline + '"/></svg>');
  return sharp(file).extract(rect).ensureAlpha().composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
}

async function prepare() {
  const original = source('plaza.png');
  const basin = await maskedRegion(original, { left: 570, top: 578, width: 190, height: 150 },
    'M11 96 Q11 89 14 84 Q12 52 70 43 Q77 37 91 37 L76 37 Q76 17 90 20 L96 6 L108 7 L117 37 Q132 39 142 46 Q179 56 179 83 Q185 104 172 120 Q153 142 96 142 Q29 144 16 118 Q10 109 11 96Z');
  const pixels = await sharp(basin).raw().toBuffer();
  // Preserve individual drops of water against the transparent sky above the basin.
  for (let y = 0; y < 39; y++) for (let x = 0; x < 190; x++) {
    const i = (y * 190 + x) * 4;
    const water = (pixels[i + 2] / Math.max(1, pixels[i + 1]) - 0.48) / 0.29;
    pixels[i + 3] *= Math.max(0, Math.min(1, water));
  }
  const fountain = await sharp(pixels, { raw: { width: 190, height: 150, channels: 4 } }).resize(247,195).png().toBuffer();
  await sharp(fountain).webp({ quality: 93 }).toFile(texture('fountain.webp'));
  const layers = [{ input: fountain, left: 542, top: 534 }];
  const stones = await Promise.all([
    maskedRegion(source('stepping-stones.png'), { left: 58, top: 5, width: 100, height: 40 }, 'M3 22 Q2 6 30 3 Q58 0 79 5 Q98 10 97 22 Q96 31 71 33 Q46 38 19 32 Q4 30 3 22Z'),
    maskedRegion(source('stepping-stones.png'), { left: 6, top: 44, width: 94, height: 43 }, 'M3 22 Q6 9 28 5 Q48 0 68 5 Q88 8 91 20 Q92 31 73 34 Q47 39 24 33 Q5 35 3 22Z'),
  ]);
  const paving = [[197,854,65],[242,827,53],[288,804,62],[346,777,55],[392,748,64],[445,727,49],[494,706,56],
    [862,915,66],[912,892,56],[955,873,63],[1007,847,48]];
  for (const [i, [left, top, width]] of paving.entries()) {
    const input = await sharp(stones[i % 2]).resize({ width }).png().toBuffer();
    layers.push({ input, left, top });
  }
  await sharp(original).composite(layers).webp({ quality: 91 }).toFile(texture('courtyard.webp'));
  await sharp(source('cherry.png')).trim({ threshold: 15 }).resize(620,570,{ fit: 'fill' }).webp({ quality: 89, alphaQuality: 98 }).toFile(texture('cherry.webp'));
  // A separate, lightweight postcard lets the student home introduce the actual plaza.
  const trees = await Promise.all([
    sharp(texture('cherry.webp')).resize(323,291).png().toBuffer(),
    sharp(texture('cherry.webp')).flop().resize(241,219).png().toBuffer(),
  ]);
  const postcard = await sharp(texture('courtyard.webp')).composite([
    {input:trees[0],left:149,top:320}, {input:trees[1],left:875,top:529},
  ]).png().toBuffer();
  await sharp(postcard).resize(640).webp({quality:82}).toFile(texture('../illustrations/plaza-postcard.webp'));
}
prepare().catch(error => { console.error(error); process.exitCode = 1; });
