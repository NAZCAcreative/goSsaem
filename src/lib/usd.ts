/**
 * Prices are shown and entered in US dollars, and kept, paid and settled in won. One rate (won for a dollar), set by an
 * administrator, turns one into the other. Dollars go in steps of fifty cents and won in steps of a hundred, so a price
 * a teacher typed reads the same again after it was kept, also when the rate has moved a little since.
 */
import { createClient } from '@/lib/supabase/client';

export const DEFAULT_USD_RATE = 1400;
const KEY = 'gossaem-usd-rate';
let rate = DEFAULT_USD_RATE, asked = false;
const watchers = new Set<() => void>();
const valid = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 500 && value <= 5000;
function ask() {
  if (asked || typeof window === 'undefined') return;
  asked = true;
  // The rate seen last time is used at once; the current one replaces it a moment later.
  try { const kept = Number(window.localStorage.getItem(KEY)); if (valid(kept)) rate = kept; } catch { /* The usual rate. */ }
  void createClient().rpc('usd_rate').then(({ data }) => {
    if (!valid(data) || data === rate) return;
    rate = data;
    try { window.localStorage.setItem(KEY, String(data)); } catch { /* Kept for this visit only. */ }
    watchers.forEach(tell => tell());
  });
}
export const watchUsdRate = (tell: () => void) => { ask(); watchers.add(tell); return () => { watchers.delete(tell); }; };
export const currentUsdRate = () => rate;
/** After an administrator changed it. */
export function setUsdRate(next: number) { if (!valid(next)) return; rate = next; try { window.localStorage.setItem(KEY, String(next)); } catch { /* This visit only. */ } watchers.forEach(tell => tell()); }

/** Won as dollars, to the nearest fifty cents; a price that is not free never reads as zero. */
export const krwToUsd = (krw: number, at: number = rate) => krw <= 0 ? 0 : Math.max(.5, Math.round(krw / at * 2) / 2);
/** Dollars as won, to the nearest hundred. */
export const usdToKrw = (usd: number, at: number = rate) => usd <= 0 ? 0 : Math.max(100, Math.round(usd * at / 100) * 100);
export const formatUsd = (usd: number) => '$' + (Number.isInteger(usd) ? usd.toLocaleString('en-US') : usd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
export const formatKrw = (krw: number) => '₩' + Math.round(krw).toLocaleString('en-US');
/** A price kept in won, as it is shown: "$12" or "$12.50". */
export const usdPrice = (krw: number, at: number = rate) => formatUsd(krwToUsd(krw, at));


/** The price steps of the search (up to 20,000 won, up to 40,000, above), named in dollars as a lesson of that price is shown. */
export function priceBucketLabel(bucket: string, at: number = rate) {
  const low = usdPrice(20000, at), high = usdPrice(40000, at);
  return bucket === 'low' ? '≤ ' + low : bucket === 'mid' ? low + ' – ' + high : bucket === 'high' ? '> ' + high : '';
}
