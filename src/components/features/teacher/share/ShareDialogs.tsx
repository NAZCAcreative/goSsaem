'use client';

import { TONES } from './tones';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ListPager } from '@/components/shared/ListPager';
import { useUiLanguage } from '@/lib/i18n/language';
import { Byline, Cover } from './Bits';
import { listMaterials, uploadMaterial } from '@/lib/queries/materials';
import {
  SHARE_CATEGORIES, SHARE_LEVELS, addShareComment, addShareRequest, removeShareComment, saveShare, shareComments, unshare, uploadPicture, viewShare,
  type ShareCategory, type ShareLevel, type ShareRequest, type SharedItem,
} from '@/lib/queries/staffroom';

export const Glyph = ({ name, className = '' }: { name: string; className?: string }) =>
  <span translate="no" aria-hidden="true" className={`material-symbols-outlined text-[20px] ${className}`}>{name}</span>;
export const plain = 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-outline-variant bg-white px-3 text-sm font-semibold text-on-surface hover:bg-surface-container-low disabled:opacity-50';
export const strong = 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-bold text-on-primary hover:opacity-90 disabled:opacity-50';
const field = 'min-h-11 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-base focus:border-primary focus:outline-none';

export function categoryOf(id: string) { return SHARE_CATEGORIES.find(item => item.id === id) ?? SHARE_CATEGORIES[SHARE_CATEGORIES.length - 1]; }
export function fileKind(name: string) {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'pdf') return { icon: 'picture_as_pdf', label: 'PDF' };
  if (ext === 'pptx') return { icon: 'slideshow', label: 'PPT' };
  if (ext === 'docx') return { icon: 'description', label: 'DOC' };
  if (['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext)) return { icon: 'image', label: 'IMG' };
  return { icon: 'draft', label: ext.toUpperCase().slice(0, 4) || 'FILE' };
}
/** "3일 전" / "3 days ago": how long ago something was shared. */
export function ago(iso: string, lang: string) {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  const say = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
  if (minutes < 1) return lang === 'ko' ? '방금' : 'just now';
  if (minutes < 60) return say.format(-minutes, 'minute');
  if (minutes < 1440) return say.format(-Math.round(minutes / 60), 'hour');
  if (minutes < 43200) return say.format(-Math.round(minutes / 1440), 'day');
  return new Date(iso).toLocaleDateString(lang);
}

export function Modal({ title, glyph, busy, onClose, children }: { title: string; glyph: string; busy?: boolean; onClose: () => void; children: ReactNode }) {
  const { t } = useUiLanguage();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null, overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    element.showModal();
    return () => { element.close(); document.body.style.overflow = overflow; if (previous?.isConnected) previous.focus(); };
  }, []);
  return <dialog ref={dialog} aria-labelledby="share-dialog-title" data-share-dialog="" onCancel={event => {
    // Closing the file chooser without a file also sends "cancel", from the file field inside; only Esc on the dialog itself closes it.
    if (event.target !== event.currentTarget) return;
    event.preventDefault(); if (!busy) onClose(); }}
    className="m-auto w-[calc(100%_-_1.5rem)] max-w-xl rounded-2xl border-0 bg-surface p-0 text-on-surface shadow-2xl backdrop:bg-black/50 backdrop:backdrop-blur-sm">
    <div className="max-h-[88dvh] overflow-y-auto p-5 sm:p-6">
      <div className="mb-4 flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><Glyph name={glyph} /></span>
        <h2 id="share-dialog-title" className="min-w-0 flex-1 break-words pt-1.5 text-lg font-bold">{title}</h2>
        <button type="button" disabled={busy} onClick={onClose} aria-label={t('Close', '닫기')} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-surface-container"><Glyph name="close" /></button>
      </div>
      {children}
    </div>
  </dialog>;
}

