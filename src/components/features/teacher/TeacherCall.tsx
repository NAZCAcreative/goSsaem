'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, ChevronRight, ChevronLeft, ChevronUp, Ellipsis, Hand, Maximize2, Mic, MicOff, MonitorUp, PenLine, PhoneOff, ScanFace, Smile, Sparkles, Video, VideoOff, Volume2, VolumeX, Wand2 } from 'lucide-react';
import { useUiLanguage } from '@/lib/i18n/language';
import { teacherNickname } from '@/lib/i18n/teacher-format';
import { CALL_REACTIONS, OWN, type RoomCall } from './useRoomCall';
import { CallBoard } from './CallBoard';
import type { CallBoard as Board } from './useCallExtras';
import css from './TeacherCall.module.css';

/** What the call has besides faces: the shared whiteboard, and whether it is being shown. */
export type CallExtras = { board: Board; boardOn: boolean; showBoard: (on: boolean) => void };

type Face = { id: string; name: string; stream?: MediaStream | null; mic: boolean; cam: boolean; screen: boolean; hand: boolean; waiting: boolean; twin?: boolean };
/** Everyone in the call as tiles: the teacher first, then the others in the order they joined. */
function facesOf(call: RoomCall, me: string): Face[] {
  return [{ id: OWN, name: me, stream: call.own, mic: call.mic, cam: call.cam, screen: call.screen, hand: call.hand, waiting: false },
    ...call.parties.map(party => ({ ...party, name: teacherNickname(party.name), waiting: party.state !== 'connected' }))];
}

function Tile({ face, call, large, onPick }: { face: Face; call: RoomCall; large?: boolean; onPick?: (id: string) => void }) {
  const { t } = useUiLanguage();
  const video = useRef<HTMLVideoElement>(null);
  const own = face.id === OWN, seen = !!face.stream && (face.cam || face.screen), reaction = call.reactions[face.id];
  // No sound from the teacher's own microphone, from the same teacher in another tab, or from someone they switched off.
  const silenced = call.silenced.includes(face.id), quiet = own || !!face.twin || silenced;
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
    <video ref={video} autoPlay playsInline muted={quiet} hidden={!seen} data-mirror={own && !face.screen ? '' : undefined} data-whole={face.screen || large ? '' : undefined} />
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
  const sound = !own && !face.twin && <button type="button" className={css.sound} onClick={() => call.silence(face.id)} aria-pressed={silenced}
    title={silenced ? t('Turn ' + face.name + '’s sound on', face.name + ' 소리 켜기') : t('Turn ' + face.name + '’s sound off for me', face.name + ' 소리 끄기(나만)')}>
    {silenced ? <VolumeX size={15} aria-hidden /> : <Volume2 size={15} aria-hidden />}</button>;
  return onPick ? <li {...marks}><button type="button" className={css.pick} onClick={() => onPick(face.id)} aria-label={t('Show ' + face.name + ' large', face.name + ' 크게 보기')}>{body}</button>{sound}</li>
    : <li {...marks}>{body}{sound}</li>;
}

/**
 * The buttons of a call: microphone and camera (each with a choice of device), screen sharing, the whiteboard, the
 * beauty filter, reactions, and under "more" the other picture effects, the raised hand and the large view. Then leaving.
 */
