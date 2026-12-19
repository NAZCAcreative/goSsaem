'use client';

import { useCallback, useEffect, useState } from 'react';
import { useUiLanguage } from '@/lib/i18n/language';
import { createClient } from '@/lib/supabase/client';
import { showConfirm } from '@/components/shared/AlertDialog';
import { showToast } from '@/components/shared/Toast';
import { noteError } from '@/lib/errorLog';

type Section = { h: string; b: string; h_en?: string; b_en?: string };
type Listed = { slug: string; category: string; title: string; titleEn: string; consent: string; audience: string; purpose: string; archived: boolean;
  version: number | null; effectiveOn: string | null; next: { version: number; effectiveOn: string } | null; draft: { version: number; updatedAt: string } | null; versions: number };
type Version = { version: number; status: 'draft' | 'published'; effectiveOn: string | null; note: string; sections: Section[]; publishedAt: string | null; updatedAt: string; by: string | null };
type Doc = Omit<Listed, 'version' | 'effectiveOn' | 'next' | 'draft' | 'versions'> & { current: number | null; versions: Version[] };
type Form = { slug: string; title: string; titleEn: string; category: string; consent: string; audience: string; purpose: string; note: string; sections: Section[] };

const CATEGORIES = [
  ['service', 'Using the service', '서비스 이용', 'gavel', 'border-emerald-200 bg-emerald-50 text-emerald-900', 'bg-emerald-600'],
  ['privacy', 'Privacy', '개인정보', 'shield', 'border-sky-200 bg-sky-50 text-sky-900', 'bg-sky-600'],
  ['payment', 'Payment and refunds', '결제 · 환불', 'payments', 'border-amber-200 bg-amber-50 text-amber-900', 'bg-amber-500'],
  ['teacher', 'Teachers', '쌤', 'school', 'border-violet-200 bg-violet-50 text-violet-900', 'bg-violet-600'],
  ['community', 'Community and lessons', '커뮤니티 · 수업', 'forum', 'border-rose-200 bg-rose-50 text-rose-900', 'bg-rose-600'],
  ['consent', 'Consents asked of members', '회원 동의 항목', 'task_alt', 'border-slate-300 bg-slate-100 text-slate-900', 'bg-slate-700'],
] as const;
const field = 'block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30';
const ghost = 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50';
const solid = 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-bold text-white hover:bg-primary/90 disabled:cursor-not-allowed disabled:bg-slate-300';
const todayKst = () => new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);

/**
 * The site's terms and policies, by kind. Each document has numbered versions: a draft is written and saved here
 * without members seeing it, then published with the day it takes effect. Earlier versions are kept and can be read.
 */
