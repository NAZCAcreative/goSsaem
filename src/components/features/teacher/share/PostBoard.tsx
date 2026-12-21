'use client';

import { TONES } from './tones';
import { useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ListPager } from '@/components/shared/ListPager';
import { showToast } from '@/components/shared/Toast';
import { useUiLanguage } from '@/lib/i18n/language';
import {
  POST_KINDS, POST_PAGE, addPostComment, likePost, listPosts, openPost, postComments, removePost, removePostComment, savePost, uploadPicture,
  type Post, type PostKind,
} from '@/lib/queries/staffroom';
import { Byline } from './Bits';
import { Glyph, Modal, plain, strong } from './ShareDialogs';

const field = 'min-h-11 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-base focus:border-primary focus:outline-none';
export const kindOf = (id: string) => POST_KINDS.find(item => item.id === id) ?? POST_KINDS[0];
const count = (icon: string, value: number, label: string, on = false) =>
  <span className="inline-flex items-center gap-0.5" aria-label={`${label} ${value}`}><Glyph name={icon} className={`!text-[17px] ${on ? 'text-primary' : ''}`} />{value.toLocaleString()}</span>;

/** One row of the board, the way a notice board lists its posts: what kind, the title, who and when, and the counts. */
export function PostRow({ post, onOpen }: { post: Pick<Post, 'id' | 'kind' | 'title' | 'author' | 'authorLevel' | 'likes' | 'comments' | 'createdAt'> & Partial<Post>; onOpen: () => void }) {
  const { t } = useUiLanguage();
  const kind = kindOf(post.kind);
  return <li data-post-row={post.id} className="border-b border-outline-variant/30 last:border-b-0">
    <button onClick={onOpen} className="flex w-full items-center gap-3 px-3 py-3 text-left hover:bg-surface-container-low sm:px-4">
      <span className="min-w-0 flex-1">
        <span className="mb-1 flex items-center gap-1.5"><span className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-bold ${TONES[kind.id]}`}><Glyph name={kind.icon} className="!text-[13px]" />{t(kind.en, kind.ko)}</span>
          {post.image && <Glyph name="image" className="!text-[16px] text-on-surface-variant" />}</span>
        <span translate="no" className="line-clamp-2 break-words font-bold leading-snug">{post.title}</span>
        {post.excerpt && <span translate="no" className="mt-0.5 line-clamp-1 break-words text-sm text-on-surface-variant">{post.excerpt}</span>}
        <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-on-surface-variant">
          <Byline name={post.author} level={post.authorLevel} at={post.createdAt} />
          <span className="ml-auto flex items-center gap-2.5">{count('thumb_up', post.likes, t('Likes', '공감'), post.liked)}{count('chat_bubble', post.comments, t('Comments', '댓글'))}{post.views !== undefined && count('visibility', post.views, t('Views', '조회'))}</span>
        </span>
      </span>
      {/* eslint-disable-next-line @next/next/no-img-element -- a signed link to a private file */}
      {post.imageUrl && <img src={post.imageUrl} alt="" loading="lazy" className="h-16 w-20 shrink-0 rounded-lg object-cover sm:h-20 sm:w-28" />}
    </button>
  </li>;
}

/** The teachers' board: posts by kind, newest or trending, a page at a time. */
export function PostBoard({ owner, openId, onOpen }: { owner: string; openId: number | null; onOpen: (id: number | null) => void }) {
  const { t } = useUiLanguage();
  const cache = useQueryClient();
  const [page, setPage] = useState(1);
  const [kind, setKind] = useState<PostKind | null>(null);
  const [sort, setSort] = useState<'new' | 'hot'>('new');
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [mine, setMine] = useState(false);
  const [form, setForm] = useState<{ edit?: Post & { body: string } } | null>(null);
  const list = useQuery({ queryKey: ['share-posts', page, kind, sort, search, mine], queryFn: () => listPosts({ page, kind, sort, search, mine }) });
  const refresh = () => Promise.all([cache.invalidateQueries({ queryKey: ['share-posts'] }), cache.invalidateQueries({ queryKey: ['share-overview'] }), cache.invalidateQueries({ queryKey: ['teacher-level'] })]);
  const chip = (on: boolean) => `inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full border px-3.5 text-sm ${on ? 'border-primary bg-primary font-bold text-on-primary' : 'border-outline-variant bg-white'}`;
  return <section className="mt-4" data-post-board="">
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <p className="min-w-0 flex-1 text-on-surface-variant">{t('How a lesson went, a question, a tip, or just a chat. Only teachers read this.', '수업이 어땠는지, 궁금한 것, 요령, 그냥 수다까지. 선생님들만 읽는 곳이에요.')}</p>
      <button className={strong} onClick={() => setForm({})} data-post-write=""><Glyph name="edit_square" />{t('Write', '글쓰기')}</button>
    </div>
    <form role="search" className="mb-3 flex gap-2" onSubmit={(event: FormEvent) => { event.preventDefault(); setSearch(typed.trim()); setPage(1); }}>
      <label className="relative min-w-0 flex-1"><span className="sr-only">{t('Search posts', '글 검색')}</span>
        <Glyph name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
        <input type="search" value={typed} onChange={event => setTyped(event.target.value)} placeholder={t('Title, text or teacher', '제목, 내용, 쌤 이름으로 찾기')} className="min-h-11 w-full rounded-xl border border-outline-variant bg-white pl-10 pr-3 text-base focus:border-primary focus:outline-none" /></label>
      <button className={plain}><Glyph name="search" /><span className="hidden sm:inline">{t('Search', '찾기')}</span></button>
    </form>
    <div className="scrollbar-hide -mx-1 mb-3 flex items-center gap-1.5 overflow-x-auto px-1 pb-1">
      <button aria-pressed={!kind} className={chip(!kind)} onClick={() => { setKind(null); setPage(1); }}>{t('All', '전체')}</button>
      {POST_KINDS.map(item => <button key={item.id} aria-pressed={kind === item.id} className={chip(kind === item.id)} onClick={() => { setKind(kind === item.id ? null : item.id); setPage(1); }}><Glyph name={item.icon} className="!text-[18px]" />{t(item.en, item.ko)}</button>)}
      <button aria-pressed={mine} className={chip(mine) + ' ml-2'} onClick={() => { setMine(!mine); setPage(1); }}><Glyph name="person" className="!text-[18px]" />{t('Mine', '내가 쓴 글')}</button>
      <span className="ml-auto inline-flex shrink-0 rounded-lg border border-outline-variant bg-white p-1">
        {(['new', 'hot'] as const).map(value => <button key={value} aria-pressed={sort === value} onClick={() => { setSort(value); setPage(1); }} className={`inline-flex min-h-9 items-center gap-1 rounded-md px-3 text-sm ${sort === value ? 'bg-primary font-bold text-on-primary' : ''}`}>
          <Glyph name={value === 'new' ? 'schedule' : 'local_fire_department'} className="!text-[17px]" />{value === 'new' ? t('Newest', '최신순') : t('Trending', '지금 뜨는')}</button>)}</span>
    </div>
    {list.isPending ? <div className="h-48 animate-pulse rounded-xl bg-surface-container" />
      : list.isError ? <div role="alert" className="rounded-xl bg-error-container/20 p-4"><p className="mb-2">{t('Could not load the posts.', '글을 불러오지 못했어요.')}</p><button className={plain} onClick={() => void list.refetch()}><Glyph name="refresh" />{t('Try again', '다시 불러오기')}</button></div>
      : !list.data.rows.length ? <div className="rounded-xl border border-dashed border-outline-variant p-8 text-center"><Glyph name="forum" className="!text-[40px] text-on-surface-variant" />
        <p className="mt-2 font-semibold">{search || kind || mine ? t('No posts match.', '조건에 맞는 글이 없어요.') : t('No posts yet. Tell the others how today’s lesson went.', '아직 글이 없어요. 오늘 수업이 어땠는지 먼저 들려주세요.')}</p>
        <button className={strong + ' mt-4'} onClick={() => setForm({})}><Glyph name="edit_square" />{t('Write the first post', '첫 글 쓰기')}</button></div>
      : <ul className="overflow-hidden rounded-xl border border-outline-variant/30 bg-surface-container-lowest shadow-sm" data-post-list="">{list.data.rows.map(post => <PostRow key={post.id} post={post} onOpen={() => onOpen(post.id)} />)}</ul>}
    {list.data && <ListPager page={page} count={list.data.rows.length} size={POST_PAGE} total={list.data.total} loading={list.isFetching} onPage={setPage} />}
    {openId !== null && !form && <PostDialog id={openId} onClose={() => onOpen(null)} onEdit={post => setForm({ edit: post })} onChanged={() => void refresh()}
      onGone={() => { onOpen(null); showToast(t('Post removed.', '글을 지웠어요.')); void refresh(); }} />}
    {form && <PostForm owner={owner} edit={form.edit} onClose={() => setForm(null)} onDone={(id, message) => { setForm(null); showToast(message); void refresh(); onOpen(id); }} />}
  </section>;
}

function PostForm({ owner, edit, onClose, onDone }: { owner: string; edit?: Post & { body: string }; onClose: () => void; onDone: (id: number, message: string) => void }) {
  const { t } = useUiLanguage();
  const [kind, setKind] = useState<PostKind>(edit?.kind ?? 'story');
  const [title, setTitle] = useState(edit?.title ?? '');
  const [body, setBody] = useState(edit?.body ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [drop, setDrop] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const ready = title.trim().length >= 2 && body.trim().length >= 1;
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!ready || busy) return;
    setBusy(true); setError('');
    try {
      const image = file ? await uploadPicture(owner, file, 'post') : drop ? '' : undefined;
      const id = await savePost({ id: edit?.id, kind, title: title.trim(), body: body.trim(), image });
      onDone(id, edit ? t('Saved.', '고친 내용을 저장했어요.') : t('Posted.', '글을 올렸어요.'));
    } catch (cause) {
      setError(cause instanceof Error && /Too many/.test(cause.message) ? t('That is a lot of posts in a short time. Try again in a few minutes.', '짧은 시간에 글을 많이 올렸어요. 몇 분 뒤에 다시 올려 주세요.') : t('Could not post it. Please try again.', '올리지 못했어요. 잠시 후 다시 시도해 주세요.'));
    } finally { setBusy(false); }
  }
  return <Modal title={edit ? t('Edit post', '글 고치기') : t('Write a post', '글쓰기')} glyph="edit_square" busy={busy} onClose={onClose}>
    <form onSubmit={submit}><fieldset disabled={busy} className="grid min-w-0 gap-4">
      <fieldset><legend className="mb-1.5 text-sm font-semibold">{t('Kind', '말머리')}</legend>
        <div className="flex flex-wrap gap-1.5">{POST_KINDS.map(item => <button key={item.id} type="button" aria-pressed={kind === item.id} onClick={() => setKind(item.id)}
          className={`inline-flex min-h-10 items-center gap-1 rounded-full border px-3 text-sm ${kind === item.id ? 'border-primary bg-primary font-bold text-on-primary' : 'border-outline-variant bg-white'}`}><Glyph name={item.icon} className="!text-[18px]" />{t(item.en, item.ko)}</button>)}</div></fieldset>
      <label className="grid gap-1.5 text-sm font-semibold">{t('Title', '제목')}
        <input value={title} required minLength={2} maxLength={80} onChange={event => setTitle(event.target.value)} className={field + ' font-normal'} data-post-title="" /></label>
      <label className="grid gap-1.5 text-sm font-semibold">{t('Text', '내용')}
        <textarea value={body} required maxLength={4000} rows={7} onChange={event => setBody(event.target.value)} className={field + ' py-2 font-normal'} data-post-body="" />
        <span className="text-right text-xs font-normal text-on-surface-variant">{body.length.toLocaleString()}/4,000</span></label>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <label className={plain + ' cursor-pointer'}><Glyph name="add_photo_alternate" />{t('Add a picture', '사진 넣기')}
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={event => { setFile(event.target.files?.[0] ?? null); setDrop(false); }} /></label>
        <span translate="no" className="min-w-0 break-all text-on-surface-variant">{file?.name ?? (edit?.image && !drop ? t('Keeps the current picture', '지금 사진을 그대로 둬요') : t('Optional · no student faces or names', '선택 · 학생 얼굴과 이름은 빼 주세요'))}</span>
        {(file || (edit?.image && !drop)) && <button type="button" className={plain} onClick={() => { setFile(null); setDrop(true); if (input.current) input.current.value = ''; }}><Glyph name="hide_image" />{t('Remove picture', '사진 빼기')}</button>}
      </div>
      {error && <p role="alert" className="text-sm text-error">{error}</p>}
      <div className="flex justify-end gap-2"><button type="button" className={plain} onClick={onClose}><Glyph name="close" />{t('Cancel', '취소')}</button>
        <button className={strong} disabled={!ready} data-post-submit=""><Glyph name="send" />{busy ? t('Working…', '처리 중…') : edit ? t('Save', '저장') : t('Post', '올리기')}</button></div>
    </fieldset></form>
  </Modal>;
}

function PostDialog({ id, onClose, onEdit, onChanged, onGone }: { id: number; onClose: () => void; onEdit: (post: Post & { body: string }) => void; onChanged: () => void; onGone: () => void }) {
  const { t } = useUiLanguage();
  const cache = useQueryClient();
  const [page, setPage] = useState(1);
  const [body, setBody] = useState('');
  const [working, setWorking] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState('');
  // Opening counts as one look, so this is read once and its numbers are then kept in step by hand.
  const post = useQuery({ queryKey: ['share-post', id], queryFn: () => openPost(id), staleTime: Infinity, gcTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false });
  const patch = (change: (old: Post & { body: string }) => Partial<Post>) => cache.setQueryData<Post & { body: string }>(['share-post', id], old => old ? { ...old, ...change(old) } : old);
  const talk = useQuery({ queryKey: ['share-post-comments', id, page], queryFn: () => postComments(id, page) });
  async function act(action: () => Promise<unknown>) {
    if (working) return;
    setWorking(true); setError('');
    try { await action(); await cache.invalidateQueries({ queryKey: ['share-post-comments', id] }); onChanged(); }
    catch { setError(t('Could not complete this. Please try again.', '처리하지 못했어요. 잠시 후 다시 시도해 주세요.')); }
    finally { setWorking(false); }
  }
  const data = post.data, kind = kindOf(data?.kind ?? 'story');
  return <Modal title={data?.title ?? t('Loading…', '불러오는 중…')} glyph={kind.icon} busy={working} onClose={onClose}>
    {post.isError ? <p role="alert">{t('This post is gone or could not be loaded.', '글이 지워졌거나 불러오지 못했어요.')}</p> : !data ? <div className="h-40 animate-pulse rounded-xl bg-surface-container" />
      : <div className="grid gap-4" data-post-detail={data.id}>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-on-surface-variant">
          <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-bold ${TONES[kind.id]}`}><Glyph name={kind.icon} className="!text-[13px]" />{t(kind.en, kind.ko)}</span>
          <Byline name={data.author} level={data.authorLevel} at={data.createdAt} />{count('visibility', data.views, t('Views', '조회'))}</p>
        {/* eslint-disable-next-line @next/next/no-img-element -- a signed link to a private file */}
        {data.imageUrl && <img src={data.imageUrl} alt="" className="max-h-[50dvh] w-full rounded-xl object-contain" />}
        <p className="whitespace-pre-wrap break-words leading-relaxed" translate="no">{data.body}</p>
        <div className="flex flex-wrap gap-2">
          <button className={data.liked ? strong : plain} disabled={working || data.own} aria-pressed={data.liked} onClick={() => void act(async () => { const liked = await likePost(id); patch(old => ({ liked, likes: Math.max(0, old.likes + (liked ? 1 : -1)) })); })} data-post-like=""><Glyph name="thumb_up" />{t('Like', '공감')} {data.likes.toLocaleString()}</button>
          {data.own && <><button className={plain} disabled={working} onClick={() => onEdit(data)}><Glyph name="edit" />{t('Edit', '고치기')}</button>
            <button className={plain + ' !text-error'} disabled={working} onClick={() => setLeaving(true)}><Glyph name="delete" />{t('Delete', '지우기')}</button></>}
        </div>
        {leaving && <div role="alertdialog" aria-label={t('Delete post', '글 지우기')} className="rounded-xl border border-error/40 bg-error-container/20 p-3 text-sm">
          <p>{t('Delete this post? Its comments and likes go with it and cannot be brought back.', '이 글을 지울까요? 댓글과 공감도 함께 지워지고 되돌릴 수 없어요.')}</p>
          <div className="mt-2 flex justify-end gap-2"><button className={plain} disabled={working} onClick={() => setLeaving(false)}><Glyph name="undo" />{t('Keep it', '그대로 두기')}</button>
            <button className={strong + ' !bg-error'} disabled={working} onClick={() => void (async () => { setWorking(true); try { await removePost(id); onGone(); } catch { setError(t('Could not complete this. Please try again.', '처리하지 못했어요. 잠시 후 다시 시도해 주세요.')); setWorking(false); } })()}><Glyph name="delete" />{t('Delete', '지우기')}</button></div></div>}
        <section className="border-t border-outline-variant/40 pt-4">
          <h3 className="mb-2 font-bold">{t('Comments', '댓글')} {talk.data ? talk.data.total.toLocaleString() : ''}</h3>
          {talk.data && talk.data.rows.length > 0 && <ul className="mb-3 grid gap-2">{talk.data.rows.map(row => <li key={row.id} className="rounded-lg bg-surface-container-low p-3 text-sm">
            <p className="mb-1 flex items-center gap-2"><Byline name={row.author} level={row.authorLevel} at={row.createdAt} className="!text-xs" />
              {row.own && <button className="ml-auto inline-flex min-h-8 items-center gap-1 rounded px-1.5 text-xs text-error" disabled={working} onClick={() => void act(async () => { await removePostComment(row.id); patch(old => ({ comments: Math.max(0, old.comments - 1) })); })}><Glyph name="delete" className="!text-[16px]" />{t('Delete', '지우기')}</button>}</p>
            <p className="whitespace-pre-wrap break-words" translate="no">{row.body}</p></li>)}</ul>}
          {talk.data && talk.data.total > 20 && <ListPager page={page} count={talk.data.rows.length} size={20} total={talk.data.total} loading={talk.isFetching} onPage={setPage} />}
          <form className="flex gap-2" onSubmit={event => { event.preventDefault(); const text = body.trim(); if (text) void act(async () => { await addPostComment(id, text); setBody(''); patch(old => ({ comments: old.comments + 1 })); }); }}>
            <input value={body} maxLength={500} onChange={event => setBody(event.target.value)} aria-label={t('Write a comment', '댓글 쓰기')} placeholder={t('Say something back', '한마디 남겨 주세요')} className={field} data-post-comment="" />
            <button className={strong + ' shrink-0'} disabled={working || !body.trim()}><Glyph name="send" /><span className="hidden sm:inline">{t('Post', '남기기')}</span></button></form>
          {error && <p role="alert" className="mt-2 text-sm text-error">{error}</p>}
        </section>
      </div>}
  </Modal>;
}
