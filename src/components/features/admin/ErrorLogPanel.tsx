'use client';

import { useEffect, useState } from 'react';
import { useUiLanguage } from '@/lib/i18n/language';
import { createClient } from '@/lib/supabase/client';

type Area = 'page' | 'script' | 'call';
type Row = { id: number; at: string; name: string; area: Area; message: string; detail: string; page: string; agent: string };
type Log = { today: number; week: number; rows: Row[] };

/** A short name for the browser and device, from what the browser says of itself. */
function device(agent: string) {
  const system = /iPhone|iPad/.test(agent) ? 'iOS' : /Android/.test(agent) ? 'Android' : /Windows/.test(agent) ? 'Windows' : /Mac OS X/.test(agent) ? 'Mac' : /Linux/.test(agent) ? 'Linux' : '';
  const browser = /Edg\//.test(agent) ? 'Edge' : /SamsungBrowser/.test(agent) ? 'Samsung Internet' : /CriOS|Chrome\//.test(agent) ? 'Chrome' : /Firefox|FxiOS/.test(agent) ? 'Firefox' : /Safari\//.test(agent) ? 'Safari' : '';
  return [system, browser].filter(Boolean).join(' · ');
}

/** Errors from people's browsers, newest first: pages that broke, scripts that failed, video calls that did not connect. */
export function ErrorLogPanel({ limit = 50, bare = false }: { /** How many of the newest to show, 200 at most. */ limit?: number; /** The page it is on already says its name. */ bare?: boolean }) {
  const { t } = useUiLanguage();
  const [log, setLog] = useState<Log | null>(null), [bad, setBad] = useState(false), [reading, setReading] = useState(false), [area, setArea] = useState<Area | null>(null), [open, setOpen] = useState<number | null>(null);
  async function read(only: Area | null) {
    setReading(true);
    const { data, error } = await createClient().rpc('admin_client_errors', only ? { p_area: only, p_limit: limit } : { p_limit: limit });
    setReading(false);
    const got = data as unknown as Log | null;
    if (error || !got || !Array.isArray(got.rows)) { setBad(true); return; }
    setBad(false); setLog(got);
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void read(area); }, [area, limit]);
  const names: Record<Area, string> = { page: t('Page', '화면'), script: t('Script', '스크립트'), call: t('Video call', '화상') };
  const tabs: [Area | null, string][] = [[null, t('All', '전체')], ['call', names.call], ['page', names.page], ['script', names.script]];
  return <section className="space-y-3" data-error-log="">
    <div className="flex flex-wrap items-center justify-between gap-2">
      {bare ? <span /> : <h2 className="text-xl font-bold">{t('Error log', '에러 로그')}</h2>}
      <button type="button" onClick={() => void read(area)} disabled={reading} className="min-h-11 rounded-lg border border-outline-variant/60 px-4 text-sm font-semibold hover:border-primary disabled:opacity-60">{t('Refresh', '새로고침')}</button>
    </div>
    <p className="text-sm text-on-surface-variant">{t('Errors from signed-in people\'s browsers, kept for 60 days.', '로그인한 사용자의 브라우저에서 난 오류를 60일 동안 보관합니다.')}{log && <> <b className="text-on-surface">{t('Last 24 hours', '최근 24시간')} {log.today.toLocaleString()} · {t('7 days', '7일')} {log.week.toLocaleString()}</b></>}</p>
    <div role="tablist" aria-label={t('Kind of error', '오류 종류')} className="flex flex-wrap gap-2">
      {tabs.map(([key, label]) => <button key={key ?? 'all'} type="button" role="tab" aria-selected={area === key} onClick={() => setArea(key)}
        className={'min-h-11 rounded-full border px-4 text-sm font-semibold ' + (area === key ? 'border-primary bg-primary text-on-primary' : 'border-outline-variant/60 bg-white hover:border-primary')}>{label}</button>)}
    </div>
    {bad && <p role="alert" className="text-sm text-error">{t('The log could not be loaded.', '로그를 불러오지 못했습니다.')}</p>}
    {log && (log.rows.length === 0 ? <p className="rounded-xl border border-outline-variant/40 bg-white p-4 text-sm text-on-surface-variant">{t('No error has been recorded.', '기록된 오류가 없습니다.')}</p> :
      <ul className="divide-y divide-outline-variant/20 rounded-xl border border-outline-variant/40 bg-white">{log.rows.map(row => <li key={row.id}>
        <button type="button" aria-expanded={open === row.id} onClick={() => setOpen(open === row.id ? null : row.id)} className="block min-h-11 w-full p-4 text-left hover:bg-surface-container/50">
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-on-surface-variant">
            <span className="rounded-full bg-error/10 px-2 py-0.5 font-bold text-error">{names[row.area] ?? row.area}</span>
            <span>{new Date(row.at).toLocaleString(t('en-US', 'ko-KR'), { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
            <span>{row.name || t('(no name)', '(이름 없음)')}</span>
            {device(row.agent) && <span>{device(row.agent)}</span>}
          </span>
          <span className="mt-1 block break-words text-sm font-semibold">{row.message}</span>
          {row.page && <span className="mt-0.5 block break-all text-xs text-on-surface-variant">{row.page}</span>}
        </button>
        {open === row.id && <div className="space-y-2 px-4 pb-4 text-xs">
          {row.detail && <pre className="max-h-60 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-surface-container p-3">{row.detail}</pre>}
          <p className="break-words text-on-surface-variant">{row.agent}</p>
        </div>}
      </li>)}</ul>)}
  </section>;
}
