'use client';

import { isCameraScene } from '@/components/features/teacher/camera-scenes';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Gauge, Mic, MicOff, ScanFace, Sparkles, Users, Video, VideoOff, Wand2, X } from 'lucide-react';
import { GLOW_STEPS, type CameraEffects } from '@/components/features/teacher/camera-effects';
import { useUiLanguage } from '@/lib/i18n/language';
import { MicGauge, useMicGauge } from './MicGauge';
import css from './SoloRehearsal.module.css';

/**
 * The teacher's own camera and microphone before the lesson is opened. Nothing is sent anywhere and no student can
 * join. While `active` the devices are open; they are let go when it ends.
 */
type Look = { blur: boolean; glow: number; slim: boolean; /** A painted picture behind the person, or '' for their own room. */ scene: string };
const PLAIN: Look = { blur: false, glow: 0, slim: false, scene: '' };

export function useSoloVideo(active: boolean, owner = '') {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cam, setCam] = useState(true), [mic, setMic] = useState(true);
  const [state, setState] = useState<'opening' | 'on' | 'none'>('opening');
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (!active) return;
    let live = true, got: MediaStream | null = null;
    const open = async () => {
      const media = navigator.mediaDevices;
      if (!media?.getUserMedia) { setState('none'); return; }
      setState('opening');
      // Both at once; if one of them is missing or refused, the other alone.
      const found = await media.getUserMedia({ video: true, audio: true }).catch(() => media.getUserMedia({ video: true }).catch(() => media.getUserMedia({ audio: true }).catch(() => null)));
      if (!live) { found?.getTracks().forEach(track => track.stop()); return; }
      got = found; setStream(found); setState(found ? 'on' : 'none');
    };
    void open();
    return () => { live = false; got?.getTracks().forEach(track => track.stop()); setStream(null); };
  }, [active, turn]);
  const hasCam = !!stream?.getVideoTracks().length, hasMic = !!stream?.getAudioTracks().length;
  useEffect(() => { stream?.getVideoTracks().forEach(track => { track.enabled = cam; }); }, [stream, cam]);
  useEffect(() => { stream?.getAudioTracks().forEach(track => { track.enabled = mic; }); }, [stream, mic]);
  // How the teacher likes to be seen: background blur, slimmer face, beauty filter. Drawn in this browser, as in a
  // lesson, and kept under the same name, so the lesson opened from here starts with the same look.
  const kept = 'gossaem-call-look-' + owner;
  const [look, setLook] = useState<Look>(PLAIN), [drawn, setDrawn] = useState<MediaStreamTrack | null>(null), [busy, setBusy] = useState(false), [refused, setRefused] = useState(false);
  const fx = useRef<CameraEffects | null>(null), lookNow = useRef<Look>(PLAIN), turnOf = useRef(0);
  const dress = useCallback(async (next: Look, keep = true) => {
    const camera = stream?.getVideoTracks()[0], mine = turnOf.current;
    if (!camera) return;
    const settle = (now: Look) => { lookNow.current = now; setLook(now); if (keep && owner) { try { localStorage.setItem(kept, JSON.stringify(now)); } catch { /* Kept for now only. */ } } };
    if (!next.blur && !next.glow && !next.slim && !next.scene) { fx.current?.stop(); fx.current = null; setDrawn(null); settle(PLAIN); return; }
    setBusy(true); setRefused(false);
    try {
      const made = fx.current ?? await (await import('@/components/features/teacher/camera-effects')).cameraEffects(camera);
      if (mine !== turnOf.current) { made.stop(); return; }
      fx.current = made;
      await made.set(next);
      if (mine !== turnOf.current) return;
      setDrawn(made.track); settle(next);
    } catch {
      // The effect could not start on this device: whatever was on before stays.
      if (mine !== turnOf.current) return;
      setRefused(true);
      const before = lookNow.current;
      if (fx.current && (before.blur || before.glow || before.slim || before.scene)) await fx.current.set(before).catch(() => {});
      else { fx.current?.stop(); fx.current = null; setDrawn(null); }
    } finally { if (mine === turnOf.current) setBusy(false); }
  }, [stream, owner, kept]);
  // A newly opened camera is dressed as it was the last time; a closed one lets the drawing go.
  useEffect(() => {
    const mine = ++turnOf.current;
    lookNow.current = PLAIN; setLook(PLAIN); setDrawn(null); setBusy(false); setRefused(false);
    if (stream?.getVideoTracks().length && owner) {
      try {
        const saved = JSON.parse(localStorage.getItem(kept) ?? 'null') as { blur?: unknown; glow?: unknown; slim?: unknown; scene?: unknown } | null;
        const scene = isCameraScene(saved?.scene) ? saved.scene : '';
        const next = { blur: saved?.blur === true && !scene, glow: Math.max(0, Math.min(GLOW_STEPS, Math.round(Number(saved?.glow) || 0))), slim: saved?.slim === true, scene };
        if (next.blur || next.glow || next.slim || next.scene) void dress(next, false);
      } catch { /* Nothing kept: the plain picture. */ }
    }
    const turns = turnOf, drawing = fx;
    return () => { if (mine === turns.current) turns.current++; drawing.current?.stop(); drawing.current = null; };
  }, [stream]); // eslint-disable-line react-hooks/exhaustive-deps -- only a new camera starts this over
  const picture = useMemo(() => drawn && stream ? new MediaStream([drawn, ...stream.getAudioTracks()]) : stream, [drawn, stream]);
  const flipLook = (kind: 'blur' | 'slim' | 'glow') => { if (busy || !hasCam) return; const now = lookNow.current; void dress(kind === 'glow' ? { ...now, glow: (now.glow + 1) % (GLOW_STEPS + 1) } : { ...now, [kind]: !now[kind], ...(kind === 'blur' && !now.blur ? { scene: '' } : {}) }); };
  // A missing device is looked for again by its own button, as in a lesson.
  /** Sets one or more of the effects outright, for a switch or a choice of strength. */
  // A scene and the blur both hide the room: choosing one lets the other go.
  const setLookTo = (part: Partial<Look>) => { if (busy || !hasCam) return; void dress({ ...lookNow.current, ...part, ...(part.scene ? { blur: false } : part.blur ? { scene: '' } : {}) }); };
  return { stream, picture, look, lookBusy: busy, lookRefused: refused, flipLook, setLook: setLookTo, state, hasCam, hasMic, cam: cam && hasCam, mic: mic && hasMic,
    flipMic: () => { if (hasMic) setMic(now => !now); else setTurn(now => now + 1); }, flipCam: () => { if (hasCam) setCam(now => !now); else setTurn(now => now + 1); } };
}
export type SoloVideo = ReturnType<typeof useSoloVideo>;

