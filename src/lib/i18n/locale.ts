export type UiLanguage = 'en' | 'ko';

export const languageKey = 'gossaem-school-language';

export function uiLanguage(value: string | null | undefined): UiLanguage {
  return value === 'ko' ? 'ko' : 'en';
}

export function getUiLocale(): 'en-US' | 'ko-KR' {
  return typeof document !== 'undefined' && document.documentElement.lang === 'ko' ? 'ko-KR' : 'en-US';
}
