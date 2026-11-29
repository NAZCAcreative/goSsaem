import { randomUUID } from 'node:crypto';
import type { SchoolStudent } from '@/lib/school-identity';
import { isAvatarLook, type PlazaPose } from './plaza-avatar';
import { openPlazaDatabase } from './plaza-database';
import { FITTING_SPOT, SPAWN, walkable } from './plaza-map';
import { CHAT_HISTORY, CHAT_LENGTH, PLAZA_CAPACITY, type PlazaEvent, type PlazaMember } from './plaza-protocol';

export function isPlazaToken(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

type Connection = {
  id: string; session: string; sequence: number; seen: number;
  emit: (event: PlazaEvent) => void; close: () => void;
};
type Member = { player: PlazaMember; connections: Map<string, Connection> };
const entrySpots = [SPAWN, FITTING_SPOT, { x: 1020, y: 866 }, { x: 451, y: 787 }, { x: 743, y: 920 }];

function validPose(value: unknown): value is PlazaPose {
  if (!value || typeof value !== 'object') return false;
  const pose = value as PlazaPose;
  return Number.isFinite(pose.x) && Number.isFinite(pose.y) && walkable(pose)
    && ['front','left','back','right'].includes(pose.facing)
    && ['idle','walk','wave','bow','dance'].includes(pose.motion);
}

export async function openPlazaRoom(db: Awaited<ReturnType<typeof openPlazaDatabase>>) {
  const messages = await db.history();
  const members = new Map<string, Member>();
  function present(event: PlazaEvent) {
    for (const member of members.values()) for (const connection of member.connections.values()) connection.emit(event);
  }
  function leave(id: string, client: string, session: string) {
    const member = members.get(id);
    const connection = member?.connections.get(client);
    if (!member || !connection || connection.session !== session) return;
    member.connections.delete(client);
    if (!member.connections.size) {
      members.delete(id);
      present({ kind: 'left', id });
    }
    connection.close();
  }
  function availableStart() {
    return entrySpots.find(spot => Array.from(members.values()).every(({ player }) => Math.hypot(player.x - spot.x, player.y - spot.y) > 126)) ?? SPAWN;
  }
  return {
    async join(student: SchoolStudent, client: string, emit: Connection['emit'], close: Connection['close']) {
      const look = members.get(student.id)?.player.look ?? await db.appearance(student.id);
      let member = members.get(student.id);
      if (!member && members.size >= PLAZA_CAPACITY) {
        emit({ kind: 'full' }); close(); return null;
      }
      const fresh = !member;
      if (!member) {
        const player: PlazaMember = { ...availableStart(), facing: 'front', motion: 'idle', id: student.id, name: student.name, look };
        member = { player, connections: new Map() };
        members.set(student.id, member);
      }
      const previous = member.connections.get(client);
      const connection: Connection = { id: client, session: randomUUID(), sequence: -1, seen: Date.now(), emit, close };
      member.connections.set(client, connection);
      previous?.close();
      emit({ kind: 'snapshot', session: connection.session, members: Array.from(members.values(), item => item.player), messages });
      if (fresh) present({ kind: 'member', member: member.player });
      return connection.session;
    },
    leave,
    active(id: string, client: string, session: string) {
      const connection = members.get(id)?.connections.get(client);
      if (!connection || connection.session !== session) return false;
      if (Date.now() - connection.seen > 75000) { leave(id, client, session); return false; }
      return true;
    },
    async act(id: string, client: string, session: string, body: Record<string, unknown>) {
      // An SSE cancellation and a pagehide beacon can arrive in either order.
      if (body.kind === 'leave') { leave(id, client, session); return { status: 200 }; }
      const member = members.get(id);
      const connection = member?.connections.get(client);
      if (!member || !connection || connection.session !== session) return { status: 409 };
      connection.seen = Date.now();
      switch (body.kind) {
        case 'heartbeat': return { status: 200 };
        case 'pose': {
          const { sequence, pose } = body;
          if (typeof sequence !== 'number' || !Number.isSafeInteger(sequence) || !validPose(pose)) return { status: 400 };
          if (sequence <= connection.sequence) return { status: 200 };
          connection.sequence = sequence;
          const { x, y, facing, motion } = pose;
          member.player = { ...member.player, x, y, facing, motion };
          present({ kind: 'member', member: member.player });
          return { status: 200 };
        }
        case 'equip':
          if (!isAvatarLook(body.look)) return { status: 400 };
          await db.equip(id, body.look);
          // A navigation while this write is pending can replace the old member object.
          const current = members.get(id);
          if (current) {
            current.player = { ...current.player, look: body.look };
            present({ kind: 'member', member: current.player });
          }
          return { status: 200 };
        case 'message': {
          if (typeof body.text !== 'string' || !isPlazaToken(body.nonce)) return { status: 400 };
          const text = body.text.normalize('NFC').trim().replace(/\s+/gu, ' ');
          if (!text || Array.from(text).length > CHAT_LENGTH) return { status: 400 };
          const { message, fresh } = await db.writeMessage(id, member.player.name, body.nonce, text);
          if (fresh) {
            messages.push(message);
            if (messages.length > CHAT_HISTORY) messages.shift();
            present({ kind: 'message', message });
          }
          return { status: 200, message };
        }
        default: return { status: 400 };
      }
    },
  };
}

// Next reloads route modules during development. Keep the subscriptions and DB owner together.
const app = globalThis as typeof globalThis & { gossaemPlaza?: ReturnType<typeof openPlazaRoom> };
export function plazaRoom() {
  return app.gossaemPlaza ??= openPlazaDatabase().then(openPlazaRoom).catch(error => { delete app.gossaemPlaza; throw error; });
}
