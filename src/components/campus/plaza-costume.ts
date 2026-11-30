import { avatarChoices, isPicnicKen, type AvatarLook, type Facing, type Motion } from '@/lib/campus/plaza-avatar';
import { renderModel } from './avatar-mesh';
import { studentModel } from './avatar-student';
import { renderPicnic } from '../../../public/campus/avatars/ken-picnic/v1/renderer.mjs';
import { renderPicnic as renderPicnicV2 } from '../../../public/campus/avatars/ken-picnic/v2/renderer.r2.mjs';

export const facingAngle: Record<Facing, number> = { front: 0, 'front-right':45, right:90, 'back-right':135, back:180, 'back-left':-135, left:-90, 'front-left':-45 };
const parts = Object.keys(avatarChoices) as (keyof AvatarLook)[];
export const appearanceKey = (look: AvatarLook) => parts.map((part) => look[part]).join('/');
export const wrapAngle = (angle: number) => ((angle % 360) + 360) % 360;

export function poseFrame(motion: Motion, elapsed: number, reduced: boolean, model?: AvatarLook['model']) {
  if (motion === 'idle' || motion === 'sit') return 0;
  if (motion === 'wave' && model && isPicnicKen(model)) return reduced ? 11 : Math.max(0,Math.min(24,Math.round(elapsed*24/1700)));
  if (reduced) return motion === 'bow' ? 6 : 3;
  if (motion === 'bow') return Math.round(Math.min(1, Math.max(0, elapsed / 1450)) * 12);
  const period = motion === 'walk' ? 620 : motion === 'dance' ? 900 : 540;
  return Math.floor((Math.max(0, elapsed) * 12) / period) % 12;
}

// Share identical poses between the map, roster and fitting room. Bound the cache
// by pixels because the larger turntable frames cost more memory than portraits.
type RenderedFrame = { canvas: HTMLCanvasElement; crownInset: number };
const frames = new Map<string, RenderedFrame>();
const pixelBudget = 4_000_000;
let usedPixels = 0;
let sampleSurface: { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D; image: ImageData } | undefined;

export function studentFrame(look: AvatarLook, yaw: number, motion: Motion, frame: number, width: number, plantedPhase?: number, turnDirection?: number) {
  const key = [appearanceKey(look), yaw, motion, frame, width, plantedPhase, turnDirection].join(':');
  const existing = frames.get(key);
  if (existing) {
    frames.delete(key);
    frames.set(key, existing);
    return existing;
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.round(width * 1.25);
  const context = canvas.getContext('2d');
  if (!context) return null;
  let output: ImageData;
  if (look.model === 'ken-picnic-v2') {
    // Resolve subpixel coverage of lashes, hair ends and seams in premultiplied
    // alpha before the browser scales or composites the player onto the lawn.
    const sampleWidth = Math.min(1024, Math.ceil(width * 1.5));
    const sampleHeight = Math.round(sampleWidth * 1.25);
    if (!sampleSurface || sampleSurface.canvas.width !== sampleWidth) {
      const surface = document.createElement('canvas');
      surface.width = sampleWidth;
      surface.height = sampleHeight;
      const samples = surface.getContext('2d');
      if (!samples) return null;
      sampleSurface = { canvas: surface, context: samples, image: samples.createImageData(sampleWidth, sampleHeight) };
    }
    output = sampleSurface.image;
    const phase = frame / (motion === 'wave' ? 24 : 12);
    renderPicnicV2(look, yaw, motion, phase, sampleWidth, sampleHeight, output.data, plantedPhase, turnDirection);
    sampleSurface.context.putImageData(output, 0, 0);
    context.imageSmoothingQuality = 'high';
    context.drawImage(sampleSurface.canvas, 0, 0, width, canvas.height);
  } else {
    output = context.createImageData(width, canvas.height);
    if (look.model === 'ken-picnic-v1') {
      renderPicnic(look,yaw,motion,frame / (motion === 'wave' ? 24 : 12),width,canvas.height,output.data);
    } else renderModel(studentModel(look, motion, frame / 12), yaw, width, canvas.height, output.data);
    context.putImageData(output, 0, 0);
  }
  let alpha = 3;
  while (alpha < output.data.length && output.data[alpha] <= 128) alpha += 4;
  const rendered = { canvas, crownInset: Math.floor(alpha / (4 * output.width)) / output.height };
  usedPixels += canvas.width * canvas.height;
  while (usedPixels > pixelBudget && frames.size) {
    const [oldKey, old] = frames.entries().next().value!;
    frames.delete(oldKey);
    usedPixels -= old.canvas.width * old.canvas.height;
  }
  frames.set(key, rendered);
  return rendered;
}
