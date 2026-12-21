/**
 * The languages the site is offered in. Adding one here is not all: message monitoring needs watched words in that
 * language too (a migration into message_watch_terms; tests/message-watch-languages.test.cjs fails until it is there).
 */
export const UI_LANGUAGES = ['en', 'ko'] as const;
export type UiLanguage = typeof UI_LANGUAGES[number];

export const languageKey = 'gossaem-school-language';

export function uiLanguage(value: string | null | undefined): UiLanguage {
  return value === 'ko' ? 'ko' : 'en';
}

export function getUiLocale(): 'en-US' | 'ko-KR' {
  return typeof document !== 'undefined' && document.documentElement.lang === 'ko' ? 'ko-KR' : 'en-US';
}
