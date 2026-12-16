'use client';

import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { isCountryCode, suggestedCountry } from '@/lib/profile-flag';

let asked: Promise<string> | undefined;
/** Where the visitor seems to be: the country their connection comes from, otherwise the region of their browser's language. */
function guessCountry() {
  return asked ??= fetch('/api/geo', { cache: 'no-store' }).then(response => response.ok ? response.json() : null)
    .then((body: { country?: string } | null) => body?.country ?? '').catch(() => '')
    .then(country => isCountryCode(country) ? country : suggestedCountry(navigator.languages));
}

/**
 * Pre-selects the country of a form that is still empty. It is only a starting point: nationality is the person's
 * own answer, so whatever they choose is kept. Returns the guess while it is still the one shown.
 */
export function useCountryGuess(country: string, setCountry: Dispatch<SetStateAction<string>>) {
  const [guess, setGuess] = useState('');
  useEffect(() => {
    let live = true;
    void guessCountry().then(found => {
      if (!live || !found) return;
      setGuess(found);
      setCountry(current => current || found);
    });
    return () => { live = false; };
  }, [setCountry]);
  return guess && guess === country ? guess : '';
}
