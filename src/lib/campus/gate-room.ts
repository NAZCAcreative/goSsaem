import { plazaFacings, plazaMotions, type Facing, type Motion, type PlazaPose } from './plaza-avatar';
import type { Point } from './plaza-map';

/**
 * Visitors outside the gate see and talk to each other over a realtime channel. Nothing is stored,
 * and nobody is signed in, so every value that arrives is treated as untrusted and cut down here.
 */
export const GATE_CHANNEL = 'campus-gate';
export const GATE_TEXT = 80;
export const GATE_NAME = 14;
/** One gate server: you and up to this many others. When it is full a newcomer is sent to the next one. */
export const GATE_PEERS = 29;
export const GATE_SERVERS = 10;
export const gateChannel = (server: number) => GATE_CHANNEL + '-' + server;
export const GATE_LOG = 40;
/** The shortest time between two messages from one visitor, when sending and when receiving. */
export const GATE_PACE = 1500;

const HIDDEN = /[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g;
// A public, unmoderated chat is not a place for links.
const LINK = /(?:https?:\/\/|www\.)\S+|[\w-]+\.(?:com|net|org|io|kr|co|me|ru|xyz|link|ly|gg|app|shop|site|top|info|biz)(?![\w-])\S*/gi;

/** A teachers' room is private and its members are known, so a line there may be longer and may carry a link. */
export const STAFF_TEXT = 300;
export function cleanGateText(value: unknown, max = GATE_TEXT, links = false): string {
  if (typeof value !== 'string') return '';
  const shown = value.normalize('NFC').replace(HIDDEN, ' ');
  const text = (links ? shown : shown.replace(LINK, ' ')).replace(/\s+/g, ' ').trim();
  return Array.from(text).slice(0, max).join('').trim();
}
export const cleanGateName = (value: unknown) => cleanGateText(value, GATE_NAME);

export function readGatePose(value: unknown, scene: { world: { width: number; height: number }; walkable: (point: Point) => boolean }): PlazaPose | null {
  if (!value || typeof value !== 'object') return null;
  const { x, y, facing, motion, running } = value as Record<string, unknown>;
  if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  if (x < 0 || y < 0 || x > scene.world.width || y > scene.world.height || !scene.walkable({ x, y })) return null;
  if (!plazaFacings.includes(facing as Facing) || !plazaMotions.includes(motion as Motion)) return null;
  return { x, y, facing: facing as Facing, motion: motion === 'walk' && running === true ? 'run' : motion as Motion };
}