function Controls({ call, extras, onWiden }: { call: RoomCall; extras: CallExtras; onWiden?: () => void }) {
  const { t } = useUiLanguage();
  const [menu, setMenu] = useState<'' | 'mic' | 'cam' | 'react' | 'more'>('');
  const flip = (name: typeof menu) => setMenu(now => now === name ? '' : name);
  const devices = (kind: 'mic' | 'cam') => {
    const list = kind === 'mic' ? call.gear.mics : call.gear.cams, used = kind === 'mic' ? call.gear.micId : call.gear.camId;
    const title = kind === 'mic' ? t('Choose a microphone', '마이크 고르기') : t('Choose a camera', '카메라 고르기');
    return list.length > 0 && <span className={css.reactions}>
      <button type="button" className={css.chevron} onClick={() => flip(kind)} aria-expanded={menu === kind} aria-haspopup="menu" aria-label={title} title={title}><ChevronUp size={15} /></button>
      {menu === kind && <span className={css.menu} role="menu" aria-label={title}>
        {list.map(item => <button key={item.id} type="button" role="menuitemradio" aria-checked={item.id === used} onClick={() => { call.pick(kind, item.id); setMenu(''); }}>
          {item.id === used ? <Check size={15} aria-hidden /> : <i />}<span translate="no">{item.label}</span></button>)}
      </span>}
    </span>;
  };
  const boardShown = extras.boardOn, effects = call.blur || call.slim || call.hand;
  return <div className={css.controls} role="toolbar" aria-label={t('Call controls', '화상 대화 조작')}>
    <span className={css.pair}>
      <button type="button" onClick={() => call.toggle('mic')} disabled={!call.hasMic} aria-pressed={call.mic} title={call.mic ? t('Mute', '마이크 끄기') : t('Unmute', '마이크 켜기')}>
        {call.mic ? <Mic size={19} aria-hidden /> : <MicOff size={19} aria-hidden />}<span>{t('Mic', '마이크')}</span></button>
      {devices('mic')}
    </span>
    <span className={css.pair}>
      <button type="button" onClick={() => call.toggle('cam')} disabled={!call.hasCam} aria-pressed={call.cam} title={call.cam ? t('Camera off', '카메라 끄기') : t('Camera on', '카메라 켜기')}>
        {call.cam ? <Video size={19} aria-hidden /> : <VideoOff size={19} aria-hidden />}<span>{t('Camera', '카메라')}</span></button>
      {devices('cam')}
    </span>
    {call.canShare && <button type="button" onClick={() => call.toggle('screen')} aria-pressed={call.screen} data-quiet="" title={call.screen ? t('Stop sharing', '화면 공유 끝내기') : t('Share my screen', '내 화면 공유')}>
      <MonitorUp size={19} aria-hidden /><span>{call.screen ? t('Sharing', '공유 중') : t('Share', '화면 공유')}</span></button>}
    <button type="button" onClick={() => extras.showBoard(!extras.boardOn)} aria-pressed={boardShown} data-quiet=""
      title={boardShown ? t('Close the whiteboard', '화이트보드 닫기') : t('Open the whiteboard for everyone', '모두 함께 보는 화이트보드 열기')}>
      <PenLine size={19} aria-hidden /><span>{t('Whiteboard', '화이트보드')}</span></button>
    <button type="button" onClick={() => call.toggle('glow')} disabled={!call.hasCam || call.blurring} aria-pressed={call.glow > 0} data-quiet="" title={t('Beauty filter: smoother skin and a brighter face. Press to change its strength', '뷰티 필터: 피부를 곱게, 얼굴을 화사하게. 누를 때마다 세기가 바뀌어요')}>
      <Wand2 size={19} aria-hidden /><span>{call.glow ? t('Beauty ' + call.glow, '뷰티 ' + ['', '약', '중', '강'][call.glow]) : t('Beauty', '뷰티')}</span></button>
    <span className={css.reactions}>
      <button type="button" onClick={() => flip('react')} aria-expanded={menu === 'react'} data-quiet="" aria-pressed={false} title={t('React', '반응 보내기')}>
        <Smile size={19} aria-hidden /><span>{t('React', '반응')}</span></button>
      {menu === 'react' && <span className={css.emojis} role="group" aria-label={t('Reactions', '반응')}>
        {CALL_REACTIONS.map(emoji => <button key={emoji} type="button" onClick={() => { call.react(emoji); setMenu(''); }}>{emoji}</button>)}
      </span>}
    </span>
    <span className={css.reactions}>
      <button type="button" onClick={() => flip('more')} aria-expanded={menu === 'more'} data-quiet="" aria-pressed={effects} title={t('More: background blur, slimmer face, raised hand', '더보기: 배경 흐림, 얼굴 갸름하게, 손 들기')}>
        <Ellipsis size={19} aria-hidden /><span>{t('More', '더보기')}</span></button>
      {menu === 'more' && <span className={css.menu} role="group" aria-label={t('More', '더보기')}>
        <button type="button" onClick={() => call.toggle('blur')} disabled={!call.hasCam || call.blurring} aria-pressed={call.blur} data-quiet="" title={t('Blur my background', '내 배경 흐리게')}>
          <Sparkles size={18} aria-hidden /><span>{call.blurring ? t('Preparing…', '준비 중…') : t('Background blur', '배경 흐림')}</span></button>
        <button type="button" onClick={() => call.toggle('slim')} disabled={!call.hasCam || call.blurring} aria-pressed={call.slim} data-quiet="" title={t('Draw my cheeks and jaw a little slimmer', '볼과 턱선을 조금 갸름하게')}>
          <ScanFace size={18} aria-hidden /><span>{t('Slimmer face', '얼굴 갸름하게')}</span></button>
        <button type="button" onClick={() => call.toggle('hand')} aria-pressed={call.hand} data-quiet="" title={call.hand ? t('Lower hand', '손 내리기') : t('Raise hand', '손 들기')}>
          <Hand size={18} aria-hidden /><span>{t('Raise hand', '손 들기')}</span></button>
        {onWiden && <button type="button" onClick={() => { setMenu(''); onWiden(); }} data-quiet="" aria-pressed={false}><Maximize2 size={17} aria-hidden /><span>{t('Large view', '크게 보기')}</span></button>}
      </span>}
    </span>
    <button type="button" className={css.leave} onClick={call.leave} title={t('Leave the call', '화상 대화 나가기')}><PhoneOff size={19} aria-hidden /><span>{t('Leave', '나가기')}</span></button>
  </div>;
}