/** In the room: the picture at the top right, where the teacher's stands in a lesson, the microphone gauge at its left and its buttons right under it. */
export function SoloPicture({ solo, name, onEnd, onShow }: { solo: SoloVideo; name: string; onEnd: () => void;
  /** Opens the video classroom with the camera and microphone as they are now. Absent when the lesson cannot be opened. */ onShow?: () => void }) {
  const { t } = useUiLanguage();
  const video = useRef<HTMLVideoElement>(null), [shape, setShape] = useState<number>();
  const { stream, picture } = solo;
  useEffect(() => { if (video.current && video.current.srcObject !== picture) video.current.srcObject = picture; }, [picture]);
  return <section className={css.solo} data-solo-rehearsal="" aria-label={t('My video', '내 화상')}>
    <div className={css.frame} style={solo.cam && shape ? { '--shape': String(shape) } as React.CSSProperties : undefined}>
    <div className={css.hold}><MicGauge stream={stream} on={solo.mic} beside />
    <div className={css.picture} data-solo-picture="" style={solo.cam && shape ? { '--shape': String(shape) } as React.CSSProperties : undefined}>
      <video ref={video} autoPlay playsInline muted hidden={!solo.cam} onLoadedMetadata={event => { const el = event.currentTarget; setShape(el.videoWidth && el.videoHeight ? el.videoWidth / el.videoHeight : undefined); }} />
      {!solo.cam && <span className={css.face} data-face-name="" aria-hidden translate="no">{name.trim() || '쌤'}</span>}
      <span className={css.name} translate="no">{name}</span>
      <span className={css.note} role="status">{solo.state === 'opening' ? t('Opening the camera and microphone…', '카메라와 마이크를 여는 중…')
        : solo.state === 'none' ? t('No camera or microphone could be used. Allow them for this site, or close another program using them, then press a button below.', '카메라와 마이크를 쓸 수 없어요. 이 사이트의 카메라·마이크를 허용하거나 쓰고 있는 다른 프로그램을 닫고, 아래 버튼을 눌러 주세요.')
        : solo.lookRefused ? t('That effect could not start on this device.', '이 기기에서는 그 효과를 켤 수 없어요.')
        : t('Only you see and hear this until the lesson is opened', '수업을 열기 전에는 나에게만 보이고 들려요')}</span>
    </div></div>
    <div className={css.under} data-solo-buttons=""><SoloButtons solo={solo} onEnd={onEnd} onShow={onShow} /></div>
    </div>
  </section>;
}

