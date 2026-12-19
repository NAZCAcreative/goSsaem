import { createClient } from '@/lib/supabase/client';

export type ErrorArea = 'page' | 'script' | 'call';

/** Browser noise that is nobody's fault and tells an administrator nothing. */
const NOISE = [/ResizeObserver loop/i, /^Script error\.?$/i, /AbortError/i, /The user aborted a request/i];
const told = new Set<string>();
let count = 0;

type Kept = { p_area: ErrorArea; p_message: string; p_detail: string; p_page: string; p_agent: string };
const WAITING = 'gossaem-errors-waiting';
const waiting = (): Kept[] => { try { const list = JSON.parse(window.localStorage.getItem(WAITING) ?? '[]') as Kept[]; return Array.isArray(list) ? list : []; } catch { return []; } };
const keep = (list: Kept[]) => { try { if (list.length) window.localStorage.setItem(WAITING, JSON.stringify(list.slice(-5))); else window.localStorage.removeItem(WAITING); } catch { /* nothing can be kept here */ } };
async function send(row: Kept) {
  try { return !(await createClient().rpc('client_error_note', row)).error; } catch { return false; }
}
/**
 * An error is often the line itself failing (no network, a page that could not be fetched), and then its record cannot
 * be sent either. Such records wait in the browser, five at most, and are sent the next time a page opens.
 */
export async function sendWaitingErrors() {
  if (typeof window === 'undefined') return;
  const list = waiting();
  if (!list.length) return;
  keep([]);
  const left: Kept[] = [];
  for (const row of list) if (!await send({ ...row, p_detail: ('(sent later) ' + row.p_detail).slice(0, 2000) })) left.push(row);
  if (left.length) keep([...left, ...waiting()]);
}

/**
 * Writes an error down for the administrators to read: what went wrong, on which page, in which browser. The same
 * error is written once for each visit of a page, and at most ten in all, so a loop cannot fill the record. People who
 * are not signed in are not recorded. Never throws, and never waits: a record is no reason to disturb what is going on.
 */
export function noteError(area: ErrorArea, message: unknown, detail?: unknown) {
  try {
    if (typeof window === 'undefined') return;
    const text = (message instanceof Error ? message.message : String(message ?? '')).trim().slice(0, 500);
    if (!text || NOISE.some(noise => noise.test(text))) return;
    const key = area + ':' + text;
    if (told.has(key) || count >= 10) return;
    told.add(key); count += 1;
    const more = (detail instanceof Error ? detail.stack ?? detail.message : typeof detail === 'string' ? detail : detail === undefined ? '' : JSON.stringify(detail)).slice(0, 2000);
    // The address without what follows the question mark: that part can hold things that are the person's own.
    const row: Kept = { p_area: area, p_message: text, p_detail: more, p_page: window.location.pathname.slice(0, 300), p_agent: navigator.userAgent.slice(0, 300) };
    void send(row).then(sent => { if (!sent) keep([...waiting(), row]); });
  } catch { /* Nothing to do: the record is a help, not a duty. */ }
}
