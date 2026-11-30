'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { languageKey, type UiLanguage } from './locale';

export { getUiLocale } from './locale';

const LanguageContext = createContext({
  lang: 'en' as UiLanguage,
  setLang: (_language: UiLanguage) => {},
  t: (english: string, _korean: string) => english,
});

export function LanguageProvider({ initialLanguage, children }: { initialLanguage: UiLanguage; children: ReactNode }) {
  const [lang, setLanguage] = useState(initialLanguage);
  const router = useRouter();
  const setLang = useCallback((next: UiLanguage) => {
    const changed = document.documentElement.lang !== next;
    document.documentElement.lang = next;
    try { localStorage.setItem(languageKey, next); } catch { /* The cookie persists the choice. */ }
    document.cookie = languageKey + '=' + next + '; Path=/; Max-Age=31536000; SameSite=Lax';
    setLanguage(next);
    if (changed) router.refresh();
  }, [router]);

  useEffect(() => {
    // Existing school accounts may have saved their choice before the cookie existed.
    try {
      const saved = localStorage.getItem(languageKey);
      if ((saved === 'en' || saved === 'ko') && !document.cookie.split('; ').some(item => item.startsWith(languageKey + '='))) setLang(saved);
    } catch { /* Storage may be disabled. */ }
    function sync(event: StorageEvent) {
      if (event.key === languageKey && (event.newValue === 'en' || event.newValue === 'ko')) setLang(event.newValue);
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [setLang]);

  const value = useMemo(() => ({ lang, setLang, t: (english: string, korean: string) => lang === 'en' ? english : korean }), [lang, setLang]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useUiLanguage() {
  return useContext(LanguageContext);
}