function Notes({ call }: { call: RoomCall }) {
  const { t } = useUiLanguage();
  const text = call.notice === 'no-devices' ? t('No camera or microphone could be used, so you can only watch and listen. Check the browser’s permission and join again.', '카메라와 마이크를 쓸 수 없어 보고 듣기만 할 수 있어요. 브라우저 권한을 확인하고 다시 참여해 주세요.')
    : call.notice === 'no-switch' ? t('That device could not be used. The one before is still on.', '그 장치는 쓸 수 없어요. 쓰던 장치를 그대로 쓰고 있어요.')
    : call.notice === 'no-blur' ? t('That effect could not start on this device.', '이 기기에서는 그 효과를 켤 수 없어요.')
    : call.parties.some(party => party.twin) ? t('You are also in this call from another tab or device. Its sound is off here so it does not echo.', '다른 탭이나 기기에서도 이 통화에 들어와 있어요. 울리지 않도록 그쪽 소리는 여기서 꺼 두었어요.')
    : !call.parties.length ? (call.seats === 2 ? t('Waiting for another teacher. This room is for two.', '다른 선생님을 기다리고 있어요. 이 방은 둘이서 이야기하는 곳이에요.')
      : t('Waiting for another teacher. Up to ' + call.seats + ' can talk here.', '다른 선생님을 기다리고 있어요. ' + call.seats + '명까지 함께할 수 있어요.')) : '';
  return text ? <p className={css.note} role="status">{text}</p> : null;
}

/**
 * The call over the room: the first four faces down the left edge, the next four down the right, and the whiteboard,
 * when it is open, large between them. The rest of the floor stays free for walking. A column folds away; pressing a
 * face opens it large. The call's buttons are not here: they have a strip of their own under the room (`TeacherCallBar`).
 */
