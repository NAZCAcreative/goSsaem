'use client';

import { useEffect, useState } from 'react';
import { useUiLanguage } from '@/lib/i18n/language';
import { ListPager } from '@/components/shared/ListPager';
import { createClient } from '@/lib/supabase/client';
import { UI_LANGUAGES } from '@/lib/i18n/locale';
import { Globe } from 'lucide-react';
import { ProfileFlag } from '@/components/shared/ProfileFlag';

// Messages that matched a watched word, for an owner to read. A match never stopped the message; it only put it here.
// The list comes a page at a time. Opening the lines around a message is written to the change history.

type Status = 'open' | 'confirmed' | 'dismissed';
type Category = 'danger' | 'abuse' | 'operation' | 'scam' | 'contact';
type Flag = {
  id: number; source: 'chat' | 'friend'; at: string; body: string; categories: Category[]; matched: string[]; /** The languages of the words it matched. */ languages: string[]; senderFlag: string | null; recipientFlag: string | null; severity: number; status: Status; note: string | null; handledAt: string | null; handlerName: string | null;
  senderId: string; senderName: string; senderRole: string; recipientId: string | null; recipientName: string | null; recipientRole: string | null; senderFlags: number;
};
type Line = { id: string; at: string; senderId: string; senderName: string; body: string };
type Term = { id: number; /** A language code, or 'any' for patterns that belong to no language. */ language: string; category: Category; pattern: string; isRegex: boolean; severity: number; active: boolean };

const CATEGORIES: Record<Category, [string, string]> = {
  danger: ['Danger', '위험'], abuse: ['Abuse', '욕설·혐오'], operation: ['Threat to the service', '운영 위협'], scam: ['Scam', '사기·금전 요구'], contact: ['Contact exchange', '연락처 교환'],
};
// The country whose flag stands for a language in these lists. A language without one is shown by its name alone.
const LANGUAGE_COUNTRY: Record<string, string> = {
  ko: 'KR', en: 'US', ja: 'JP', zh: 'CN', vi: 'VN', th: 'TH', id: 'ID', es: 'ES', fr: 'FR', de: 'DE', ru: 'RU', pt: 'BR', mn: 'MN', uz: 'UZ', ar: 'SA', hi: 'IN', tl: 'PH', my: 'MM', ne: 'NP', tr: 'TR', it: 'IT',
};
function useLanguageNames() {
  const { lang, t } = useUiLanguage();
  const names = new Intl.DisplayNames([lang], { type: 'language' });
  return (code: string) => code === 'any' ? t('Every language', '언어 공통') : (names.of(code) ?? code);
}
/** A language as its flag and name; the patterns that belong to no language get a globe. */
function LanguageMark({ code, name = true }: { code: string; name?: boolean }) {
  const nameOf = useLanguageNames();
  return <span className="inline-flex items-center gap-1.5 whitespace-nowrap" title={nameOf(code)}>
    {code === 'any' ? <Globe size={16} aria-hidden className="shrink-0 text-slate-500" /> : <ProfileFlag flag={LANGUAGE_COUNTRY[code] ?? null} symbolOnly />}
    {name ? <span>{nameOf(code)}</span> : <span className="sr-only">{nameOf(code)}</span>}
  </span>;
}
const chip = (on: boolean) => 'inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold ' + (on ? 'border-primary bg-primary text-white' : 'border-slate-200 bg-white hover:border-primary');
const ROLES: Record<string, [string, string]> = { student: ['student', '학생'], teacher: ['teacher', '쌤'], admin: ['admin', '관리자'] };
const field = 'min-h-11 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary';
const button = 'inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-40';

