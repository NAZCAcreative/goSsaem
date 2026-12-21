'use client';

import { useUiLanguage } from '@/lib/i18n/language';
import { UiCopy } from '@/lib/i18n/UiCopy';

const icon = (name: string, side: 'mr-1.5' | 'ml-1.5' | '' = '') => <span translate="no" aria-hidden="true" className={`material-symbols-outlined ${side} align-[-5px] text-[20px]`}>{name}</span>;

/**
 * Moves through a list a page at a time. Without `total` it only knows whether another page follows (a full page came
 * back), and hides itself on a list of one page. With `total` it is always shown, also for a single page, so the person
 * sees that the list is paged and how much there is: which rows these are out of how many, a jump to the first and
 * last page, and a page number to type.
 */
export function ListPager({ page, count, size = 20, loading, onPage, total }: { page: number; count: number; size?: number; loading: boolean; onPage: (page: number) => void; total?: number }) {
  const { t } = useUiLanguage();
  const pages = total === undefined ? undefined : Math.max(1, Math.ceil(total / size));
  const last = pages === undefined ? count < size : page >= pages;
  if (pages === undefined ? page <= 1 && (loading || last) : !total) return null;
  const from = (page - 1) * size + 1, to = Math.min(page * size, total ?? 0);
  const step = 'min-h-11 rounded-lg px-3 disabled:opacity-40 sm:px-4';
  return <UiCopy><nav aria-label="목록 페이지" data-list-pager="" className="my-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-outline-variant bg-white p-3 text-sm">
    <span className="flex items-center gap-1">
      {pages !== undefined && pages > 2 && <button type="button" aria-label={t('First page', '첫 페이지')} className={step} disabled={loading || page <= 1} onClick={() => onPage(1)}>{icon('first_page')}</button>}
      <button type="button" className={step} disabled={loading || page <= 1} onClick={() => onPage(page - 1)}>{icon('chevron_left', 'mr-1.5')}이전</button>
    </span>
    {pages === undefined ? <span>{t('Page ' + page + ' · ' + size + ' per page', page + '페이지 · ' + size + '개씩')}</span>
      : <form className="order-first flex w-full flex-wrap items-center justify-center gap-x-2 gap-y-1 sm:order-none sm:w-auto" onSubmit={event => { event.preventDefault(); const to = Number(new FormData(event.currentTarget).get('page')); if (Number.isInteger(to) && to >= 1 && to <= pages && to !== page) onPage(to); }}>
        <input key={page} name="page" type="number" inputMode="numeric" min={1} max={pages} defaultValue={page} aria-label={t('Page number', '페이지 번호')} disabled={loading} data-pager-page=""
          className="h-11 w-16 rounded-lg border border-outline-variant bg-surface-container-lowest text-center focus:border-primary focus:outline-none" />
        <span className="whitespace-nowrap text-on-surface-variant">{t('of ' + pages.toLocaleString() + ' pages', '/ ' + pages.toLocaleString() + '페이지')}</span>
        <span className="whitespace-nowrap text-on-surface-variant" data-pager-range="">· {t(`${from.toLocaleString()}–${to.toLocaleString()} of ${(total ?? 0).toLocaleString()}`, `전체 ${(total ?? 0).toLocaleString()}개 중 ${from.toLocaleString()}–${to.toLocaleString()}`)}</span>
      </form>}
    <span className="flex items-center gap-1">
      <button type="button" className={step} disabled={loading || last} onClick={() => onPage(page + 1)}>다음{icon('chevron_right', 'ml-1.5')}</button>
      {pages !== undefined && pages > 2 && <button type="button" aria-label={t('Last page', '마지막 페이지')} className={step} disabled={loading || last} onClick={() => onPage(pages)}>{icon('last_page')}</button>}
    </span>
  </nav></UiCopy>;
}
