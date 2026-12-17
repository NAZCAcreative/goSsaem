'use client';

import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { useUiLanguage } from '@/lib/i18n/language';
import css from './MicGauge.module.css';

const KEY = 'gossaem-mic-gauge';
const watchers = new Set<() => void>();
const watch = (tell: () => void) => { watchers.add(tell); return () => { watchers.delete(tell); }; };
const read = () => window.localStorage.getItem(KEY) !== 'off';

/** Whether the microphone gauge is shown, and the switch that turns it on and off. The choice is kept, and shared by the gauge and its button. */
export function useMicGauge(): [boolean, () => void] {
  const shown = useSyncExternalStore(watch, read, () => true);
  return [shown, () => { window.localStorage.setItem(KEY, shown ? 'off' : 'on'); watchers.forEach(tell => tell()); }];
}

/**
 * How loud the own microphone is, as a bar at the left of the classroom: one sees that the others hear them without
 * hearing themselves back. Only the bar stands here; the button that turns it on and off is with the call's buttons below.
 */
export function MicGauge({ stream, on, beside }: { stream: MediaStream | null | undefined; /** The microphone is switched on. */ on: boolean;
  /** Hung at the left of the own picture, as tall as it is, and not at the room's edge. */ beside?: boolean }) {
  const { t } = useUiLanguage();
  const bar = useRef<HTMLSpanElement>(null);
  const [shown] = useMicGauge();
  const heard = shown && on && !!stream?.getAudioTracks().length;
  useEffect(() => {
    if (!heard || !stream) { if (bar.current) bar.current.style.height = '0%'; return; }
    const Audio = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Audio) return;
    const context = new Audio(), source = context.createMediaStreamSource(stream), analyser = context.createAnalyser();
    analyser.fftSize = 512; source.connect(analyser);
    const data = new Uint8Array(analyser.fftSize);
    let frame = 0;
    const tick = () => {
      analyser.getByteTimeDomainData(data);
      let peak = 0;
      for (const value of data) peak = Math.max(peak, Math.abs(value - 128));
      if (bar.current) bar.current.style.height = Math.min(100, Math.round(peak / 128 * 220)) + '%';
      frame = window.requestAnimationFrame(tick);
    };
    tick();
    return () => { window.cancelAnimationFrame(frame); source.disconnect(); void context.close().catch(() => {}); };
  }, [heard, stream]);
  if (!shown) return null;
  return <div className={css.gauge} data-beside={beside ? '' : undefined} data-mic-gauge="" role="img" aria-label={on ? t('Microphone level', '마이크 소리 크기') : t('Microphone off', '마이크 꺼짐')} data-off={!on || undefined}>
    <i><span ref={bar} /></i>{on ? <Mic size={16} aria-hidden /> : <MicOff size={16} aria-hidden />}
  </div>;
}
