'use client';

import { Languages } from 'lucide-react';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import { translateUi } from '@/lib/i18n/messages';
import { useUiLanguage } from '@/lib/i18n/language';
import { languages as NAMES } from '@/lib/queries/matching';
import type { CatalogLesson } from '@/lib/queries/lessonCatalog';

/** Which language a lesson is taught in, which others the teacher can help in, and which languages the teacher speaks. */
export function LessonLanguages({ lesson, full = false }: { lesson: CatalogLesson; /** The lesson page lists all three; a card keeps to one line. */ full?: boolean }) {
  const { t } = useSchoolLanguage(), { lang } = useUiLanguage();
  const name = (label: string) => translateUi(label, lang);
  const taught = lesson.language || NAMES.ko;
  const help = (lesson.supported_languages || []).filter(one => one !== taught);
  const spoken = (lesson.teacher_languages || []).map(one => NAMES[one.language as keyof typeof NAMES]).filter(Boolean);
  if (!full) return <p className="flex items-start gap-2" data-lesson-languages="">
    <Languages size={15} className="mt-0.5 shrink-0" aria-hidden />
    <span>{t('Taught in ', '진행 ')}<b className="font-semibold text-on-surface">{name(taught)}</b>{help.length > 0 && <> · {t('help in ', '지원 ')}{help.map(name).join(', ')}</>}</span>
  </p>;
  const rows: [string, string[]][] = [[t('Taught in', '수업 진행 언어'), [taught]], [t('Help available in', '지원 언어'), help], [t('The teacher speaks', '쌤이 할 수 있는 언어'), spoken]];
  return <dl className="mt-4 grid gap-2 rounded-xl bg-surface-container/60 p-4 text-sm" data-lesson-languages="">
    {rows.filter(([, list]) => list.length > 0).map(([label, list]) => <div key={label} className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <dt className="flex items-center gap-1.5 font-semibold text-on-surface-variant"><Languages size={15} aria-hidden />{label}</dt>
      <dd className="flex flex-wrap gap-1.5">{list.map(one => <span key={one} className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-on-surface">{name(one)}</span>)}</dd>
    </div>)}
  </dl>;
}
