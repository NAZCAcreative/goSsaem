import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { defaultLook, isAvatarLook, type AvatarLook } from './plaza-avatar';
import { CHAT_HISTORY, PLAZA_ROOM, type PlazaMessage } from './plaza-protocol';

// One embedded Postgres instance serves the local development plaza, including after sign-out.
export async function openPlazaDatabase(directory = path.resolve(process.cwd(), '.tmp', 'campus-local', 'plaza-db')) {
  await mkdir(directory, { recursive: true });
  const db = await PGlite.create(directory);
  await db.exec(`
    CREATE TABLE IF NOT EXISTS campus_avatars (
      student_id uuid PRIMARY KEY,
      appearance jsonb NOT NULL
    );
    CREATE TABLE IF NOT EXISTS campus_room_messages (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      room_id text NOT NULL,
      student_id uuid NOT NULL,
      nonce uuid NOT NULL,
      display_name text NOT NULL,
      message text NOT NULL,
      sent_at timestamptz NOT NULL DEFAULT clock_timestamp(),
      UNIQUE(room_id, student_id, nonce)
    );
    CREATE INDEX IF NOT EXISTS campus_message_history ON campus_room_messages(room_id, id DESC);
  `);
  const fields = `id::text AS id, student_id::text AS "studentId", display_name AS name,
    message AS text, (extract(epoch from sent_at)*1000)::float8 AS "sentAt"`;
  return {
    close: () => db.close(),
    async appearance(id: string) {
      const { rows } = await db.query<{ appearance: unknown }>('SELECT appearance FROM campus_avatars WHERE student_id=$1', [id]);
      const look = rows[0]?.appearance;
      return isAvatarLook(look) ? look : defaultLook(id);
    },
    async equip(id: string, look: AvatarLook) {
      await db.query(`INSERT INTO campus_avatars VALUES ($1, $2::jsonb)
        ON CONFLICT (student_id) DO UPDATE SET appearance=excluded.appearance`, [id, JSON.stringify(look)]);
    },
    async history() {
      const { rows } = await db.query<PlazaMessage>(`SELECT ${fields} FROM campus_room_messages
        WHERE room_id=$1 ORDER BY campus_room_messages.id DESC LIMIT $2`, [PLAZA_ROOM, CHAT_HISTORY]);
      return rows.reverse();
    },
    async writeMessage(studentId: string, name: string, nonce: string, text: string) {
      const params = [PLAZA_ROOM, studentId, nonce];
      const inserted = await db.query<PlazaMessage>(`INSERT INTO campus_room_messages(room_id, student_id, nonce, display_name, message)
        VALUES ($1, $2, $3, $4, $5) ON CONFLICT (room_id,student_id,nonce) DO NOTHING RETURNING ${fields}`, [...params, name, text]);
      if (inserted.rows[0]) return { message: inserted.rows[0], fresh: true };
      const previous = await db.query<PlazaMessage>(`SELECT ${fields} FROM campus_room_messages
        WHERE room_id=$1 AND student_id=$2 AND nonce=$3`, params);
      return { message: previous.rows[0], fresh: false };
    },
  };
}
