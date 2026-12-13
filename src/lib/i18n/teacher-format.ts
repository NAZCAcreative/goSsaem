import type { UiLanguage } from './locale';

export function teacherNickname(name?: string | null) {
  const nickname = name?.trim();
  return nickname ? nickname.replace(/\s*쌤$/, '') + '쌤' : '';
}

export function formatWon(value: number, language: UiLanguage) {
  if (language === 'ko') return `${value.toLocaleString('ko-KR')}원`;
  return new Intl.NumberFormat(language, { style: 'currency', currency: 'KRW' }).format(value);
}

// The booking API numbers weekdays from Sunday (0) through Saturday (6).
export function weekdayLabel(day: number, language: UiLanguage, width: 'short' | 'long' = 'short') {
  const sunday = Date.UTC(2023, 0, 1 + day);
  return new Intl.DateTimeFormat(language, { weekday: width, timeZone: 'UTC' }).format(sunday);
}
