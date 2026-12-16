'use client';

import { useState, type FormEvent } from 'react';
import { CountryOptions } from '@/components/features/CountryOptions';
import { actionClass, fieldClass } from '@/components/shared/ServicePage';
import { useUiLanguage } from '@/lib/i18n/language';
import { saveCountry } from './actions';
import { useCountryGuess } from '@/lib/use-country-guess';

export function CountryForm({ owner, next }: { owner: string; next: string }) {
  const { t } = useUiLanguage();
  const [country, setCountry] = useState('');
  useCountryGuess(country, setCountry);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!country || saving) return;
    setSaving(true);
    setFailed(false);
    try {
      const destination = await saveCountry(owner, country, next);
      if (destination) {
        // Reload the signed-in navigation and destination with the choice stored on the server.
        window.location.replace(destination);
        return;
      }
    } catch { /* Keep the choice available for another attempt. */ }
    setFailed(true);
    setSaving(false);
  }

  return <main className="mx-auto w-full max-w-lg px-5 py-10 sm:py-16">
    <h1 className="text-3xl font-bold text-on-surface">{t('Choose your nationality', '국적을 선택해 주세요')}</h1>
    <p className="mt-3 text-on-surface-variant">{t('Your flag will appear next to your name. You can change or hide it in your profile.', '선택한 국기가 이름 옆에 표시됩니다. 나중에 프로필에서 변경하거나 숨길 수 있어요.')}</p>
    <form className="mt-7" onSubmit={submit}>
      <label className="block font-semibold text-on-surface" htmlFor="profile-country">{t('Nationality', '국적')}</label>
      <select id="profile-country" name="country" autoComplete="off" className={fieldClass} value={country} required disabled={saving}
        onChange={event => { setCountry(event.target.value); setFailed(false); }}><CountryOptions /></select>
      {failed && <p role="alert" className="mt-3 text-error">{t('Your flag could not be saved. Please try again.', '국기를 저장하지 못했어요. 다시 시도해 주세요.')}</p>}
      <button type="submit" className={actionClass + ' mt-6 w-full'} disabled={!country || saving}>
        {saving ? t('Saving…', '저장 중…') : t('Save and continue', '저장하고 계속하기')}
      </button>
    </form>
  </main>;
}
