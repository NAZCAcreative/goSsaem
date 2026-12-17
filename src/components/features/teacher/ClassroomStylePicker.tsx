'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { CLASSROOM_STYLES, CLASSROOM_STYLE_INFO, loadClassroomStyle, saveClassroomStyle, type ClassroomStyle } from '@/lib/campus/classroom-styles';
import { useUiLanguage } from '@/lib/i18n/language';

/**
 * The teacher's classroom, chosen by its picture. One classroom per teacher: every lesson they teach is held in it,
 * and it can be changed again inside the classroom.
 */
export function ClassroomStylePicker() {
  const { t } = useUiLanguage();
  const [style, setStyle] = useState<ClassroomStyle | null>(null);
  const [saving, setSaving] = useState<ClassroomStyle | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { let live = true; void loadClassroomStyle().then(now => { if (live) setStyle(now); }); return () => { live = false; }; }, []);

  async function choose(next: ClassroomStyle) {
    if (next === style || saving) return;
    const before = style;
    setFailed(false); setSaving(next); setStyle(next);
    const kept = await saveClassroomStyle(next).catch(() => false);
    if (!kept) { setStyle(before); setFailed(true); }
    setSaving(null);
  }

  return <section className="mt-section-gap" data-classroom-picker="" aria-labelledby="classroom-picker-title">
    <h2 id="classroom-picker-title" className="mb-2 font-headline-lg-mobile text-headline-lg-mobile text-on-surface md:font-headline-lg md:text-headline-lg">{t('Choose your classroom', '교실 고르기')}</h2>
    <p className="mb-stack-md font-body-md text-body-md text-on-surface-variant">
      {t('All your lessons are held in the classroom you pick. You can change it later inside the classroom.', '고른 교실에서 내 모든 수업이 열려요. 나중에 교실 안에서도 바꿀 수 있어요.')}</p>
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5" role="radiogroup" aria-label={t('Classroom style', '교실 스타일')}>
      {CLASSROOM_STYLES.map(key => {
        const info = CLASSROOM_STYLE_INFO[key], active = style === key;
        return <button key={key} type="button" role="radio" aria-checked={active} data-classroom-choice={key} disabled={!!saving && saving !== key} onClick={() => void choose(key)}
          className={`group relative flex flex-col overflow-hidden rounded-xl border-2 bg-surface-container-lowest text-left shadow-xs transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:scale-[0.98] disabled:opacity-60 ${active ? 'border-primary ring-2 ring-primary/30' : 'border-outline-variant/40 hover:border-primary/50'}`}>
          <span className="relative block aspect-[4/3] w-full overflow-hidden bg-surface-container-high">
            <Image src={`/img/classrooms/${key}.jpg`} alt={t(info.en + ' classroom', info.ko + ' 교실 모습')} fill sizes="(max-width: 768px) 50vw, (max-width: 1024px) 33vw, 20vw" className="object-cover transition-transform duration-300 group-hover:scale-105" />
            {active && <span className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-primary text-white shadow-md"><Check size={17} strokeWidth={3} aria-hidden /></span>}
          </span>
          <span className="flex flex-col gap-0.5 px-3 py-2.5">
            <b className={`text-[15px] font-bold ${active ? 'text-primary' : 'text-on-surface'}`}>{t(info.en, info.ko)}</b>
            <span className="text-[13px] leading-snug text-on-surface-variant">{t(info.aboutEn, info.aboutKo)}</span>
          </span>
        </button>;
      })}
    </div>
    <p className="mt-2 min-h-5 text-[13px] font-semibold text-on-surface-variant" role="status">
      {failed ? <span className="text-error">{t('The classroom could not be saved. Please try again.', '교실을 저장하지 못했어요. 다시 눌러 주세요.')}</span>
        : saving ? t('Saving…', '저장하는 중…')
        : style ? t('Your classroom: ' + CLASSROOM_STYLE_INFO[style].en, '내 교실: ' + CLASSROOM_STYLE_INFO[style].ko) : ''}</p>
  </section>;
}
