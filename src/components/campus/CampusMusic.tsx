'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Music, Pause, Play, RotateCcw, SkipBack, SkipForward, Volume2, VolumeX, X } from 'lucide-react';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import { campusMusic, MAP_MUSIC, MUSIC_INITIAL, MUSIC_TRACKS, type MusicMap } from '@/lib/campus/campus-music';
import hud from './CampusHud.module.css';
import css from './CampusMusic.module.css';

/**
 * Plays the map's background music and gives the header a button that opens the music player.
 * Put one in each map's top bar; `className` is the bar's icon-button style.
 * `floating`: for a phone, where the bar is full, the button stands above the map tools and the player opens upwards.
 */
export function CampusMusic({ map, className, floating }: { map: MusicMap; className: string; floating?: boolean }) {
  const { t } = useSchoolLanguage();
  const music = useSyncExternalStore(campusMusic.subscribe, campusMusic.snapshot, () => MUSIC_INITIAL);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  useEffect(() => { campusMusic.enter(map); return () => campusMusic.leave(map); }, [map]);
  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !root.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener('pointerdown', close); window.addEventListener('keydown', close);
    return () => { window.removeEventListener('pointerdown', close); window.removeEventListener('keydown', close); };
  }, [open]);

  const sounding = music.enabled && !music.waiting;
  const current = MUSIC_TRACKS.find(track => track.id === music.track), usual = MAP_MUSIC[map];
  const label = t('Background music', '배경 음악');
  return <span ref={root} className={css.root + (floating ? ' ' + css.floating : '')} data-campus-music={sounding ? 'on' : music.enabled ? 'waiting' : 'off'} data-music-track={music.track ?? ''}>
    <button type="button" className={className + ' ' + css.button} onClick={() => setOpen(value => !value)} aria-expanded={open} aria-haspopup="dialog"
      aria-label={label} title={label} data-open-music="">
      {music.enabled ? <Music size={18} aria-hidden /> : <VolumeX size={18} aria-hidden />}
      {sounding && <i className={css.beat} aria-hidden="true"><b /><b /><b /></i>}
    </button>
    {open && <section className={hud.panel + ' ' + css.player} role="dialog" aria-label={label} data-music-player="">
      <header className={css.head}>
        <span><Music size={16} aria-hidden />{label}</span>
        <button type="button" className={css.tool} onClick={() => setOpen(false)} aria-label={t('Close', '닫기')}><X size={17} aria-hidden /></button>
      </header>
      <div className={css.now}>
        <small>{music.waiting ? t('Tap play to start the music', '재생을 누르면 음악이 시작돼요') : sounding ? t('Now playing', '지금 나오는 곡') : t('Music is off', '음악이 꺼져 있어요')}</small>
        <strong translate="no" data-music-title="">{current?.title ?? '—'}</strong>
      </div>
      <div className={css.controls}>
        <button type="button" className={css.tool} onClick={() => campusMusic.step(-1)} aria-label={t('Previous tune', '이전 곡')} title={t('Previous tune', '이전 곡')}><SkipBack size={18} aria-hidden /></button>
        <button type="button" className={css.play} onClick={() => campusMusic.toggle()} aria-pressed={sounding} data-music-toggle=""
          aria-label={sounding ? t('Pause the music', '음악 멈추기') : t('Play the music', '음악 재생')} title={sounding ? t('Pause the music', '음악 멈추기') : t('Play the music', '음악 재생')}>
          {sounding ? <Pause size={20} aria-hidden /> : <Play size={20} aria-hidden />}</button>
        <button type="button" className={css.tool} onClick={() => campusMusic.step(1)} aria-label={t('Next tune', '다음 곡')} title={t('Next tune', '다음 곡')}><SkipForward size={18} aria-hidden /></button>
        <label className={css.volume}>
          {music.volume > 0 ? <Volume2 size={17} aria-hidden /> : <VolumeX size={17} aria-hidden />}
          <input type="range" min={0} max={100} step={5} value={Math.round(music.volume * 100)} aria-label={t('Volume', '음량')} data-music-volume=""
            onChange={event => campusMusic.setVolume(Number(event.target.value) / 100)} />
        </label>
      </div>
      <div className={css.listHead}>
        <span>{t('Music for this place', '이 장소의 음악')}</span>
        {music.track !== usual && <button type="button" className={hud.ghost} onClick={() => campusMusic.choose(usual)} data-music-reset="">
          <RotateCcw size={13} aria-hidden />{t('Back to the usual tune', '기본 곡으로')}</button>}
      </div>
      <ul className={css.list}>{MUSIC_TRACKS.map(track => <li key={track.id}>
        <button type="button" aria-pressed={track.id === music.track} onClick={() => campusMusic.choose(track.id)} data-music-choice={track.id}>
          <span translate="no">{track.title}</span>
          {track.id === usual && <small>{t('Usual', '기본')}</small>}
        </button>
      </li>)}</ul>
      <p className={css.note}>{t('Your choice is kept for this place on this device.', '고른 곡은 이 기기에서 장소별로 기억돼요.')}</p>
    </section>}
  </span>;
}
