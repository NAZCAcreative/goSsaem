'use client';

import { TONES } from './tones';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ListPager } from '@/components/shared/ListPager';
import { showToast } from '@/components/shared/Toast';
import { useUiLanguage } from '@/lib/i18n/language';
import {
  REQUEST_PAGE, SHARE_CATEGORIES, SHARE_LEVELS, SHARE_PAGE, browseShares, recommendShare, removeShareRequest, shareOverview, shareRequests,
  takeShare, toggleSavedShare, wantShareRequest,
  type ShareCategory, type ShareLevel, type ShareRequest, type ShareSort, type ShareView, type SharedItem,
} from '@/lib/queries/staffroom';
import { Byline, Cover, marked } from './Bits';
import { LevelPanel } from './LevelPanel';
import { PostBoard, PostRow } from './PostBoard';
import { Glyph, RequestForm, ShareDetail, ShareForm, categoryOf, plain, strong } from './ShareDialogs';

type Tab = ShareView | 'posts' | 'requests';
const TABS: { id: Tab; en: string; ko: string; icon: string }[] = [
  { id: 'all', en: 'Resources', ko: '자료', icon: 'folder_shared' },
  { id: 'posts', en: 'Teachers’ board', ko: '쌤 이야기', icon: 'forum' },
  { id: 'requests', en: 'Requests', ko: '자료 요청', icon: 'live_help' },
  { id: 'saved', en: 'Kept', ko: '담아 둔 자료', icon: 'bookmarks' },
  { id: 'mine', en: 'Shared by me', ko: '내가 나눈 자료', icon: 'ios_share' },
];
const SORTS: { id: ShareSort; en: string; ko: string; icon: string }[] = [
  { id: 'new', en: 'Newest', ko: '최신순', icon: 'schedule' }, { id: 'hot', en: 'Trending', ko: '지금 뜨는', icon: 'local_fire_department' },
  { id: 'top', en: 'Recommended', ko: '추천순', icon: 'favorite' }, { id: 'downloads', en: 'Downloaded', ko: '많이 받은 순', icon: 'download' },
];
const MEDALS = ['bg-amber-400 text-amber-950', 'bg-slate-300 text-slate-900', 'bg-orange-300 text-orange-950'];
const WEEK = 7 * 24 * 3600 * 1000;
const tally = (icon: string, value: number, label: string, tone = '') =>
  <span className="inline-flex items-center gap-0.5" aria-label={`${label} ${value}`}><Glyph name={icon} className={`!text-[17px] ${tone}`} />{value.toLocaleString()}</span>;

