'use client';

import { useEffect, useState } from 'react';
import { useUiLanguage } from '@/lib/i18n/language';
import { createClient } from '@/lib/supabase/client';

type Mode = 'auto' | 'direct' | 'relay';
type Paths = { days: { day: string; direct: number; relay: number }[]; recent: { at: string; name: string; path: 'direct' | 'relay'; mode: Mode }[] };
/** The two paths keep their colours everywhere on the page: blue is direct, orange is the relay. */
const DIRECT = '#257de0', RELAY = '#f47230';
const DAYS = 14;

function ceiling(most: number) {
  if (most <= 4) return 4;
  const step = Math.pow(10, Math.floor(Math.log10(most))), lead = most / step;
  return (lead <= 2 ? 2 : lead <= 5 ? 5 : 10) * step;
}
/** The Korean calendar date n days before today, as YYYY-MM-DD. */
const dayBack = (n: number) => new Date(Date.now() + 9 * 3600_000 - n * 86400_000).toISOString().slice(0, 10);

/**
 * How video connections were made: directly between two browsers, or through the relay (TURN). Each connected pair is
 * one count. Shows the share that needed the relay, day by day for two weeks, and the latest connections.
 */
export function CallPathsPanel() {
  const { t, lang } = useUiLanguage();
  const [data, setData] = useState<Paths | null>(null), [mode, setMode] = useState<Mode | null>(null), [bad, setBad] = useState(false), [reading, setReading] = useState(false), [at, setAt] = useState<number | null>(null);
  async function read() {
    setReading(true);
    const db = createClient();
    const [paths, chosen] = await Promise.all([db.rpc('admin_call_paths', { p_days: DAYS }), db.rpc('call_relay_mode')]);
    setReading(false);
    const got = paths.data as unknown as Paths | null;
    if (paths.error || !got || !Array.isArray(got.days) || !Array.isArray(got.recent)) { setBad(true); return; }
    setBad(false); setData(got);
    if (chosen.data === 'auto' || chosen.data === 'direct' || chosen.data === 'relay') setMode(chosen.data);
  }
  useEffect(() => { void read(); }, []);
  const locale = lang === 'ko' ? 'ko-KR' : 'en-US', unit = t('', '건');
  // Every day of the two weeks has its bar, also the days with no call.
  const days = Array.from({ length: DAYS }, (_, index) => { const day = dayBack(DAYS - 1 - index), row = data?.days.find(one => one.day === day); return { day, direct: Number(row?.direct ?? 0), relay: Number(row?.relay ?? 0) }; });
  const direct = days.reduce((sum, day) => sum + day.direct, 0), relayed = days.reduce((sum, day) => sum + day.relay, 0), total = direct + relayed;
  const top = ceiling(Math.max(0, ...days.map(day => day.direct + day.relay))), lines = [top, top / 2, 0];
  const label = (day: string) => new Date(day + 'T00:00:00+09:00').toLocaleDateString(locale, { month: 'short', day: 'numeric', weekday: 'short', timeZone: 'Asia/Seoul' });
  const modes: Record<Mode, string> = { auto: t('Automatic (relay only when needed)', '자동 (필요할 때만 중계)'), direct: t('Direct only', '직접 연결만'), relay: t('Relay only (TURN)', '중계 서버만 (TURN)') };
  const shown = at !== null ? days[at] : null;
  const swatch = (color: string) => <span className="inline-block h-3 w-3 rounded-sm" style={{ background: color }} aria-hidden />;
  return <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5" data-call-paths="">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-slate-600">{t('Setting now: ', '현재 설정: ')}<b className="text-slate-900">{mode ? modes[mode] : '—'}</b> <span className="text-slate-500">· {t('change it under Site settings', '변경은 운영 → 사이트 설정')}</span></p>
      <button type="button" onClick={() => void read()} disabled={reading} className="min-h-11 rounded-lg border border-slate-200 px-4 text-sm font-semibold hover:bg-slate-50 disabled:opacity-60">{t('Refresh', '새로고침')}</button>
    </div>
    {bad && <p role="alert" className="text-sm text-red-600">{t('The record could not be loaded.', '기록을 불러오지 못했습니다.')}</p>}
    {data && <>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4"><p className="flex items-center gap-2 text-sm text-slate-600">{swatch(DIRECT)}{t('Direct between browsers', '브라우저끼리 직접 연결')}</p><p className="mt-1 text-3xl font-bold tabular-nums">{direct.toLocaleString()}<span className="ml-1 text-base font-semibold">{unit}</span></p><p className="text-xs text-slate-500">{t('no relay cost', '중계 비용 없음')}</p></div>
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4"><p className="flex items-center gap-2 text-sm text-slate-600">{swatch(RELAY)}{t('Through the relay (TURN)', '중계 서버 사용 (TURN)')}</p><p className="mt-1 text-3xl font-bold tabular-nums">{relayed.toLocaleString()}<span className="ml-1 text-base font-semibold">{unit}</span></p><p className="text-xs text-slate-500">{t('charged by data carried', '오간 데이터만큼 과금')}</p></div>
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4"><p className="text-sm text-slate-600">{t('Share that needed the relay', '중계 서버 사용 비율')}</p><p className="mt-1 text-3xl font-bold tabular-nums">{total ? Math.round(relayed / total * 100) : 0}<span className="ml-1 text-base font-semibold">%</span></p>
          <div className="mt-2 flex h-2.5 gap-[2px] overflow-hidden rounded-full bg-slate-200" aria-hidden>{total > 0 && <><span style={{ width: direct / total * 100 + '%', background: DIRECT }} /><span style={{ width: relayed / total * 100 + '%', background: RELAY }} /></>}</div></div>
      </div>
      <figure className="space-y-2">
        <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
          <b>{t('Connections by day, last 14 days', '일별 화상 연결 (최근 14일)')}</b>
          <span className="flex items-center gap-4 text-slate-600"><span className="flex items-center gap-1.5">{swatch(DIRECT)}{t('Direct', '직접 연결')}</span><span className="flex items-center gap-1.5">{swatch(RELAY)}{t('Relay (TURN)', '중계 (TURN)')}</span></span>
        </figcaption>
        <p className="min-h-5 text-sm text-slate-600" aria-live="polite">{shown ? label(shown.day) + ' · ' + t('direct ', '직접 ') + shown.direct + unit + ' · ' + t('relay ', '중계 ') + shown.relay + unit : total === 0 ? t('No video connection has been recorded yet.', '아직 기록된 화상 연결이 없습니다.') : t('Point at a bar to see its numbers', '막대에 올리면 숫자가 보입니다')}</p>
        <div className="flex gap-2">
          <div className="flex h-48 w-8 shrink-0 flex-col justify-between text-right text-[11px] leading-none text-slate-500" aria-hidden>{lines.map(line => <span key={line}>{line.toLocaleString()}</span>)}</div>
          <div className="min-w-0 flex-1">
            <div className="relative h-48" onMouseLeave={() => setAt(null)}>
              {lines.map((line, index) => <span key={line} className="absolute inset-x-0 border-t border-slate-200" style={{ top: index * 50 + '%' }} aria-hidden />)}
              <div className="absolute inset-0 flex items-end gap-[2px]">
                {days.map((day, index) => <button key={day.day} type="button" aria-label={label(day.day) + ' ' + t('direct ', '직접 ') + day.direct + ' ' + t('relay ', '중계 ') + day.relay} onMouseEnter={() => setAt(index)} onFocus={() => setAt(index)} onBlur={() => setAt(null)}
                  className={'flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-[2px] focus:outline-none ' + (at !== null && at !== index ? 'opacity-55' : '')}>
                  {day.direct + day.relay > 0 && (index === days.length - 1 || at === index) && <span className="text-[11px] font-bold leading-none text-slate-900">{(day.direct + day.relay).toLocaleString()}</span>}
                  {day.relay > 0 && <span className="block w-full max-w-10 rounded-t-[4px]" style={{ height: Math.max(3, day.relay / top * 86) + '%', background: RELAY }} />}
                  {day.direct > 0 && <span className={'block w-full max-w-10 ' + (day.relay > 0 ? '' : 'rounded-t-[4px]')} style={{ height: Math.max(3, day.direct / top * 86) + '%', background: DIRECT }} />}
                </button>)}
              </div>
            </div>
            <div className="mt-1 flex gap-[2px] text-[11px] leading-none text-slate-500" aria-hidden>{days.map((day, index) => <span key={day.day} className="min-w-0 flex-1 whitespace-nowrap text-center">{index === days.length - 1 ? <b className="text-slate-900">{t('today', '오늘')}</b> : Number(day.day.slice(8))}</span>)}</div>
          </div>
        </div>
        <details className="text-sm">
          <summary className="min-h-11 cursor-pointer py-3 text-slate-600">{t('Show as a table', '표로 보기')}</summary>
          <table className="w-full text-left"><thead><tr className="border-b border-slate-200 text-slate-500"><th className="py-1.5 pr-4 font-semibold">{t('Date', '날짜')}</th><th className="py-1.5 pr-4 font-semibold">{t('Direct', '직접 연결')}</th><th className="py-1.5 font-semibold">{t('Relay (TURN)', '중계 (TURN)')}</th></tr></thead>
            <tbody>{[...days].reverse().map(day => <tr key={day.day} className="border-b border-slate-100"><td className="py-1.5 pr-4">{label(day.day)}</td><td className="py-1.5 pr-4">{day.direct}</td><td className="py-1.5">{day.relay}</td></tr>)}</tbody></table>
        </details>
      </figure>
      <div className="space-y-2">
        <h3 className="text-sm font-bold">{t('Latest connections', '최근 연결')}</h3>
        {data.recent.length === 0 ? <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">{t('Nothing recorded yet.', '아직 기록이 없습니다.')}</p>
          : <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">{data.recent.map((row, index) => <li key={row.at + index} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2 text-sm">
            <span className="flex min-w-0 items-center gap-2">{swatch(row.path === 'relay' ? RELAY : DIRECT)}<span className="truncate font-semibold" translate="no">{row.name || t('(no name)', '(이름 없음)')}</span><span className="text-xs text-slate-500">{new Date(row.at).toLocaleString(locale, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span></span>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">{row.path === 'relay' ? t('Relay (TURN)', '중계 (TURN)') : t('Direct', '직접 연결')}</span>
          </li>)}</ul>}
      </div>
      <p className="text-xs text-slate-500">{t('One count for each pair of people connected, written when their video connects. The amount of data the relay carried, and its cost, are shown in the Cloudflare dashboard, not here.', '연결된 두 사람마다 한 건씩, 화상이 연결되는 순간 기록됩니다. 중계 서버가 실제로 나른 데이터 양과 요금은 여기가 아니라 Cloudflare 대시보드에서 확인합니다.')}</p>
    </>}
  </section>;
}