/** Under the picture: the gauge's switch, microphone and camera; then showing it to the students, and ending it. */
function SoloButtons({ solo, onEnd, onShow }: { solo: SoloVideo; onEnd: () => void; onShow?: () => void }) {
  const { t } = useUiLanguage();
  const [gauge, flipGauge] = useMicGauge();
  return <>
    <button type="button" onClick={flipGauge} aria-pressed={gauge} data-mic-gauge-toggle="" title={gauge ? t('Hide the microphone gauge', '마이크 게이지 끄기') : t('Show the microphone gauge', '마이크 게이지 켜기')}>
      <Gauge size={17} aria-hidden /><span>{gauge ? t('Gauge on', '게이지 켜짐') : t('Gauge off', '게이지 꺼짐')}</span></button>
    <button type="button" onClick={solo.flipMic} aria-pressed={solo.mic} data-self-mic="" title={!solo.hasMic ? t('No microphone was found. Press to look for it again', '마이크를 찾지 못했어요. 누르면 다시 찾아요') : solo.mic ? t('Turn the microphone off', '마이크 끄기') : t('Turn the microphone on', '마이크 켜기')}>
      {solo.mic ? <Mic size={17} aria-hidden /> : <MicOff size={17} aria-hidden />}<span>{solo.mic ? t('Mic on', '마이크 켜짐') : t('Mic off', '마이크 꺼짐')}</span></button>
    <button type="button" onClick={solo.flipCam} aria-pressed={solo.cam} data-self-cam="" title={!solo.hasCam ? t('No camera was found. Press to look for it again', '카메라를 찾지 못했어요. 누르면 다시 찾아요') : solo.cam ? t('Turn the camera off', '카메라 끄기') : t('Turn the camera on', '카메라 켜기')}>
      {solo.cam ? <Video size={17} aria-hidden /> : <VideoOff size={17} aria-hidden />}<span>{solo.cam ? t('Camera on', '카메라 켜짐') : t('Camera off', '카메라 꺼짐')}</span></button>
    {/* How the teacher is drawn, as in a lesson: what is chosen here is how the students see them when the lesson opens. */}
    <button type="button" onClick={() => solo.flipLook('blur')} disabled={!solo.hasCam || solo.lookBusy} aria-pressed={solo.look.blur} data-solo-look="blur" title={t('Blur my background', '내 배경 흐리게')}>
      <Sparkles size={17} aria-hidden /><span>{solo.lookBusy ? t('Preparing…', '준비 중…') : t('Background blur', '배경 흐림')}</span></button>
    <button type="button" onClick={() => solo.flipLook('slim')} disabled={!solo.hasCam || solo.lookBusy} aria-pressed={solo.look.slim} data-solo-look="slim" title={t('Draw my cheeks and jaw a little slimmer', '볼과 턱선을 조금 갸름하게')}>
      <ScanFace size={17} aria-hidden /><span>{t('Slimmer face', '얼굴 갸름하게')}</span></button>
    <button type="button" onClick={() => solo.flipLook('glow')} disabled={!solo.hasCam || solo.lookBusy} aria-pressed={solo.look.glow > 0} data-solo-look="glow" title={t('Beauty filter: smoother skin and a brighter face. Press to change its strength', '뷰티 필터: 피부를 곱게, 얼굴을 화사하게. 누를 때마다 세기가 바뀌어요')}>
      <Wand2 size={17} aria-hidden /><span>{solo.look.glow ? t('Beauty ' + solo.look.glow, '뷰티 ' + ['', '약', '중', '강'][solo.look.glow]) : t('Beauty', '뷰티')}</span></button>
    {onShow && <button type="button" onClick={onShow} data-solo-show="" data-show="" title={t('Open the video classroom now with this camera and microphone, so the booked students can come in and see you', '지금 이 카메라와 마이크 그대로 화상 교실을 열어요. 예약한 학생이 들어와 선생님을 볼 수 있어요')}><Users size={17} aria-hidden /><span>{t('Show to students', '학생들에게 보이기')}</span></button>}
    <button type="button" onClick={onEnd} data-solo-end="" data-end=""><X size={17} aria-hidden /><span>{t('End video', '화상 끝내기')}</span></button>
  </>;
}
