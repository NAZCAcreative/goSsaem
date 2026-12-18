export { ServicePage } from './ServicePageContent';

export const fieldClass =
  "mt-2 min-h-12 w-full rounded-lg border border-outline-variant bg-surface px-4 py-3 text-on-surface";
export const actionClass =
  "inline-flex min-h-12 items-center justify-center rounded-lg bg-primary px-5 py-3 font-semibold text-on-primary disabled:opacity-50";
/** A second-rank action beside a primary one: the same size, outlined. */
export const ghostClass =
  "inline-flex min-h-12 items-center justify-center rounded-lg border border-outline-variant px-5 py-3 font-semibold text-primary disabled:opacity-50";
/** One row of a list of places to go: an icon, the words, and an arrow at the end (put the rows in a `rowListClass` box). */
export const rowClass =
  "flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left font-medium text-on-surface transition-colors hover:bg-surface-container-low disabled:opacity-50";
export const rowListClass =
  "divide-y divide-outline-variant/30 overflow-hidden rounded-xl border border-outline-variant/30 bg-surface";
