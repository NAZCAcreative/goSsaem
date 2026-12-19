'use client';

import { ScenePicker } from '@/components/features/teacher/ScenePicker';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { EyeOff, Mic, MicOff, ScanFace, Sparkles, Video, VideoOff, Wand2, X, Image as ImageIcon } from 'lucide-react';
import { GLOW_STEPS } from '@/components/features/teacher/camera-effects';
import { useUiLanguage } from '@/lib/i18n/language';
import { useSoloVideo } from './SoloRehearsal';
import css from './VideoSetup.module.css';

/**
 * Before the teacher's video starts: their own picture, seen by nobody else, and how they want to be seen in the
 * lesson (background blur, beauty filter, slimmer face, microphone and camera on or off). What is chosen here is kept
 * under the teacher's account, and the video that starts from here begins with it.
 */
export function VideoSetup({ owner, name, onStart, onClose }: { owner: string; name: string;
  /** Starts the video with the microphone and camera as they were left here. */ onStart: (want: { mic: boolean; cam: boolean }) => void; onClose: () => void }) {
  const { t } = useUiLanguage();
  const solo = useSoloVideo(true, owner);
  const dialog = useRef<HTMLDialogElement>(null), video = useRef<HTMLVideoElement>(null), level = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => { const element = dialog.current; if (!element) return; element.showModal(); return () => element.close(); }, []);
  const { picture, stream, mic, look } = solo;
  useEffect(() => { if (video.current && video.current.srcObject !== picture) video.current.srcObject = picture; }, [picture]);
  // How loud the microphone is, so the teacher sees they will be heard before anyone listens.
  useEffect(() => {
    const bar = level.current;
    if (!mic || !stream?.getAudioTracks().length) { if (bar) bar.style.width = '0%'; return; }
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
      if (level.current) level.current.style.width = Math.min(100, Math.round(peak / 128 * 220)) + '%';
      frame = window.requestAnimationFrame(tick);
    };
    tick();
    return () => { window.cancelAnimationFrame(frame); source.disconnect(); void context.close().catch(() => {}); };
  }, [mic, stream]);
  const noLook = !solo.hasCam || solo.lookBusy;
  const strengths = [t('Off', '끔'), t('Light', '약'), t('Medium', '중'), t('Strong', '강')].slice(0, GLOW_STEPS + 1);
  const status = solo.state === 'opening' ? t('Opening the camera and microphone…', '카메라와 마이크를 여는 중…')
    : solo.state === 'none' ? t('No camera or microphone could be used. Allow them for this site, or close another program using them, then press the camera or microphone button.', '카메라와 마이크를 쓸 수 없어요. 이 사이트의 카메라·마이크를 허용하거나 쓰고 있는 다른 프로그램을 닫고, 카메라나 마이크 버튼을 눌러 주세요.')
    : solo.lookRefused ? t('That effect could not start on this device.', '이 기기에서는 그 효과를 켤 수 없어요.')
    : solo.lookBusy ? t('Preparing the effect…', '효과를 준비하는 중…') : '';
  return <dialog ref={dialog} className={css.setup} aria-labelledby="video-setup-title" data-video-setup="" onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className={css.card}>
      <div className={css.head}>
        <div><h2 id="video-setup-title">{t('Get ready for video', '화상 준비')}</h2>
          <p>{t('Choose how you look, then start. It is kept for next time.', '보이는 모습을 고르고 시작하세요. 다음에도 그대로예요.')}</p></div>
        <button type="button" className={css.close} onClick={onClose} aria-label={t('Close', '닫기')} title={t('Close', '닫기')}><X size={20} aria-hidden /></button>
      </div>
      <div className={css.body}>
        <section className={css.preview} aria-label={t('Preview', '미리보기')}>
          <div className={css.picture} data-setup-picture="">
            <video ref={video} autoPlay playsInline muted hidden={!solo.cam} />
            {!solo.cam && <span className={css.face} aria-hidden translate="no">{name.trim() || '쌤'}</span>}
            <span className={css.private}><EyeOff size={14} aria-hidden />{t('Only you see this', '나만 보는 미리보기')}</span>
            {status && <span className={css.status} role="status">{status}</span>}
          </div>
          <div className={css.devices}>
            <button type="button" onClick={solo.flipMic} aria-pressed={solo.mic} data-setup-mic="" title={!solo.hasMic ? t('No microphone was found. Press to look for it again', '마이크를 찾지 못했어요. 누르면 다시 찾아요') : solo.mic ? t('Turn the microphone off', '마이크 끄기') : t('Turn the microphone on', '마이크 켜기')}>
              {solo.mic ? <Mic size={19} aria-hidden /> : <MicOff size={19} aria-hidden />}
              <span>{!solo.hasMic && solo.state !== 'opening' ? t('Find microphone', '마이크 찾기') : solo.mic ? t('Mic on', '마이크 켜짐') : t('Mic off', '마이크 꺼짐')}</span>
              <i className={css.level} aria-hidden><span ref={level} /></i></button>
            <button type="button" onClick={solo.flipCam} aria-pressed={solo.cam} data-setup-cam="" title={!solo.hasCam ? t('No camera was found. Press to look for it again', '카메라를 찾지 못했어요. 누르면 다시 찾아요') : solo.cam ? t('Turn the camera off', '카메라 끄기') : t('Turn the camera on', '카메라 켜기')}>
              {solo.cam ? <Video size={19} aria-hidden /> : <VideoOff size={19} aria-hidden />}
              <span>{!solo.hasCam && solo.state !== 'opening' ? t('Find camera', '카메라 찾기') : solo.cam ? t('Camera on', '카메라 켜짐') : t('Camera off', '카메라 꺼짐')}</span></button>
          </div>
        </section>
        <section className={css.options} aria-label={t('How you look', '보이는 모습')}>
          <button type="button" role="switch" aria-checked={look.blur} disabled={noLook} onClick={() => solo.setLook({ blur: !look.blur })} className={css.option} data-setup-look="blur">
            <span className={css.icon}><Sparkles size={20} aria-hidden /></span>
            <span className={css.words}><b>{t('Blur background', '배경 흐림')}</b><small>{t('Hides the room behind you', '내 뒤의 방이 보이지 않게 가려요')}</small></span>
            <span className={css.knob} aria-hidden /></button>
          <div className={css.option} data-on={look.scene ? '' : undefined} data-setup-look="scene">
            <span className={css.icon}><ImageIcon size={20} aria-hidden /></span>
            <span className={css.words}><b>{t('Background picture', '배경 화면')}</b><small>{t('Stand in front of a picture in place of your room', '내 방 대신 그림을 배경으로 써요')}</small></span>
            <span className={css.scenes}><ScenePicker value={look.scene} disabled={noLook} onPick={scene => solo.setLook({ scene })} /></span></div>
          <button type="button" role="switch" aria-checked={look.slim} disabled={noLook} onClick={() => solo.setLook({ slim: !look.slim })} className={css.option} data-setup-look="slim">
            <span className={css.icon}><ScanFace size={20} aria-hidden /></span>
            <span className={css.words}><b>{t('Slimmer face', '얼굴 갸름하게')}</b><small>{t('Cheeks and jaw a little slimmer', '볼과 턱선을 조금 갸름하게')}</small></span>
            <span className={css.knob} aria-hidden /></button>
          <div className={css.option} data-on={look.glow > 0 || undefined} data-setup-look="glow">
            <span className={css.icon}><Wand2 size={20} aria-hidden /></span>
            <span className={css.words}><b id="video-setup-glow">{t('Beauty filter', '뷰티 필터')}</b><small>{t('Smoother skin, brighter face', '피부를 곱게, 얼굴을 화사하게')}</small></span>
            <span className={css.steps} role="radiogroup" aria-labelledby="video-setup-glow">
              {strengths.map((word, step) => <button key={step} type="button" role="radio" aria-checked={look.glow === step} disabled={noLook} onClick={() => solo.setLook({ glow: step })}>{word}</button>)}
            </span></div>
        </section>
      </div>
      <div className={css.foot}>
        <p>{t('Once started, booked students who come in see you.', '시작하면 들어온 예약 학생에게 보여요.')}</p>
        <button type="button" className={css.cancel} onClick={onClose}>{t('Cancel', '취소')}</button>
        <button type="button" className={css.start} disabled={solo.state === 'opening' || solo.lookBusy} onClick={() => onStart({ mic: solo.mic, cam: solo.cam })} data-setup-start="">
          <Video size={18} aria-hidden />{t('Start video', '화상 시작')}</button>
      </div>
    </div>
  </dialog>;
}
