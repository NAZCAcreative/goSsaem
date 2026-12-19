import { useSyncExternalStore } from 'react';
import { createClient } from '@/lib/supabase/client';

/**
 * Whether one-to-one lessons are offered: the administrators' choice, kept in the database. Until it has been read
 * the answer is "no", the careful one: nothing one-to-one is shown that may not be offered.
 */
let open = false, asked: Promise<boolean> | undefined;
const watchers = new Set<() => void>();
const tell = () => watchers.forEach(watcher => watcher());

/** Reads the choice, once for each visit of the site (again when asked to). */
export function oneOnOneOpen(again = false): Promise<boolean> {
  if (!asked || again) asked = Promise.resolve(createClient().rpc('one_on_one_open')).then(({ data, error }) => {
    if (error) { asked = undefined; return open; }
    if (open !== (data === true)) { open = data === true; tell(); }
    return open;
  }, () => { asked = undefined; return open; });
  return asked;
}
/** What is known now, without waiting. */
export const oneOnOneOpenNow = () => open;
/** After an administrator changed it on this screen. */
export function setOneOnOneOpen(next: boolean) { if (open !== next) { open = next; tell(); } asked = Promise.resolve(next); }
const watch = (watcher: () => void) => { void oneOnOneOpen(); watchers.add(watcher); return () => { watchers.delete(watcher); }; };
export function useOneOnOneOpen() { return useSyncExternalStore(watch, oneOnOneOpenNow, () => false); }
