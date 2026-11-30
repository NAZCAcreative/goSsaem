'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { useUiLanguage } from '@/lib/i18n/language';
import { countryOptions } from '@/lib/profile-flag';

export function CountryOptions({ locale: requestedLocale }: { locale?: 'ko' | 'en' }) {
  const { lang } = useUiLanguage();
  const locale = requestedLocale ?? lang;
  return <UiCopy><><option value="">{locale === 'ko' ? '국가·지역 선택' : 'Select country or region'}</option>
    {Object.entries(countryOptions[locale]).map(([code, name]) => <option key={code} value={code}>{name}</option>)}</></UiCopy>;
}
