'use client';

import { useRef } from 'react';
import { Play, X } from 'lucide-react';
import { useSchoolLanguage } from '@/components/school/SchoolUI';

/** A teacher's one-minute introduction, played in a small window over the list it was opened from. */
export function IntroVideoButton({ url, name, className = '' }: { url?: string | null; name: string; className?: string }) {
  const { t } = useSchoolLanguage();
  const dialog = useRef<HTMLDialogElement>(null), video = useRef<HTMLVideoElement>(null);
  if (!url || !/^https:\/\//i.test(url)) return null;
  const close = () => { video.current?.pause(); dialog.current?.close(); };
  return <>
    <button type="button" data-intro-video="" onClick={event => { event.preventDefault(); event.stopPropagation(); dialog.current?.showModal(); void video.current?.play().catch(() => {}); }}
      className={'relative z-20 inline-flex min-h-11 items-center gap-1.5 rounded-full border border-primary/40 bg-white px-3.5 text-xs font-semibold text-primary hover:bg-primary/5 ' + className}>
      <Play size={14} aria-hidden fill="currentColor" />{t('Intro video', '소개 영상')}
    </button>
    <dialog ref={dialog} onClose={() => video.current?.pause()} onClick={event => { if (event.target === dialog.current) close(); }}
      aria-label={t(name + ' — introduction video', name + ' 쌤 소개 영상')}
      className="m-auto w-[min(720px,calc(100%-24px))] overflow-hidden rounded-2xl border-0 bg-black p-0 shadow-2xl backdrop:bg-black/60">
      <div className="flex items-center justify-between gap-3 bg-white px-4 py-2">
        <p translate="no" className="min-w-0 truncate text-sm font-bold text-on-surface">{name}</p>
        <button type="button" onClick={close} aria-label={t('Close the video', '영상 닫기')} className="grid h-11 w-11 place-items-center rounded-full text-on-surface hover:bg-surface-container"><X size={20} aria-hidden /></button>
      </div>
      <video ref={video} controls playsInline preload="none" src={url} className="block max-h-[70dvh] w-full bg-black" />
    </dialog>
  </>;
}
