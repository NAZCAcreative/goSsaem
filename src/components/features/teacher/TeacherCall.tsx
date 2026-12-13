'use client';

import { useEffect, useRef } from 'react';
import { Mic, MicOff, PhoneOff, Video, VideoOff } from 'lucide-react';
import { useUiLanguage } from '@/lib/i18n/language';
import { teacherNickname } from '@/lib/i18n/teacher-format';
import { CALL_SEATS, type RoomCall } from './useRoomCall';
import css from './TeacherCall.module.css';

function Tile({ stream, name, own, mic, cam, waiting }: { stream?: MediaStream | null; name: string; own?: boolean; mic: boolean; cam: boolean; waiting?: boolean }) {
  const { t } = useUiLanguage();
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const element = video.current;
    if (!element || element.srcObject === (stream ?? null)) return;
    element.srcObject = stream ?? null;
    // Sound starts with the picture; a browser that holds it back starts it on the next press anywhere.
    if (stream) element.play().catch(() => window.addEventListener('pointerdown', () => { void element.play().catch(() => {}); }, { once: true }));
  }, [stream]);
  return <li className={css.tile} data-own={own ? '' : undefined}>
    {/* The teacher's own picture is silent here and mirrored, like a mirror. */}
    <video ref={video} autoPlay playsInline muted={own} hidden={!cam || !stream} />
    {(!cam || !stream) && <span className={css.face} aria-hidden>{Array.from(name)[0] ?? '쌤'}</span>}
    <span className={css.label}>
      {!mic && <MicOff size={13} aria-label={t('Microphone off', '마이크 꺼짐')} />}
      <span translate="no">{own ? t('Me', '나') : name}</span>
      {waiting && <small>{t('Connecting…', '연결 중…')}</small>}
    </span>
  </li>;
}

/** The faces of a call, floating over the top of the room, with the microphone, camera and leave buttons. */
export function TeacherCallPanel({ call }: { call: RoomCall }) {
  const { t } = useUiLanguage();
  if (call.phase !== 'on') return null;
  return <section className={css.panel} aria-label={t('Video call', '화상 대화')}>
    <ul className={css.tiles}>
      <Tile own stream={call.own} name={t('Me', '나')} mic={call.mic} cam={call.cam} />
      {call.parties.map(party => <Tile key={party.id} stream={party.stream} name={teacherNickname(party.name)} mic={party.mic} cam={party.cam}
        waiting={party.state !== 'connected'} />)}
    </ul>
    {!call.parties.length && <p className={css.alone}>{t('Waiting for another teacher to join. Up to ' + CALL_SEATS + ' can talk here.', '다른 선생님이 들어오기를 기다리고 있어요. ' + CALL_SEATS + '명까지 함께할 수 있어요.')}</p>}
    {call.notice === 'no-devices' && <p className={css.alone} role="status">{t('No camera or microphone could be used, so you can only watch and listen. Check the browser’s permission and join again.', '카메라와 마이크를 쓸 수 없어 보고 듣기만 할 수 있어요. 브라우저 권한을 확인하고 다시 참여해 주세요.')}</p>}
    <div className={css.controls}>
      <button type="button" onClick={() => call.toggle('mic')} disabled={!call.hasMic} aria-pressed={call.mic}>
        {call.mic ? <Mic size={18} aria-hidden /> : <MicOff size={18} aria-hidden />}{call.mic ? t('Mute', '마이크 끄기') : t('Unmute', '마이크 켜기')}</button>
      <button type="button" onClick={() => call.toggle('cam')} disabled={!call.hasCam} aria-pressed={call.cam}>
        {call.cam ? <Video size={18} aria-hidden /> : <VideoOff size={18} aria-hidden />}{call.cam ? t('Camera off', '카메라 끄기') : t('Camera on', '카메라 켜기')}</button>
      <button type="button" className={css.leave} onClick={call.leave}><PhoneOff size={18} aria-hidden />{t('Leave', '나가기')}</button>
    </div>
  </section>;
}

/** Why a call could not be joined or ended by itself. */
export function callNotice(call: RoomCall, t: (en: string, ko: string) => string) {
  if (call.phase !== 'off') return '';
  return call.notice === 'full' ? t('The call is full (' + CALL_SEATS + ' people).', '화상 대화가 가득 찼어요(' + CALL_SEATS + '명).')
    : call.notice === 'offline' ? t('Could not connect to the call. Please try again.', '화상 대화에 연결하지 못했어요. 다시 시도해 주세요.') : '';
}
