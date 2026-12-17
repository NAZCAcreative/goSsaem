'use client';

import { useEffect, useRef, useState } from 'react';
import { Gauge, Mic, MicOff, Users, Video, VideoOff, X } from 'lucide-react';
import { useUiLanguage } from '@/lib/i18n/language';
import { MicGauge, useMicGauge } from './MicGauge';
import css from './SoloRehearsal.module.css';

/**
 * The teacher's own camera and microphone before the lesson is opened. Nothing is sent anywhere and no student can
 * join. While `active` the devices are open; they are let go when it ends.
 */
export function useSoloVideo(active: boolean) {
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
  // A missing device is looked for again by its own button, as in a lesson.
  return { stream, state, hasCam, hasMic, cam: cam && hasCam, mic: mic && hasMic,
    flipMic: () => { if (hasMic) setMic(now => !now); else setTurn(now => now + 1); }, flipCam: () => { if (hasCam) setCam(now => !now); else setTurn(now => now + 1); } };
}
export type SoloVideo = ReturnType<typeof useSoloVideo>;

/** In the room: the picture at the top right, where the teacher's stands in a lesson, the microphone gauge at its left and its buttons right under it. */
export function SoloPicture({ solo, name, onEnd, onShow }: { solo: SoloVideo; name: string; onEnd: () => void;
  /** Opens the video classroom with the camera and microphone as they are now. Absent when the lesson cannot be opened. */ onShow?: () => void }) {
  const { t } = useUiLanguage();
  const video = useRef<HTMLVideoElement>(null), [shape, setShape] = useState<number>();
  const { stream } = solo;
  useEffect(() => { if (video.current && video.current.srcObject !== stream) video.current.srcObject = stream; }, [stream]);
  return <section className={css.solo} data-solo-rehearsal="" aria-label={t('My video', '내 화상')}>
    <div className={css.frame} style={solo.cam && shape ? { '--shape': String(shape) } as React.CSSProperties : undefined}>
    <div className={css.hold}><MicGauge stream={stream} on={solo.mic} beside />
    <div className={css.picture} data-solo-picture="" style={solo.cam && shape ? { '--shape': String(shape) } as React.CSSProperties : undefined}>
      <video ref={video} autoPlay playsInline muted hidden={!solo.cam} onLoadedMetadata={event => { const el = event.currentTarget; setShape(el.videoWidth && el.videoHeight ? el.videoWidth / el.videoHeight : undefined); }} />
      {!solo.cam && <span className={css.face} aria-hidden>{Array.from(name)[0] ?? '쌤'}</span>}
      <span className={css.name} translate="no">{name}</span>
      <span className={css.note} role="status">{solo.state === 'opening' ? t('Opening the camera and microphone…', '카메라와 마이크를 여는 중…')
        : solo.state === 'none' ? t('No camera or microphone could be used. Allow them for this site, or close another program using them, then press a button below.', '카메라와 마이크를 쓸 수 없어요. 이 사이트의 카메라·마이크를 허용하거나 쓰고 있는 다른 프로그램을 닫고, 아래 버튼을 눌러 주세요.')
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
    {onShow && <button type="button" onClick={onShow} data-solo-show="" data-show="" title={t('Open the video classroom now with this camera and microphone, so the booked students can come in and see you', '지금 이 카메라와 마이크 그대로 화상 교실을 열어요. 예약한 학생이 들어와 선생님을 볼 수 있어요')}><Users size={17} aria-hidden /><span>{t('Show to students', '학생들에게 보이기')}</span></button>}
    <button type="button" onClick={onEnd} data-solo-end="" data-end=""><X size={17} aria-hidden /><span>{t('End video', '화상 끝내기')}</span></button>
  </>;
}
