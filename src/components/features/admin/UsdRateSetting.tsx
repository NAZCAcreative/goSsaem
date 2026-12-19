'use client';

import { useEffect, useState } from 'react';
import { useUiLanguage } from '@/lib/i18n/language';
import { actionClass, fieldClass } from '@/components/shared/ServicePage';
import { createClient } from '@/lib/supabase/client';
import { formatKrw, setUsdRate, usdPrice } from '@/lib/money';

/**
 * The rate prices are shown at: how many won one dollar is. Prices are kept and paid in won; this only decides the
 * dollar figure everyone sees, and the won a teacher's dollar price becomes when a lesson is saved.
 */
export function UsdRateSetting() {
  const { t } = useUiLanguage();
  const [kept, setKept] = useState<number | null>(null), [value, setValue] = useState(''), [busy, setBusy] = useState(false), [note, setNote] = useState(''), [bad, setBad] = useState(false);
  useEffect(() => {
    let live = true;
    void createClient().rpc('usd_rate').then(({ data, error }) => {
      if (!live) return;
      if (error || typeof data !== 'number') { setBad(true); setNote(t('The rate could not be loaded.', '환율을 불러오지 못했습니다.')); } else { setKept(data); setValue(String(data)); }
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const next = Number(value), valid = /^\d+$/.test(value.trim()) && next >= 500 && next <= 5000;
  async function save() {
    if (busy || !valid) return;
    setBusy(true); setNote(''); setBad(false);
    const { data, error } = await createClient().rpc('admin_usd_rate_set', { p_rate: next });
    setBusy(false);
    if (error || typeof data !== 'number') { setBad(true); setNote(t('The rate could not be saved.', '환율을 저장하지 못했습니다.')); return; }
    setKept(data); setUsdRate(data);
    setNote(t('Saved. Every price is shown at this rate from now on.', '저장했습니다. 지금부터 모든 가격이 이 환율로 표시됩니다.'));
  }
  return <section className="space-y-2" data-usd-rate="">
    <h2 className="text-xl font-bold">{t('Dollar rate for prices', '가격 표시 환율 (달러)')}</h2>
    <label className="block font-semibold" htmlFor="usd-rate">{t('Won for one US dollar', '1달러 = 몇 원')}</label>
    <div className="flex flex-wrap items-center gap-2">
      <input id="usd-rate" className={fieldClass + ' max-w-[10rem]'} inputMode="numeric" value={value} disabled={kept === null || busy} onChange={event => { setValue(event.target.value); setNote(''); }} />
      <button type="button" className={actionClass} disabled={kept === null || busy || !valid || next === kept} onClick={() => void save()}>{busy ? t('Saving…', '저장 중…') : t('Save', '저장')}</button>
    </div>
    <p className="text-sm text-on-surface-variant">{t('Prices are shown and typed in dollars, and paid, settled and withdrawn in won. Lessons already saved keep their won price: a new rate changes only the dollar figure shown for them.', '가격은 달러로 보이고 입력하지만, 결제·정산·출금은 원화로 합니다. 이미 저장된 수업의 원화 가격은 그대로이고, 환율을 바꾸면 보이는 달러 금액만 달라집니다.')}
      {valid && <> {t('Example: ' + formatKrw(15000) + ' is shown as ' + usdPrice(15000, next) + '.', '예: ' + formatKrw(15000) + ' 수업은 ' + usdPrice(15000, next) + '로 보입니다.')}</>}</p>
    {!valid && kept !== null && <p role="alert" className="text-sm text-error">{t('Enter a whole number from 500 to 5000.', '500~5000 사이의 정수로 입력해 주세요.')}</p>}
    {note && <p role={bad ? 'alert' : 'status'} className={'text-sm ' + (bad ? 'text-error' : 'text-primary')}>{note}</p>}
  </section>;
}
