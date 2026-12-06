import type {
  AvatarLook,
  Facing,
  Motion,
} from '../../../../../src/lib/campus/plaza-avatar';
type SheetMotion = Exclude<Motion, 'run'>;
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
  durations: Record<SheetMotion, number[]>;
  frames: Record<Facing, Record<SheetMotion, PixelFrame[]>>;
  slots: (keyof AvatarLook)[];
  options: Record<string, string[]>;
  orders: number[][];
  partSets: number[][];
  placements: number[][];
  rects: number[][];
};
export function exposure(
  times: number[],
  motion: SheetMotion,
  elapsed: number
): number;
export function paintExposure(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  manifest: PixelAtlas,
  frame: PixelFrame,
  options?: number[]
): number;
