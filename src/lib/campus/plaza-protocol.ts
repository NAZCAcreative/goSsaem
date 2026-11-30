import type { AvatarLook, PlazaPose } from './plaza-avatar';

export const PLAZA_ROOM = 'plaza';
export const PLAZA_CAPACITY = 20;
export const CHAT_HISTORY = 80;
export const CHAT_LENGTH = 240;
export const BUBBLE_DURATION = 5000;

export type PlazaMember = PlazaPose & { id: string; name: string; look: AvatarLook; displayFlag: string };
export type PlazaMessage = { id: string; studentId: string; name: string; text: string; sentAt: number };
export type PlazaEvent =
  | { kind: 'snapshot'; session: string; members: PlazaMember[]; messages: PlazaMessage[] }
  | { kind: 'member'; member: PlazaMember }
  | { kind: 'left'; id: string }
  | { kind: 'message'; message: PlazaMessage }
  | { kind: 'full' };

export type PlazaAction =
  | { kind: 'pose'; pose: PlazaPose; sequence: number }
  | { kind: 'message'; text: string; nonce: string }
  | { kind: 'equip'; look: AvatarLook }
  | { kind: 'heartbeat' | 'leave' };
