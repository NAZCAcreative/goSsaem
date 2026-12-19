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
/** Saves the lists as they are now for the whole site. Administrators only; says why when it could not be saved. */
export async function saveLessonConfig(): Promise<{ ok: boolean; why: string }> {
  try {
    const { error } = await createClient().rpc('admin_lesson_options_set', { p_options: JSON.parse(JSON.stringify(shared())) });
    return { ok: !error, why: error ? [error.code, error.message].filter(Boolean).join(' · ') : '' };
  } catch (thrown) { return { ok: false, why: thrown instanceof Error ? thrown.message : 'network' }; }
}
/** For the screens that offer the choices: true once the site's lists have been read (or could not be). */
export function useLessonConfigLoaded() {
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { let live = true; void loadLessonConfig().then(() => { if (live) setLoaded(true); }); return () => { live = false; }; }, []);
  return loaded;
}
/**
 * For the administrators' screen: the site's lists are read, the administrator changes them, and nothing reaches the
 * site until they press Save. 'changed' while something differs from what the site has (also when nothing has been
 * saved for the site yet); leaving the page then asks first.
 */
export function useLessonConfigSaved() {
  const [state, setState] = useState<'reading' | 'unread' | 'saved' | 'changed' | 'saving' | 'failed'>('reading'), [why, setWhy] = useState('');
  const [kept, setKept] = useState<string | null>(null);
  useEffect(() => {
    let live = true, stop = () => {};
    void loadLessonConfig(true).then(result => {
      if (!live) return;
      if (result === 'failed') { setState('unread'); return; } // Never write over the site's lists with a browser's old ones when they could not be read.
      const site = result === 'site' ? JSON.stringify(shared()) : '';
      setKept(site); setState(result === 'site' ? 'saved' : 'changed');
      stop = useLessonConfigStore.subscribe(() => setState(now => now === 'saving' ? now : JSON.stringify(shared()) === site ? 'saved' : 'changed'));
    });
    return () => { live = false; stop(); };
  }, []);
  useEffect(() => {
    if (state !== 'changed' && state !== 'failed') return;
    const ask = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [state]);
  async function save() {
    if (state === 'reading' || state === 'unread' || state === 'saving') return false;
    setState('saving'); setWhy('');
    const sent = JSON.stringify(shared()), result = await saveLessonConfig();
    if (!result.ok) { setWhy(result.why); setState('failed'); return false; }
    // What was changed while the save was on its way is still to be saved.
    setKept(sent); setState(JSON.stringify(shared()) === sent ? 'saved' : 'changed');
    return true;
  }
  return { state, why, save, /** Whether the site holds lists at all yet. */ onSite: kept !== '' && kept !== null };
}