export function TeacherCallDock({ call, me, extras, onPick, onUsed }: { call: RoomCall; me: string; extras: CallExtras; onPick: (id: string) => void;
  /** After a button here was pressed with the mouse: the room takes the keys back, so the arrows keep walking. */ onUsed?: () => void }) {
  const { t } = useUiLanguage();
  const [folded, setFolded] = useState({ left: false, right: false });
  if (call.phase !== 'on') return null;
  const faces = facesOf(call, me);
  const column = (side: 'left' | 'right', list: typeof faces) => !!list.length && <div className={css.side} data-side={side}>
    <button type="button" className={css.fold} onClick={() => setFolded(now => ({ ...now, [side]: !now[side] }))} aria-expanded={!folded[side]}
      aria-label={folded[side] ? t('Show faces', '얼굴 보기') : t('Hide faces', '얼굴 숨기기')}>{folded[side] === (side === 'left') ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}</button>
    {/* Folded, the faces are hidden but stay in the page, so their sound keeps playing. */}
    <ul className={css.column} hidden={folded[side]} data-many={list.length > 2 ? '' : undefined}>{list.map(face => <Tile key={face.id} face={face} call={call} onPick={onPick} />)}</ul>
  </div>;
  return <section className={css.dock} aria-label={t('Video call', '화상 대화')} onClick={event => { if (event.detail && !(event.target as Element).closest('input')) onUsed?.(); }}>
    {column('left', faces.slice(0, 4))}
    {column('right', faces.slice(4))}
    {extras.boardOn && <div className={css.center} data-right={faces.length > 4 ? '' : undefined} data-left={folded.left ? 'folded' : undefined}>
      <CallBoard board={extras.board} onClose={() => extras.showBoard(false)} /></div>}
  </section>;
}

/** The call's own strip of buttons, kept apart from the room and the character's controls. */
export function TeacherCallBar({ call, extras, onWiden, onUsed }: { call: RoomCall; extras: CallExtras; onWiden: () => void; onUsed?: () => void }) {
  const { t } = useUiLanguage();
  if (call.phase !== 'on') return null;
  return <div className={css.strip} role="group" aria-label={t('Video call', '화상 대화')} onClick={event => { if (event.detail) onUsed?.(); }}>
    <Notes call={call} /><Controls call={call} extras={extras} onWiden={onWiden} />
  </div>;
}

/** The call filling a layer popup: on a narrow screen the whiteboard, or one face or shared screen large, with the others down the side. */
export function TeacherCallStage({ call, me, extras, featured, onPick }: { call: RoomCall; me: string; extras: CallExtras; featured?: string; onPick: (id: string) => void }) {
  const { t } = useUiLanguage();
  if (call.phase !== 'on') return null;
  const faces = facesOf(call, me);
  // A shared screen comes first; else the face that was pressed; else the first colleague.
  const main = faces.find(face => face.id === featured) ?? faces.find(face => face.screen && face.id !== OWN) ?? faces[1] ?? faces[0];
  const rest = extras.boardOn ? faces : faces.filter(face => face !== main);
  return <section className={css.stage} aria-label={t('Video call', '화상 대화')}>
    <div className={css.view}>
      {extras.boardOn ? <CallBoard board={extras.board} onClose={() => extras.showBoard(false)} />
        : <ul className={css.main}><Tile key={main.id} face={main} call={call} large /></ul>}
      {!!rest.length && <ul className={css.column}>{rest.map(face => <Tile key={face.id} face={face} call={call} onPick={extras.boardOn ? undefined : onPick} />)}</ul>}
    </div>
    <div className={css.bar}><Notes call={call} /><Controls call={call} extras={extras} /></div>
  </section>;
}

/** Why a call could not be joined or ended by itself. */
export function callNotice(call: RoomCall, t: (en: string, ko: string) => string) {
  if (call.phase !== 'off') return '';
  return call.notice === 'full' ? t('The call is full (' + call.seats + ' people).', '화상 대화가 가득 찼어요(' + call.seats + '명).')
    : call.notice === 'offline' ? t('Could not connect to the call. Please try again.', '화상 대화에 연결하지 못했어요. 다시 시도해 주세요.') : '';
}
