'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { Flag, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { saveStudentFlag } from '@/app/(main)/student/profile/edit/actions';
import { ProfileFlagPicker } from '@/components/features/ProfileFlagPicker';
import { getStudentProfileForEdit } from '@/lib/queries/studentProfile';
import { flagMode, isCountryCode, suggestedCountry, type FlagMode } from '@/lib/profile-flag';
import { useAuthStore } from '@/stores/auth-store';
import styles from './PlazaChat.module.css';

function FlagDialog({ owner, close }: { owner: string; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [attempt, retry] = useState(0);
  const [name, setName] = useState('');
  const [mode, setMode] = useState<FlagMode>('country');
  const [country, setCountry] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => {
    let active = true;
    setState('loading');
    getStudentProfileForEdit(owner).then(profile => {
      if (!active) return;
      setName(profile.name);
      setMode(flagMode(profile.displayFlag));
      setCountry(profile.country ?? (isCountryCode(profile.displayFlag) ? profile.displayFlag :
        profile.displayFlag ? '' : suggestedCountry(navigator.languages)));
      setState('ready');
    }).catch(() => { if (active) setState('unavailable'); });
    return () => { active = false; };
  }, [owner, attempt]);

  async function save() {
    if (busy || (mode === 'country' && !country)) return;
    setBusy(true);
    setError('');
    try {
      const flag = await saveStudentFlag(owner, mode, country || null);
      if (!flag) throw new Error('Flag save failed');
      useAuthStore.setState(state => state.user?.id === owner ? { user: { ...state.user, displayFlag: flag } } : {});
      dialog.current?.close();
    } catch {
      setError('국기를 저장하지 못했어요. 다시 시도해 주세요.');
      setBusy(false);
    }
  }

  return <UiCopy><dialog ref={dialog} className={styles.flagDialog} aria-label="내 국기 설정" onClose={close}
    onCancel={event => { if (busy) event.preventDefault(); }}>
    <div className={styles.flagHeading}><h3>내 국기 설정</h3>
      <button type="button" aria-label="국기 설정 닫기" disabled={busy} onClick={() => dialog.current?.close()}><X size={19} /></button></div>
    {state === 'loading' ? <p role="status">국기를 불러오는 중…</p>
      : state === 'unavailable' ? <div role="alert">국기를 불러오지 못했어요. <button type="button" onClick={() => retry(attempt + 1)}>다시 시도</button></div>
      : <form onSubmit={event => { event.preventDefault(); void save(); }}>
        <ProfileFlagPicker name={name} mode={mode} country={country} onMode={setMode} onCountry={setCountry} disabled={busy} />
        {error && <p className={styles.error} role="alert">{error}</p>}
        <button type="submit" disabled={busy || (mode === 'country' && !country)}>{busy ? '저장 중…' : '국기 저장'}</button>
      </form>}
  </dialog></UiCopy>;
}

export function PlazaFlagSettings({ owner }: { owner: string }) {
  const [open, setOpen] = useState(false);
  return <UiCopy><>
    <button type="button" className={styles.flagButton} aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <Flag size={15} aria-hidden />내 국기
    </button>
    {open && <FlagDialog owner={owner} close={() => setOpen(false)} />}
  </></UiCopy>;
}
