'use client';

import { useEffect, useState } from 'react';
import { useUiLanguage } from '@/lib/i18n/language';
import { createClient } from '@/lib/supabase/client';

type Presence = { now: number; teachersNow: number; today: number; people?: { id: string; name: string; role: string; seen: string }[]; ranking?: { id: string; name: string; role: string; days: number; hours: number; seen: string | null }[]; hours: { at: string; users: number }[]; days: { day: string; users: number }[] };
type Daily = { day: string; students: number; teachers: number; people: { id: string; name: string; role: string; hours: number }[] };
type Bar = { key: string; label: string; tick: string; users: number };

/** A round number at or above the largest value, so the scale reads in whole people. */
function ceiling(most: number) {
  if (most <= 4) return 4;
  const step = Math.pow(10, Math.floor(Math.log10(most))), lead = most / step;
  return (lead <= 2 ? 2 : lead <= 5 ? 5 : 10) * step;
}

/** One measure over time as thin bars: one colour, a quiet scale, the value on hover or focus, and a table beside it. */
export function Bars({ title, bars, unit, every, latest }: { title: string; bars: Bar[]; unit: string; every: number; /** What the last bar stands for: "this hour", "today". */ latest: string }) {
  const { t } = useUiLanguage();
  const [at, setAt] = useState<number | null>(null);
  const top = ceiling(Math.max(0, ...bars.map(bar => bar.users))), lines = [top, top / 2, 0];
  const shown = at !== null ? bars[at] : null;
  const most = Math.max(0, ...bars.map(bar => bar.users)), peak = most > 0 ? bars.findIndex(bar => bar.users === most) : -1, end = bars.length - 1;
  const total = bars.reduce((sum, bar) => sum + bar.users, 0);
  return <figure className="space-y-2">
    <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
      <b>{title}</b>
      <span className="text-on-surface-variant" aria-live="polite">{shown ? shown.label + ' · ' + shown.users.toLocaleString() + unit : total === 0 ? t('Nothing counted yet', '아직 집계된 접속이 없습니다') : t('Peak ' + most.toLocaleString() + ' · ' + latest + ' ' + (bars[end]?.users ?? 0).toLocaleString(), '최고 ' + most.toLocaleString() + unit + ' · ' + latest + ' ' + (bars[end]?.users ?? 0).toLocaleString() + unit)}</span>
    </figcaption>
    <div className="flex gap-2">
      <div className="flex h-48 w-8 shrink-0 flex-col justify-between text-right text-[11px] leading-none text-on-surface-variant" aria-hidden>{lines.map(line => <span key={line}>{line.toLocaleString()}</span>)}</div>
      <div className="min-w-0 flex-1">
        <div className="relative h-48" onMouseLeave={() => setAt(null)}>
          {lines.map((line, index) => <span key={line} className="absolute inset-x-0 border-t border-outline-variant/30" style={{ top: index * 50 + '%' }} aria-hidden />)}
          <div className="absolute inset-0 flex items-end gap-[2px]">
            {bars.map((bar, index) => <button key={bar.key} type="button" aria-label={bar.label + ' ' + bar.users + unit} onMouseEnter={() => setAt(index)} onFocus={() => setAt(index)} onBlur={() => setAt(null)}
              className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end focus:outline-none">
              {/* Numbers only where they say most: the peak, the latest, and the bar pointed at. */}
              {bar.users > 0 && (index === peak || index === end || at === index) && <span className="mb-0.5 text-[11px] font-bold leading-none text-on-surface">{bar.users.toLocaleString()}</span>}
              <span className={'block w-full max-w-10 rounded-t-[4px] transition-colors ' + (at === index || index === end ? 'bg-primary' : 'bg-primary/45 group-hover:bg-primary group-focus-visible:bg-primary')} style={{ height: bar.users ? Math.max(3, bar.users / top * 88) + '%' : '0' }} />
            </button>)}
          </div>
        </div>
        <div className="mt-1 flex gap-[2px] text-[11px] leading-none text-on-surface-variant" aria-hidden>
          {bars.map((bar, index) => <span key={bar.key} className="min-w-0 flex-1 overflow-visible whitespace-nowrap text-center">{index === end ? <b className="text-on-surface">{latest}</b> : index % every === 0 && end - index >= every ? bar.tick : ''}</span>)}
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
  // Who came on each day, and the day whose ranking is shown for students and for teachers (none: the last 30 days).
  const [daily, setDaily] = useState<Daily[]>([]), [picked, setPicked] = useState<{ student: string | null; teacher: string | null }>({ student: null, teacher: null });
  useEffect(() => {
    let live = true;
    const read = () => { if (document.visibilityState === 'visible') void createClient().rpc('admin_presence', { p_hours: 24, p_days: 14 }).then(({ data: got, error }) => {
      if (!live) return;
      const next = got as unknown as Presence | null;
      if (error || !next || !Array.isArray(next.hours) || !Array.isArray(next.days)) setBad(true); else { setBad(false); setData(next); }
    });
      if (document.visibilityState === 'visible') void createClient().rpc('admin_presence_daily', { p_days: 14 }).then(({ data: got, error }) => { if (live && !error && Array.isArray(got)) setDaily(got as unknown as Daily[]); });
    };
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
  return <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5" data-presence="">
    {bad && <p role="alert" className="text-error">{t('The numbers could not be loaded.', '접속 현황을 불러오지 못했습니다.')}</p>}
    {data && <>
      <div className="grid gap-3 sm:grid-cols-3">{tiles.map(([name, value, note]) => <div key={name} className="rounded-xl bg-surface-container p-4">
        <p className="text-sm text-on-surface-variant">{name}</p>
        <p className="text-3xl font-bold" data-presence-value="">{value.toLocaleString()}<span className="ml-1 text-base font-semibold">{unit}</span></p>
        <p className="text-xs text-on-surface-variant">{note}</p>
      </div>)}</div>
      <div className="space-y-2" data-presence-people="">
        <h3 className="text-sm font-bold">{t('On the site now', '현재 접속 중인 회원')} <span className="font-normal text-on-surface-variant">({(data.people ?? []).length.toLocaleString()}{unit})</span></h3>
        <div className="grid gap-4 lg:grid-cols-2">
          {([['student', t('Students', '학생'), 'border-violet-200 bg-violet-50', 'bg-violet-600'], ['teacher', t('Teachers', '쌤'), 'border-emerald-200 bg-emerald-50', 'bg-emerald-600']] as const).map(([role, label, frame, dot]) => {
            const list = (data.people ?? []).filter(person => role === 'teacher' ? person.role === 'teacher' : person.role !== 'teacher');
            return <section key={role} className={'space-y-2 rounded-2xl border p-4 ' + frame} data-presence-now={role}>
              <h4 className="flex items-center gap-2 font-bold"><span className={'h-3 w-3 rounded-full ' + dot} aria-hidden />{label} <span className="text-2xl tabular-nums">{list.length.toLocaleString()}</span><span className="text-sm font-semibold">{unit}</span></h4>
              {list.length === 0 ? <p className="rounded-xl bg-white/70 p-3 text-sm text-on-surface-variant">{t('Nobody right now.', '지금 접속 중인 사람이 없습니다.')}</p>
                : <ul className="max-h-60 space-y-1.5 overflow-auto">{list.map(person => <li key={person.id} className="flex items-center justify-between gap-3 rounded-xl border border-white bg-white px-3 py-2 text-sm shadow-sm">
                  <span className="flex min-w-0 items-center gap-2"><span className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-500" aria-hidden /><span className="truncate font-semibold" translate="no">{person.name || t('(no name)', '(이름 없음)')}</span>{person.role === 'admin' && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold">{t('Admin', '관리자')}</span>}</span>
                  <span className="shrink-0 text-xs text-on-surface-variant">{new Date(person.seen).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}</span>
                </li>)}</ul>}
            </section>;
          })}
        </div>
        {Number(data.now) > (data.people ?? []).length && <p className="text-xs text-on-surface-variant">{t('The newest 100 are listed.', '최근 활동 순으로 100명까지 표시합니다.')}</p>}
      </div>
      <Bars title={t('People by hour, last 24 hours', '시간대별 접속 인원 (최근 24시간)')} bars={hours} unit={unit} every={3} latest={t('now', '지금')} />
      <Bars title={t('People by day, last 14 days', '일별 접속 인원 (최근 14일)')} bars={days} unit={unit} every={1} latest={t('today', '오늘')} />
      <div className="space-y-3" data-presence-ranking="">
        <h3 className="text-sm font-bold">{t('Who comes most, last 30 days', '접속 순위 (최근 30일)')}</h3>
        <div className="grid gap-4 lg:grid-cols-2">
          {([['student', t('Students', '학생'), 'bg-violet-600', 'bg-violet-500/70', 'border-violet-200 bg-violet-50'], ['teacher', t('Teachers', '쌤'), 'bg-emerald-600', 'bg-emerald-500/70', 'border-emerald-200 bg-emerald-50']] as const).map(([role, label, medal, bar, frame]) => {
            const day = daily.find(one => one.day === picked[role]) ?? null, count = (one: Daily) => Number(role === 'teacher' ? one.teachers : one.students), mostCame = Math.max(1, ...daily.map(count));
            const dayName = (key: string, long = false) => new Date(key + 'T00:00:00+09:00').toLocaleDateString(locale, long ? { month: 'short', day: 'numeric', weekday: 'short', timeZone: 'Asia/Seoul' } : { day: 'numeric', timeZone: 'Asia/Seoul' });
            // The ranking of one day is by the hours a person was seen in that day; of the 30 days, by the days they came.
            const list = day ? day.people.filter(person => person.role === role).slice(0, 10).map(person => ({ id: person.id, name: person.name, days: 0, hours: Number(person.hours), seen: null as string | null }))
              : (data.ranking ?? []).filter(person => role === 'teacher' ? person.role === 'teacher' : person.role !== 'teacher').slice(0, 10).map(person => ({ ...person, days: Number(person.days), hours: Number(person.hours) }));
            const mostDays = Math.max(1, ...list.map(person => day ? person.hours : person.days));
            return <section key={role} className={'space-y-2 rounded-2xl border p-4 ' + frame} data-presence-rank={role}>
              <h4 className="flex items-center gap-2 font-bold"><span className={'h-3 w-3 rounded-full ' + medal} aria-hidden />{label} {t('ranking', '접속 순위')}</h4>
              {daily.length > 0 && <figure className="rounded-xl bg-white p-3 shadow-sm" data-presence-daily={role}>
                <figcaption className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-on-surface-variant">
                  <span>{t('People by day — choose a day to see its ranking', '일별 접속 인원 · 날짜를 누르면 그날 순위를 봅니다')}</span>
                  <button type="button" aria-pressed={!day} onClick={() => setPicked(now => ({ ...now, [role]: null }))} className={'min-h-9 rounded-full px-3 text-xs font-bold ' + (!day ? medal + ' text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200')}>{t('Last 30 days', '최근 30일')}</button>
                </figcaption>
                <div className="flex h-28 items-end gap-[2px]">
                  {daily.map((one, index) => { const came = count(one), on = one.day === picked[role], last = index === daily.length - 1;
                    return <button key={one.day} type="button" aria-pressed={on} aria-label={dayName(one.day, true) + ' ' + came + unit} title={dayName(one.day, true) + ' · ' + came + unit} onClick={() => setPicked(now => ({ ...now, [role]: on ? null : one.day }))}
                      className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end focus:outline-none">
                      {came > 0 && <span className="mb-0.5 text-[11px] font-bold leading-none text-on-surface">{came.toLocaleString()}</span>}
                      <span className={'block w-full max-w-8 rounded-t-[4px] transition-colors group-focus-visible:ring-2 group-focus-visible:ring-slate-900 ' + (on ? medal : bar + ' group-hover:opacity-100 ' + (day ? 'opacity-50' : ''))} style={{ height: came ? Math.max(6, came / mostCame * 78) + '%' : '2px' }} />
                      <span className={'mt-1 text-[11px] leading-none ' + (on || last ? 'font-bold text-on-surface' : 'text-on-surface-variant')}>{last ? t('today', '오늘') : dayName(one.day).replace(/[^0-9]/g, '')}</span>
                    </button>; })}
                </div>
              </figure>}
              <p className="text-sm font-semibold" aria-live="polite" data-presence-rank-of={day?.day ?? 'all'}>{day ? dayName(day.day, true) + ' · ' + count(day).toLocaleString() + unit : t('Last 30 days', '최근 30일')}</p>
              {list.length === 0 ? <p className="rounded-xl bg-white/70 p-4 text-sm text-on-surface-variant">{day ? t('Nobody came on this day.', '이날 접속한 사람이 없습니다.') : t('Nothing counted yet.', '아직 집계된 접속이 없습니다.')}</p>
                : <ol className="space-y-1.5">{list.map((person, index) => <li key={person.id} className="flex items-center gap-3 rounded-xl border border-white bg-white px-3 py-2 text-sm shadow-sm">
                  <span className={'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ' + (index < 3 ? medal + ' text-white' : 'bg-slate-100 text-slate-600')}>{index + 1}</span>
                  <span className="min-w-0 flex-[2]"><span className="block truncate font-semibold" translate="no">{person.name || t('(no name)', '(이름 없음)')}</span>{person.seen && <span className="block truncate text-xs text-on-surface-variant">{t('last seen ', '마지막 접속 ') + new Date(person.seen).toLocaleString(locale, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>}</span>
                  {/* The bar is the days out of the most anyone in this list came. */}
                  <span className="hidden h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-100 sm:block" aria-hidden><span className={'block h-full rounded-full ' + bar} style={{ width: Math.max(6, (day ? person.hours : person.days) / mostDays * 100) + '%' }} /></span>
                  <span className="shrink-0 text-right">{day ? <b className="block">{t(person.hours + ' hours', person.hours + '시간대')}</b> : <><b className="block">{t(person.days + ' days', person.days + '일')}</b><span className="block text-xs text-on-surface-variant">{t(person.hours + ' hours', person.hours + '시간대')}</span></>}</span>
                </li>)}</ol>}
            </section>;
          })}
        </div>
        <p className="text-xs text-on-surface-variant">{t('Over 30 days: by the days a person came, then by hours. For one day: by the hours they were seen in that day. Ten of each are shown.', '최근 30일은 접속한 날 수가 많은 순(같으면 시간대 수), 날짜를 고르면 그날 접속한 시간대 수가 많은 순입니다. 학생·쌤 각각 10명까지 표시합니다.')}</p>
      </div>
      <p className="text-xs text-on-surface-variant">{t('Signed-in people with the page in view are counted; each person once an hour and once a day. Counting began when this was added, so earlier days are empty.', '로그인한 상태로 화면을 보고 있는 사람만 집계하며, 한 사람은 시간당·하루당 한 번만 셉니다. 이 기능을 넣은 시점부터 집계되어 그 이전 날짜는 비어 있습니다.')}</p>
    </>}
  </section>;
}
