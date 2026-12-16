'use client';

import { useEffect, useState } from 'react';
import { useUiLanguage } from '@/lib/i18n/language';
import { actionClass, fieldClass } from '@/components/shared/ServicePage';
import { createClient } from '@/lib/supabase/client';

type Rule = { hoursBefore: number; percent: number };
type Terms = { feePercent: number; refundRules: Rule[]; testSettlement: boolean };

/**
 * The platform's money rules, kept by administrators: the fee taken from each settlement, the refund a student gets
 * by how long before the lesson they cancel (nothing once it has started), and whether test payments are settled
 * while real card payments are not connected yet.
 */
export function PlatformSettingsForm() {
  const { t } = useUiLanguage();
  const [loaded, setLoaded] = useState(false), [fee, setFee] = useState('20'), [test, setTest] = useState(true), [rules, setRules] = useState<{ hours: string; percent: string }[]>([]);
  const [busy, setBusy] = useState(false), [note, setNote] = useState(''), [bad, setBad] = useState(false);
  const show = (terms: Terms) => { setFee(String(terms.feePercent)); setTest(terms.testSettlement); setRules(terms.refundRules.map(rule => ({ hours: String(rule.hoursBefore), percent: String(rule.percent) }))); };
  useEffect(() => {
    let live = true;
    void createClient().rpc('platform_terms').then(({ data }) => { if (live && data) { show(data as Terms); setLoaded(true); } });
    return () => { live = false; };
  }, []);
  const whole = (value: string, most: number) => /^\d{1,3}$/.test(value.trim()) && Number(value) <= most;
  const hours = rules.map(rule => rule.hours.trim());
  const valid = whole(fee, 100) && rules.every(rule => whole(rule.hours, 720) && whole(rule.percent, 100)) && new Set(hours).size === hours.length;
  async function save() {
    if (!valid || busy) return;
    setBusy(true); setNote(''); setBad(false);
    const { data, error } = await createClient().rpc('admin_platform_settings_set', { p_fee: Number(fee), p_test: test, p_rules: rules.map(rule => ({ hoursBefore: Number(rule.hours), percent: Number(rule.percent) })) });
    setBusy(false);
    if (error || !data) { setBad(true); setNote(t('The settings could not be saved.', '설정을 저장하지 못했습니다.')); return; }
    show(data as Terms);
    setNote(t('Saved. The fee applies from the next settlement, the refund rules from the next cancellation.', '저장했습니다. 수수료는 다음 정산부터, 환불 규칙은 다음 취소부터 적용됩니다.'));
  }
  async function settleNow() {
    if (busy) return;
    setBusy(true); setNote(''); setBad(false);
    const { data, error } = await createClient().rpc('admin_run_test_settlement');
    setBusy(false);
    if (error) { setBad(true); setNote(t('The test settlement could not be run.', '테스트 정산을 실행하지 못했습니다.')); return; }
    setNote(Number(data) > 0 ? t('Settled for ' + data + ' teacher(s). They can see it on their settlement page.', '선생님 ' + data + '명의 테스트 정산을 적립했습니다. 선생님 정산 화면에서 확인할 수 있습니다.')
      : t('Nothing to settle: no attended lesson with a test payment has ended yet.', '정산할 것이 없습니다. 테스트 결제로 예약하고 출석까지 끝난 수업이 아직 없습니다.'));
  }
  return <section className="space-y-5" data-platform-settings="">
    <h2 className="text-xl font-bold">{t('Fee, refunds and test settlement', '수수료 · 환불 규칙 · 테스트 정산')}</h2>
    <div className="space-y-2">
      <label className="block font-semibold" htmlFor="platform-fee">{t('Platform fee (%)', '플랫폼 수수료 (%)')}</label>
      <input id="platform-fee" className={fieldClass + ' max-w-[8rem]'} inputMode="numeric" value={fee} disabled={!loaded || busy} onChange={event => setFee(event.target.value)} />
      <p className="text-sm text-on-surface-variant">{t('Taken from each teacher’s settlement. Teachers see this figure on their settlement page.', '선생님 정산 금액에서 떼는 비율입니다. 선생님 정산 화면에 그대로 안내됩니다.')}</p>
    </div>
    <div className="space-y-3">
      <h3 className="font-semibold">{t('Refund by time of cancellation', '취소 시점별 환불')}</h3>
      <p className="text-sm text-on-surface-variant">{t('Each line: cancelling this many hours or more before the lesson starts returns this share of the price. 0 hours means “any time before it starts”. Nothing is returned once the lesson has started, or for a student who did not come.', '줄마다 “수업 시작 몇 시간 전까지 취소하면 몇 % 환불”을 정합니다. 0시간은 “시작 전이면 언제든”입니다. 수업이 시작된 뒤와 결석한 수업은 환불되지 않습니다.')}</p>
      <ul className="space-y-2">{rules.map((rule, index) => <li key={index} className="flex flex-wrap items-center gap-2">
        <input className={fieldClass + ' max-w-[7rem]'} inputMode="numeric" value={rule.hours} disabled={busy} aria-label={t('Hours before the lesson', '수업 시작 전 시간')} onChange={event => setRules(now => now.map((one, at) => at === index ? { ...one, hours: event.target.value } : one))} />
        <span>{t('hours before or earlier →', '시간 전까지 →')}</span>
        <input className={fieldClass + ' max-w-[7rem]'} inputMode="numeric" value={rule.percent} disabled={busy} aria-label={t('Refund percent', '환불 비율')} onChange={event => setRules(now => now.map((one, at) => at === index ? { ...one, percent: event.target.value } : one))} />
        <span>{t('% refunded', '% 환불')}</span>
        <button type="button" className="underline" disabled={busy} onClick={() => setRules(now => now.filter((_, at) => at !== index))}>{t('Remove', '삭제')}</button>
      </li>)}</ul>
      {rules.length === 0 && loaded && <p className="text-sm">{t('No rules: nothing is refunded on cancellation.', '규칙이 없으면 취소해도 환불되지 않습니다.')}</p>}
      <button type="button" className="underline" disabled={!loaded || busy || rules.length >= 8} onClick={() => setRules(now => [...now, { hours: '', percent: '' }])}>{t('Add a line', '줄 추가')}</button>
    </div>
    <div className="space-y-2">
      <label className="flex items-center gap-3 font-semibold"><input type="checkbox" checked={test} disabled={!loaded || busy} onChange={event => setTest(event.target.checked)} />{t('Settle test payments', '테스트 결제도 정산하기')}</label>
      <p className="text-sm text-on-surface-variant">{t('While real card payments are not connected, this lets payment, attendance, settlement and withdrawal be tried with test payments. Test amounts are labelled, and stop counting when this is switched off. Switch it off before real payments open.', '실제 카드 결제를 연결하기 전까지, 테스트 결제로 결제 → 출석 → 정산 → 출금을 끝까지 연습할 수 있게 합니다. 테스트 금액은 따로 표시되고, 이 설정을 끄면 잔액에서 빠집니다. 실제 결제를 열기 전에 꺼 주세요.')}</p>
    </div>
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" className={actionClass} disabled={!loaded || busy || !valid} onClick={() => void save()}>{t('Save', '저장')}</button>
      <button type="button" className={actionClass} disabled={!loaded || busy || !test} onClick={() => void settleNow()} data-test-settle="">{t('Run test settlement now', '테스트 정산 지금 실행')}</button>
    </div>
    {!valid && loaded && <p role="alert">{t('Use whole numbers: fee and percent 0–100, hours 0–720, and no two lines with the same hours.', '정수로 입력해 주세요. 수수료·환불 비율은 0~100, 시간은 0~720이고, 같은 시간의 줄이 둘 있으면 안 됩니다.')}</p>}
    <p role={bad ? 'alert' : 'status'}>{note}</p>
  </section>;
}
