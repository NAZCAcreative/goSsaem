import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLessonConfigStore } from '@/stores/lesson-config-store';

const LISTS = ['languages', 'supportedLanguages', 'durations', 'levels', 'categories'] as const;
type Shared = Pick<ReturnType<typeof useLessonConfigStore.getState>, typeof LISTS[number] | 'allow1on1Approval' | 'capacityPolicies' | 'isLevelFieldEnabled'>;

/** What is kept for the whole site: the lists and switches, not the store's own functions. */
function shared(): Shared {
  const { languages, supportedLanguages, durations, levels, categories, allow1on1Approval, capacityPolicies, isLevelFieldEnabled } = useLessonConfigStore.getState();
  return { languages, supportedLanguages, durations, levels, categories, allow1on1Approval, capacityPolicies, isLevelFieldEnabled };
}
const usable = (kept: unknown): kept is Partial<Shared> => !!kept && typeof kept === 'object' && LISTS.every(list => {
  const items = (kept as Record<string, unknown>)[list];
  return Array.isArray(items) && items.length > 0 && items.every(one => one && typeof one === 'object' && typeof (one as { id?: unknown }).id === 'string' && typeof (one as { label?: unknown }).label === 'string');
});

let asked: Promise<'site' | 'own' | 'failed'> | undefined;
/**
 * Reads the site's lesson registration choices (which languages, lengths, levels and topics, and their order) and puts
 * them in place of what this browser had. 'own' when nothing has been saved for the site yet: the browser's own lists
 * stay. Asked once for each visit of the site.
 */
export function loadLessonConfig(again = false) {
  if (!asked || again) asked = Promise.resolve(createClient().rpc('lesson_options')).then(({ data, error }) => {
    if (error) { asked = undefined; return 'failed' as const; }
    if (!usable(data)) return 'own' as const;
    useLessonConfigStore.setState(data as Partial<Shared>);
    return 'site' as const;
  }, () => { asked = undefined; return 'failed' as const; });
  return asked;
}
/** Saves the lists as they are now for the whole site. Administrators only; false when it could not be saved. */
export async function saveLessonConfig() {
  try { return !(await createClient().rpc('admin_lesson_options_set', { p_options: JSON.parse(JSON.stringify(shared())) })).error; } catch { return false; }
}
/** For the screens that offer the choices: true once the site's lists have been read (or could not be). */
export function useLessonConfigLoaded() {
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { let live = true; void loadLessonConfig().then(() => { if (live) setLoaded(true); }); return () => { live = false; }; }, []);
  return loaded;
}
/**
 * For the administrators' screen: after the site's lists are read, every change made there is saved for the whole
 * site a moment later. Tells whether the last save failed, so the screen can say so.
 */
export function useLessonConfigSaved() {
  const [state, setState] = useState<'reading' | 'saved' | 'saving' | 'failed'>('reading');
  useEffect(() => {
    let live = true, timer = 0, stop = () => {};
    void loadLessonConfig(true).then(result => {
      if (!live) return;
      setState(result === 'failed' ? 'failed' : 'saved');
      if (result === 'failed') return; // Never write over the site's lists with a browser's old ones when they could not be read.
      let last = JSON.stringify(shared());
      stop = useLessonConfigStore.subscribe(() => {
        const now = JSON.stringify(shared());
        if (now === last) return;
        last = now; setState('saving');
        window.clearTimeout(timer);
        timer = window.setTimeout(() => { void saveLessonConfig().then(ok => { if (live) setState(ok ? 'saved' : 'failed'); }); }, 500);
      });
    });
    return () => { live = false; stop(); if (timer) { window.clearTimeout(timer); void saveLessonConfig(); } };
  }, []);
  return state;
}
