'use client';

import { useUiLanguage } from '@/lib/i18n/language';
import { formatKrw, usdToKrw, useUsdRate } from '@/lib/money';

/** Under the fee a teacher types in dollars: what the student is charged in won, and that settlement is in won too. */
export function PriceNote({ usd }: { usd: string }) {
  const { t } = useUiLanguage();
  const rate = useUsdRate(), amount = Number(usd);
  const won = Number.isFinite(amount) && amount > 0 ? formatKrw(usdToKrw(amount, rate)) : '';
  return <p className="mt-2 text-xs leading-relaxed text-on-surface-variant" data-price-note="">
    {won ? t('Students see this price in dollars and pay ' + won + ' in Korean won. ', '학생에게는 달러로 보이고, 결제는 원화 ' + won + '으로 돼요. ') : ''}
    {t('Your settlement is in won. $1 = ' + formatKrw(rate) + ', in steps of $0.50.', '정산은 원화로 받아요. $1 = ' + formatKrw(rate) + ' 기준, 0.5달러 단위예요.')}
  </p>;
}