function SubjectAndLevel({ category, level, onCategory, onLevel }: { category: ShareCategory; level: ShareLevel | null; onCategory: (value: ShareCategory) => void; onLevel: (value: ShareLevel | null) => void }) {
  const { t } = useUiLanguage();
  return <>
    <fieldset><legend className="mb-1.5 text-sm font-semibold">{t('Subject', '분류')}</legend>
      <div className="flex flex-wrap gap-1.5">{SHARE_CATEGORIES.map(item => <button key={item.id} type="button" aria-pressed={category === item.id} onClick={() => onCategory(item.id)}
        className={`inline-flex min-h-10 items-center gap-1 rounded-full border px-3 text-sm ${category === item.id ? 'border-primary bg-primary font-bold text-on-primary' : 'border-outline-variant bg-white'}`}>
        <Glyph name={item.icon} className="!text-[18px]" />{t(item.en, item.ko)}</button>)}</div>
    </fieldset>
    <label className="grid gap-1.5 text-sm font-semibold">{t('Level', '수준')}
      <select value={level ?? ''} onChange={event => onLevel((event.target.value || null) as ShareLevel | null)} className={field + ' font-normal'}>
        <option value="">{t('Any level', '모든 수준')}</option>
        {SHARE_LEVELS.map(item => <option key={item.id} value={item.id}>{t(item.en, item.ko)}</option>)}
      </select></label>
  </>;
}

