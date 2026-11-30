import type {
  AvatarLook,
  Facing,
  Motion,
} from '../../../../../src/lib/campus/plaza-avatar';
export type PixelFrame = {
  cell: [number, number];
  crown: number;
  order: number;
  parts: number[];
};
export type PixelAtlas = {
  cell: [number, number];
  pivot: [number, number];
  atlas: string;
  partsAtlas: string;
  durations: Record<Motion, number[]>;
  frames: Record<Facing, Record<Motion, PixelFrame[]>>;
  slots: (keyof AvatarLook)[];
  options: Record<string, string[]>;
  orders: number[][];
  partSets: number[][];
  placements: number[][];
  rects: number[][];
};
export function exposure(
  times: number[],
  motion: Motion,
  elapsed: number
): number;
export function paintExposure(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  manifest: PixelAtlas,
  frame: PixelFrame,
  options?: number[]
): number;
