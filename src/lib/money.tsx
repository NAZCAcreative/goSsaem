'use client';

import { useSyncExternalStore } from 'react';
import { useUiLanguage } from '@/lib/i18n/language';
import { currentUsdRate, DEFAULT_USD_RATE, formatKrw, usdPrice, watchUsdRate } from '@/lib/usd';

export * from '@/lib/usd';

/** The rate in use now: won for one dollar. A screen that shows a price is drawn again when it changes. */
export function useUsdRate() { return useSyncExternalStore(watchUsdRate, currentUsdRate, () => DEFAULT_USD_RATE); }
/** A price kept in won, shown in dollars. With `charged` the won that is really paid follows it. */
export function Price({ krw, free, charged }: { krw: number; /** What to say for a price of zero; without it "$0" is shown. */ free?: string; /** Adds the won amount, where money really changes hands. */ charged?: boolean }) {
  const at = useUsdRate(), { t } = useUiLanguage();
  if (krw <= 0 && free !== undefined) return <>{free}</>;
  return <span translate="no" data-price={krw} title={t('Paid in Korean won: ' + formatKrw(krw), '원화로 결제돼요: ' + formatKrw(krw))}>{usdPrice(krw, at)}{charged && <small className="ml-1 font-normal opacity-70">({formatKrw(krw)})</small>}</span>;
}