export function ShareHub({ owner, shareFirst }: { owner: string; shareFirst?: string }) {
  const { t } = useUiLanguage();
  const cache = useQueryClient();
  const [tab, setTab] = useState<Tab>('all');
  const [page, setPage] = useState(1);
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<ShareCategory | null>(null);
  const [level, setLevel] = useState<ShareLevel | null>(null);
  const [sort, setSort] = useState<ShareSort>('new');
  const [rows, setRows] = useState(false);
  const [state, setState] = useState<'open' | 'answered'>('open');
  const [asks, setAsks] = useState(1);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<SharedItem | null>(null);
  const [post, setPost] = useState<number | null>(null);
  const [form, setForm] = useState<{ edit?: SharedItem; material?: string; request?: ShareRequest } | null>(shareFirst ? { material: shareFirst } : null);
  const [asking, setAsking] = useState(false);
  const files = tab === 'all' || tab === 'saved' || tab === 'mine';
  const view: ShareView = files ? tab as ShareView : 'all';
  const top = useQuery({ queryKey: ['share-overview'], queryFn: shareOverview });
  const list = useQuery({ queryKey: ['share-browse', view, page, search, category, level, sort], queryFn: () => browseShares({ page, search, category, level, sort, view }), enabled: files });
  const requests = useQuery({ queryKey: ['share-requests', state, asks], queryFn: () => shareRequests(asks, state), enabled: tab === 'requests' });
  const shown = open ? list.data?.rows.find(row => row.id === open.id) ?? open : null;
  const refresh = () => Promise.all(['share-browse', 'share-overview', 'share-requests', 'teacher-level'].map(key => cache.invalidateQueries({ queryKey: [key] })));

  async function run(action: () => Promise<unknown>, done?: string) {
    if (busy) return;
    setBusy(true);
    try { await action(); await refresh(); if (done) showToast(done); }
    catch { showToast(t('Could not complete this. Please try again.', '처리하지 못했어요. 잠시 후 다시 시도해 주세요.')); }
    finally { setBusy(false); }
  }
  const take = (item: SharedItem) => run(async () => { window.location.assign(await takeShare(item.id)); });
  const recommend = (item: SharedItem) => run(() => recommendShare(item.id), t('Recommended. The teacher will see your thanks.', '추천했어요. 나눠 준 쌤에게 고마움이 전해져요.'));
  const keep = (item: SharedItem) => run(async () => { showToast(await toggleSavedShare(item.id) ? t('Kept. Find it under Kept.', '담았어요. "담아 둔 자료"에서 다시 볼 수 있어요.') : t('Removed from Kept.', '담아 둔 자료에서 뺐어요.')); });
  function go(next: Tab) { setTab(next); setPage(1); setAsks(1); }
  function pick<T>(set: (value: T) => void, value: T) { set(value); setPage(1); }
  function find(event: FormEvent) { event.preventDefault(); setSearch(typed.trim()); setPage(1); }
  function showAnswer(title: string) { setTyped(title); setSearch(title); setCategory(null); setLevel(null); go('all'); }
  const filtered = !!(search || category || level);
  const front = tab === 'all' && !filtered && page === 1 && !!top.data && (top.data.weekMaterials.length > 0 || top.data.hotPosts.length > 0);
  const chip = (on: boolean) => `inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full border px-3.5 text-sm ${on ? 'border-primary bg-primary font-bold text-on-primary' : 'border-outline-variant bg-white'}`;

  return <main className="mx-auto w-full max-w-[1200px] px-container-margin pb-32 pt-4 text-on-surface" data-share-hub="">
    {/* Who helped most this week, the way a notice board pins its thanks at the top. */}
    {!!top.data?.weekTeachers.length && <div className="scrollbar-hide mb-3 flex items-center gap-4 overflow-x-auto rounded-xl bg-surface-container-low px-3 py-2 text-sm" data-share-ticker="">
      <span className="inline-flex shrink-0 items-center gap-1 font-bold"><Glyph name="volunteer_activism" className="text-primary" />{t('Helped most this week', '이번 주 나눔 쌤')}</span>
      {top.data.weekTeachers.map((item, index) => <span key={item.id} className="inline-flex shrink-0 items-center gap-1.5">
        <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${MEDALS[index]}`}>{index + 1}</span>
        <Byline name={item.name} level={item.level} /><span className="text-on-surface-variant">{t(`${item.points} pts`, `${item.points}점`)}</span></span>)}
    </div>}

    <section aria-labelledby="share-title" className="grid gap-4 rounded-2xl bg-gradient-to-br from-primary/15 via-primary/5 to-transparent p-5 sm:p-7 lg:grid-cols-[1fr_340px] lg:items-center">
      <div className="min-w-0">
        <h1 id="share-title" className="text-2xl font-black sm:text-3xl">{t('Teachers’ resource exchange', '자료 나눔')}</h1>
        <p className="mt-2 max-w-xl text-on-surface-variant">{t('Put up what worked in your class and take what worked in someone else’s. Only GoSsaem teachers can come in here.', '내 수업에서 통했던 자료를 올리고, 다른 쌤 수업에서 통했던 자료를 받아 가세요. 고쌤 선생님만 들어올 수 있는 곳이에요.')}</p>
        <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm" data-share-stats="">
          {([['folder_shared', t('Resources', '나눈 자료'), top.data?.shares], ['groups', t('Teachers sharing', '나눈 쌤'), top.data?.teachers], ['download', t('Downloads', '받아 간 횟수'), top.data?.downloads], ['forum', t('Posts', '이야기'), top.data?.posts]] as const)
            .map(([icon, label, value]) => <div key={icon} className="flex items-center gap-1.5"><Glyph name={icon} className="text-primary" /><dt className="text-on-surface-variant">{label}</dt><dd className="text-lg font-bold">{value === undefined ? '–' : value.toLocaleString()}</dd></div>)}
        </dl>
        <div className="mt-4 flex flex-wrap gap-2">
          <button className={strong + ' min-h-12 px-5 text-base'} onClick={() => setForm({})} data-share-open=""><Glyph name="ios_share" />{t('Share a file', '자료 나누기')}</button>
          <button className={plain + ' min-h-12'} onClick={() => setAsking(true)} data-request-open=""><Glyph name="live_help" />{t('Ask for one', '자료 요청하기')}</button>
          <Link href="/teacher/materials" className={plain + ' min-h-12'}><Glyph name="folder" />{t('My materials', '내 자료실')}</Link>
        </div>
      </div>
      <LevelPanel owner={owner} />
    </section>

    <nav aria-label={t('Sections', '자료 나눔 구역')} className="scrollbar-hide mt-5 flex gap-1 overflow-x-auto border-b border-outline-variant/40 pb-px">
      {TABS.map(item => <button key={item.id} aria-current={tab === item.id ? 'page' : undefined} onClick={() => go(item.id)} data-share-tab={item.id}
        className={`inline-flex min-h-12 shrink-0 items-center gap-1.5 border-b-2 px-3 text-[15px] ${tab === item.id ? 'border-primary font-bold text-primary' : 'border-transparent text-on-surface-variant'}`}>
        <Glyph name={item.icon} />{t(item.en, item.ko)}
        {item.id === 'requests' && !!top.data?.openRequests && <span className="rounded-full bg-primary px-1.5 text-xs font-bold text-on-primary">{top.data.openRequests}</span>}</button>)}
    </nav>

    {front && top.data && <section className="mt-4 grid gap-4 lg:grid-cols-[1.15fr_1fr]" data-share-front="">
      <div className="min-w-0">
        <h2 className="mb-2 flex items-center gap-1.5 text-lg font-black"><Glyph name="local_fire_department" className="text-rose-600" />{t('Going round this week', '이번 주 많이 찾은 자료')}</h2>
        {top.data.weekMaterials.length ? <ol className="scrollbar-hide flex gap-3 overflow-x-auto pb-1 sm:grid sm:grid-cols-3 sm:overflow-visible lg:grid-cols-1 xl:grid-cols-3">{top.data.weekMaterials.map((item, index) => <li key={item.id} className="w-44 shrink-0 sm:w-auto">
          <button onClick={() => showAnswer(item.title)} className="relative block w-full overflow-hidden rounded-xl border border-outline-variant/30 bg-surface-container-lowest text-left shadow-sm transition-shadow hover:shadow-md">
            <Cover url={item.coverUrl} title={item.title} category={item.category} />
            <span className={`absolute left-2 top-2 flex h-8 w-8 items-center justify-center rounded-full text-sm font-black shadow ${MEDALS[index]}`}>{index + 1}</span>
            <span className="block p-3"><span translate="no" className="line-clamp-2 break-words text-sm font-bold leading-snug">{item.title}</span></span></button></li>)}</ol>
          : <p className="rounded-xl border border-dashed border-outline-variant p-6 text-center text-sm text-on-surface-variant">{t('Nothing has been taken this week yet.', '이번 주에는 아직 받아 간 자료가 없어요.')}</p>}
      </div>
      <div className="min-w-0">
        <h2 className="mb-2 flex items-center gap-1.5 text-lg font-black"><Glyph name="forum" className="text-primary" />{t('Trending on the board', '지금 뜨는 이야기')}
          <button className="ml-auto inline-flex min-h-9 items-center gap-0.5 text-sm font-semibold text-primary" onClick={() => go('posts')}>{t('See all', '전체 보기')}<Glyph name="chevron_right" className="!text-[18px]" /></button></h2>
        {top.data.hotPosts.length ? <ul className="overflow-hidden rounded-xl border border-outline-variant/30 bg-surface-container-lowest shadow-sm">{top.data.hotPosts.slice(0, 5).map(item => <PostRow key={item.id} post={item} onOpen={() => { go('posts'); setPost(item.id); }} />)}</ul>
          : <div className="rounded-xl border border-dashed border-outline-variant p-6 text-center text-sm text-on-surface-variant"><p>{t('The board is empty. Say how today’s lesson went.', '아직 이야기가 없어요. 오늘 수업이 어땠는지 들려주세요.')}</p>
            <button className={plain + ' mt-3'} onClick={() => go('posts')}><Glyph name="edit_square" />{t('Go to the board', '쌤 이야기로 가기')}</button></div>}
      </div>
    </section>}

    {tab === 'posts' ? <PostBoard owner={owner} openId={post} onOpen={setPost} />
    : files ? <>
      <section className="mt-5 grid gap-3" aria-label={t('Find resources', '자료 찾기')}>
        <form onSubmit={find} className="flex gap-2" role="search">
          <label className="relative min-w-0 flex-1"><span className="sr-only">{t('Search', '자료 검색')}</span>
            <Glyph name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
            <input type="search" value={typed} onChange={event => setTyped(event.target.value)} data-share-search="" placeholder={t('Title, description or teacher', '제목, 설명, 쌤 이름으로 찾기')}
              className="min-h-12 w-full rounded-xl border border-outline-variant bg-white pl-10 pr-3 text-base focus:border-primary focus:outline-none" /></label>
          <button className={strong + ' min-h-12'}><Glyph name="search" /><span className="hidden sm:inline">{t('Search', '찾기')}</span></button>
        </form>
        <div className="scrollbar-hide -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" data-share-categories="">
          <button aria-pressed={!category} onClick={() => pick(setCategory, null)} className={chip(!category)}>{t('All', '전체')} <span className="opacity-70">{top.data?.shares.toLocaleString() ?? ''}</span></button>
          {SHARE_CATEGORIES.map(item => <button key={item.id} aria-pressed={category === item.id} onClick={() => pick(setCategory, category === item.id ? null : item.id)} className={chip(category === item.id)}>
            <Glyph name={item.icon} className="!text-[18px]" />{t(item.en, item.ko)} <span className="opacity-70">{(top.data?.categories[item.id] ?? 0).toLocaleString()}</span></button>)}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="share-level">{t('Level', '수준')}</label>
          <select id="share-level" value={level ?? ''} onChange={event => pick(setLevel, (event.target.value || null) as ShareLevel | null)} className="min-h-11 rounded-lg border border-outline-variant bg-white px-3 text-sm">
            <option value="">{t('Any level', '모든 수준')}</option>{SHARE_LEVELS.map(item => <option key={item.id} value={item.id}>{t(item.en, item.ko)}</option>)}</select>
          <span className="scrollbar-hide inline-flex max-w-full overflow-x-auto rounded-lg border border-outline-variant bg-white p-1" role="group" aria-label={t('Order', '정렬')}>
            {SORTS.map(item => <button key={item.id} aria-pressed={sort === item.id} onClick={() => pick(setSort, item.id)} data-share-sort={item.id}
              className={`inline-flex min-h-9 shrink-0 items-center gap-1 rounded-md px-2.5 text-sm ${sort === item.id ? 'bg-primary font-bold text-on-primary' : ''}`}><Glyph name={item.icon} className="!text-[17px]" />{t(item.en, item.ko)}</button>)}</span>
          {filtered && <button className={plain} onClick={() => { setTyped(''); setSearch(''); setCategory(null); setLevel(null); setPage(1); }}><Glyph name="filter_alt_off" />{t('Clear filters', '조건 지우기')}</button>}
          <p className="ml-auto text-sm text-on-surface-variant" aria-live="polite" data-share-total="">{list.data ? t(`${list.data.total.toLocaleString()} resources`, `자료 ${list.data.total.toLocaleString()}개`) : ''}</p>
          <button className={plain + ' !px-2.5'} aria-pressed={rows} onClick={() => setRows(!rows)} data-share-layout="" aria-label={rows ? t('Show as cards', '카드로 보기') : t('Show as a list', '목록으로 보기')}><Glyph name={rows ? 'grid_view' : 'view_list'} /></button>
        </div>
      </section>

      <section className="mt-4" aria-busy={list.isFetching}>
        {list.isPending ? <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map(key => <li key={key} className="h-80 animate-pulse rounded-xl bg-surface-container" />)}</ul>
          : list.isError ? <div role="alert" className="rounded-xl bg-error-container/20 p-4"><p className="mb-2">{t('Could not load the resources.', '자료를 불러오지 못했어요.')}</p><button className={plain} onClick={() => void list.refetch()}><Glyph name="refresh" />{t('Try again', '다시 불러오기')}</button></div>
          : !list.data.rows.length ? <div className="rounded-xl border border-dashed border-outline-variant p-8 text-center">
            <Glyph name={tab === 'saved' ? 'bookmarks' : filtered ? 'search_off' : 'inventory_2'} className="!text-[40px] text-on-surface-variant" />
            <p className="mt-2 font-semibold">{tab === 'saved' ? t('Nothing kept yet.', '아직 담아 둔 자료가 없어요.') : tab === 'mine' ? t('You have not shared anything yet.', '아직 나눈 자료가 없어요.')
              : filtered ? t('Nothing matches. Try other words, or ask for it.', '조건에 맞는 자료가 없어요. 다른 말로 찾아보거나 요청해 보세요.') : t('Be the first to share. It may be someone’s next lesson.', '첫 자료를 나눠 주세요. 누군가의 다음 수업이 될 수 있어요.')}</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {tab === 'saved' ? <button className={strong} onClick={() => go('all')}><Glyph name="explore" />{t('Browse resources', '자료 둘러보기')}</button>
                : <><button className={strong} onClick={() => setForm({})}><Glyph name="ios_share" />{t('Share a file', '자료 나누기')}</button>
                  {filtered && <button className={plain} onClick={() => setAsking(true)}><Glyph name="live_help" />{t('Ask for one', '자료 요청하기')}</button>}</>}
            </div></div>
          : rows ? <ul className="overflow-hidden rounded-xl border border-outline-variant/30 bg-surface-container-lowest shadow-sm" data-share-list="rows">{list.data.rows.map(item => { const subject = categoryOf(item.category);
            return <li key={item.id} data-share-card={item.id} className="flex items-center gap-3 border-b border-outline-variant/30 px-3 py-3 last:border-b-0 sm:px-4">
              <button onClick={() => setOpen(item)} className="w-20 shrink-0 overflow-hidden rounded-lg sm:w-28" aria-label={t(`Open ${item.title}`, `${item.title} 자세히 보기`)}><Cover url={item.coverUrl} title="" category={item.category} /></button>
              <div className="min-w-0 flex-1">
                <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-bold ${TONES[subject.id]}`}><Glyph name={subject.icon} className="!text-[13px]" />{t(subject.en, subject.ko)}</span>
                <h3 className="mt-0.5 font-bold leading-snug"><button className="line-clamp-1 break-words text-left hover:underline" translate="no" onClick={() => setOpen(item)}>{item.title}</button></h3>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-on-surface-variant"><Byline name={item.author} level={item.authorLevel} at={item.sharedAt} />
                  <span className="ml-auto flex items-center gap-2.5">{tally('favorite', item.votes, t('Recommendations', '추천'), item.recommended ? 'text-rose-600' : '')}{tally('chat_bubble', item.comments, t('Notes', '후기'))}{tally('visibility', item.views, t('Views', '조회'))}</span></p>
              </div>
              <button className={strong + ' shrink-0 !px-3'} disabled={busy} onClick={() => void take(item)} data-share-take="" aria-label={t('Download', '받기')}><Glyph name="download" /><span className="hidden sm:inline">{item.downloads.toLocaleString()}</span></button>
            </li>; })}</ul>
          : <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-share-list="cards">{list.data.rows.map(item => {
            const subject = categoryOf(item.category), grade = SHARE_LEVELS.find(entry => entry.id === item.level), fresh = Date.now() - new Date(item.sharedAt).getTime() < WEEK;
            return <li key={item.id} data-share-card={item.id} className="flex flex-col overflow-hidden rounded-xl border border-outline-variant/30 bg-surface-container-lowest shadow-sm transition-shadow hover:shadow-lg">
              <button className="relative block" onClick={() => setOpen(item)} aria-label={t(`Open ${item.title}`, `${item.title} 자세히 보기`)}>
                <Cover url={item.coverUrl} title={item.title} category={item.category} fileName={item.fileName} />
                <span className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-lg bg-white/90 shadow"><Glyph name="visibility" /></span></button>
              <div className="flex flex-1 flex-col p-4">
                <p className="flex flex-wrap items-center gap-1.5">
                  {fresh && <span className="rounded-full border border-sky-300 bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-800">{t('New', '새 자료')}</span>}
                  <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-bold ${TONES[subject.id]}`}><Glyph name={subject.icon} className="!text-[13px]" />{t(subject.en, subject.ko)}</span>
                  <span className="rounded-full bg-surface-container px-2 py-0.5 text-[11px] font-semibold">{grade ? t(grade.en, grade.ko) : t('Any level', '모든 수준')}</span>
                  {item.own && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary">{t('Mine', '내 자료')}</span>}</p>
                <h3 className="mt-2 text-[17px] font-black leading-snug"><button className="line-clamp-2 break-words text-left" translate="no" onClick={() => setOpen(item)}><span className={marked}>{item.title}</span></button></h3>
                <p className="mt-1.5 line-clamp-2 flex-1 whitespace-pre-wrap break-words text-sm text-on-surface-variant" translate="no">{item.note}</p>
                <p className="mt-3"><Byline name={item.author} level={item.authorLevel} at={item.sharedAt} className="max-w-full" /></p>
                <p className="mt-2 flex items-center gap-3 text-sm text-on-surface-variant">
                  <button className="inline-flex min-h-8 items-center" onClick={() => setOpen(item)}>{tally('chat_bubble', item.comments, t('Notes', '후기'))}</button>{tally('visibility', item.views, t('Views', '조회'))}{tally('bookmark', item.saves, t('Kept', '담은 수'))}</p>
                <div className="mt-3 grid grid-cols-[1fr_auto_auto] gap-2">
                  <button className={strong} disabled={busy} onClick={() => void take(item)} data-share-take=""><Glyph name="download" />{t('Download', '받기')} {item.downloads.toLocaleString()}</button>
                  <button className={plain} disabled={busy || item.own || item.recommended} onClick={() => void recommend(item)} data-share-recommend=""
                    aria-label={item.recommended ? t('Recommended', '추천했어요') : t('Recommend', '추천')}><Glyph name="favorite" className={item.recommended ? 'text-rose-600' : ''} />{item.votes.toLocaleString()}</button>
                  <button className={plain} disabled={busy} aria-pressed={item.saved} onClick={() => void keep(item)} data-share-keep="" aria-label={item.saved ? t('Kept', '담아 뒀어요') : t('Keep', '담기')}>
                    <Glyph name={item.saved ? 'bookmark_added' : 'bookmark_add'} className={item.saved ? 'text-primary' : ''} /></button>
                </div>
              </div>
            </li>; })}</ul>}
        {list.data && <ListPager page={page} count={list.data.rows.length} size={SHARE_PAGE} total={list.data.total} loading={list.isFetching} onPage={setPage} />}
      </section>
    </> : <section className="mt-4" data-share-requests="">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 text-on-surface-variant">{t('Cannot find it? Ask. If you have what someone asks for, share it as the answer.', '찾는 자료가 없으면 물어보세요. 다른 쌤이 찾는 자료를 갖고 있다면 답으로 나눠 주세요.')}</p>
        <button className={strong} onClick={() => setAsking(true)}><Glyph name="live_help" />{t('Ask for one', '자료 요청하기')}</button>
      </div>
      <div className="mb-3 inline-flex rounded-lg border border-outline-variant bg-white p-1">
        {(['open', 'answered'] as const).map(value => <button key={value} aria-pressed={state === value} onClick={() => { setState(value); setAsks(1); }}
          className={`inline-flex min-h-10 items-center gap-1 rounded-md px-3 text-sm ${state === value ? 'bg-primary font-bold text-on-primary' : ''}`}>
          <Glyph name={value === 'open' ? 'hourglass_top' : 'task_alt'} className="!text-[18px]" />{value === 'open' ? t('Waiting', '기다리는 요청') : t('Answered', '답이 달린 요청')}</button>)}
      </div>
      {requests.isPending ? <p className="text-on-surface-variant">{t('Loading…', '불러오는 중…')}</p>
        : requests.isError ? <button className={plain} onClick={() => void requests.refetch()}><Glyph name="refresh" />{t('Try again', '다시 불러오기')}</button>
        : !requests.data.rows.length ? <p className="rounded-xl border border-dashed border-outline-variant p-8 text-center text-on-surface-variant">{state === 'open' ? t('No one is waiting for anything right now.', '지금 기다리는 요청이 없어요.') : t('No answered requests yet.', '아직 답이 달린 요청이 없어요.')}</p>
        : <ul className="grid gap-3">{requests.data.rows.map(item => { const subject = categoryOf(item.category), grade = SHARE_LEVELS.find(entry => entry.id === item.level);
          return <li key={item.id} data-share-request={item.id} className="rounded-xl border border-outline-variant/30 bg-surface-container-lowest p-4 shadow-sm">
            <p className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-on-surface-variant">
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${TONES[subject.id]}`}><Glyph name={subject.icon} className="!text-[16px]" />{t(subject.en, subject.ko)}</span>
              <span className="rounded-full bg-surface-container px-2.5 py-1 text-xs font-semibold">{grade ? t(grade.en, grade.ko) : t('Any level', '모든 수준')}</span>
              <Byline name={item.author} level={item.authorLevel} at={item.createdAt} /></p>
            <h3 className="break-words font-bold" translate="no">{item.title}</h3>
            {item.body && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-on-surface-variant" translate="no">{item.body}</p>}
            {item.answer && <button className="mt-3 flex min-h-11 w-full items-center gap-2 rounded-lg bg-emerald-50 px-3 text-left text-sm font-semibold text-emerald-900" onClick={() => showAnswer(item.answer!.title)}>
              <Glyph name="task_alt" /><span translate="no" className="min-w-0 flex-1 truncate">{item.answer.title}</span><Glyph name="chevron_right" /></button>}
            <div className="mt-3 flex flex-wrap gap-2">
              <button className={plain} disabled={busy || item.own} aria-pressed={item.wanted} onClick={() => void run(() => wantShareRequest(item.id))} data-request-want="">
                <Glyph name="back_hand" className={item.wanted ? 'text-primary' : ''} />{t('I need it too', '저도 필요해요')} {item.wants.toLocaleString()}</button>
              {!item.answer && !item.own && <button className={strong} onClick={() => setForm({ request: item })}><Glyph name="ios_share" />{t('I can share this', '제가 나눌게요')}</button>}
              {item.own && <button className={plain + ' !text-error'} disabled={busy} onClick={() => void run(() => removeShareRequest(item.id), t('Request removed.', '요청을 지웠어요.'))}><Glyph name="delete" />{t('Remove', '요청 지우기')}</button>}
            </div>
          </li>; })}</ul>}
      {requests.data && <ListPager page={asks} count={requests.data.rows.length} size={REQUEST_PAGE} total={requests.data.total} loading={requests.isFetching} onPage={setAsks} />}
    </section>}

    <p className="mt-8 flex items-start gap-2 rounded-xl bg-surface-container-low p-4 text-sm text-on-surface-variant"><Glyph name="copyright" className="shrink-0" />
      {t('Share only what you made or are allowed to share. Take out student names and faces first. Resources here are for teaching your own lessons, not for selling on.', '직접 만들었거나 나눠도 되는 자료만 올려 주세요. 학생 이름과 얼굴은 지우고 올려 주세요. 받은 자료는 내 수업에만 쓰고, 다시 팔거나 밖에 올리지 않아요.')}</p>

    {shown && !form && <ShareDetail item={shown} busy={busy} onClose={() => setOpen(null)} onTake={() => void take(shown)} onRecommend={() => void recommend(shown)} onSave={() => void keep(shown)}
      onEdit={() => setForm({ edit: shown })} onGone={message => { setOpen(null); showToast(message); void refresh(); }} />}
    {form && <ShareForm owner={owner} edit={form.edit} material={form.material} request={form.request} onClose={() => setForm(null)}
      onDone={message => { setForm(null); showToast(message); void refresh(); }} />}
    {asking && <RequestForm onClose={() => setAsking(false)} onDone={message => { setAsking(false); showToast(message); go('requests'); setState('open'); void refresh(); }} />}
  </main>;
}
