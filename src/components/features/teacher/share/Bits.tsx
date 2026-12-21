'use client';

import { TIER_TONES } from './tones';
import { useUiLanguage } from '@/lib/i18n/language';
import { teacherNickname } from '@/lib/i18n/teacher-format';
import { SHARE_CATEGORIES, levelTier } from '@/lib/queries/staffroom';
import { Glyph, ago, fileKind } from './ShareDialogs';

/** A teacher's level as a small coloured tag: "Lv.7", or with its name "Lv.7 새싹쌤 3". */
export function LevelBadge({ level, full = false, className = '' }: { level: number; full?: boolean; className?: string }) {
  const { t } = useUiLanguage();
  const tier = levelTier(level), name = `${t(tier.en, tier.ko)} ${tier.step}`;
  return <span data-level={tier.level} title={full ? undefined : name} className={`relative inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none ${TIER_TONES[tier.icon].tone} ${className}`}>
    <Glyph name={tier.icon} className="!text-[13px]" /><span translate="no">Lv.{tier.level}</span>{full ? <span className="ml-0.5">{name}</span> : <span className="sr-only">{name}</span>}</span>;
}

/** Who wrote it: a round initial, the name, the level and how long ago. */
export function Byline({ name, level, at, className = '' }: { name: string; level: number; at?: string; className?: string }) {
  const { lang } = useUiLanguage();
  const shown = lang === 'ko' ? teacherNickname(name) : name, initial = name.replace(/^\[[^\]]*\]\s*/, '').trim().charAt(0) || '?';
  return <span className={`inline-flex min-w-0 items-center gap-1.5 text-sm ${className}`}>
    <span aria-hidden="true" translate="no" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">{initial}</span>
    <span translate="no" className="min-w-0 truncate font-semibold text-on-surface">{shown}</span><LevelBadge level={level} />
    {at && <span className="shrink-0 text-on-surface-variant">{ago(at, lang)}</span>}</span>;
}

const POSTERS: Record<string, string> = {
  grammar: 'from-sky-300 via-sky-100 to-white text-sky-950', speaking: 'from-emerald-300 via-emerald-100 to-white text-emerald-950',
  vocabulary: 'from-amber-300 via-amber-100 to-white text-amber-950', pronunciation: 'from-rose-300 via-rose-100 to-white text-rose-950',
  reading: 'from-indigo-300 via-indigo-100 to-white text-indigo-950', topik: 'from-violet-300 via-violet-100 to-white text-violet-950',
  culture: 'from-orange-300 via-orange-100 to-white text-orange-950', activity: 'from-teal-300 via-teal-100 to-white text-teal-950',
  classroom: 'from-slate-300 via-slate-100 to-white text-slate-900', etc: 'from-stone-300 via-stone-100 to-white text-stone-900',
};
/**
 * The picture at the top of a shared file's card. With no picture of its own the card gets a poster drawn from its
 * subject and title, so that every card in the grid has something to look at.
 */
export function Cover({ url, title, category, fileName, className = '' }: { url?: string; title: string; category: string; fileName?: string; className?: string }) {
  const subject = SHARE_CATEGORIES.find(item => item.id === category) ?? SHARE_CATEGORIES[SHARE_CATEGORIES.length - 1];
  const kind = fileName ? fileKind(fileName) : null;
  return <span data-cover={url ? 'picture' : 'poster'} className={`relative block aspect-[16/10] w-full overflow-hidden ${className}`}>
    {/* eslint-disable-next-line @next/next/no-img-element -- a signed link to a private file; the image optimiser cannot fetch it */}
    {url ? <img src={url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
      : <span className={`flex h-full w-full flex-col justify-end bg-gradient-to-br p-4 ${POSTERS[subject.id]}`}>
        <span translate="no" aria-hidden="true" className="material-symbols-outlined pointer-events-none absolute -right-3 -top-4 !text-[120px] opacity-20">{subject.icon}</span>
        <span translate="no" aria-hidden="true" className="material-symbols-outlined pointer-events-none absolute bottom-3 right-4 !text-[40px] opacity-30">{kind?.icon ?? subject.icon}</span>
        <span translate="no" aria-hidden="true" className="line-clamp-3 max-w-[85%] break-words text-left text-lg font-black leading-tight tracking-tight">{title}</span>
      </span>}
    {kind && <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-md bg-black/65 px-1.5 py-0.5 text-[11px] font-bold text-white"><Glyph name={kind.icon} className="!text-[14px]" />{kind.label}</span>}
  </span>;
}

/** A title with a soft marker line under it. */
export const marked = 'box-decoration-clone [background:linear-gradient(transparent_62%,#cfe6c8_62%)]';
