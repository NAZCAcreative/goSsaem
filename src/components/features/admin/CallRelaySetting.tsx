'use client';

import { useEffect, useState } from 'react';
import { useUiLanguage } from '@/lib/i18n/language';
import { createClient } from '@/lib/supabase/client';

type Mode = 'auto' | 'direct' | 'relay';
type Paths = { days: { day: string; direct: number; relay: number }[]; recent: { at: string; name: string; path: 'direct' | 'relay'; mode: Mode }[] };
const MODES: Mode[] = ['auto', 'direct', 'relay'];

/**
 * How video calls find their path: directly between the two browsers, through the relay (TURN), or directly with the
 * relay as the way out where a direct path fails. A change holds for calls entered from then on; a call already
 * running keeps the path it has.
 */
export function CallRelaySetting() {
  const { t } = useUiLanguage();
  const [kept, setKept] = useState<Mode | null>(null), [busy, setBusy] = useState(false), [note, setNote] = useState(''), [bad, setBad] = useState(false);
  const [paths, setPaths] = useState<Paths | null>(null), [pathsBad, setPathsBad] = useState(false), [reading, setReading] = useState(false);
  async function readPaths() {
    setReading(true);
    const { data, error } = await createClient().rpc('admin_call_paths', { p_days: 14 });
    setReading(false);
    const got = data as unknown as Paths | null;
    if (error || !got || !Array.isArray(got.days) || !Array.isArray(got.recent)) { setPathsBad(true); return; }
    setPathsBad(false); setPaths(got);
  }
  useEffect(() => { void readPaths(); }, []);
  useEffect(() => {
    let live = true;
    void createClient().rpc('call_relay_mode').then(({ data, error }) => {
      if (!live) return;
      if (error || !MODES.includes(data as Mode)) { setBad(true); setNote(t('The setting could not be loaded.', '설정을 불러오지 못했습니다.')); } else setKept(data as Mode);
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  async function choose(mode: Mode) {
    if (busy || kept === null || mode === kept) return;
    setBusy(true); setNote(''); setBad(false);
    const { data, error } = await createClient().rpc('admin_call_relay_set', { p_mode: mode });
    setBusy(false);
    if (error || !MODES.includes(data as Mode)) { setBad(true); setNote(t('The setting could not be saved.', '설정을 저장하지 못했습니다.')); return; }
    setKept(data as Mode);
    setNote(t('Saved. Calls entered from now on connect this way.', '저장했습니다. 지금부터 들어가는 화상에 적용됩니다.'));
  }
  const words: Record<Mode, [string, string]> = {
    auto: [t('Automatic (recommended)', '자동 (권장)'), t('Direct between browsers; the relay only where a direct path fails. Costs the least and connects for everyone.', '브라우저끼리 직접 연결하고, 안 될 때만 중계 서버를 씁니다. 비용이 가장 적고 누구나 연결됩니다.')],
    direct: [t('Direct only', '직접 연결만'), t('The relay is never used. No relay cost, but some networks (strict firewalls, some mobile data) cannot connect.', '중계 서버를 쓰지 않습니다. 중계 비용은 없지만 일부 환경(엄격한 방화벽, 일부 모바일망)에서는 연결되지 않습니다.')],
    relay: [t('Relay only (TURN)', '중계 서버만 (TURN)'), t('Every call goes through the relay. For checking the relay or when direct paths give trouble; all video is charged as relay data.', '모든 화상이 중계 서버를 지나갑니다. 중계 서버 점검이나 직접 연결에 문제가 있을 때 쓰며, 모든 영상이 중계 데이터로 과금됩니다.')],
  };
  const direct = paths?.days.reduce((sum, day) => sum + day.direct, 0) ?? 0, relayed = paths?.days.reduce((sum, day) => sum + day.relay, 0) ?? 0, total = direct + relayed;
  return <section className="space-y-3" data-call-relay="">
    <h2 className="text-xl font-bold">{t('How video calls connect', '화상 연결 방식')}</h2>
    <div role="radiogroup" aria-label={t('How video calls connect', '화상 연결 방식')} className="grid gap-2 md:grid-cols-3">
      {MODES.map(mode => <button key={mode} type="button" role="radio" aria-checked={kept === mode} disabled={kept === null || busy} onClick={() => void choose(mode)} data-call-relay-mode={mode}
        className={'min-h-11 rounded-xl border-2 p-4 text-left transition-colors disabled:opacity-60 ' + (kept === mode ? 'border-primary bg-primary/10' : 'border-outline-variant/40 bg-white hover:border-primary/60')}>
        <b className="block">{words[mode][0]}</b><span className="mt-1 block text-sm text-on-surface-variant">{words[mode][1]}</span></button>)}
    </div>
    <p className="text-sm text-on-surface-variant">{t('A call that is already running keeps its path; the change applies when people enter again.', '이미 진행 중인 화상은 그대로이고, 다시 들어갈 때부터 바뀐 방식으로 연결됩니다.')}</p>
    {note && <p role={bad ? 'alert' : 'status'} className={'text-sm ' + (bad ? 'text-error' : 'text-primary')}>{note}</p>}
    <div className="space-y-3 rounded-xl border border-outline-variant/40 bg-white p-4" data-call-paths="">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold">{t('Connection record (last 14 days)', '연결 기록 (최근 14일)')}</h3>
        <button type="button" onClick={() => void readPaths()} disabled={reading} className="min-h-11 rounded-lg border border-outline-variant/60 px-4 text-sm font-semibold hover:border-primary disabled:opacity-60">{t('Refresh', '새로고침')}</button>
      </div>
      {pathsBad && <p role="alert" className="text-sm text-error">{t('The record could not be loaded.', '기록을 불러오지 못했습니다.')}</p>}
      {paths && (total === 0 ? <p className="text-sm text-on-surface-variant">{t('No video connection has been recorded yet.', '아직 기록된 화상 연결이 없습니다.')}</p> : <>
        <p className="text-sm" data-call-paths-total=""><b>{t('Direct', '직접 연결')} {direct.toLocaleString()}</b> · <b>{t('Relay (TURN)', '중계 (TURN)')} {relayed.toLocaleString()}</b> <span className="text-on-surface-variant">({t('relay share', '중계 비율')} {Math.round(relayed / total * 100)}%)</span></p>
        <div className="overflow-x-auto"><table className="w-full min-w-[320px] text-left text-sm">
          <thead><tr className="border-b border-outline-variant/40 text-on-surface-variant"><th className="py-2 pr-4 font-semibold">{t('Date', '날짜')}</th><th className="py-2 pr-4 font-semibold">{t('Direct', '직접 연결')}</th><th className="py-2 font-semibold">{t('Relay (TURN)', '중계 (TURN)')}</th></tr></thead>
          <tbody>{paths.days.map(day => <tr key={day.day} className="border-b border-outline-variant/20"><td className="py-2 pr-4">{day.day}</td><td className="py-2 pr-4">{day.direct}</td><td className="py-2">{day.relay}</td></tr>)}</tbody>
        </table></div>
        <h4 className="pt-1 text-sm font-bold">{t('Latest connections', '최근 연결')}</h4>
        <ul className="divide-y divide-outline-variant/20 text-sm">{paths.recent.map((row, index) => <li key={row.at + index} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
          <span>{new Date(row.at).toLocaleString(t('en-US', 'ko-KR'), { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })} · {row.name || t('(no name)', '(이름 없음)')}</span>
          <span className={'rounded-full px-3 py-1 text-xs font-bold ' + (row.path === 'relay' ? 'bg-primary/15 text-primary' : 'bg-surface-container text-on-surface-variant')}>{row.path === 'relay' ? t('Relay (TURN)', '중계 (TURN)') : t('Direct', '직접 연결')}</span>
        </li>)}</ul>
      </>)}
      <p className="text-xs text-on-surface-variant">{t('One row for each pair of people connected, written when their video connects.', '연결된 두 사람마다 한 건씩, 화상이 연결되는 순간 기록됩니다.')}</p>
    </div>
  </section>;
}
