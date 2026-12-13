'use client';

import Link from 'next/link';
import { useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Heart } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { getMaterialDownloadUrl, listMaterials, uploadMaterial } from '@/lib/queries/materials';
import { useUiLanguage } from '@/lib/i18n/language';
import { teacherNickname } from '@/lib/i18n/teacher-format';

type Share = { id: string; name: string; file_name: string; file_url: string; note: string; votes: number; recommended: boolean; own: boolean };
const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-outline-variant px-3 text-sm font-semibold disabled:opacity-60';
const primary = button + ' bg-primary text-on-primary';

export function StaffroomBoard({ owner }: { owner: string }) {
  const { t, lang } = useUiLanguage();
  const cache = useQueryClient();
  const [page, setPage] = useState(0);
  const [note, setNote] = useState('');
  const [material, setMaterial] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const library = useQuery({ queryKey: ['staffroom-library', owner], queryFn: () => listMaterials(owner) });
  const board = useQuery({ queryKey: ['staffroom-board', owner, page], queryFn: async () => {
    const response = await createClient().rpc('staffroom_materials', { p_page: page });
    if (response.error) throw response.error;
    return response.data as unknown as Share[];
  } });
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true); setMessage(''); setError('');
    try { await action(); } catch {
      setError(t('Could not complete this action. Please try again.', '처리하지 못했어요. 잠시 후 다시 시도해 주세요.'));
    } finally { setBusy(false); }
  }
  function share(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      let id = material;
      if (file) {
        const uploaded = await uploadMaterial(owner, file, null);
        id = uploaded.id;
        setMaterial(id); setFile(null);
        if (fileInput.current) fileInput.current.value = '';
        await cache.invalidateQueries({ queryKey: ['staffroom-library', owner] });
      }
      const response = await createClient().rpc('share_staffroom_material', { p_material: id, p_note: note.trim() });
      if (response.error) throw response.error;
      setMaterial(''); setNote(''); setPage(0);
      await cache.invalidateQueries({ queryKey: ['staffroom-board', owner] });
      setMessage(t('Your material is now on the staff room board.', '교무실에 자료를 공유했어요.'));
    });
  }
  function recommend(id: string) {
    void run(async () => {
      const response = await createClient().rpc('recommend_staffroom_material', { p_material: id });
      if (response.error) throw response.error;
      await cache.invalidateQueries({ queryKey: ['staffroom-board', owner] });
      setMessage(t('Recommendation sent. Thank you!', '동료 선생님에게 추천을 보냈어요.'));
    });
  }
  return <main className="mx-auto w-full max-w-4xl space-y-5 px-4 pb-28 pt-4 text-on-surface">
    <Link href="/teacher/world?place=staffroom" className="inline-flex min-h-11 items-center gap-2 text-sm"><ArrowLeft size={16} />{t('Back to the staff room', '교무실로 돌아가기')}</Link>
    <div><h1 className="text-2xl font-bold">{t('Staff room resource board', '교무실 자료 나눔')}</h1>
      <p className="mt-2">{t('Share something that worked in class. A recommendation is a thank-you to the teacher who shared it.', '수업에서 써보고 좋았던 자료를 나눠주세요. 도움이 된 자료에 추천을 눌러 동료에게 고마움을 전할 수 있어요.')}</p></div>
    <form onSubmit={share} className="rounded-2xl border border-outline-variant/50 bg-surface-container-lowest p-4 sm:p-6">
      <fieldset disabled={busy} className="grid min-w-0 gap-3"><legend className="mb-3 font-bold">{t('Share a resource', '자료 공유하기')}</legend>
        <label className="grid gap-1 text-sm">{t('Choose from my materials', '내 자료실에서 선택')}
          <select value={material} className="min-h-11 w-full rounded-lg border px-2" onChange={e => { setMaterial(e.target.value); setFile(null); if (fileInput.current) fileInput.current.value = ''; }}>
            <option value="">{t('Select a file', '자료 선택')}</option>{library.data?.map(item => <option key={item.id} value={item.id}>{item.fileName}</option>)}
          </select></label>
        {library.isError && <button type="button" className={button} onClick={() => void library.refetch()}>{t('Retry loading my materials', '내 자료실 다시 불러오기')}</button>}
        <label className="grid gap-1 text-sm">{t('Or upload a new file (up to 10 MB)', '또는 새 파일 올리기 (최대 10MB)')}
          <input ref={fileInput} type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.txt,.docx,.pptx" onChange={e => { setFile(e.target.files?.[0] ?? null); setMaterial(''); }} /></label>
        <label className="grid gap-1 text-sm">{t('How did you use it?', '어떤 수업에서 활용했나요?')}
          <textarea required maxLength={500} value={note} onChange={e => setNote(e.target.value)} rows={2} className="rounded-lg border p-2" /></label>
        <button className={primary + ' justify-self-start'} disabled={!note.trim() || (!file && !material)}>{t('Share with teachers', '선생님들과 공유하기')}</button>
      </fieldset>
    </form>
    {message && <p role="status">{message}</p>}{error && <p role="alert">{error}</p>}
    <section><h2 className="text-lg font-bold">{t('Shared resources', '선생님들이 나눈 자료')}</h2>
      <p className="my-2 text-sm">{t('Most recommended first. Each recommendation counts toward the author’s MVP total for that month (Korea time).', '추천이 많은 자료부터 보여요. 자료마다 한 번 보낸 추천은 그달의 MVP쌤 선정에 반영돼요. 월 기준은 한국 시간이에요.')}</p>
      {board.isPending ? <p>{t('Loading…', '불러오는 중…')}</p> : board.isError ? <button className={button} onClick={() => void board.refetch()}>{t('Retry loading the board', '자료 목록 다시 불러오기')}</button> :
        !board.data.length ? <p className="rounded-xl bg-surface-container-low p-4">{page ? t('You have reached the last page.', '마지막 페이지예요.') : t('Be the first to share a teaching resource.', '첫 자료를 나눠주세요. 동료의 다음 수업에 도움이 될 수 있어요.')}</p> :
        <ul className="grid gap-3">{board.data.map(item => <li key={item.id} className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-4">
          <h3 className="break-words font-bold" translate="no">{item.file_name}</h3><span className="text-sm" translate="no">{lang === 'ko' ? teacherNickname(item.name) : item.name}</span>
          <p className="my-3 whitespace-pre-wrap break-words" translate="no">{item.note}</p>
          <div className="flex gap-2"><button className={button} disabled={busy} onClick={() => void run(async () => { window.location.assign(await getMaterialDownloadUrl(item.file_url, item.file_name)); })}>{t('Download', '자료 받기')}</button>
            <button className={button} disabled={busy || item.own || item.recommended} onClick={() => recommend(item.id)}><Heart size={16} fill={item.recommended ? 'currentColor' : 'none'} />
              {item.recommended ? t('Recommended', '추천했어요') : t('Recommend', '추천')} {item.votes}</button></div>
        </li>)}</ul>}
      <div className="mt-3 flex gap-2">{page > 0 && <button className={button} onClick={() => setPage(page - 1)}>{t('Previous', '이전')}</button>}
        {board.data?.length === 20 && <button className={button} onClick={() => setPage(page + 1)}>{t('Next', '다음')}</button>}</div>
    </section>
  </main>;
}
