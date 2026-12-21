import { useSyncExternalStore } from 'react';
import { createClient } from '@/lib/supabase/client';

/**
 * Which map worlds are open: the teachers' GoSsaem World and the students' plaza. The administrators choose, and the
 * choice is kept in the database. Until it has been read both are closed, the careful answer: no menu shows a place
 * that may be put away.
 */
export type SitePlace = 'teacherWorld' | 'plaza';
export type SitePlaces = Record<SitePlace, boolean>;
const CLOSED: SitePlaces = { teacherWorld: false, plaza: false };
let places = CLOSED, asked: Promise<SitePlaces> | undefined;
const watchers = new Set<() => void>();
const keep = (next: SitePlaces) => {
  if (next.teacherWorld !== places.teacherWorld || next.plaza !== places.plaza) { places = next; watchers.forEach(watcher => watcher()); }
  return places;
};
/** What the database answered, as the two yes-or-no values; anything else counts as closed. */
export function readSitePlaces(data: unknown): SitePlaces {
  const value = data && typeof data === 'object' ? data as Record<string, unknown> : {};
  return { teacherWorld: value.teacherWorld === true, plaza: value.plaza === true };
}
/** Reads the choice, once for each visit of the site (again when asked to). */
export function sitePlaces(again = false): Promise<SitePlaces> {
  if (!asked || again) asked = Promise.resolve(createClient().rpc('site_places')).then(({ data, error }) => {
    if (error) { asked = undefined; return places; }
    return keep(readSitePlaces(data));
  }, () => { asked = undefined; return places; });
  return asked;
}
/** After an administrator changed it on this screen. */
export function setSitePlaces(next: SitePlaces) { keep(next); asked = Promise.resolve(places); }
const watch = (watcher: () => void) => { void sitePlaces(); watchers.add(watcher); return () => { watchers.delete(watcher); }; };
const now = () => places, closed = () => CLOSED;
export function useSitePlaces() { return useSyncExternalStore(watch, now, closed); }
export function usePlazaOpen() { return useSitePlaces().plaza; }
export function useTeacherWorldOpen() { return useSitePlaces().teacherWorld; }
