'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronRight, ChevronLeft, Hand, Maximize2, Mic, MicOff, MonitorUp, PhoneOff, Smile, Sparkles, Video, VideoOff } from 'lucide-react';
import { useUiLanguage } from '@/lib/i18n/language';
import { teacherNickname } from '@/lib/i18n/teacher-format';
import { CALL_REACTIONS, CALL_SEATS, OWN, type RoomCall } from './useRoomCall';
import css from './TeacherCall.module.css';

type Face = { id: string; name: string; stream?: MediaStream | null; mic: boolean; cam: boolean; screen: boolean; hand: boolean; waiting: boolean };
/** Everyone in the call as tiles: the teacher first, then the others in the order they joined. */
function facesOf(call: RoomCall, me: string): Face[] {
  return [{ id: OWN, name: me, stream: call.own, mic: call.mic, cam: call.cam, screen: call.screen, hand: call.hand, waiting: false },
    ...call.parties.map(party => ({ ...party, name: teacherNickname(party.name), waiting: party.state !== 'connected' }))];
}

function Tile({ face, call, large, onPick }: { face: Face; call: RoomCall; large?: boolean; onPick?: (id: string) => void }) {
  const { t } = useUiLanguage();
  const video = useRef<HTMLVideoElement>(null);
  const own = face.id === OWN, seen = !!face.stream && (face.cam || face.screen), reaction = call.reactions[face.id];
  const stream = face.stream ?? null;
  useEffect(() => {
    const element = video.current;
    if (!element || element.srcObject === stream) return;
    element.srcObject = stream;
    // Sound starts with the picture; a browser that holds it back starts it on the next press anywhere.
    if (stream) element.play().catch(() => window.addEventListener('pointerdown', () => { void element.play().catch(() => {}); }, { once: true }));
  }, [stream]);
  const label = face.screen ? t(face.name + ' · screen', face.name + ' · 화면 공유') : face.name;
  const body = <>
    {/* The teacher's own camera is silent here and mirrored, like a mirror. A shared screen is shown as it is. */}
    <video ref={video} autoPlay playsInline muted={own} hidden={!seen} data-mirror={own && !face.screen ? '' : undefined} data-whole={face.screen || large ? '' : undefined} />
    {!seen && <span className={css.face} aria-hidden>{Array.from(face.name)[0] ?? '쌤'}</span>}
    {reaction && <span key={reaction.key} className={css.reaction} aria-hidden>{reaction.emoji}</span>}
    {face.hand && <span className={css.hand} role="img" aria-label={t('Hand raised', '손 들었어요')}>✋</span>}
    <span className={css.label}>
      {!face.mic && <MicOff size={13} aria-label={t('Microphone off', '마이크 꺼짐')} />}
      <span translate="no">{label}</span>
      {face.waiting && <small>{t('Connecting…', '연결 중…')}</small>}
    </span>
  </>;
  const marks = { className: css.tile, 'data-speaking': call.speaking.includes(face.id) ? '' : undefined, 'data-large': large ? '' : undefined };
  return onPick ? <li {...marks}><button type="button" className={css.pick} onClick={() => onPick(face.id)} aria-label={t('Show ' + face.name + ' large', face.name + ' 크게 보기')}>{body}</button></li>
    : <li {...marks}>{body}</li>;
}

/** The buttons of a call: microphone, camera, background blur, screen sharing, reactions, raised hand, and leaving. */
function Controls({ call, onWiden }: { call: RoomCall; onWiden?: () => void }) {
  const { t } = useUiLanguage();
  const [picking, setPicking] = useState(false);
  return <div className={css.controls} role="toolbar" aria-label={t('Call controls', '화상 대화 조작')}>
    <button type="button" onClick={() => call.toggle('mic')} disabled={!call.hasMic} aria-pressed={call.mic} title={call.mic ? t('Mute', '마이크 끄기') : t('Unmute', '마이크 켜기')}>
      {call.mic ? <Mic size={19} aria-hidden /> : <MicOff size={19} aria-hidden />}<span>{t('Mic', '마이크')}</span></button>
    <button type="button" onClick={() => call.toggle('cam')} disabled={!call.hasCam} aria-pressed={call.cam} title={call.cam ? t('Camera off', '카메라 끄기') : t('Camera on', '카메라 켜기')}>
      {call.cam ? <Video size={19} aria-hidden /> : <VideoOff size={19} aria-hidden />}<span>{t('Camera', '카메라')}</span></button>
    <button type="button" onClick={() => call.toggle('blur')} disabled={!call.hasCam || call.blurring} aria-pressed={call.blur} data-quiet="" title={t('Blur my background', '내 배경 흐리게')}>
      <Sparkles size={19} aria-hidden /><span>{call.blurring ? t('Preparing…', '준비 중…') : t('Blur', '배경 흐림')}</span></button>
    {call.canShare && <button type="button" onClick={() => call.toggle('screen')} aria-pressed={call.screen} data-quiet="" title={call.screen ? t('Stop sharing', '화면 공유 끝내기') : t('Share my screen', '내 화면 공유')}>
      <MonitorUp size={19} aria-hidden /><span>{call.screen ? t('Sharing', '공유 중') : t('Share', '화면 공유')}</span></button>}
    <span className={css.reactions}>
      <button type="button" onClick={() => setPicking(open => !open)} aria-expanded={picking} data-quiet="" aria-pressed={false} title={t('React', '반응 보내기')}>
        <Smile size={19} aria-hidden /><span>{t('React', '반응')}</span></button>
      {picking && <span className={css.emojis} role="group" aria-label={t('Reactions', '반응')}>
        {CALL_REACTIONS.map(emoji => <button key={emoji} type="button" onClick={() => { call.react(emoji); setPicking(false); }}>{emoji}</button>)}
      </span>}
    </span>
    <button type="button" onClick={() => call.toggle('hand')} aria-pressed={call.hand} data-quiet="" title={call.hand ? t('Lower hand', '손 내리기') : t('Raise hand', '손 들기')}>
      <Hand size={19} aria-hidden /><span>{t('Hand', '손 들기')}</span></button>
    {onWiden && <button type="button" onClick={onWiden} data-quiet="" aria-pressed={false} title={t('Enlarge', '크게 보기')}><Maximize2 size={18} aria-hidden /><span>{t('Enlarge', '크게')}</span></button>}
    <button type="button" className={css.leave} onClick={call.leave} title={t('Leave the call', '화상 대화 나가기')}><PhoneOff size={19} aria-hidden /><span>{t('Leave', '나가기')}</span></button>
  </div>;
}

