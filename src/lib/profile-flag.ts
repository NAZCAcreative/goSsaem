import regions from 'flag-icons/country.json';
import countryLabels from './i18n/country-labels.json';

export type FlagMode = 'country' | 'school' | 'hidden';
export const countryCodes = regions.filter(region => region.iso).map(region => region.code.toUpperCase());
const allowed = new Set(countryCodes);
// Fixed CLDR display names and order keep the server and browser in sync
// even when their ICU versions differ. Submitted country codes remain ISO codes.
export const countryOptions: Record<'en' | 'ko', Record<string, string>> = countryLabels;

export function isCountryCode(value: unknown): value is string {
  return typeof value === 'string' && allowed.has(value);
}

export function countryName(code: string, locale: 'ko' | 'en' = 'en') {
  return countryOptions[locale][code] ?? code;
}

export function flagMode(flag: string): FlagMode {
  if (flag === 'school' || flag === 'hidden') return flag;
  return 'country';
}

export function suggestedCountry(locales: readonly string[]) {
  for (const locale of locales) {
    try {
      const region = new Intl.Locale(locale).region;
      if (isCountryCode(region)) return region;
    } catch { /* Ignore incomplete locale strings. */ }
  }
  return '';
}
