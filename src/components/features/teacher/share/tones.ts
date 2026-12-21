/** Colours of subjects, post kinds and teacher levels. They live under components because only this folder is scanned for class names. */
export const TONES: Record<string, string> = {
  grammar: 'bg-sky-100 text-sky-800',
  speaking: 'bg-emerald-100 text-emerald-800',
  vocabulary: 'bg-amber-100 text-amber-800',
  pronunciation: 'bg-rose-100 text-rose-800',
  reading: 'bg-indigo-100 text-indigo-800',
  topik: 'bg-violet-100 text-violet-800',
  culture: 'bg-orange-100 text-orange-800',
  activity: 'bg-teal-100 text-teal-800',
  classroom: 'bg-slate-200 text-slate-800',
  etc: 'bg-stone-200 text-stone-800',
  story: 'bg-emerald-100 text-emerald-800',
  question: 'bg-sky-100 text-sky-800',
  tip: 'bg-amber-100 text-amber-800',
  free: 'bg-rose-100 text-rose-800',
};
/** Keyed by the level name's icon. */
export const TIER_TONES: Record<string, { tone: string; bar: string }> = {
  grain: { tone: 'bg-stone-200 text-stone-800', bar: 'bg-stone-500' },
  psychiatry: { tone: 'bg-lime-200 text-lime-900', bar: 'bg-lime-600' },
  local_florist: { tone: 'bg-pink-200 text-pink-900', bar: 'bg-pink-500' },
  park: { tone: 'bg-emerald-200 text-emerald-900', bar: 'bg-emerald-600' },
  forest: { tone: 'bg-amber-300 text-amber-950', bar: 'bg-amber-500' },
};