function Notes({ call }: { call: RoomCall }) {
  const { t } = useUiLanguage();
  const text = call.notice === 'no-devices' ? t('No camera or microphone could be used, so you can only watch and listen. Check the browser’s permission and join again.', '카메라와 마이크를 쓸 수 없어 보고 듣기만 할 수 있어요. 브라우저 권한을 확인하고 다시 참여해 주세요.')
    : call.notice === 'no-blur' ? t('Background blur could not start on this device.', '이 기기에서는 배경 흐림을 켤 수 없어요.')
    : !call.parties.length ? t('Waiting for another teacher. Up to ' + CALL_SEATS + ' can talk here.', '다른 선생님을 기다리고 있어요. ' + CALL_SEATS + '명까지 함께할 수 있어요.') : '';
  return text ? <p className={css.note} role="status">{text}</p> : null;
}

/**
 * The call beside the room: faces stacked down the left edge and the buttons along the bottom, so the floor stays free
 * for walking. The column folds away; pressing a face opens it large.
 */
export function TeacherCallDock({ call, me, onWiden, onPick, onUsed }: { call: RoomCall; me: string; onWiden: () => void; onPick: (id: string) => void;
  /** After a button here was pressed with the mouse: the room takes the keys back, so the arrows keep walking. */ onUsed?: () => void }) {
  const { t } = useUiLanguage();
  const [folded, setFolded] = useState(false);
  if (call.phase !== 'on') return null;
  return <section className={css.dock} aria-label={t('Video call', '화상 대화')} onClick={event => { if (event.detail) onUsed?.(); }}>
    <div className={css.side} data-folded={folded ? '' : undefined}>
      <button type="button" className={css.fold} onClick={() => setFolded(value => !value)} aria-expanded={!folded}
        aria-label={folded ? t('Show faces', '얼굴 보기') : t('Hide faces', '얼굴 숨기기')}>{folded ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}</button>
      {/* Folded, the faces are hidden but stay in the page, so their sound keeps playing. */}
      <ul className={css.column} hidden={folded}>{facesOf(call, me).map(face => <Tile key={face.id} face={face} call={call} onPick={onPick} />)}</ul>
    </div>
    <div className={css.bar}><Notes call={call} /><Controls call={call} onWiden={onWiden} /></div>
  </section>;
}

/** The call filling a layer popup: one face or shared screen large, the others down the side. */
export function TeacherCallStage({ call, me, featured, onPick }: { call: RoomCall; me: string; featured?: string; onPick: (id: string) => void }) {
  const { t } = useUiLanguage();
  if (call.phase !== 'on') return null;
  const faces = facesOf(call, me);
  // A shared screen comes first; else the face that was pressed; else the first colleague.
  const main = faces.find(face => face.id === featured) ?? faces.find(face => face.screen && face.id !== OWN) ?? faces[1] ?? faces[0];
  const rest = faces.filter(face => face !== main);
  return <section className={css.stage} aria-label={t('Video call', '화상 대화')}>
    <div className={css.view}>
      <ul className={css.main}><Tile face={main} call={call} large /></ul>
      {!!rest.length && <ul className={css.column}>{rest.map(face => <Tile key={face.id} face={face} call={call} onPick={onPick} />)}</ul>}
    </div>
    <div className={css.bar}><Notes call={call} /><Controls call={call} /></div>
  </section>;
}

/** Why a call could not be joined or ended by itself. */
export function callNotice(call: RoomCall, t: (en: string, ko: string) => string) {
  if (call.phase !== 'off') return '';
  return call.notice === 'full' ? t('The call is full (' + CALL_SEATS + ' people).', '화상 대화가 가득 찼어요(' + CALL_SEATS + '명).')
    : call.notice === 'offline' ? t('Could not connect to the call. Please try again.', '화상 대화에 연결하지 못했어요. 다시 시도해 주세요.') : '';
}
