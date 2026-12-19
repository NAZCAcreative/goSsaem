'use client';

import { useEffect, useState } from 'react';
import { useUiLanguage } from '@/lib/i18n/language';
import { createClient } from '@/lib/supabase/client';

type Mode = 'auto' | 'direct' | 'relay';
const MODES: Mode[] = ['auto', 'direct', 'relay'];

/**
 * How video calls find their path: directly between the two browsers, through the relay (TURN), or directly with the
 * relay as the way out where a direct path fails. A change holds for calls entered from then on; a call already
 * running keeps the path it has.
 */
export function CallRelaySetting() {
  const { t } = useUiLanguage();
  const [kept, setKept] = useState<Mode | null>(null), [busy, setBusy] = useState(false), [note, setNote] = useState(''), [bad, setBad] = useState(false);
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
  return <section className="space-y-3" data-call-relay="">
    <h2 className="text-xl font-bold">{t('How video calls connect', '화상 연결 방식')}</h2>
    <div role="radiogroup" aria-label={t('How video calls connect', '화상 연결 방식')} className="grid gap-2 md:grid-cols-3">
      {MODES.map(mode => <button key={mode} type="button" role="radio" aria-checked={kept === mode} disabled={kept === null || busy} onClick={() => void choose(mode)} data-call-relay-mode={mode}
        className={'min-h-11 rounded-xl border-2 p-4 text-left transition-colors disabled:opacity-60 ' + (kept === mode ? 'border-primary bg-primary/10' : 'border-outline-variant/40 bg-white hover:border-primary/60')}>
        <b className="block">{words[mode][0]}</b><span className="mt-1 block text-sm text-on-surface-variant">{words[mode][1]}</span></button>)}
    </div>
    <p className="text-sm text-on-surface-variant">{t('A call that is already running keeps its path; the change applies when people enter again.', '이미 진행 중인 화상은 그대로이고, 다시 들어갈 때부터 바뀐 방식으로 연결됩니다.')}</p>
    {note && <p role={bad ? 'alert' : 'status'} className={'text-sm ' + (bad ? 'text-error' : 'text-primary')}>{note}</p>}
    <p className="text-sm text-on-surface-variant">{t('How often each path was used is under Overview → Video connections.', '직접 연결과 중계 서버가 각각 얼마나 쓰였는지는 개요 → 화상 연결 현황에서 봅니다.')}</p>
  </section>;
}