export function PolicyManager() {
  const { t, lang } = useUiLanguage();
  const [list, setList] = useState<Listed[] | null>(null), [bad, setBad] = useState('');
  const [open, setOpen] = useState<string | null>(null), [doc, setDoc] = useState<Doc | null>(null), [form, setForm] = useState<Form | null>(null), [kept, setKept] = useState('');
  const [busy, setBusy] = useState(false), [note, setNote] = useState<{ bad: boolean; text: string } | null>(null), [effective, setEffective] = useState(todayKst()), [seen, setSeen] = useState<number | null>(null);
  const day = (value: string | null) => value ? new Date(value.slice(0, 10) + 'T00:00:00+09:00').toLocaleDateString(lang === 'ko' ? 'ko-KR' : 'en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'Asia/Seoul' }) : '';
  const why = (error: { code?: string; message?: string }) => ' (' + [error.code, error.message].filter(Boolean).join(' · ') + ')';

  const readList = useCallback(async () => {
    const { data, error } = await createClient().rpc('admin_policies');
    if (error || !Array.isArray(data)) { setBad(t('The documents could not be loaded.', '약관 목록을 불러오지 못했습니다.') + (error ? why(error) : '')); return; }
    setBad(''); setList(data as unknown as Listed[]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { void readList(); }, [readList]);

  /** Opens a document: its draft if one is being written, otherwise a copy of the newest version to start a draft from. */
  const openDoc = useCallback(async (slug: string) => {
    setOpen(slug); setDoc(null); setForm(null); setNote(null); setSeen(null); setEffective(todayKst());
    const { data, error } = await createClient().rpc('admin_policy', { p_slug: slug });
    const got = data as unknown as Doc | null;
    if (error || !got) { setNote({ bad: true, text: t('The document could not be loaded.', '문서를 불러오지 못했습니다.') + (error ? why(error) : '') }); return; }
    const from = got.versions.find(version => version.status === 'draft') ?? got.versions[0];
    const next: Form = { slug: got.slug, title: got.title, titleEn: got.titleEn, category: got.category, consent: got.consent, audience: got.audience, purpose: got.purpose,
      note: from?.status === 'draft' ? from.note : '', sections: (from?.sections ?? [{ h: '', b: '' }]).map(section => ({ h: section.h, b: section.b, h_en: section.h_en ?? '', b_en: section.b_en ?? '' })) };
    setDoc(got); setForm(next); setKept(JSON.stringify(next));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const startNew = () => {
    const next: Form = { slug: '', title: '', titleEn: '', category: 'service', consent: 'notice', audience: 'all', purpose: '', note: '', sections: [{ h: '', b: '', h_en: '', b_en: '' }] };
    setOpen('+'); setDoc(null); setForm(next); setKept(JSON.stringify(next)); setNote(null); setSeen(null);
  };

  const changed = !!form && JSON.stringify(form) !== kept;
  const draft = doc?.versions.find(version => version.status === 'draft') ?? null;
  const leave = async () => {
    if (changed && !(await showConfirm(t('Leave without saving? What you changed will be lost.', '저장하지 않고 나가시겠습니까? 변경한 내용이 사라집니다.')))) return;
    setOpen(null); setDoc(null); setForm(null); void readList();
  };
  const set = (changes: Partial<Form>) => setForm(now => now ? { ...now, ...changes } : now);
  const setSection = (index: number, changes: Partial<Section>) => setForm(now => now ? { ...now, sections: now.sections.map((section, at) => at === index ? { ...section, ...changes } : section) } : now);
  const move = (index: number, step: number) => setForm(now => { if (!now) return now; const to = index + step; if (to < 0 || to >= now.sections.length) return now; const sections = [...now.sections]; [sections[index], sections[to]] = [sections[to], sections[index]]; return { ...now, sections }; });

  async function save(): Promise<boolean> {
    if (!form || busy) return false;
    const slug = form.slug.trim().toLowerCase();
    if (!/^[a-z][a-z0-9-]{1,39}$/.test(slug)) { setNote({ bad: true, text: t('The address name must be lowercase letters, digits and hyphens, starting with a letter (2–40).', '주소 이름은 영문 소문자로 시작하고 소문자·숫자·하이픈만 쓸 수 있습니다(2~40자).') }); return false; }
    if (!form.title.trim()) { setNote({ bad: true, text: t('Enter the title.', '문서 제목을 입력해주세요.') }); return false; }
    if (form.sections.some(section => !section.h.trim() || !section.b.trim())) { setNote({ bad: true, text: t('Every clause needs a heading and text. Remove the empty ones.', '모든 조항에 제목과 내용이 있어야 합니다. 빈 조항은 삭제해주세요.') }); return false; }
    setBusy(true); setNote(null);
    const { error } = await createClient().rpc('admin_policy_save', { p_slug: slug, p_doc: { title: form.title.trim(), titleEn: form.titleEn.trim(), category: form.category, consent: form.consent, audience: form.audience, purpose: form.purpose.trim() },
      p_sections: form.sections.map(section => ({ h: section.h.trim(), b: section.b.trim(), h_en: (section.h_en ?? '').trim(), b_en: (section.b_en ?? '').trim() })), p_note: form.note.trim() });
    setBusy(false);
    if (error) { setNote({ bad: true, text: t('The draft could not be saved.', '초안을 저장하지 못했습니다.') + why(error) }); noteError('page', 'Policy draft could not be saved', { code: error.code, message: error.message, slug }); return false; }
    showToast(t('Draft saved. Members do not see it until it is published.', '초안을 저장했습니다. 게시하기 전에는 회원에게 보이지 않습니다.'));
    await openDoc(slug); void readList();
    return true;
  }
  async function publish() {
    if (!form || !doc || busy) return;
    if (changed && !(await save())) return;
    if (!(await showConfirm(t('Publish this version? From ' + day(effective) + ' it is what every member is shown, and it cannot be edited afterwards — a change needs a new version.', day(effective) + '부터 모든 회원에게 이 버전이 표시됩니다. 게시한 버전은 수정할 수 없으며, 고치려면 새 버전을 만들어야 합니다. 게시하시겠습니까?')))) return;
    setBusy(true); setNote(null);
    const { error } = await createClient().rpc('admin_policy_publish', { p_slug: doc.slug, p_effective: effective });
    setBusy(false);
    if (error) { setNote({ bad: true, text: (error.message.includes('later version') ? t('A version with a later day is already announced. Choose that day or later.', '더 늦은 시행일의 버전이 이미 예고되어 있습니다. 그 날짜 이후로 정해주세요.') : t('It could not be published.', '게시하지 못했습니다.')) + why(error) }); return; }
    showToast(t('Published.', '게시했습니다.'));
    await openDoc(doc.slug); void readList();
  }
  async function dropDraft() {
    if (!doc || !draft || busy) return;
    const only = doc.versions.length === 1;
    if (!(await showConfirm(only ? t('This document has never been published. Deleting the draft removes the document itself. Delete?', '한 번도 게시되지 않은 문서입니다. 초안을 삭제하면 문서 자체가 없어집니다. 삭제하시겠습니까?') : t('Delete the draft? Published versions stay.', '초안을 삭제하시겠습니까? 게시된 버전은 그대로 남습니다.')))) return;
    setBusy(true);
    const { error } = await createClient().rpc('admin_policy_draft_drop', { p_slug: doc.slug });
    setBusy(false);
    if (error) { setNote({ bad: true, text: t('The draft could not be deleted.', '초안을 삭제하지 못했습니다.') + why(error) }); return; }
    if (only) { setOpen(null); setDoc(null); setForm(null); void readList(); } else { await openDoc(doc.slug); void readList(); }
  }
  async function archive(next: boolean) {
    if (!doc || busy) return;
    if (!(await showConfirm(next ? t('Take this document off the site? Its page stops opening; the versions are kept.', '이 문서를 사이트에서 내리시겠습니까? 공개 페이지가 열리지 않게 되며, 버전 기록은 보관됩니다.') : t('Put this document back on the site?', '이 문서를 다시 사이트에 올리시겠습니까?')))) return;
    setBusy(true);
    const { error } = await createClient().rpc('admin_policy_archive', { p_slug: doc.slug, p_archived: next });
    setBusy(false);
    if (error) { setNote({ bad: true, text: t('It could not be changed.', '변경하지 못했습니다.') + why(error) }); return; }
    await openDoc(doc.slug); void readList();
  }

  const consentName = (value: string) => value === 'required' ? t('Required consent', '필수 동의') : value === 'optional' ? t('Optional consent', '선택 동의') : t('Notice', '고지 문서');
  const audienceName = (value: string) => value === 'student' ? t('Students', '학생') : value === 'teacher' ? t('Teachers', '쌤') : t('Everyone', '전체 회원');
  const state = (item: Listed): [string, string] => item.archived ? [t('Taken off', '내림'), 'bg-slate-200 text-slate-700']
    : item.version ? [t('In effect · v' + item.version, '시행 중 · v' + item.version), 'bg-emerald-100 text-emerald-800'] : [t('Not published', '미게시'), 'bg-red-100 text-red-800'];

  // ── One document ──
  if (open && (form || note)) {
    const shown = seen !== null ? doc?.versions.find(version => version.version === seen) ?? null : null;
    return <section className="space-y-5" data-policy-editor={open}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" className={solid} onClick={() => void leave()} data-policy-back=""><span className="material-symbols-outlined text-lg" aria-hidden>arrow_back</span>{t('All documents', '약관 목록으로')}</button>
        {doc && doc.current && !doc.archived && <a className={ghost} href={'/policies/' + doc.slug} target="_blank" rel="noreferrer">{t('See the public page', '공개 페이지 보기')} ↗</a>}
      </div>
      {note && <p role={note.bad ? 'alert' : 'status'} className={'rounded-xl border p-3 text-sm font-semibold ' + (note.bad ? 'border-red-200 bg-red-50 text-red-700' : 'border-emerald-200 bg-emerald-50 text-emerald-800')}>{note.text}</p>}
      {form && <>
        <div className="rounded-2xl bg-gradient-to-br from-primary to-emerald-800 p-5 text-white shadow-md">
          <p className="text-sm font-semibold text-white/75" translate="no">{open === '+' ? t('New document', '새 문서') : '/policies/' + form.slug}</p>
          <h2 className="mt-1 break-words text-2xl font-extrabold sm:text-3xl">{form.title || t('(no title yet)', '(제목 없음)')}</h2>
          <p className="mt-3 flex flex-wrap gap-2 text-sm font-semibold">
            {doc && <span className="rounded-full bg-white px-3 py-1 text-slate-900">{doc.archived ? t('Taken off the site', '사이트에서 내림') : doc.current ? t('Version ' + doc.current + ' in effect', '버전 ' + doc.current + ' 시행 중') : t('Not published yet', '아직 게시되지 않음')}</span>}
            {draft && <span className="rounded-full bg-amber-300 px-3 py-1 text-amber-950">{t('Draft of version ' + draft.version, '버전 ' + draft.version + ' 초안 작성 중')}</span>}
            <span className="rounded-full bg-white/15 px-3 py-1">{consentName(form.consent)}</span><span className="rounded-full bg-white/15 px-3 py-1">{audienceName(form.audience)}</span>
          </p>
        </div>

        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <h3 className="text-lg font-extrabold">{t('1. What this document is', '1. 문서 기본 정보')}</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-semibold">{t('Title (Korean)', '제목 (한국어)')}<input className={field + ' mt-1'} value={form.title} maxLength={120} onChange={event => set({ title: event.target.value })} data-policy-title="" /></label>
            <label className="block text-sm font-semibold">{t('Title (English)', '제목 (영어)')}<input className={field + ' mt-1'} value={form.titleEn} maxLength={160} onChange={event => set({ titleEn: event.target.value })} /></label>
            {open === '+' && <label className="block text-sm font-semibold sm:col-span-2">{t('Address name (cannot be changed later)', '주소 이름 (나중에 바꿀 수 없음)')}
              <span className="mt-1 flex items-center gap-2"><span className="shrink-0 text-slate-500" translate="no">/policies/</span><input className={field} value={form.slug} maxLength={40} placeholder="house-rules" onChange={event => set({ slug: event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })} data-policy-slug="" translate="no" /></span></label>}
            <label className="block text-sm font-semibold">{t('Kind', '분류')}<select className={field + ' mt-1'} value={form.category} onChange={event => set({ category: event.target.value })}>{CATEGORIES.map(([key, en, ko]) => <option key={key} value={key}>{t(en, ko)}</option>)}</select></label>
            <label className="block text-sm font-semibold">{t('Who it is for', '적용 대상')}<select className={field + ' mt-1'} value={form.audience} onChange={event => set({ audience: event.target.value })}>{['all', 'student', 'teacher'].map(key => <option key={key} value={key}>{audienceName(key)}</option>)}</select></label>
            <label className="block text-sm font-semibold sm:col-span-2">{t('How members meet it', '회원에게 받는 방식')}
              <select className={field + ' mt-1'} value={form.consent} onChange={event => set({ consent: event.target.value })}>
                <option value="notice">{t('Notice — shown, not agreed to', '고지 문서 — 공개만 하고 동의는 받지 않음')}</option>
                <option value="required">{t('Required consent — must agree to use the service', '필수 동의 — 동의해야 이용 가능')}</option>
                <option value="optional">{t('Optional consent — may decline', '선택 동의 — 거부해도 이용 가능')}</option>
              </select></label>
            <label className="block text-sm font-semibold sm:col-span-2">{t('Why the site needs it (for administrators only)', '이 문서가 필요한 이유 (관리자만 봄)')}<textarea className={field + ' mt-1'} rows={2} maxLength={600} value={form.purpose} onChange={event => set({ purpose: event.target.value })} /></label>
          </div>
        </section>

        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5" data-policy-sections="">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-lg font-extrabold">{t('2. Clauses', '2. 조항')} <span className="text-sm font-semibold text-slate-500">{t(form.sections.length + ' in all', '총 ' + form.sections.length + '개')}</span></h3>
            <p className="text-sm text-slate-500">{t('Where English is left empty, the Korean text is shown.', '영어를 비워 두면 영어 화면에서도 한국어가 표시됩니다.')}</p></div>
          {form.sections.map((section, index) => <div key={index} className="rounded-xl border border-slate-200 bg-slate-50 p-3 sm:p-4" data-policy-section={index}>
            <div className="mb-3 flex items-center justify-between gap-2">
              <b className="flex h-8 min-w-8 items-center justify-center rounded-full bg-primary px-2 text-sm text-white">{index + 1}</b>
              <span className="flex gap-1">
                <button type="button" className={ghost + ' !px-3'} disabled={index === 0} onClick={() => move(index, -1)} aria-label={t('Move up', '위로 이동')}><span className="material-symbols-outlined text-lg" aria-hidden>arrow_upward</span></button>
                <button type="button" className={ghost + ' !px-3'} disabled={index === form.sections.length - 1} onClick={() => move(index, 1)} aria-label={t('Move down', '아래로 이동')}><span className="material-symbols-outlined text-lg" aria-hidden>arrow_downward</span></button>
                <button type="button" className={ghost + ' !px-3 text-red-700'} disabled={form.sections.length === 1} onClick={() => set({ sections: form.sections.filter((_, at) => at !== index) })} aria-label={t('Delete this clause', '이 조항 삭제')}><span className="material-symbols-outlined text-lg" aria-hidden>delete</span></button>
              </span>
            </div>
            <div className="grid gap-3 lg:grid-cols-2">
              <div className="space-y-2"><p className="text-xs font-bold text-slate-600">{t('Korean', '한국어')}</p>
                <input className={field + ' font-bold'} value={section.h} maxLength={200} placeholder={t('Heading', '조항 제목')} aria-label={t('Heading, Korean', '조항 제목 (한국어)')} onChange={event => setSection(index, { h: event.target.value })} />
                <textarea className={field + ' leading-relaxed'} rows={6} maxLength={20000} value={section.b} placeholder={t('Text', '내용')} aria-label={t('Text, Korean', '내용 (한국어)')} onChange={event => setSection(index, { b: event.target.value })} /></div>
              <div className="space-y-2"><p className="text-xs font-bold text-slate-600">{t('English', '영어')}</p>
                <input className={field + ' font-bold'} value={section.h_en ?? ''} maxLength={300} placeholder="Heading" aria-label={t('Heading, English', '조항 제목 (영어)')} onChange={event => setSection(index, { h_en: event.target.value })} />
                <textarea className={field + ' leading-relaxed'} rows={6} maxLength={30000} value={section.b_en ?? ''} placeholder="Text" aria-label={t('Text, English', '내용 (영어)')} onChange={event => setSection(index, { b_en: event.target.value })} /></div>
            </div>
          </div>)}
          <button type="button" className={ghost} disabled={form.sections.length >= 60} onClick={() => set({ sections: [...form.sections, { h: '', b: '', h_en: '', b_en: '' }] })} data-policy-add=""><span className="material-symbols-outlined text-lg" aria-hidden>add</span>{t('Add a clause', '조항 추가')}</button>
        </section>

        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <h3 className="text-lg font-extrabold">{t('3. Save and publish', '3. 저장 · 게시')}</h3>
          <label className="block text-sm font-semibold">{t('What changed in this version (shown to members in the history)', '이번 버전에서 바뀐 점 (회원에게 개정 이력으로 표시됨)')}<input className={field + ' mt-1'} value={form.note} maxLength={600} onChange={event => set({ note: event.target.value })} /></label>
          <div className="flex flex-wrap items-end gap-3">
            <button type="button" className={solid} disabled={busy || !changed} onClick={() => void save()} data-policy-save=""><span className="material-symbols-outlined text-lg" aria-hidden>save</span>{busy ? t('Working…', '처리 중…') : changed ? t('Save draft', '초안 저장') : t('Saved', '저장됨')}</button>
            {doc && <><label className="block text-sm font-semibold">{t('Takes effect on', '시행일')}<input type="date" className={field + ' mt-1'} min={todayKst()} value={effective} onChange={event => setEffective(event.target.value)} data-policy-day="" /></label>
              <button type="button" className={solid + ' !bg-amber-600 hover:!bg-amber-700 disabled:!bg-slate-300'} disabled={busy || (!draft && !changed) || !effective} onClick={() => void publish()} data-policy-publish=""><span className="material-symbols-outlined text-lg" aria-hidden>publish</span>{t('Publish', '게시')}</button>
              {draft && <button type="button" className={ghost + ' text-red-700'} disabled={busy} onClick={() => void dropDraft()}>{t('Delete draft', '초안 삭제')}</button>}
              {doc.versions.some(version => version.status === 'published') && <button type="button" className={ghost} disabled={busy} onClick={() => void archive(!doc.archived)}>{doc.archived ? t('Put back on the site', '사이트에 다시 올리기') : t('Take off the site', '사이트에서 내리기')}</button>}</>}
          </div>
          <p className="text-sm text-slate-500">{changed ? t('There are changes not saved yet.', '저장하지 않은 변경 사항이 있습니다.') : !doc ? t('Save the draft first; then it can be published.', '먼저 초안을 저장하면 게시할 수 있습니다.') : draft ? t('The draft is saved. Publish it to show it to members.', '초안이 저장되어 있습니다. 게시해야 회원에게 표시됩니다.') : t('Change something above to start the next version.', '위 내용을 고치면 다음 버전의 초안이 시작됩니다.')}
            {' '}{t('A change that is unfavourable to members is usually announced at least 30 days before it takes effect (7 days otherwise).', '회원에게 불리한 변경은 보통 시행 30일 전(그 밖의 변경은 7일 전)에 공지합니다.')}</p>
        </section>

        {doc && doc.versions.length > 0 && <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5" data-policy-versions="">
          <h3 className="text-lg font-extrabold">{t('4. Versions', '4. 버전 이력')}</h3>
          <ul className="divide-y divide-slate-100">{doc.versions.map(version => <li key={version.version} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <span className="min-w-0"><b className="mr-2">v{version.version}</b>
              <span className={'rounded-full px-2.5 py-0.5 text-xs font-bold ' + (version.status === 'draft' ? 'bg-amber-100 text-amber-900' : version.version === doc.current ? 'bg-emerald-100 text-emerald-800' : version.effectiveOn && version.effectiveOn > todayKst() ? 'bg-sky-100 text-sky-800' : 'bg-slate-100 text-slate-600')}>
                {version.status === 'draft' ? t('Draft', '초안') : version.version === doc.current ? t('In effect', '시행 중') : version.effectiveOn && version.effectiveOn > todayKst() ? t('Announced', '시행 예정') : t('Earlier', '이전 버전')}</span>
              <span className="ml-2 text-sm text-slate-600">{version.effectiveOn ? t('from ' + day(version.effectiveOn), day(version.effectiveOn) + ' 시행') : t('edited ' + day(version.updatedAt), day(version.updatedAt) + ' 수정')}{version.by ? ' · ' + version.by : ''}</span>
              {version.note && <span className="block text-sm text-slate-500">{version.note}</span>}</span>
            <button type="button" className={ghost} aria-expanded={seen === version.version} onClick={() => setSeen(seen === version.version ? null : version.version)}>{seen === version.version ? t('Close', '닫기') : t('Read', '내용 보기')}</button>
          </li>)}</ul>
          {shown && <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4" data-policy-shown={shown.version}>
            <p className="font-bold">{t('Version ' + shown.version, '버전 ' + shown.version)}</p>
            {shown.sections.map((section, index) => <div key={index}><p className="font-bold">{section.h}</p><p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-700">{section.b}</p>
              {(section.h_en || section.b_en) && <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-500"><b>{section.h_en}</b>{section.h_en && section.b_en ? ' — ' : ''}{section.b_en}</p>}</div>)}
          </div>}
        </section>}
      </>}
    </section>;
  }

  // ── All documents, by kind ──
  const counts = list ? { live: list.filter(item => item.version && !item.archived).length, drafts: list.filter(item => item.draft).length, missing: list.filter(item => !item.version && !item.archived).length } : null;
  return <section className="space-y-5" data-policies="">
    {bad && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{bad}</p>}
    {!list && !bad && <p role="status" className="text-slate-500">{t('Loading…', '불러오는 중…')}</p>}
    {list && counts && <>
      <div className="grid gap-3 sm:grid-cols-3">
        {([[t('In effect', '시행 중인 문서'), counts.live, 'border-emerald-200 bg-emerald-50 text-emerald-900'], [t('Drafts being written', '작성 중인 초안'), counts.drafts, 'border-amber-200 bg-amber-50 text-amber-900'], [t('Not published yet', '아직 게시되지 않은 문서'), counts.missing, 'border-red-200 bg-red-50 text-red-900']] as const).map(([name, value, look]) => <div key={name} className={'rounded-2xl border p-4 ' + look}>
          <p className="text-sm font-semibold">{name}</p><p className="text-3xl font-extrabold tabular-nums">{value}</p></div>)}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <p className="min-w-0 flex-1 text-sm text-slate-600">{t('Documents marked “not published” are outlines of what the site should have: fill in each clause (the parts marked [확정 필요]) and publish. Have a lawyer check the final wording.', '“미게시” 문서는 사이트에 있어야 할 문서의 뼈대입니다. [확정 필요]로 표시된 조항을 실제 내용으로 채운 뒤 게시하세요. 최종 문구는 법률 전문가의 검토를 받는 것이 안전합니다.')}</p>
        <button type="button" className={solid} onClick={startNew} data-policy-new=""><span className="material-symbols-outlined text-lg" aria-hidden>add</span>{t('New document', '새 문서 추가')}</button>
      </div>
      {CATEGORIES.map(([key, en, ko, icon, look, chip]) => { const items = list.filter(item => item.category === key); return <section key={key} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" data-policy-kind={key}>
        <h3 className={'flex items-center gap-3 border-b px-4 py-3 text-lg font-extrabold ' + look}><span className={'flex h-9 w-9 items-center justify-center rounded-xl text-white ' + chip} aria-hidden><span className="material-symbols-outlined text-xl">{icon}</span></span>{t(en, ko)}<span className="text-sm font-semibold opacity-70">{t(String(items.length), items.length + '개')}</span></h3>
        {items.length === 0 ? <p className="p-4 text-sm text-slate-500">{t('No document of this kind.', '이 분류의 문서가 없습니다.')}</p>
          : <ul className="divide-y divide-slate-100">{items.map(item => { const [label, tone] = state(item); return <li key={item.slug}>
            <button type="button" onClick={() => void openDoc(item.slug)} className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-left hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none" data-policy-open={item.slug}>
              <span className="min-w-0 flex-1"><b className="block text-base">{item.title}</b>
                <span className="mt-0.5 block text-sm text-slate-500">{item.purpose}</span></span>
              <span className="flex shrink-0 flex-wrap items-center gap-1.5 text-xs font-bold">
                <span className={'rounded-full px-2.5 py-1 ' + tone}>{label}{item.version && item.effectiveOn && !item.archived ? ' · ' + day(item.effectiveOn) : ''}</span>
                {item.next && <span className="rounded-full bg-sky-100 px-2.5 py-1 text-sky-800">{t('v' + item.next.version + ' from ' + day(item.next.effectiveOn), 'v' + item.next.version + ' ' + day(item.next.effectiveOn) + ' 시행 예정')}</span>}
                {item.draft && <span className="rounded-full bg-amber-100 px-2.5 py-1 text-amber-900">{t('Draft', '초안 있음')}</span>}
                <span className={'rounded-full px-2.5 py-1 ' + (item.consent === 'required' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700')}>{consentName(item.consent)}</span>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">{audienceName(item.audience)}</span>
              </span>
              <span className="material-symbols-outlined shrink-0 text-slate-400" aria-hidden>chevron_right</span>
            </button></li>; })}</ul>}
      </section>; })}
    </>}
  </section>;
}
