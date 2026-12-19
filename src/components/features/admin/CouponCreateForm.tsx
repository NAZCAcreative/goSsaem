'use client';

import { useState } from 'react';
import { useUiLanguage } from '@/lib/i18n/language';
import { createClient } from '@/lib/supabase/client';
import { usdPrice, useUsdRate } from '@/lib/money';

const field = 'mt-1 min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary';
/** Letters and numbers that are not mistaken for one another when read aloud or typed from a picture. */
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const randomCode = () => { const picks = new Uint32Array(8); crypto.getRandomValues(picks); return Array.from(picks, pick => LETTERS[pick % LETTERS.length]).join(''); };

/**
 * Makes a coupon: a code students type in on their coupon page, what it takes off (an amount in won, or a percent),
 * the smallest order it works on, and the day it ends. Orders are paid in won, so amounts are entered in won; the
 * dollar figure people see is shown beside them.
 */
export function CouponCreateForm({ onMade }: { onMade: () => void }) {
  const { t } = useUiLanguage();
  const rate = useUsdRate();
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [note, setNote] = useState(''), [bad, setBad] = useState(false);
  const [code, setCode] = useState(''), [title, setTitle] = useState(''), [type, setType] = useState<'fixed' | 'percent'>('fixed'), [value, setValue] = useState(''), [least, setLeast] = useState(''), [until, setUntil] = useState('');
  const fail = (text: string, id: string) => { setBad(true); setNote(text); document.getElementById(id)?.focus(); };
  async function make(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setNote(''); setBad(false);
    const tidy = code.trim().toUpperCase(), amount = Number(value), smallest = least.trim() ? Number(least) : 0;
    if (!/^[A-Z0-9][A-Z0-9_-]{3,31}$/.test(tidy)) return fail(t('The code is 4 to 32 letters, numbers, - or _.', '쿠폰 코드는 영문·숫자·-·_ 4~32자로 입력해주세요.'), 'coupon-new-code');
    if (!title.trim()) return fail(t('Enter a name for the coupon.', '쿠폰명을 입력해주세요.'), 'coupon-new-title');
    if (type === 'percent' ? !(Number.isInteger(amount) && amount >= 1 && amount <= 100) : !(Number.isInteger(amount) && amount >= 100 && amount <= 1_000_000))
      return fail(type === 'percent' ? t('The percent is a whole number from 1 to 100.', '할인율은 1~100 사이 정수로 입력해주세요.') : t('The amount is from ₩100 to ₩1,000,000.', '할인 금액은 100원~1,000,000원 사이로 입력해주세요.'), 'coupon-new-value');
    if (!(Number.isInteger(smallest) && smallest >= 0 && smallest <= 10_000_000)) return fail(t('Check the smallest order amount.', '최소 주문 금액을 확인해주세요.'), 'coupon-new-min');
    // The coupon holds through the last minute of the chosen day in Korea.
    const expires = until ? new Date(until + 'T23:59:59+09:00') : null;
    if (expires && expires.getTime() <= Date.now()) return fail(t('The last day must be today or later.', '만료일은 오늘 이후로 선택해주세요.'), 'coupon-new-until');
    setBusy(true);
    const { error } = await createClient().rpc('admin_coupon_create', { p_code: tidy, p_title: title.trim(), p_type: type, p_value: amount, p_min: smallest, ...(expires ? { p_expires: expires.toISOString() } : {}) });
    setBusy(false);
    if (error) { setBad(true); setNote(error.code === '23505' ? t('That code is already in use. Choose another.', '이미 사용 중인 코드입니다. 다른 코드를 입력해주세요.') : error.code === '42501' ? t('Administrator access could not be confirmed.', '관리자 권한을 확인할 수 없습니다.') : t('The coupon could not be made. Check what you entered.', '쿠폰을 만들지 못했습니다. 입력 내용을 확인해주세요.')); return; }
    setNote(t('Coupon ' + tidy + ' was made. Give the code to students: they enter it under My room → Coupons.', '쿠폰 ' + tidy + '을(를) 만들었습니다. 학생에게 코드를 알려주면 내 방 → 쿠폰에서 등록할 수 있습니다.'));
    setCode(''); setTitle(''); setValue(''); setLeast(''); setUntil('');
    onMade();
  }
  const amount = Number(value), smallest = Number(least);
  return <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5" data-coupon-create="">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h3 className="text-base font-bold">{t('Make a coupon', '새 쿠폰 만들기')}</h3><p className="mt-0.5 text-sm text-slate-500">{t('Students enter the code under My room → Coupons and use it when they pay.', '학생이 내 방 → 쿠폰에서 코드를 등록한 뒤 결제할 때 사용합니다.')}</p></div>
      <button type="button" aria-expanded={open} onClick={() => setOpen(now => !now)} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-5 text-sm font-bold text-white">{open ? t('Close', '닫기') : t('New coupon', '쿠폰 만들기')}</button>
    </div>
    {open && <form onSubmit={event => void make(event)} className="mt-4 grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2" noValidate>
      <label className="text-sm font-semibold" htmlFor="coupon-new-code">{t('Coupon code', '쿠폰 코드')}
        <span className="flex gap-2"><input id="coupon-new-code" className={field + ' font-mono uppercase tracking-wider'} maxLength={32} value={code} onChange={event => setCode(event.target.value.toUpperCase())} placeholder="WELCOME2027" autoComplete="off" />
          <button type="button" onClick={() => setCode(randomCode())} className="mt-1 min-h-11 shrink-0 rounded-lg border border-slate-200 px-3 text-sm font-semibold hover:bg-slate-50">{t('Random', '자동 생성')}</button></span>
      </label>
      <label className="text-sm font-semibold" htmlFor="coupon-new-title">{t('Coupon name', '쿠폰명')}
        <input id="coupon-new-title" className={field} maxLength={80} value={title} onChange={event => setTitle(event.target.value)} placeholder={t('Welcome coupon', '신규 가입 환영 쿠폰')} />
      </label>
      <fieldset className="text-sm font-semibold"><legend>{t('Kind of discount', '할인 유형')}</legend>
        <div className="mt-1 grid grid-cols-2 gap-2">{(['fixed', 'percent'] as const).map(kind => <button key={kind} type="button" aria-pressed={type === kind} onClick={() => { setType(kind); setValue(''); }}
          className={'min-h-11 rounded-lg border-2 px-3 text-sm font-bold ' + (type === kind ? 'border-primary bg-primary text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-primary/60')}>{kind === 'fixed' ? t('Amount (₩)', '정액 (원)') : t('Percent (%)', '정률 (%)')}</button>)}</div>
      </fieldset>
      <label className="text-sm font-semibold" htmlFor="coupon-new-value">{type === 'fixed' ? t('Amount off (₩)', '할인 금액 (원)') : t('Percent off (%)', '할인율 (%)')}
        <input id="coupon-new-value" className={field} inputMode="numeric" value={value} onChange={event => setValue(event.target.value.replace(/\D/g, '').slice(0, 7))} placeholder={type === 'fixed' ? '5000' : '10'} />
        {type === 'fixed' && amount >= 100 && <span className="mt-1 block text-xs font-normal text-slate-500">{t('About ' + usdPrice(amount, rate) + ' as shown to people', '화면 표시 기준 약 ' + usdPrice(amount, rate))}</span>}
      </label>
      <label className="text-sm font-semibold" htmlFor="coupon-new-min">{t('Smallest order (₩), optional', '최소 주문 금액 (원, 선택)')}
        <input id="coupon-new-min" className={field} inputMode="numeric" value={least} onChange={event => setLeast(event.target.value.replace(/\D/g, '').slice(0, 8))} placeholder="0" />
        {smallest >= 100 && <span className="mt-1 block text-xs font-normal text-slate-500">{t('About ' + usdPrice(smallest, rate), '약 ' + usdPrice(smallest, rate))}</span>}
      </label>
      <label className="text-sm font-semibold" htmlFor="coupon-new-until">{t('Last day (Korean time), optional', '만료일 (한국 시간, 선택)')}
        <input id="coupon-new-until" type="date" className={field} value={until} onChange={event => setUntil(event.target.value)} />
        <span className="mt-1 block text-xs font-normal text-slate-500">{t('Left empty, the coupon does not end.', '비워 두면 기한 없이 사용할 수 있습니다.')}</span>
      </label>
      <div className="sm:col-span-2"><button type="submit" disabled={busy} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-6 text-sm font-bold text-white disabled:opacity-60">{busy ? t('Making…', '만드는 중…') : t('Make the coupon', '쿠폰 만들기')}</button></div>
    </form>}
    {note && <p role={bad ? 'alert' : 'status'} className={'mt-3 text-sm ' + (bad ? 'text-red-600' : 'text-primary')}>{note}</p>}
  </section>;
}
