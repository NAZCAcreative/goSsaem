import type { AvatarLook } from '@/lib/campus/plaza-avatar';

const frames = ['front', 'back', 'left', 'wave', 'walk-front', 'walk-back', 'walk-left'] as const;
export type SpriteFrame = typeof frames[number] | 'sit';
const width = 224, height = 280;
type Mark = { waist: number; eyes: [number, number][] };
type Atlas = { art: HTMLImageElement; masks: HTMLImageElement; marks: Mark[][] };
type RGB = [number, number, number];
const students = new Map<string, Promise<Atlas>>();
const cache = new Map<string, Promise<HTMLCanvasElement>>();

function loadImage(src: string) {
  const image = new Image();
  image.src = src;
  return image.decode().then(() => image);
}
function getAtlas(model: string) {
  const cached = students.get(model);
  if (cached) return cached;
  const path = '/campus/plaza/students/rig/' + model;
  const loading = Promise.all([loadImage(path + '.webp'), loadImage(path + '-materials.png'),
    fetch(path + '.json').then(response => {
      if (!response.ok) throw new Error('Could not read costume anchors');
      return response.json() as Promise<Mark[][]>;
    })]).then(([art, masks, marks]) => ({ art, masks, marks })).catch(error => { students.delete(model); throw error; });
  students.set(model, loading);
  return loading;
}
function surface() {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  return canvas;
}

const skinColours = { peach: [238, 182, 146], honey: [185, 126, 84], umber: [125, 76, 55] } satisfies Record<AvatarLook['skin'], RGB>;
const hairColours = { chestnut: [91, 63, 47], auburn: [157, 77, 48], ink: [55, 48, 46] } satisfies Record<Exclude<AvatarLook['hairColor'], 'original'>, RGB>;
function ratios(target: RGB, source: RGB): RGB {
  return [target[0] / source[0] - 1, target[1] / source[1] - 1, target[2] / source[2] - 1];
}

function accessory(ctx: CanvasRenderingContext2D, item: AvatarLook['accessory'], eyes: Mark['eyes'], frame: SpriteFrame) {
  if (item === 'none') return;
  const side = frame.endsWith('left');
  ctx.save();
  if (item === 'glasses' && eyes.length) {
    const [first, second] = eyes;
    const radius = side ? 9 : Math.max(9, Math.abs(second[0] - first[0]) * .33);
    ctx.strokeStyle = '#594334'; ctx.lineWidth = 2.8; ctx.lineCap = 'round';
    for (const [x,y] of eyes) {
      ctx.beginPath(); ctx.ellipse(x, y + 1, radius, side ? 12 : radius * .92, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,248,212,0.08)'; ctx.fill(); ctx.stroke();
    }
    ctx.beginPath();
    if (side) { ctx.moveTo(first[0] + radius, first[1]); ctx.lineTo(first[0] + 28, first[1] - 3); }
    else {
      ctx.moveTo(first[0] + radius, first[1]); ctx.quadraticCurveTo((first[0] + second[0]) / 2, first[1] - 4, second[0] - radius, second[1]);
    }
    ctx.stroke();
  } else if (item === 'blossom') {
    const x = eyes.length ? eyes[0][0] + (side ? 37 : -12) : 126;
    const y = eyes.length ? eyes[0][1] - 31 : 46;
    ctx.translate(x,y);
    ctx.shadowColor = '#75483d77'; ctx.shadowBlur = 2; ctx.shadowOffsetY = 1.4;
    for (let i = 0; i < 5; i++) {
      ctx.rotate(Math.PI * 2 / 5); ctx.beginPath();
      ctx.ellipse(0,-6,4.8,7.2,0,0,Math.PI*2); ctx.fillStyle = i % 2 ? '#f4a9b4' : '#ffd1d1'; ctx.fill();
    }
    ctx.shadowColor = 'transparent'; ctx.beginPath(); ctx.arc(0,0,3.4,0,Math.PI*2); ctx.fillStyle = '#f6d48a'; ctx.fill();
  }
  ctx.restore();
}

async function makeSprite(look: AvatarLook, frame: SpriteFrame) {
  const seated = frame === 'sit';
  const atlas = await getAtlas(seated ? look.model + '-sit' : look.model);
  const col = seated ? 0 : frames.indexOf(frame);
  const jacketRow = look.top === 'jacket' ? 2 : 0;
  const originalSkirt = look.model === 'hana';
  const head = jacketRow + Number(look.hair === 'tied');
  const lower = jacketRow + Number((look.bottom === 'skirt') !== originalSkirt);
  const shoes = jacketRow + Number((look.shoes === 'loafers') !== originalSkirt);
  const mark = atlas.marks[head][col], waist = atlas.marks[0][col].waist;
  // Crossed shins and footwear were drawn together for each style of seated lower body.
  const ankle = seated ? 250 : frame === 'walk-left' ? 235 : 238;
  const shoeRow = seated ? lower : shoes;
  const shoeCol = seated ? Number((look.bottom === 'skirt') !== (look.shoes === 'loafers')) : col;
  const bands = [
    [head, col, 0, mark.waist, 0, waist],
    [lower, col, atlas.marks[lower][col].waist, ankle, waist, ankle],
    [shoeRow, shoeCol, ankle, height, ankle, height],
  ];
  const output = surface(), mask = surface();
  const context = output.getContext('2d', { willReadFrequently: true })!, materials = mask.getContext('2d', { willReadFrequently: true })!;
  for (const [row, column, first, end, dest, destEnd] of bands) {
    context.drawImage(atlas.art, column * width, row * height + first, width, end - first, 0, dest, width, destEnd - dest);
    materials.drawImage(atlas.masks, column * width, row * height + first, width, end - first, 0, dest, width, destEnd - dest);
  }
  if (look.skin !== 'peach' || look.hairColor !== 'original' || look.top === 'mint') {
    const image = context.getImageData(0,0,width,height), weights = materials.getImageData(0,0,width,height).data;
    const skin = ratios(skinColours[look.skin], skinColours.peach);
    const hair = look.hairColor === 'original' ? [0,0,0] : ratios(hairColours[look.hairColor], originalSkirt ? [138,93,64] : [226,172,114]);
    const top = look.top === 'mint' ? ratios([124,158,124], originalSkirt ? [204,115,94] : [99,113,135]) : [0,0,0];
    for (let i = 0; i < image.data.length; i += 4) {
      if (image.data[i+3] < 3) continue;
      for (let c = 0; c < 3; c++) image.data[i+c] *= 1 + (skin[c]*weights[i] + hair[c]*weights[i+1] + top[c]*weights[i+2]) / 255;
    }
    context.putImageData(image,0,0);
  }
  accessory(context, look.accessory, mark.eyes, frame);
  return output;
}

export function composeStudent(look: AvatarLook, frame: SpriteFrame) {
  const key = [look.model, look.hair, look.hairColor, look.skin, look.top, look.bottom, look.shoes, look.accessory, frame].join('/');
  const hit = cache.get(key);
  if (hit) { cache.delete(key); cache.set(key, hit); return hit; }
  if (cache.size >= 128) cache.delete(cache.keys().next().value!);
  const pending = makeSprite(look, frame).catch(error => { cache.delete(key); throw error; });
  cache.set(key, pending);
  return pending;
}
