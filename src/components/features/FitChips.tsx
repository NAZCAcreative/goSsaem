'use client';

import { CalendarCheck, Sparkles } from 'lucide-react';
import { useUiLanguage } from '@/lib/i18n/language';

/**
 * Why a lesson or a teacher was put first for the person looking: their language, their Korean level, something they
 * like or want to learn. The reasons come from the search itself ("lang:ja", "level:입문", "interest:여행", "goal:시험 준비").
 */
export function FitChips({ fit, className = '' }: { fit?: string[] | null; className?: string }) {
  const { t, lang } = useUiLanguage();
  if (!fit?.length) return null;
  // A teacher whose lesson the person has booked says so first, in place of "fits you".
  const booked = fit.includes('booked');
  const words = fit.filter(reason => reason !== 'booked').slice(0, 3).map(reason => {
    const at = reason.indexOf(':'), kind = reason.slice(0, at), value = reason.slice(at + 1);
    if (kind === 'lang') {
      let name = value;
      try { name = new Intl.DisplayNames([lang === 'ko' ? 'ko' : 'en'], { type: 'language' }).of(value) ?? value; } catch { /* The code itself is shown. */ }
      return t('Explained in ' + name, name + '로 설명');
    }
    if (kind === 'level') return t('Your level', '내 수준 · ' + value);
    return value;
  });
  return <p className={'flex flex-wrap items-center gap-1.5 ' + className} data-fit={booked ? 'booked' : ''} aria-label={t('Why this fits you', '나와 맞는 이유')}>
    <span className="inline-flex min-h-6 items-center gap-1 rounded-full bg-primary px-2.5 text-[11px] font-bold text-on-primary">{booked ? <CalendarCheck size={12} aria-hidden /> : <Sparkles size={12} aria-hidden />}{booked ? t('You booked this teacher', '내가 신청한 쌤') : t('Fits you', '나와 맞아요')}</span>
    {words.map((word, index) => <span key={index} className="inline-flex min-h-6 items-center rounded-full bg-primary/10 px-2.5 text-[11px] font-semibold text-primary">{word}</span>)}
  </p>;
}
