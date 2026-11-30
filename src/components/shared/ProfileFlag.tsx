'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { useUiLanguage } from '@/lib/i18n/language';
import 'flag-icons/css/flag-icons.min.css';
import { countryName, isCountryCode } from '@/lib/profile-flag';
import styles from './ProfileFlag.module.css';

export function ProfileFlag({ flag, locale: requestedLocale, symbolOnly = false }: {
  flag?: string | null;
  locale?: 'ko' | 'en';
  symbolOnly?: boolean;
}) {
  const { lang } = useUiLanguage();
  const locale = requestedLocale ?? lang;
  if (!flag || (flag !== 'school' && !isCountryCode(flag))) return null;
  const school = flag === 'school';
  const label = school ? (locale === 'ko' ? '고쌤 국기' : 'GoSsaem flag') : countryName(flag, locale);
  return <UiCopy><span className={styles.badge} data-profile-flag={flag} title={symbolOnly ? undefined : label}>
    <span className={styles.field + (school ? ' ' + styles.school : ' fi fi-' + flag.toLowerCase())}
      role="img" aria-label={label}>{school && <i className={styles.knot} />}</span>
    {!school && !symbolOnly && <span className={styles.countryName} aria-hidden="true">{label}</span>}
  </span></UiCopy>;
}
