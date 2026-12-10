import type { RealtimeChannel } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';

/**
 * Tells everyone on the campus that a student saved a new character, so their figure is redrawn at once
 * instead of at the next periodic lookup. The signal carries only the student's id: each listener reads
 * the character itself, so a forged signal can do no more than cause one extra lookup.
 */
const TOPIC = 'campus-character-changes';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const listeners = new Set<(id: string) => void>();
let channel: RealtimeChannel | null = null;
let joined: Promise<boolean> = Promise.resolve(false);

function open() {
  if (channel || !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return;
  const room = createClient().channel(TOPIC, { config: { broadcast: { self: false } } });
  channel = room;
  joined = new Promise(resolve => {
    room.on('broadcast', { event: 'changed' }, ({ payload }) => {
      const id = payload?.id;
      if (typeof id === 'string' && UUID.test(id)) listeners.forEach(listener => listener(id));
    }).subscribe(status => { if (status === 'SUBSCRIBED') resolve(true); else if (status === 'CLOSED') resolve(false); });
  });
}

/** Calls `listener` with a student's id whenever that student saves a new character somewhere else. */
export function watchCharacterChanges(listener: (id: string) => void) {
  listeners.add(listener);
  open();
  return () => {
    listeners.delete(listener);
    if (listeners.size || !channel) return;
    void createClient().removeChannel(channel);
    channel = null;
  };
}

/** Called after a character is saved. Never throws: the periodic lookup still catches a missed signal. */
export async function announceCharacterChange(id: string) {
  const hold = watchCharacterChanges(() => {});
  try {
    const room = channel;
    if (!room) return;
    const ready = await Promise.race([joined, new Promise<boolean>(resolve => setTimeout(() => resolve(false), 5000))]);
    if (ready && channel === room) await room.send({ type: 'broadcast', event: 'changed', payload: { id } });
  } catch { /* The next lookup shows the new character. */ } finally { hold(); }
}
