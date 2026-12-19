'use client';

import { useEffect, useState } from 'react';
import { useUiLanguage } from '@/lib/i18n/language';
import { createClient } from '@/lib/supabase/client';

type Presence = { now: number; teachersNow: number; today: number; hours: { at: string; users: number }[]; days: { day: string; users: number }[] };
type Bar = { key: string; label: string; tick: string; users: number };

/** A round number at or above the largest value, so the scale reads in whole people. */
function ceiling(most: number) {
  if (most <= 4) return 4;
  const step = Math.pow(10, Math.floor(Math.log10(most))), lead = most / step;
  return (lead <= 2 ? 2 : lead <= 5 ? 5 : 10) * step;
}

/** One measure over time as thin bars: one colour, a quiet scale, the value on hover or focus, and a table beside it. */
function Bars({ title, bars, unit, every }: { title: string; bars: Bar[]; unit: string; every: number }) {
  const { t } = useUiLanguage();
  const [at, setAt] = useState<number | null>(null);
  const top = ceiling(Math.max(0, ...bars.map(bar => bar.users))), lines = [top, top / 2, 0];
  const shown = at !== null ? bars[at] : null;
  return <figure className="space-y-2">
    <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
      <b>{title}</b>
      <span className="text-on-surface-variant" aria-live="polite">{shown ? shown.label + ' · ' + shown.users.toLocaleString() + unit : t('Point at a bar to see its number', '막대에 올리면 숫자가 보입니다')}</span>
    </figcaption>
    <div className="flex gap-2">
      <div className="flex h-40 w-8 shrink-0 flex-col justify-between text-right text-[11px] leading-none text-on-surface-variant" aria-hidden>{lines.map(line => <span key={line}>{line.toLocaleString()}</span>)}</div>
      <div className="min-w-0 flex-1">
        <div className="relative h-40" onMouseLeave={() => setAt(null)}>
          {lines.map((line, index) => <span key={line} className="absolute inset-x-0 border-t border-outline-variant/30" style={{ top: index * 50 + '%' }} aria-hidden />)}
          <div className="absolute inset-0 flex items-end gap-[2px]">
            {bars.map((bar, index) => <button key={bar.key} type="button" aria-label={bar.label + ' ' + bar.users + unit} onMouseEnter={() => setAt(index)} onFocus={() => setAt(index)} onBlur={() => setAt(null)}
              className="group flex h-full min-w-0 flex-1 items-end focus:outline-none">
              <span className={'block w-full rounded-t-[4px] transition-colors ' + (at === index ? 'bg-primary' : 'bg-primary/70 group-focus-visible:bg-primary')} style={{ height: bar.users ? Math.max(2, bar.users / top * 100) + '%' : '0' }} />
            </button>)}
          </div>
        </div>
        <div className="mt-1 flex gap-[2px] text-[11px] leading-none text-on-surface-variant" aria-hidden>
          {bars.map((bar, index) => <span key={bar.key} className="min-w-0 flex-1 overflow-visible whitespace-nowrap text-center">{index % every === 0 ? bar.tick : ''}</span>)}
        </div>
      </div>
    </div>
    <details className="text-sm">
      <summary className="min-h-11 cursor-pointer py-3 text-on-surface-variant">{t('Show as a table', '표로 보기')}</summary>
      <div className="max-h-60 overflow-auto"><table className="w-full text-left">
        <tbody>{bars.map(bar => <tr key={bar.key} className="border-b border-outline-variant/20"><td className="py-1.5 pr-4">{bar.label}</td><td className="py-1.5">{bar.users.toLocaleString()}{unit}</td></tr>)}</tbody>
      </table></div>
    </details>
  </figure>;
}

/** People on the site: now, today, by hour over the last day and by day over the last two weeks. Read again every minute. */
export function PresencePanel() {
  const { t, lang } = useUiLanguage();
  const [data, setData] = useState<Presence | null>(null), [bad, setBad] = useState(false);
  useEffect(() => {
    let live = true;
    const read = () => { if (document.visibilityState === 'visible') void createClient().rpc('admin_presence', { p_hours: 24, p_days: 14 }).then(({ data: got, error }) => {
      if (!live) return;
      const next = got as unknown as Presence | null;
      if (error || !next || !Array.isArray(next.hours) || !Array.isArray(next.days)) setBad(true); else { setBad(false); setData(next); }
    }); };
    read();
    const timer = window.setInterval(read, 60_000);
    return () => { live = false; window.clearInterval(timer); };
  }, []);
  const locale = lang === 'ko' ? 'ko-KR' : 'en-US', unit = t('', '명');
  const hours: Bar[] = (data?.hours ?? []).map(hour => { const time = new Date(hour.at); return { key: hour.at, users: Number(hour.users), tick: String(time.getHours()), label: time.toLocaleString(locale, { month: 'short', day: 'numeric', hour: 'numeric' }) }; });
  const days: Bar[] = (data?.days ?? []).map(day => ({ key: day.day, users: Number(day.users), tick: String(Number(day.day.slice(8))), label: new Date(day.day + 'T00:00:00+09:00').toLocaleDateString(locale, { month: 'short', day: 'numeric', weekday: 'short', timeZone: 'Asia/Seoul' }) }));
  const tiles: [string, number, string][] = data ? [
    [t('On the site now', '현재 접속 중'), Number(data.now), t('seen in the last 3 minutes', '최근 3분 안에 활동')],
    [t('Teachers on now', '접속 중인 선생님'), Number(data.teachersNow), t('of those on now', '현재 접속 중 선생님 수')],
    [t('People today', '오늘 접속'), Number(data.today), t('different people, Korean time', '한국 시간 기준, 중복 제외')],
  ] : [];
  return <section className="space-y-4 rounded-xl border border-outline-variant/30 p-5" data-presence="">
    <h2 className="text-xl font-bold">{t('People on the site', '접속 현황')}</h2>
    {bad && <p role="alert" className="text-error">{t('The numbers could not be loaded.', '접속 현황을 불러오지 못했습니다.')}</p>}
    {data && <>
      <div className="grid gap-3 sm:grid-cols-3">{tiles.map(([name, value, note]) => <div key={name} className="rounded-xl bg-surface-container p-4">
        <p className="text-sm text-on-surface-variant">{name}</p>
        <p className="text-3xl font-bold" data-presence-value="">{value.toLocaleString()}<span className="ml-1 text-base font-semibold">{unit}</span></p>
        <p className="text-xs text-on-surface-variant">{note}</p>
      </div>)}</div>
      <Bars title={t('People by hour, last 24 hours', '시간대별 접속 인원 (최근 24시간)')} bars={hours} unit={unit} every={3} />
      <Bars title={t('People by day, last 14 days', '일별 접속 인원 (최근 14일)')} bars={days} unit={unit} every={1} />
      <p className="text-xs text-on-surface-variant">{t('Signed-in people with the page in view are counted; each person once an hour and once a day. Counting began when this was added, so earlier days are empty.', '로그인한 상태로 화면을 보고 있는 사람만 집계하며, 한 사람은 시간당·하루당 한 번만 셉니다. 이 기능을 넣은 시점부터 집계되어 그 이전 날짜는 비어 있습니다.')}</p>
    </>}
  </section>;
}
