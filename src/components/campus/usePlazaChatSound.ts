'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

const preferenceKey = 'gossaem-campus-chat-sound';

export function usePlazaChatSound() {
  const [enabled, setEnabled] = useState(true);
  const preference = useRef(true);
  const audio = useRef<AudioContext | null>(null);

  const unlock = useCallback(() => {
    if (!preference.current) return;
    const Audio = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Audio) return;
    try {
      const ctx = audio.current ??= new Audio();
      if (ctx.state !== 'running') void ctx.resume().catch(() => {});
    } catch { /* Chat also works on devices without audio output. */ }
  }, []);

  useEffect(() => {
    function update(value: string | null) {
      preference.current = value !== 'off';
      setEnabled(preference.current);
    }
    try { update(window.localStorage.getItem(preferenceKey)); } catch { /* Private storage may be unavailable. */ }
    const gesture = (event: Event) => { if (event.isTrusted) unlock(); };
    const sync = (event: StorageEvent) => {
      if (event.key === preferenceKey || event.key === null) update(event.newValue);
    };
    window.addEventListener('pointerup', gesture, true);
    window.addEventListener('keydown', gesture, true);
    window.addEventListener('click', gesture, true);
    window.addEventListener('storage', sync);
    if (navigator.userActivation?.hasBeenActive) unlock();
    return () => {
      window.removeEventListener('pointerup', gesture, true);
      window.removeEventListener('keydown', gesture, true);
      window.removeEventListener('click', gesture, true);
      window.removeEventListener('storage', sync);
      if (audio.current) void audio.current.close().catch(() => {});
      audio.current = null;
    };
  }, [unlock]);

  const toggle = useCallback(() => {
    preference.current = !preference.current;
    setEnabled(preference.current);
    try { window.localStorage.setItem(preferenceKey, preference.current ? 'on' : 'off'); } catch { /* Keep the session preference. */ }
    if (preference.current) unlock();
  }, [unlock]);

  const play = useCallback((incoming: boolean) => {
    const ctx = audio.current;
    if (!preference.current || !ctx || ctx.state !== 'running') return;
    const start = ctx.currentTime, end = start + (incoming ? .19 : .14);
    const note = ctx.createOscillator(), gain = ctx.createGain();
    note.type = 'sine';
    note.frequency.setValueAtTime(incoming ? 784 : 523.25, start);
    note.frequency.exponentialRampToValueAtTime(659.25, end);
    gain.gain.setValueAtTime(.0001, start);
    gain.gain.exponentialRampToValueAtTime(.09, start + .012);
    gain.gain.exponentialRampToValueAtTime(.0001, end);
    note.connect(gain);
    gain.connect(ctx.destination);
    note.onended = () => { note.disconnect(); gain.disconnect(); };
    note.start(start);
    note.stop(end);
  }, []);

  return { enabled, toggle, play };
}
