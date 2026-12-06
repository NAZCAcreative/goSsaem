'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { CampusAnimalSpecies } from '@/lib/campus/campus-animals';

const preferenceKey = 'gossaem-campus-chat-sound';

type AnimalNote = {
  wave: OscillatorType; from: number; to: number; crest?: number;
  delay: number; length: number; volume: number;
};
const animalNotes: Record<CampusAnimalSpecies, readonly AnimalNote[]> = {
  bird: [
    { wave: 'sine', from: 1740, to: 2560, delay: 0, length: .09, volume: .028 },
    { wave: 'sine', from: 2120, to: 2870, delay: .14, length: .115, volume: .024 },
  ],
  cat: [{ wave: 'triangle', from: 115, to: 95, delay: 0, length: .54, volume: .066 }],
  dog: [{ wave: 'triangle', from: 390, crest: 665, to: 310, delay: 0, length: .19, volume: .045 }],
};

function playAnimal(ctx: AudioContext, species: CampusAnimalSpecies) {
  for (const { wave, from, to, crest, delay, length, volume } of animalNotes[species]) {
    const start = ctx.currentTime + delay, end = start + length;
    const voice = ctx.createOscillator(), gain = ctx.createGain();
    voice.type = wave;
    voice.frequency.setValueAtTime(from, start);
    if (crest) voice.frequency.exponentialRampToValueAtTime(crest, start + length * .32);
    voice.frequency.exponentialRampToValueAtTime(to, end);
    if (species === 'cat') {
      // A soft, pulsing envelope gives the low note the texture of a purr.
      const envelope = Float32Array.from({ length: 192 }, (_, i) => {
        const t = i / 191;
        const swell = Math.min(1, t / .14, (1 - t) / .32);
        return volume * swell * (.6 - .4 * Math.cos(2 * Math.PI * 24 * length * t));
      });
      gain.gain.setValueCurveAtTime(envelope, start, length);
    } else {
      gain.gain.setValueAtTime(.0001, start);
      gain.gain.exponentialRampToValueAtTime(volume, start + .015);
      gain.gain.exponentialRampToValueAtTime(.0001, end);
    }
    voice.connect(gain); gain.connect(ctx.destination);
    voice.onended = () => { voice.disconnect(); gain.disconnect(); };
    voice.start(start); voice.stop(end);
  }
}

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
    // Your own hop: a quick springy rise, then a soft tap when the feet land. Follows the chat sound switch.
    function jump() {
      const ctx = audio.current;
      if (!preference.current || !ctx || ctx.state !== 'running') return;
      for (const [from, to, delay, length, peak] of [[330, 760, 0, .17, .05], [150, 95, .47, .07, .045]]) {
        const start = ctx.currentTime + delay, end = start + length;
        const note = ctx.createOscillator(), gain = ctx.createGain();
        note.type = 'sine';
        note.frequency.setValueAtTime(from, start);
        note.frequency.exponentialRampToValueAtTime(to, end);
        gain.gain.setValueAtTime(.0001, start);
        gain.gain.exponentialRampToValueAtTime(peak, start + .012);
        gain.gain.exponentialRampToValueAtTime(.0001, end);
        note.connect(gain); gain.connect(ctx.destination);
        note.onended = () => { note.disconnect(); gain.disconnect(); };
        note.start(start); note.stop(end);
      }
    }
    let lastGreeting = -Infinity;
    function animalGreeting(event: Event) {
      const species: unknown = (event as CustomEvent).detail;
      if (species !== 'cat' && species !== 'dog' && species !== 'bird') return;
      const ctx = audio.current, now = performance.now();
      if (!preference.current || document.hidden || !ctx || now - lastGreeting < 1100) return;
      lastGreeting = now;
      if (ctx.state === 'running') playAnimal(ctx, species);
      else {
        // The first tap can reach the actor before the audio context has finished unlocking.
        void ctx.resume().then(() => {
          if (ctx === audio.current && ctx.state === 'running' && preference.current && !document.hidden && performance.now() - now < 600) playAnimal(ctx, species);
        }).catch(() => {});
      }
    }
    const gesture = (event: Event) => { if (event.isTrusted) unlock(); };
    const sync = (event: StorageEvent) => {
      if (event.key === preferenceKey || event.key === null) update(event.newValue);
    };
    window.addEventListener('pointerup', gesture, true);
    window.addEventListener('keydown', gesture, true);
    window.addEventListener('click', gesture, true);
    window.addEventListener('storage', sync);
    window.addEventListener('campus-jump', jump);
    window.addEventListener('campus-animal-greeting', animalGreeting);
    if (navigator.userActivation?.hasBeenActive) unlock();
    return () => {
      window.removeEventListener('pointerup', gesture, true);
      window.removeEventListener('keydown', gesture, true);
      window.removeEventListener('click', gesture, true);
      window.removeEventListener('storage', sync);
      window.removeEventListener('campus-jump', jump);
      window.removeEventListener('campus-animal-greeting', animalGreeting);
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

  // A busy chat must not turn into a row of bells: a chime at most every 2.5 s, and once four
  // messages have arrived within ten seconds, a softer one at most every 8 s. Hidden tabs stay silent.
  const arrivals = useRef<number[]>([]), lastChime = useRef(0);
  const play = useCallback((incoming: boolean) => {
    const ctx = audio.current;
    if (!preference.current || !ctx || ctx.state !== 'running') return;
    let volume = 1;
    if (incoming) {
      if (document.hidden) return;
      const now = performance.now();
      arrivals.current = arrivals.current.filter(time => now - time < 10_000);
      arrivals.current.push(now);
      const busy = arrivals.current.length >= 4;
      if (lastChime.current && now - lastChime.current < (busy ? 8000 : 2500)) return;
      lastChime.current = now;
      if (busy) volume = .45;
    }
    // Arriving: two bright bell notes rising a fourth, like a drop of water. Sending: one soft, short blip.
    const notes: [number, number, number, number][] = incoming ? [[1318.5, 0, .34, .055], [1760, .075, .42, .05]] : [[987.8, 0, .11, .035]];
    for (const [pitch, delay, length, peak] of notes) {
      const start = ctx.currentTime + delay, end = start + length;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(.0001, start);
      gain.gain.exponentialRampToValueAtTime(peak * volume, start + .008);
      gain.gain.exponentialRampToValueAtTime(.0001, end);
      gain.connect(ctx.destination);
      // The octave above, much quieter, gives the note its sparkle.
      for (const [ratio, level] of [[1, 1], [2, .22]]) {
        const note = ctx.createOscillator(), part = ctx.createGain();
        note.type = 'sine';
        note.frequency.setValueAtTime(pitch * ratio, start);
        if (!incoming) note.frequency.exponentialRampToValueAtTime(pitch * ratio * 1.19, end);
        part.gain.value = level;
        note.connect(part); part.connect(gain);
        note.onended = () => { note.disconnect(); part.disconnect(); if (ratio === 2) gain.disconnect(); };
        note.start(start); note.stop(end);
      }
    }
  }, []);

  return { enabled, toggle, play };
}
