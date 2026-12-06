import type { AvatarLook, PlazaPose } from './plaza-avatar';

export const PLAZA_ROOM = 'plaza';
export const PLAZA_CAPACITY = 20;
export const CHAT_HISTORY = 80;
export const CHAT_LENGTH = 240;
export const BUBBLE_DURATION = 5000;

/** The hosted DB and older campus clients accept walking coordinates during a run. */
export function encodeTravelPose(pose: PlazaPose) {
  return pose.motion === 'run' ? { ...pose, motion: 'walk' as const, running: true } : pose;
}

export function isPlazaToken(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export type PlazaMember = PlazaPose & { id: string; name: string; look: AvatarLook; displayFlag: string };
/** One plaza server and how many students are on it. The hosted plaza has several; a newcomer joins the first with room. */
export type PlazaServer = { id: number; count: number };
export type PlazaMessage = { id: string; studentId: string; name: string; text: string; sentAt: number };
export type PlazaEvent =
  | { kind: 'snapshot'; session: string; members: PlazaMember[]; messages: PlazaMessage[]; channel?: number; channels?: PlazaServer[]; capacity?: number }
  | { kind: 'servers'; channel: number; channels: PlazaServer[] }
  | { kind: 'member'; member: PlazaMember }
  | { kind: 'left'; id: string }
  | { kind: 'message'; message: PlazaMessage }
  | { kind: 'full' };

export type PlazaAction =
  | { kind: 'pose'; pose: PlazaPose; sequence: number }
  | { kind: 'message'; text: string; nonce: string }
  | { kind: 'equip'; look: AvatarLook }
  | { kind: 'heartbeat' | 'leave' };