/** Share a file from the teacher's own room or a new one, or change how an already shared one is described. */
export function ShareForm({ owner, edit, material, request, onClose, onDone }: {
  owner: string; edit?: SharedItem; material?: string; request?: ShareRequest; onClose: () => void; onDone: (message: string) => void;
}) {
  const { t } = useUiLanguage();
  const cache = useQueryClient();
  const library = useQuery({ queryKey: ['staffroom-library', owner], queryFn: () => listMaterials(owner), enabled: !edit });
  const [picked, setPicked] = useState(edit?.id ?? material ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState(edit?.title ?? request?.title ?? '');
  const [note, setNote] = useState(edit?.note ?? '');
  const [category, setCategory] = useState<ShareCategory>(edit?.category ?? request?.category ?? 'grammar');
  const [level, setLevel] = useState<ShareLevel | null>(edit?.level ?? request?.level ?? null);
  const [mine, setMine] = useState(!!edit);
  const [cover, setCover] = useState<File | null>(null);
  const [dropCover, setDropCover] = useState(false);
  const coverInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const named = useRef(!!(edit || request));
  const name = (value: string) => { if (!named.current) setTitle(value.replace(/\.[a-z0-9]{1,8}$/i, '').slice(0, 80)); };
  useEffect(() => {
    const chosen = library.data?.find(item => item.id === picked);
    if (chosen && !named.current && !title) setTitle(chosen.fileName.replace(/\.[a-z0-9]{1,8}$/i, '').slice(0, 80));
  }, [library.data, picked, title]);
  const ready = (edit || picked || file) && title.trim().length >= 2 && note.trim() && mine;
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!ready || busy) return;
    setBusy(true); setError('');
    try {
      let id = picked;
      if (file) {
        id = (await uploadMaterial(owner, file, null)).id;
        setPicked(id); setFile(null);
        await cache.invalidateQueries({ queryKey: ['staffroom-library', owner] });
      }
      // A cover that fails to upload should not stop the file from being shared.
      const picture = cover ? await uploadPicture(owner, cover, 'cover').catch(() => undefined) : dropCover ? '' : undefined;
      await saveShare({ material: id, title: title.trim(), note: note.trim(), category, level, request: request?.id, cover: picture });
      onDone(edit ? t('Saved.', '고친 내용을 저장했어요.') : t('Shared. Thank you — colleagues can find it now.', '자료를 나눴어요. 이제 다른 쌤들이 찾아볼 수 있어요.'));
    } catch (cause) {
      setError(cause instanceof Error && /[가-힣]/.test(cause.message) ? cause.message : t('Could not share it. Please try again.', '나누지 못했어요. 잠시 후 다시 시도해 주세요.'));
    } finally { setBusy(false); }
  }
  return <Modal title={edit ? t('Edit what you shared', '나눈 자료 고치기') : request ? t('Share a file for this request', '요청에 자료로 답하기') : t('Share a file', '자료 나누기')}
    glyph={edit ? 'edit' : 'ios_share'} busy={busy} onClose={onClose}>
    <form onSubmit={submit}><fieldset disabled={busy} className="grid min-w-0 gap-4">
      {request && <p className="rounded-lg bg-surface-container-low p-3 text-sm"><Glyph name="help" className="mr-1 align-[-5px]" />{request.title}</p>}
      {!edit && <div className="grid gap-2 rounded-xl border border-outline-variant/50 p-3">
        <label className="grid gap-1.5 text-sm font-semibold">{t('From my materials', '내 자료실에서 고르기')}
          <select value={picked} className={field + ' font-normal'} onChange={event => { setPicked(event.target.value); setFile(null); if (input.current) input.current.value = '';
            const chosen = library.data?.find(item => item.id === event.target.value); if (chosen) name(chosen.fileName); }}>
            <option value="">{library.isPending ? t('Loading…', '불러오는 중…') : t('Choose a file', '자료 선택')}</option>
            {library.data?.map(item => <option key={item.id} value={item.id}>{item.fileName}</option>)}
          </select></label>
        <label className="flex flex-wrap items-center gap-2 text-sm">
          <span className={plain + ' cursor-pointer border-primary/40 !bg-primary/10 !text-primary'}><Glyph name="upload_file" />{t('Or upload a new file', '또는 새 파일 올리기')}</span>
          <span translate="no" className="min-w-0 break-all text-on-surface-variant">{file?.name ?? t('PDF, image, text, DOCX, PPTX · up to 10 MB', 'PDF·이미지·텍스트·DOCX·PPTX · 10MB까지')}</span>
          <input ref={input} type="file" className="sr-only" accept=".pdf,.jpg,.jpeg,.png,.webp,.txt,.docx,.pptx"
            onChange={event => { const chosen = event.target.files?.[0] ?? null; setFile(chosen); setPicked(''); if (chosen) name(chosen.name); if (chosen && /^image\//.test(chosen.type) && !cover) setCover(chosen); }} /></label>
      </div>}
      <label className="grid gap-1.5 text-sm font-semibold">{t('Title', '제목')}
        <input value={title} maxLength={80} required onChange={event => { named.current = true; setTitle(event.target.value); }} className={field + ' font-normal'}
          placeholder={t('e.g. Particle 은/는 vs 이/가 practice cards', '예: 은/는·이/가 구분 연습 카드')} /></label>
      <SubjectAndLevel category={category} level={level} onCategory={setCategory} onLevel={setLevel} />
      <label className="grid gap-1.5 text-sm font-semibold">{t('How did you use it in class?', '수업에서 어떻게 썼나요?')}
        <textarea required maxLength={500} rows={3} value={note} onChange={event => setNote(event.target.value)} className={field + ' py-2 font-normal'}
          placeholder={t('Who it suits, how long it takes, any tip', '어떤 학생에게 맞는지, 몇 분 걸리는지, 쓰는 요령')} />
        <span className="text-right text-xs font-normal text-on-surface-variant">{note.length}/500</span></label>
      <div className="grid gap-1.5 text-sm"><span className="font-semibold">{t('Cover picture (optional)', '표지 그림 (선택)')}</span>
        <div className="flex flex-wrap items-center gap-2">
          <label className={plain + ' cursor-pointer'}><Glyph name="add_photo_alternate" />{t('Choose a picture', '그림 고르기')}
            <input ref={coverInput} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" data-share-cover="" onChange={event => { setCover(event.target.files?.[0] ?? null); setDropCover(false); }} /></label>
          <span translate="no" className="min-w-0 flex-1 break-all text-on-surface-variant">{cover?.name ?? (edit?.cover && !dropCover ? t('Keeps the current cover', '지금 표지를 그대로 둬요') : t('A screenshot or first page shows best. Without one a poster is drawn from the title.', '자료 화면이나 첫 장을 찍어 올리면 눈에 잘 띄어요. 없으면 제목으로 표지를 그려 드려요.'))}</span>
          {(cover || (edit?.cover && !dropCover)) && <button type="button" className={plain} onClick={() => { setCover(null); setDropCover(true); if (coverInput.current) coverInput.current.value = ''; }}><Glyph name="hide_image" />{t('Remove', '표지 빼기')}</button>}
        </div></div>
      <label className="flex items-start gap-2 rounded-lg bg-surface-container-low p-3 text-sm">
        <input type="checkbox" checked={mine} onChange={event => setMine(event.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-primary" />
        <span>{t('I made this myself, or I am allowed to share it. It has no student names or other personal details.', '직접 만들었거나 나눠도 되는 자료예요. 학생 이름 같은 개인정보는 들어 있지 않아요.')}</span></label>
      {error && <p role="alert" className="text-sm text-error">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className={plain} onClick={onClose}><Glyph name="close" />{t('Cancel', '취소')}</button>
        <button className={strong} disabled={!ready} data-share-submit=""><Glyph name={edit ? 'check' : 'ios_share'} />{busy ? t('Working…', '처리 중…') : edit ? t('Save', '저장') : t('Share with teachers', '쌤들과 나누기')}</button>
      </div>
    </fieldset></form>
  </Modal>;
}

/** Ask the other teachers for something that is not here yet. */
export function RequestForm({ onClose, onDone }: { onClose: () => void; onDone: (message: string) => void }) {
  const { t } = useUiLanguage();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<ShareCategory>('grammar');
  const [level, setLevel] = useState<ShareLevel | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || title.trim().length < 2) return;
    setBusy(true); setError('');
    try {
      await addShareRequest({ title: title.trim(), body: body.trim(), category, level });
      onDone(t('Your request is up.', '요청을 올렸어요.'));
    } catch (cause) {
      setError(cause instanceof Error && /Too many/.test(cause.message)
        ? t('You can keep up to five open requests. Remove one first.', '답을 기다리는 요청은 다섯 개까지 둘 수 있어요. 하나를 지운 뒤 올려 주세요.')
        : t('Could not post it. Please try again.', '올리지 못했어요. 잠시 후 다시 시도해 주세요.'));
    } finally { setBusy(false); }
  }
  return <Modal title={t('Ask for a resource', '이런 자료 있나요?')} glyph="live_help" busy={busy} onClose={onClose}>
    <form onSubmit={submit}><fieldset disabled={busy} className="grid min-w-0 gap-4">
      <label className="grid gap-1.5 text-sm font-semibold">{t('What are you looking for?', '어떤 자료를 찾으세요?')}
        <input value={title} maxLength={80} required minLength={2} onChange={event => setTitle(event.target.value)} className={field + ' font-normal'}
          placeholder={t('e.g. TOPIK II listening scripts with answers', '예: TOPIK II 듣기 대본과 정답')} /></label>
      <SubjectAndLevel category={category} level={level} onCategory={setCategory} onLevel={setLevel} />
      <label className="grid gap-1.5 text-sm font-semibold">{t('Details (optional)', '자세한 설명 (선택)')}
        <textarea maxLength={500} rows={3} value={body} onChange={event => setBody(event.target.value)} className={field + ' py-2 font-normal'} /></label>
      {error && <p role="alert" className="text-sm text-error">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className={plain} onClick={onClose}><Glyph name="close" />{t('Cancel', '취소')}</button>
        <button className={strong} disabled={title.trim().length < 2} data-request-submit=""><Glyph name="send" />{t('Post the request', '요청 올리기')}</button>
      </div>
    </fieldset></form>
  </Modal>;
}

/** One shared file in full: what it is, the buttons, and what teachers who used it wrote. */
export function ShareDetail({ item, busy, onClose, onTake, onRecommend, onSave, onEdit, onGone }: {
  item: SharedItem; busy: boolean; onClose: () => void; onTake: () => void; onRecommend: () => void; onSave: () => void; onEdit: () => void; onGone: (message: string) => void;
}) {
  const { t } = useUiLanguage();
  const cache = useQueryClient();
  const [page, setPage] = useState(1);
  const [body, setBody] = useState('');
  const [working, setWorking] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState('');
  const talk = useQuery({ queryKey: ['share-comments', item.id, page], queryFn: () => shareComments(item.id, page) });
  const { id, own } = item;
  // Opening it counts as one look, except by the teacher who shared it.
  useEffect(() => { if (!own) void viewShare(id).catch(() => undefined); }, [id, own]);
  const subject = categoryOf(item.category), kind = fileKind(item.fileName), level = SHARE_LEVELS.find(entry => entry.id === item.level);
  async function act(action: () => Promise<unknown>) {
    if (working) return;
    setWorking(true); setError('');
    try {
      await action();
      await Promise.all([cache.invalidateQueries({ queryKey: ['share-comments', item.id] }), cache.invalidateQueries({ queryKey: ['share-browse'] })]);
    } catch { setError(t('Could not complete this. Please try again.', '처리하지 못했어요. 잠시 후 다시 시도해 주세요.')); }
    finally { setWorking(false); }
  }
  return <Modal title={item.title} glyph={kind.icon} busy={working} onClose={onClose}>
    <div className="grid gap-4" data-share-detail={item.id}>
      <Cover url={item.coverUrl} title={item.title} category={item.category} fileName={item.fileName} className="rounded-xl" />
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-on-surface-variant">
        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${TONES[subject.id]}`}><Glyph name={subject.icon} className="!text-[16px]" />{t(subject.en, subject.ko)}</span>
        <span className="rounded-full bg-surface-container px-2.5 py-1 text-xs font-semibold">{level ? t(level.en, level.ko) : t('Any level', '모든 수준')}</span>
        <Byline name={item.author} level={item.authorLevel} at={item.sharedAt} />
        <span className="inline-flex items-center gap-0.5"><Glyph name="visibility" className="!text-[17px]" />{item.views.toLocaleString()}</span>
      </p>
      <p className="whitespace-pre-wrap break-words" translate="no">{item.note}</p>
      <p className="flex items-center gap-2 rounded-lg bg-surface-container-low p-3 text-sm"><Glyph name="attach_file" /><span translate="no" className="min-w-0 flex-1 break-all">{item.fileName}</span><span className="shrink-0 text-on-surface-variant">{item.fileSize}</span></p>
      <div className="flex flex-wrap gap-2">
        <button className={strong} disabled={busy} onClick={onTake} data-share-take=""><Glyph name="download" />{t('Download', '자료 받기')} {item.downloads.toLocaleString()}</button>
        <button className={plain} disabled={busy || item.own || item.recommended} onClick={onRecommend}><Glyph name="favorite" className={item.recommended ? 'text-rose-600' : ''} />{item.recommended ? t('Recommended', '추천했어요') : t('Recommend', '추천')} {item.votes.toLocaleString()}</button>
        <button className={plain} disabled={busy} aria-pressed={item.saved} onClick={onSave}><Glyph name={item.saved ? 'bookmark_added' : 'bookmark_add'} className={item.saved ? 'text-primary' : ''} />{item.saved ? t('Kept', '담아 뒀어요') : t('Keep', '담기')}</button>
        {item.own && <><button className={plain} disabled={busy} onClick={onEdit}><Glyph name="edit" />{t('Edit', '고치기')}</button>
          <button className={plain + ' !text-error'} disabled={busy} onClick={() => setLeaving(true)}><Glyph name="visibility_off" />{t('Stop sharing', '나눔 내리기')}</button></>}
      </div>
      {leaving && <div role="alertdialog" aria-label={t('Stop sharing', '나눔 내리기')} className="rounded-xl border border-error/40 bg-error-container/20 p-3 text-sm">
        <p>{t('Stop sharing this file? Its notes and recommendations on this page go with it. The file stays in your materials.', '이 자료 나눔을 내릴까요? 여기에 달린 후기와 추천 표시도 함께 사라져요. 파일은 내 자료실에 그대로 남아요.')}</p>
        <div className="mt-2 flex justify-end gap-2"><button className={plain} disabled={working} onClick={() => setLeaving(false)}><Glyph name="undo" />{t('Keep sharing', '계속 나누기')}</button>
          <button className={strong + ' !bg-error'} disabled={working} data-share-stop="" onClick={() => void (async () => {
            setWorking(true);
            try { await unshare(item.id); onGone(t('It is no longer shared.', '나눔을 내렸어요.')); } catch { setError(t('Could not complete this. Please try again.', '처리하지 못했어요. 잠시 후 다시 시도해 주세요.')); setWorking(false); }
          })()}><Glyph name="visibility_off" />{t('Stop sharing', '나눔 내리기')}</button></div>
      </div>}
      <section className="border-t border-outline-variant/40 pt-4">
        <h3 className="mb-2 font-bold">{t('Notes from teachers who used it', '써 본 쌤들의 후기')} {talk.data ? talk.data.total.toLocaleString() : ''}</h3>
        <form className="mb-3 flex gap-2" onSubmit={event => { event.preventDefault(); const text = body.trim(); if (text) void act(async () => { await addShareComment(item.id, text); setBody(''); setPage(1); }); }}>
          <input value={body} maxLength={500} onChange={event => setBody(event.target.value)} aria-label={t('Write a note', '후기 쓰기')} placeholder={t('How did it go in your class?', '수업에서 써 보니 어땠나요?')} className={field} data-share-comment="" />
          <button className={strong + ' shrink-0'} disabled={working || !body.trim()}><Glyph name="send" /><span className="hidden sm:inline">{t('Post', '남기기')}</span></button>
        </form>
        {error && <p role="alert" className="mb-2 text-sm text-error">{error}</p>}
        {talk.isPending ? <p className="text-sm text-on-surface-variant">{t('Loading…', '불러오는 중…')}</p>
          : talk.isError ? <button className={plain} onClick={() => void talk.refetch()}><Glyph name="refresh" />{t('Try again', '다시 불러오기')}</button>
          : !talk.data.rows.length ? <p className="rounded-lg bg-surface-container-low p-3 text-sm text-on-surface-variant">{t('No notes yet. Be the first to say how it went.', '아직 후기가 없어요. 써 보셨다면 첫 후기를 남겨 주세요.')}</p>
          : <ul className="grid gap-2">{talk.data.rows.map(row => <li key={row.id} className="rounded-lg bg-surface-container-low p-3 text-sm">
            <p className="mb-1 flex items-center gap-2 text-xs text-on-surface-variant"><Byline name={row.author} level={row.authorLevel} at={row.createdAt} className="!text-xs" />
              {row.own && <button className="ml-auto inline-flex min-h-8 items-center gap-1 rounded px-1.5 text-error" disabled={working} onClick={() => void act(() => removeShareComment(row.id))}><Glyph name="delete" className="!text-[16px]" />{t('Delete', '지우기')}</button>}</p>
            <p className="whitespace-pre-wrap break-words" translate="no">{row.body}</p></li>)}</ul>}
        {talk.data && talk.data.total > 20 && <ListPager page={page} count={talk.data.rows.length} size={20} total={talk.data.total} loading={talk.isFetching} onPage={setPage} />}
      </section>
    </div>
  </Modal>;
}