/** `onDecided` runs after a message is judged, so the menu's count of waiting messages can be read again. */
export function MessageWatchPanel({ onDecided }: { onDecided?: () => void }) {
  const { lang, t } = useUiLanguage();
  const [status, setStatus] = useState<Status>('open'), [category, setCategory] = useState<Category | ''>(''), [language, setLanguage] = useState(''), [byLanguage, setByLanguage] = useState<Record<string, number>>({}), [words, setWords] = useState(''), [query, setQuery] = useState(''), [page, setPage] = useState(1);
  const [rows, setRows] = useState<Flag[] | null>(null), [counts, setCounts] = useState<Partial<Record<Status, number>>>({}), [reading, setReading] = useState(false), [bad, setBad] = useState(false), [turn, setTurn] = useState(0);
  const [open, setOpen] = useState<number | null>(null), [lines, setLines] = useState<{ flag: number; marked: string; lines: Line[] } | null>(null), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [said, setSaid] = useState('');
  const [showTerms, setShowTerms] = useState(false);

  useEffect(() => {
    let live = true;
    setReading(true);
    void createClient().rpc('admin_message_flags', { p_status: status, p_category: category, p_query: query, p_page: page, p_language: language }).then(({ data, error }) => {
      if (!live) return;
      setReading(false);
      const got = data as unknown as { rows: Flag[]; counts: Partial<Record<Status, number>>; languages: Record<string, number> } | null;
      if (error || !got || !Array.isArray(got.rows)) { setBad(true); return; }
      setBad(false); setRows(got.rows); setCounts(got.counts ?? {}); setByLanguage(got.languages ?? {});
    });
    return () => { live = false; };
  }, [status, category, language, query, page, turn]);

  const when = (at: string) => new Date(at).toLocaleString(lang, { timeZone: 'Asia/Seoul', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const who = (name: string | null, role: string | null, flag: string | null) => name ? <><ProfileFlag flag={flag === 'school' ? null : flag} symbolOnly /> <span translate="no">{name}</span>{role && ROLES[role] ? ' (' + t(ROLES[role][0], ROLES[role][1]) + ')' : ''}</> : t('(left the site)', '(탈퇴한 회원)');

  async function readAround(flag: Flag) {
    if (open === flag.id) { setOpen(null); return; }
    setOpen(flag.id); setLines(null); setNote(flag.note ?? ''); setSaid('');
    const { data, error } = await createClient().rpc('admin_message_flag_context', { p_id: flag.id });
    const got = data as unknown as { flagMessageId: string; lines: Line[] } | null;
    if (error || !got) { setSaid(t('The conversation could not be loaded.', '대화를 불러오지 못했습니다.')); return; }
    setLines({ flag: flag.id, marked: got.flagMessageId, lines: got.lines });
  }
  async function decide(flag: Flag, next: Status) {
    if (busy) return;
    if (next === 'confirmed' && note.trim().length < 3) { setSaid(t('Write what was found, in three letters or more.', '확인한 내용을 3자 이상 적어 주세요.')); return; }
    setBusy(true); setSaid('');
    const { error } = await createClient().rpc('admin_message_flag_set', { p_id: flag.id, p_status: next, p_note: note.trim() });
    setBusy(false);
    if (error) { setSaid(t('The decision could not be saved.', '판정을 저장하지 못했습니다.')); return; }
    setOpen(null); setTurn(value => value + 1); onDecided?.();
  }

  const tabs: [Status, string][] = [['open', t('To read', '확인 대기')], ['confirmed', t('Problem found', '문제 확인')], ['dismissed', t('No problem', '문제 없음')]];
  return <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5" data-message-watch="">
    <p className="text-sm text-slate-500">{t('Chat messages and notes between students that matched a watched word. The message itself was delivered as usual. Only an owner sees this list, and each time the lines around a message are opened it is written to the change history.',
      '채팅 메시지와 학생끼리 주고받은 쪽지 중 감시 단어에 걸린 것입니다. 메시지는 평소대로 전달되었습니다. 이 목록은 최고 관리자만 볼 수 있고, 앞뒤 대화를 열 때마다 관리 변경 이력에 남습니다.')}</p>
    <div role="tablist" aria-label={t('State', '상태')} className="flex flex-wrap gap-2">
      {tabs.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={status === id} onClick={() => { setStatus(id); setPage(1); setOpen(null); }} data-watch-status={id}
        className={'min-h-11 rounded-full border px-4 text-sm font-semibold ' + (status === id ? 'border-primary bg-primary text-white' : 'border-slate-200 bg-white hover:border-primary')}>{label} {counts[id] ?? 0}</button>)}
    </div>
    <div className="flex flex-wrap gap-2" role="group" aria-label={t('Language of the matched words', '걸린 단어의 언어')}>
      {['', ...new Set([...UI_LANGUAGES, ...Object.keys(byLanguage).filter(code => code !== 'any'), 'any'])].map(code => <button key={code || 'all'} type="button" aria-pressed={language === code} onClick={() => { setLanguage(code); setPage(1); setOpen(null); }} data-watch-flag-language={code || 'all'} className={chip(language === code)}>
        {code ? <><LanguageMark code={code} /><span className={'rounded-full px-2 text-xs ' + (language === code ? 'bg-white/20' : 'bg-slate-100 text-slate-600')}>{byLanguage[code] ?? 0}</span></> : t('Every language', '모든 언어')}</button>)}
    </div>
    <form className="flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); setQuery(words.trim()); setPage(1); }}>
      <label className="sr-only" htmlFor="watch-category">{t('Kind', '종류')}</label>
      <select id="watch-category" className={field} value={category} onChange={event => { setCategory(event.target.value as Category | ''); setPage(1); }}>
        <option value="">{t('Every kind', '모든 종류')}</option>
        {(Object.keys(CATEGORIES) as Category[]).map(id => <option key={id} value={id}>{t(CATEGORIES[id][0], CATEGORIES[id][1])}</option>)}
      </select>
      <label className="min-w-0 flex-1"><span className="sr-only">{t('Search by name or words', '이름 또는 내용 검색')}</span>
        <input className={field + ' w-full'} maxLength={100} value={words} onChange={event => setWords(event.target.value)} placeholder={t('Name or words', '이름 또는 내용 검색')} /></label>
      <button type="submit" className="min-h-11 shrink-0 rounded-lg bg-primary px-5 text-sm font-bold text-white">{t('Search', '검색')}</button>
      <button type="button" className={button} disabled={reading} onClick={() => setTurn(value => value + 1)}>{t('Refresh', '새로고침')}</button>
    </form>

    {bad && <p role="alert" className="text-sm text-error">{t('The list could not be loaded.', '목록을 불러오지 못했습니다.')}</p>}
    {!rows && !bad && <p role="status" className="text-sm text-slate-500">{t('Loading…', '불러오는 중…')}</p>}
    {rows && rows.length === 0 && <p className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-sm text-slate-500">{page > 1 ? t('No more.', '더 이상 없습니다.') : status === 'open' ? t('Nothing is waiting to be read.', '확인을 기다리는 메시지가 없습니다.') : t('Nothing here.', '해당하는 메시지가 없습니다.')}</p>}
    {rows && rows.length > 0 && <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
      {rows.map(flag => <li key={flag.id} data-watch-flag={flag.id}>
        <button type="button" aria-expanded={open === flag.id} onClick={() => void readAround(flag)} className="block min-h-11 w-full p-4 text-left hover:bg-slate-50">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
            <span className={'rounded-full px-2 py-0.5 font-bold ' + (flag.severity >= 3 ? 'bg-red-600 text-white' : flag.severity === 2 ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-600')}>{flag.severity >= 3 ? t('Grave', '심각') : flag.severity === 2 ? t('Caution', '주의') : t('Note', '참고')}</span>
            {flag.categories.map(id => <span key={id} className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">{CATEGORIES[id] ? t(CATEGORIES[id][0], CATEGORIES[id][1]) : id}</span>)}
            <span>{when(flag.at)}</span>
            <span>{flag.source === 'chat' ? t('Chat', '채팅') : t('Note between students', '학생 쪽지')}</span>
            {flag.languages.filter(code => code !== 'any').map(code => <LanguageMark key={code} code={code} />)}
          </span>
          <span className="mt-1.5 block text-sm font-semibold text-slate-900">{who(flag.senderName, flag.senderRole, flag.senderFlag)} → {who(flag.recipientName, flag.recipientRole, flag.recipientFlag)}
            {flag.senderFlags > 1 && <span className="ml-2 text-xs font-bold text-red-700">{t(flag.senderFlags + ' flags from this sender', '이 보낸 사람의 감지 ' + flag.senderFlags + '건')}</span>}</span>
          <span translate="no" dir="auto" className="mt-1 block whitespace-pre-wrap break-words text-sm text-slate-700">{flag.body}</span>
          <span className="mt-1 block text-xs text-slate-500">{t('Matched: ', '걸린 단어: ')}<span translate="no">{flag.matched.map(term => /[\\()[\]{}|+*?]/.test(term) ? t('(pattern)', '(패턴)') : term).join(', ')}</span></span>
          {flag.handledAt && <span className="mt-1 block text-xs text-slate-500">{t('Decided by ', '판정: ')}<span translate="no">{flag.handlerName ?? '—'}</span> · {when(flag.handledAt)}{flag.note && <> · <span translate="no">{flag.note}</span></>}</span>}
        </button>
        {open === flag.id && <div className="space-y-3 border-t border-slate-100 bg-slate-50 p-4">
          <h3 className="text-sm font-bold">{t('The lines around it', '앞뒤 대화')}</h3>
          {!lines && !said && <p role="status" className="text-sm text-slate-500">{t('Loading…', '불러오는 중…')}</p>}
          {lines?.flag === flag.id && <ol className="space-y-2">{lines.lines.map(line => <li key={line.id} className={'rounded-lg border p-3 text-sm ' + (line.id === lines.marked ? 'border-red-300 bg-red-50' : 'border-slate-200 bg-white')}>
            <span className="block text-xs text-slate-500"><span translate="no" className="font-semibold text-slate-700">{line.senderName}</span> · {when(line.at)}</span>
            <span translate="no" dir="auto" className="mt-1 block whitespace-pre-wrap break-words">{line.body}</span>
          </li>)}</ol>}
          <label className="block text-sm font-semibold" htmlFor={'watch-note-' + flag.id}>{t('What was found (kept in the change history)', '확인 내용 (관리 변경 이력에 남습니다)')}</label>
          <textarea id={'watch-note-' + flag.id} rows={2} maxLength={500} className={field + ' w-full'} value={note} onChange={event => setNote(event.target.value)} />
          <div className="flex flex-wrap gap-2">
            {flag.status !== 'confirmed' && <button type="button" disabled={busy} onClick={() => void decide(flag, 'confirmed')} className="min-h-11 rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-40" data-watch-confirm="">{t('Problem found', '문제 확인')}</button>}
            {flag.status !== 'dismissed' && <button type="button" disabled={busy} onClick={() => void decide(flag, 'dismissed')} className={button} data-watch-dismiss="">{t('No problem', '문제 없음')}</button>}
            {flag.status !== 'open' && <button type="button" disabled={busy} onClick={() => void decide(flag, 'open')} className={button}>{t('Back to waiting', '확인 대기로 되돌리기')}</button>}
            <a className={button} href={'/admin?section=members&q=' + encodeURIComponent(flag.senderId)}>{t('Open the sender in Members', '보낸 사람 회원 관리에서 열기')}</a>
          </div>
          {said && <p role="alert" className="text-sm text-error">{said}</p>}
        </div>}
      </li>)}
    </ul>}
    <ListPager page={page} count={rows?.length ?? 0} size={20} loading={reading} onPage={setPage} />

    <div className="border-t border-slate-100 pt-4">
      <button type="button" className={button} aria-expanded={showTerms} onClick={() => setShowTerms(value => !value)} data-watch-terms-toggle="">{showTerms ? t('Hide watched words', '감시 단어 닫기') : t('Watched words', '감시 단어 관리')}</button>
      {showTerms && <WatchTerms />}
    </div>
  </section>;
}

/**
 * The words and patterns messages are checked against, language by language: a card for each language with how many
 * words it has of each kind, then that language's words under their kinds, a page at a time. Adding a word and
 * switching one off or on happen here.
 */
function WatchTerms() {
  const { t } = useUiLanguage();
  const nameOf = useLanguageNames();
  type Summary = { language: string; category: Category; active: number; total: number };
  const [terms, setTerms] = useState<Term[] | null>(null), [summary, setSummary] = useState<Summary[]>([]), [language, setLanguage] = useState<string>('ko'), [only, setOnly] = useState<Category | ''>(''), [page, setPage] = useState(1), [turn, setTurn] = useState(0), [reading, setReading] = useState(false);
  const [category, setCategory] = useState<Category>('operation'), [pattern, setPattern] = useState(''), [severity, setSeverity] = useState(2), [busy, setBusy] = useState(false), [said, setSaid] = useState('');
  useEffect(() => {
    let live = true;
    setReading(true);
    void createClient().rpc('admin_watch_terms', { p_language: language, p_page: page, p_category: only }).then(({ data }) => {
      if (!live) return;
      setReading(false);
      const got = data as unknown as { rows: Term[]; summary: Summary[] } | null;
      if (got && Array.isArray(got.rows)) { setTerms(got.rows); setSummary(got.summary ?? []); }
    });
    return () => { live = false; };
  }, [language, only, page, turn]);
  // The site's languages first, then any other language that already has words, then the patterns of no language.
  const codes = [...new Set([...UI_LANGUAGES, ...summary.map(item => item.language).filter(code => code !== 'any'), 'any'])];
  const countOf = (code: string, kind?: Category) => summary.filter(item => item.language === code && (!kind || item.category === kind)).reduce((sum, item) => sum + item.active, 0);
  const missing = terms ? UI_LANGUAGES.filter(code => !countOf(code)) : [];
  const regex = language === 'any';
  async function add() {
    if (busy || pattern.trim().length < 2) return;
    setBusy(true); setSaid('');
    const { error } = await createClient().rpc('admin_watch_term_add', { p_language: language, p_category: category, p_pattern: pattern.trim(), p_regex: regex, p_severity: severity });
    setBusy(false);
    if (error) { setSaid(t('The word could not be added. A pattern must be a valid regular expression.', '단어를 추가하지 못했습니다. 패턴은 올바른 정규식이어야 합니다.')); return; }
    setPattern(''); setTurn(value => value + 1);
  }
  async function toggle(term: Term) {
    const { error } = await createClient().rpc('admin_watch_term_set', { p_id: term.id, p_active: !term.active });
    if (error) setSaid(t('The change could not be saved.', '변경을 저장하지 못했습니다.')); else setTurn(value => value + 1);
  }
  const kinds = Object.keys(CATEGORIES) as Category[];
  const tone: Record<Category, string> = { danger: 'bg-red-50 text-red-800 border-red-200', abuse: 'bg-orange-50 text-orange-800 border-orange-200', operation: 'bg-amber-50 text-amber-900 border-amber-200', scam: 'bg-violet-50 text-violet-800 border-violet-200', contact: 'bg-sky-50 text-sky-800 border-sky-200' };
  return <div className="mt-4 space-y-4" data-watch-terms="">
    <p className="text-sm text-slate-500">{t('A word is looked for anywhere in a message, ignoring capitals and spaces. Words are kept by language, and every language is checked in every message. New words apply to messages written from now on.', '단어는 대소문자와 띄어쓰기를 무시하고 메시지 어디에 있든 찾습니다. 단어는 언어별로 관리하며, 메시지는 어떤 언어로 쓰였든 모든 언어의 단어로 검사합니다. 새 단어는 지금부터 쓰이는 메시지에 적용됩니다.')}</p>
    {missing.length > 0 && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm font-semibold text-amber-900" data-watch-missing="">{t('The site is offered in ' + missing.map(nameOf).join(', ') + ' but there are no watched words in that language yet. Messages in it are not checked until words are added.', '사이트가 ' + missing.map(nameOf).join(', ') + '를 지원하지만 그 언어의 감시 단어가 아직 없습니다. 단어를 추가하기 전까지 그 언어로 쓴 메시지는 걸러지지 않습니다.')}</p>}

    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" role="group" aria-label={t('Language', '언어')}>
      {codes.map(code => {
        const on = language === code, total = countOf(code);
        return <button key={code} type="button" aria-pressed={on} onClick={() => { setLanguage(code); setOnly(''); setPage(1); }} data-watch-language={code}
          className={'rounded-2xl border p-4 text-left transition-shadow hover:shadow-md ' + (on ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'border-slate-200 bg-white')}>
          <span className="flex items-center justify-between gap-3">
            <span className="text-base font-bold text-slate-900 [--profile-flag-width:32px]"><LanguageMark code={code} /></span>
            <span className={'rounded-full px-2.5 py-1 text-sm font-bold ' + (total ? 'bg-primary/10 text-primary' : 'bg-amber-100 text-amber-900')}>{total ? t(total + ' words', total + '개') : t('None yet', '없음')}</span>
          </span>
          <span className="mt-3 flex flex-wrap gap-1.5">
            {code === 'any' ? <span className="text-xs text-slate-500">{t('Telephone numbers, e-mail addresses, messenger links, account numbers', '전화번호·이메일·메신저 링크·계좌번호 패턴')}</span>
              : kinds.map(kind => <span key={kind} className={'rounded-full border px-2 py-0.5 text-xs font-semibold ' + (countOf(code, kind) ? tone[kind] : 'border-slate-200 bg-slate-50 text-slate-400')}>{t(CATEGORIES[kind][0], CATEGORIES[kind][1])} {countOf(code, kind)}</span>)}
          </span>
        </button>;
      })}
    </div>

    <section className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-4" aria-label={nameOf(language)}>
      <h3 className="flex items-center gap-2 text-base font-bold [--profile-flag-width:30px]"><LanguageMark code={language} /><span className="text-sm font-semibold text-slate-500">{t('watched words', '감시 단어')}</span></h3>
      <form className="flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); void add(); }}>
        <label className="text-sm font-semibold">{t('Kind', '종류')}<select className={field + ' mt-1 block'} value={category} onChange={event => setCategory(event.target.value as Category)}>{kinds.map(id => <option key={id} value={id}>{t(CATEGORIES[id][0], CATEGORIES[id][1])}</option>)}</select></label>
        <label className="min-w-[180px] flex-1 text-sm font-semibold">{regex ? t('Pattern (regular expression)', '패턴 (정규식)') : t('Word or phrase in ' + nameOf(language), nameOf(language) + ' 단어 또는 문구')}<input className={field + ' mt-1 block w-full'} minLength={2} maxLength={200} value={pattern} onChange={event => setPattern(event.target.value)} /></label>
        <label className="text-sm font-semibold">{t('Weight', '중요도')}<select className={field + ' mt-1 block'} value={severity} onChange={event => setSeverity(Number(event.target.value))}><option value={3}>{t('Grave', '심각')}</option><option value={2}>{t('Caution', '주의')}</option><option value={1}>{t('Note', '참고')}</option></select></label>
        <button type="submit" disabled={busy || pattern.trim().length < 2} className="min-h-11 rounded-lg bg-primary px-5 text-sm font-bold text-white disabled:opacity-40" data-watch-term-add="">{t('Add', '추가')}</button>
      </form>
      {said && <p role="alert" className="text-sm text-error">{said}</p>}
      {!regex && <div className="flex flex-wrap gap-2" role="group" aria-label={t('Kind', '종류')}>
        {(['', ...kinds] as (Category | '')[]).map(kind => <button key={kind || 'all'} type="button" aria-pressed={only === kind} onClick={() => { setOnly(kind); setPage(1); }} className={chip(only === kind)}>{kind ? t(CATEGORIES[kind][0], CATEGORIES[kind][1]) + ' ' + countOf(language, kind) : t('Every kind', '모든 종류')}</button>)}
      </div>}
      {terms && terms.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 bg-white p-5 text-center text-sm text-slate-500">{page > 1 ? t('No more.', '더 이상 없습니다.') : t('No watched words here yet. Add the first one above.', '아직 감시 단어가 없습니다. 위에서 첫 단어를 추가하세요.')}</p>}
      {terms && kinds.filter(kind => terms.some(term => term.category === kind)).map(kind => <div key={kind} className="space-y-2">
        <h4 className="text-sm font-bold text-slate-700">{t(CATEGORIES[kind][0], CATEGORIES[kind][1])}</h4>
        <ul className="flex flex-wrap gap-2">{terms.filter(term => term.category === kind).map(term => <li key={term.id}>
          <button type="button" onClick={() => void toggle(term)} aria-pressed={term.active} title={term.active ? t('Watched. Press to switch off.', '감시 중. 누르면 끕니다.') : t('Switched off. Press to switch on.', '꺼짐. 누르면 켭니다.')}
            className={'inline-flex min-h-11 max-w-full items-center gap-2 rounded-full border px-3 text-sm font-semibold ' + (term.active ? tone[kind] : 'border-slate-200 bg-white text-slate-400 line-through')}>
            {term.severity >= 3 && <span className="h-2 w-2 shrink-0 rounded-full bg-red-600" aria-label={t('Grave', '심각')} />}
            <span translate="no" className="break-all text-left">{term.pattern}</span>
          </button>
        </li>)}</ul>
      </div>)}
      <ListPager page={page} count={terms?.length ?? 0} size={50} loading={reading} onPage={setPage} />
    </section>
  </div>;
}
