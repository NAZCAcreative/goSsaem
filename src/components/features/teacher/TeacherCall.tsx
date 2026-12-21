'use client';

import { ScenePicker } from './ScenePicker';
import { Fragment, useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Focus, Gauge, GripHorizontal, Lock, LockOpen, ChevronLeft, ChevronUp, Ellipsis, Hand, Image as ImageIcon, Maximize2, Mic, Minus, Plus, MicOff, MonitorUp, PenLine, PhoneOff, Presentation, ScanFace, Scaling, Smile, Sparkles, Video, VideoOff, Volume2, VolumeX, Wand2 } from 'lucide-react';
import { useUiLanguage } from '@/lib/i18n/language';
import { MicGauge, useMicGauge } from '@/components/features/lesson/MicGauge';
import { teacherNickname } from '@/lib/i18n/teacher-format';
import { CALL_REACTIONS, OWN, type RoomCall } from './useRoomCall';
import { CallBoard } from './CallBoard';
import type { CallBoard as Board } from './useCallExtras';
import css from './TeacherCall.module.css';

/** What the call has besides faces: the shared whiteboard, and whether it is being shown. */
export type CallExtras = { board: Board; boardOn: boolean; showBoard: (on: boolean) => void;
  /** The video is on but no lesson is: people only see and talk to each other. The lesson's tools (whiteboard, screen sharing, raised hand) are not offered. */ talkOnly?: boolean;
  /** A lesson's teacher only: how the class sees the teacher, and whether students may enlarge each other. */
  teach?: { view: ClassView; lock: boolean; sizes: Record<string, number>; setView: (view: ClassView) => void; setLock: (lock: boolean) => void; setSize: (key: string, step: number) => void } };
/** How large the class's video boxes are drawn: small, medium, large. Only the teacher chooses. */
export const CLASS_VIEWS = ['room', 'side', 'teacher', 'close'] as const;
export type ClassView = typeof CLASS_VIEWS[number];

type Face = { id: string; name: string; stream?: MediaStream | null; mic: boolean; cam: boolean; /** A shared screen, which has a tile of its own beside its owner's face. */ screen: boolean; hand: boolean; waiting: boolean; twin?: boolean; teacher?: boolean };
/** The id of the tile that shows someone's shared screen. */
export const screenTile = (id: string) => id + ':screen';
/** Everyone in the call as tiles: the teacher first, then the others in the order they joined. */
/** The five sizes a video box can have in the classroom; the teacher sets each box's own, and every box starts at the middle one. */
export const CLASS_STEPS = [.6, .8, 1, 1.4, 1.8], CLASS_STEP = 2;
/** How wide the whiteboard is beside the room, in pixels, at each of those steps (never wider than the room). The teacher sets it for the whole class. */
export const BOARD_WIDTHS = [460, 620, 800, 1000, 1240];

function facesOf(call: RoomCall, me: string): Face[] {
  const faces: Face[] = [{ id: OWN, name: me, stream: call.own, mic: call.mic, cam: call.cam, screen: false, hand: call.hand, waiting: false },
    ...call.parties.map(party => ({ ...party, screen: false, name: party.teacher ? teacherNickname(party.name) : party.name, waiting: party.state !== 'connected' }))];
  // Shared screens come after the faces, each as its own tile: its owner's camera stays on beside it.
  const screens: Face[] = [...(call.screen && call.ownScreen ? [{ id: screenTile(OWN), name: me, stream: call.ownScreen, mic: true, cam: false, screen: true, hand: false, waiting: false }] : []),
    ...call.parties.filter(party => party.screen).map(party => ({ id: screenTile(party.id), name: party.teacher ? teacherNickname(party.name) : party.name, stream: party.screenStream, mic: true, cam: false, screen: true, hand: false,
      waiting: !party.screenStream }))];
  return [...faces, ...screens];
}

function Tile({ face, call, large, fill, onPick, onExpand, step, onStep }: { face: Face; call: RoomCall; large?: boolean; /** Which of `CLASS_STEPS` this box has. */ step?: number; /** The teacher's two buttons that make this one box smaller or larger. */ onStep?: (step: number) => void; /** A button in the corner that opens this face large; pressing the picture itself then does nothing. */ onExpand?: (id: string) => void; /** Large, and cut to fill its place: 'close' draws the person nearer still. */ fill?: 'teacher' | 'close'; onPick?: (id: string) => void }) {
  const { t } = useUiLanguage();
  const video = useRef<HTMLVideoElement>(null);
  const own = face.id === OWN, seen = !!face.stream && (face.cam || face.screen), reaction = call.reactions[face.id];
  // A screen's tile carries no sound of its own: the voice comes with the face.
  // No sound from the teacher's own microphone, from the same teacher in another tab, or from someone they switched off.
  const silenced = call.silenced.includes(face.id), quiet = own || face.screen || !!face.twin || silenced;
  const stream = face.stream ?? null;
  useEffect(() => {
    const element = video.current;
    if (!element || element.srcObject === stream) return;
    element.srcObject = stream;
    // Sound starts with the picture; a browser that holds it back starts it on the next press anywhere.
    if (stream) element.play().catch(() => window.addEventListener('pointerdown', () => { void element.play().catch(() => {}); }, { once: true }));
  }, [stream]);
  // The picture's own shape (4:3, 16:9, a phone held upright), for a place that shows it whole and uncut.
  const [shape, setShape] = useState<number>();
  useEffect(() => {
    const element = video.current;
    if (!element) return;
    const read = () => setShape(element.videoWidth && element.videoHeight ? element.videoWidth / element.videoHeight : undefined);
    read(); element.addEventListener('loadedmetadata', read); element.addEventListener('resize', read);
    return () => { element.removeEventListener('loadedmetadata', read); element.removeEventListener('resize', read); };
  }, [stream]);
  // While a feedback whistle is heard, everyone else is played quietly so the loop cannot build up.
  const hush = call.howling && !quiet;
  useEffect(() => { if (video.current) video.current.volume = hush ? .12 : 1; }, [hush, stream]);
  const label = face.screen ? t(face.name + ' · screen', face.name + ' · 화면 공유') : face.name;
  const body = <>
    {/* The teacher's own camera is silent here and mirrored, like a mirror. A shared screen is shown as it is. */}
    <video ref={video} autoPlay playsInline muted={quiet} hidden={!seen} data-mirror={own && !face.screen ? '' : undefined} data-whole={face.screen || (large && !fill) ? '' : undefined} data-close={fill === 'close' && !face.screen ? '' : undefined} />
    {/* With the camera off the picture is black and carries the person's nickname, whole. */}
    {!seen && <span className={css.face} data-face-name="" aria-hidden translate="no"><span>{face.name.trim() || '쌤'}</span></span>}
    {reaction && <span key={reaction.key} className={css.reaction} aria-hidden>{reaction.emoji}</span>}
    {face.hand && <span className={css.hand} role="img" aria-label={t('Hand raised', '손 들었어요')}>✋</span>}
    <span className={css.label}>
      {!face.mic && <MicOff size={13} aria-label={t('Microphone off', '마이크 꺼짐')} />}
      {!face.cam && !face.screen && !face.waiting && <VideoOff size={13} aria-label={t('Camera off', '카메라 꺼짐')} />}
      <span translate="no">{label}</span>
      {face.waiting && <small>{t('Connecting…', '연결 중…')}</small>}
    </span>
  </>;
  const marks = { className: css.tile, 'data-speaking': call.speaking.includes(face.id) ? '' : undefined, 'data-large': large ? '' : undefined,
    style: { ...(large && seen && shape ? { '--shape': String(shape) } : {}), ...(step !== undefined && !large ? { '--scale': CLASS_STEPS[step] ?? 1 } : {}) } as React.CSSProperties };
  const at = step ?? CLASS_STEP, sizer = onStep && <span className={css.sizer} data-tile-size={at} role="group" aria-label={t('Size of ' + face.name + '’s video', face.name + ' 영상 크기')}>
    <button type="button" data-tile-smaller="" disabled={at <= 0} onClick={() => onStep(at - 1)} title={t('Smaller', '작게')} aria-label={t('Make ' + face.name + '’s video smaller', face.name + ' 영상 작게')}><Minus size={15} aria-hidden /></button>
    <span aria-live="polite">{at + 1}/{CLASS_STEPS.length}</span>
    <button type="button" data-tile-larger="" disabled={at >= CLASS_STEPS.length - 1} onClick={() => onStep(at + 1)} title={t('Larger', '크게')} aria-label={t('Make ' + face.name + '’s video larger', face.name + ' 영상 크게')}><Plus size={15} aria-hidden /></button></span>;
  const sound = !own && !face.screen && !face.twin && <button type="button" className={css.sound} onClick={() => call.silence(face.id)} aria-pressed={silenced}
    title={silenced ? t('Turn ' + face.name + '’s sound on', face.name + ' 소리 켜기') : t('Turn ' + face.name + '’s sound off for me', face.name + ' 소리 끄기(나만)')}>
    {silenced ? <VolumeX size={15} aria-hidden /> : <Volume2 size={15} aria-hidden />}</button>;
  const expand = onExpand && <button type="button" className={css.expand} onClick={() => onExpand(face.id)} data-tile-expand="" title={t('Show ' + face.name + ' large', face.name + ' 크게 보기')} aria-label={t('Show ' + face.name + ' large', face.name + ' 크게 보기')}><Maximize2 size={15} aria-hidden /></button>;
  if (onExpand || sizer) return <li {...marks}>{body}{sound}{expand}{sizer}</li>;
  return onPick ? <li {...marks}><button type="button" className={css.pick} onClick={() => onPick(face.id)} aria-label={t('Show ' + face.name + ' large', face.name + ' 크게 보기')}>{body}</button>{sound}</li>
    : <li {...marks}>{body}{sound}</li>;
}

/**
 * The buttons of a call: microphone and camera (each with a choice of device), screen sharing, the whiteboard, the
 * beauty filter, reactions, and under "more" the other picture effects, the raised hand and the large view. Then leaving.
 */
function Controls({ call, extras, onWiden, bare }: { call: RoomCall; extras: CallExtras; onWiden?: () => void;
  /** The own picture carries the microphone, the camera and the rest that belongs to the pictures: the bar leaves them out. */ bare?: boolean }) {
  const { t } = useUiLanguage();
  const [menu, setMenu] = useState<'' | 'mic' | 'cam' | 'react' | 'scene'>('');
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
  const boardShown = extras.boardOn;
  return <div className={css.controls} role="toolbar" data-lesson-bar={call.lesson ? '' : undefined} aria-label={t('Call controls', '화상 대화 조작')}>
    {!bare && <span className={css.pair}>
      <button type="button" onClick={() => call.toggle('mic')} aria-pressed={call.mic} data-bar-mic="" data-missing={call.hasMic ? undefined : ''} title={!call.hasMic ? t('No microphone was found. Press to look for it again', '마이크를 찾지 못했어요. 누르면 다시 찾아요') : call.mic ? t('Mute', '마이크 끄기') : t('Unmute', '마이크 켜기')}>
        {call.mic ? <Mic size={19} aria-hidden /> : <MicOff size={19} aria-hidden />}<span>{t('Mic', '마이크')}</span></button>
      {devices('mic')}
    </span>}
    {!bare && <span className={css.pair}>
      <button type="button" onClick={() => call.toggle('cam')} aria-pressed={call.cam} data-bar-cam="" data-missing={call.hasCam ? undefined : ''} title={!call.hasCam ? t('No camera was found. Press to look for it again', '카메라를 찾지 못했어요. 누르면 다시 찾아요') : call.cam ? t('Camera off', '카메라 끄기') : t('Camera on', '카메라 켜기')}>
        {call.cam ? <Video size={19} aria-hidden /> : <VideoOff size={19} aria-hidden />}<span>{t('Camera', '카메라')}</span></button>
      {devices('cam')}
    </span>}
    {/* Ending the call sits right beside the camera, in red and always with its words, so it is never looked for. */}
    {!(bare && extras.teach) && <button type="button" className={css.leave} data-call-leave="" onClick={call.leave} title={call.lesson ? t('Leave the video lesson', '화상 수업에서 나가기') : t('End the video call', '화상 대화 끝내기')}>
      <PhoneOff size={19} aria-hidden /><span>{call.lesson ? t('Leave video', '화상 나가기') : t('End call', '통화 끝내기')}</span></button>}
    {extras.teach && !bare && (() => {
      const { lock, setLock } = extras.teach;
      return <>
        <button type="button" data-quiet="" data-class-lock="" aria-pressed={lock} onClick={() => setLock(!lock)}
          title={lock ? t('Students cannot enlarge each other. Press to allow it', '학생끼리 크게 볼 수 없어요. 누르면 허용해요') : t('Students can enlarge each other. Press to lock', '학생끼리 크게 볼 수 있어요. 누르면 잠가요')}>
          {lock ? <Lock size={19} aria-hidden /> : <LockOpen size={19} aria-hidden />}<span>{lock ? t('Zoom locked', '확대 잠금') : t('Zoom open', '확대 허용')}</span></button>
      </>;
    })()}
    {call.canShare && !extras.talkOnly && <button type="button" onClick={() => call.toggle('screen')} aria-pressed={call.screen} data-quiet="" title={call.screen ? t('Stop sharing', '화면 공유 끝내기') : t('Share my screen', '내 화면 공유')}>
      <MonitorUp size={19} aria-hidden /><span>{call.screen ? t('Sharing', '공유 중') : t('Share', '화면 공유')}</span></button>}
    {/* In a lesson the whiteboard is the teacher's to open; everyone sees it once it is. */}
    {(!call.lesson || extras.teach) && !extras.talkOnly && <button type="button" onClick={() => extras.showBoard(!extras.boardOn)} aria-pressed={boardShown} data-quiet="" data-bar-board=""
      title={boardShown ? t('Close the whiteboard', '화이트보드 닫기') : t('Open the whiteboard for everyone', '모두 함께 보는 화이트보드 열기')}>
      <Presentation size={19} aria-hidden /><span>{t('Whiteboard', '화이트보드')}</span></button>}
    <button type="button" onClick={() => call.toggle('glow')} disabled={!call.hasCam || call.blurring} aria-pressed={call.glow > 0} data-quiet="" title={t('Beauty filter: smoother skin and a brighter face. Press to change its strength', '뷰티 필터: 피부를 곱게, 얼굴을 화사하게. 누를 때마다 세기가 바뀌어요')}>
      <Wand2 size={19} aria-hidden /><span>{call.glow ? t('Beauty ' + call.glow, '뷰티 ' + ['', '약', '중', '강'][call.glow]) : t('Beauty', '뷰티')}</span></button>
    <span className={css.reactions}>
      <button type="button" onClick={() => flip('react')} aria-expanded={menu === 'react'} data-quiet="" aria-pressed={false} title={t('React', '반응 보내기')}>
        <Smile size={19} aria-hidden /><span>{t('React', '반응')}</span></button>
      {menu === 'react' && <span className={css.emojis} role="group" aria-label={t('Reactions', '반응')}>
        {CALL_REACTIONS.map(emoji => <button key={emoji} type="button" onClick={() => { call.react(emoji); setMenu(''); }}>{emoji}</button>)}
      </span>}
    </span>
    {/* Nothing is folded away behind "more": every button stands in the bar under its own name. */}
    <button type="button" onClick={() => call.toggle('blur')} disabled={!call.hasCam || call.blurring} aria-pressed={call.blur} data-quiet="" data-bar-blur="" title={t('Blur my background', '내 배경 흐리게')}>
      <Sparkles size={19} aria-hidden /><span>{call.blurring ? t('Preparing…', '준비 중…') : t('Background blur', '배경 흐림')}</span></button>
    <span className={css.reactions}>
      <button type="button" onClick={() => flip('scene')} disabled={!call.hasCam} aria-expanded={menu === 'scene'} aria-pressed={!!call.scene} data-quiet="" data-bar-scene="" title={t('Stand in front of a picture in place of your room', '내 방 대신 그림을 배경으로 써요')}>
        <ImageIcon size={19} aria-hidden /><span>{t('Background', '배경')}</span></button>
      {menu === 'scene' && <span className={css.scenes} data-scene-menu=""><ScenePicker dark value={call.scene} disabled={call.blurring} onPick={scene => call.setScene(scene)} /></span>}
    </span>
    <button type="button" onClick={() => call.toggle('slim')} disabled={!call.hasCam || call.blurring} aria-pressed={call.slim} data-quiet="" data-bar-slim="" title={t('Draw my cheeks and jaw a little slimmer', '볼과 턱선을 조금 갸름하게')}>
      <ScanFace size={19} aria-hidden /><span>{t('Slimmer face', '얼굴 갸름하게')}</span></button>
    {!extras.talkOnly && <button type="button" onClick={() => call.toggle('hand')} aria-pressed={call.hand} data-quiet="" data-bar-hand="" title={call.hand ? t('Lower hand', '손 내리기') : t('Raise hand', '손 들기')}>
      <Hand size={19} aria-hidden /><span>{t('Raise hand', '손 들기')}</span></button>}
    {onWiden && <button type="button" onClick={onWiden} data-quiet="" aria-pressed={false} data-bar-wide="" title={t('Show the video large, over the whole window', '화상을 창 가득 크게 보기')}><Maximize2 size={18} aria-hidden /><span>{t('Large view', '크게 보기')}</span></button>}
  </div>;
}

function Notes({ call }: { call: RoomCall }) {
  const { t } = useUiLanguage();
  const text = call.notice === 'no-devices' ? t('No camera or microphone could be used, so you can only watch and listen. Check the browser’s permission and join again.', '카메라와 마이크를 쓸 수 없어 보고 듣기만 할 수 있어요. 브라우저 권한을 확인하고 다시 참여해 주세요.')
    : call.notice === 'no-cam' ? t('The camera could not be used. If another program or another browser is using it, close that one and press the camera button again. Also check the browser’s camera permission.', '카메라를 쓸 수 없어요. 다른 프로그램이나 다른 브라우저가 카메라를 쓰고 있으면 닫고 카메라 버튼을 다시 눌러 주세요. 브라우저의 카메라 권한도 확인해 주세요.')
    : call.notice === 'no-mic' ? t('The microphone could not be used. Check the browser’s microphone permission and press the button again.', '마이크를 쓸 수 없어요. 브라우저의 마이크 권한을 확인하고 버튼을 다시 눌러 주세요.')
    : call.notice === 'no-switch' ? t('That device could not be used. The one before is still on.', '그 장치는 쓸 수 없어요. 쓰던 장치를 그대로 쓰고 있어요.')
    : call.notice === 'no-blur' ? t('That effect could not start on this device.', '이 기기에서는 그 효과를 켤 수 없어요.')
    : call.howling ? t('A feedback whistle was heard, so the others are quieter for a moment. Earphones stop it; if someone in this call sits in the same room, switch their sound off here.', '하울링이 들려서 잠시 다른 사람들의 소리를 줄였어요. 이어폰을 쓰면 사라져요. 같은 방에 있는 사람이 통화에 있다면 그 사람의 소리를 여기서 꺼 주세요.')
    : call.parties.some(party => party.twin) ? t('You are also in this call from another tab or device. Its sound is off here so it does not echo.', '다른 탭이나 기기에서도 이 통화에 들어와 있어요. 울리지 않도록 그쪽 소리는 여기서 꺼 두었어요.')
    : !call.parties.length ? (call.lesson ? t('Nobody else is here yet. The others appear as they join.', '아직 아무도 없어요. 다른 사람이 들어오면 여기에 보여요.') : call.seats === 2 ? t('Waiting for another teacher. This room is for two.', '다른 선생님을 기다리고 있어요. 이 방은 둘이서 이야기하는 곳이에요.')
      : t('Waiting for another teacher. Up to ' + call.seats + ' can talk here.', '다른 선생님을 기다리고 있어요. ' + call.seats + '명까지 함께할 수 있어요.')) : '';
  return text ? <p className={css.note} role="status">{text}</p> : null;
}

const STACK_AT_KEY = 'gossaem-class-video-at';
const FACE_SIZE_KEY = 'gossaem-call-face-size', FACE_SIZES = [.78, 1, 1.32];

/**
 * The call over the room: the first four faces down the left edge, the next four down the right, and the whiteboard,
 * when it is open, large between them. The rest of the floor stays free for walking. A column folds away; pressing a
 * face opens it large. The call's buttons are not here: they have a strip of their own under the room (`TeacherCallBar`).
 */
export function TeacherCallDock({ call, me, extras, onPick, onUsed, balanced, locked }: { call: RoomCall; me: string; extras: CallExtras; onPick: (id: string) => void;
  /** Only the teacher and a shared screen can be opened large. */ locked?: boolean;
  /** Share the faces between the two edges from the second person on, instead of filling the left edge first. */ balanced?: boolean;
  /** After a button here was pressed with the mouse: the room takes the keys back, so the arrows keep walking. */ onUsed?: () => void }) {
  const { t } = useUiLanguage();
  const [folded, setFolded] = useState({ left: false, right: false });
  // How large the faces are drawn: small, medium or large. Each person keeps the size they chose.
  const [size, setSize] = useState(1);
  useEffect(() => { const kept = window.localStorage.getItem(FACE_SIZE_KEY); if (kept === '0' || kept === '2') setSize(Number(kept)); }, []);
  const resize = () => setSize(now => { const next = (now + 1) % FACE_SIZES.length; window.localStorage.setItem(FACE_SIZE_KEY, String(next)); return next; });
  if (call.phase !== 'on') return null;
  const sizeName = [t('small', '작게'), t('medium', '보통'), t('large', '크게')][size];
  const faces = facesOf(call, me), half = balanced ? Math.min(4, Math.ceil(faces.length / 2)) : 4;
  const column = (side: 'left' | 'right', list: typeof faces) => !!list.length && <div className={css.side} data-side={side}>
    <span className={css.sideTools}><button type="button" className={css.fold} onClick={() => setFolded(now => ({ ...now, [side]: !now[side] }))} aria-expanded={!folded[side]}
      aria-label={folded[side] ? t('Show faces', '얼굴 보기') : t('Hide faces', '얼굴 숨기기')}>{folded[side] === (side === 'left') ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}</button>
      {side === 'left' && !folded.left && <button type="button" className={css.resize} onClick={resize} data-face-size={size}
        aria-label={t('Face size: ' + sizeName + '. Press to change', '얼굴 크기: ' + sizeName + '. 눌러서 바꾸기')} title={t('Face size: ' + sizeName, '얼굴 크기: ' + sizeName)}><Scaling size={16} aria-hidden /></button>}</span>
    {/* Folded, the faces are hidden but stay in the page, so their sound keeps playing. */}
    <ul className={css.column} hidden={folded[side]} data-many={list.length > 2 ? '' : undefined}>{list.map(face => <Tile key={face.id} face={face} call={call} onPick={!locked || face.teacher || face.screen || face.id === OWN ? onPick : undefined} />)}</ul>
  </div>;
  return <section className={css.dock} style={{ '--face': FACE_SIZES[size] } as React.CSSProperties} aria-label={t('Video call', '화상 대화')} onClick={event => { if (event.detail && !(event.target as Element).closest('input')) onUsed?.(); }}>
    {column('left', faces.slice(0, half))}
    {column('right', faces.slice(half))}
    {extras.boardOn && <div className={css.center} data-right={faces.length > half ? '' : undefined} data-left={folded.left ? 'folded' : undefined}>
      <CallBoard board={extras.board} onClose={() => extras.showBoard(false)} /></div>}
  </section>;
}

/**
 * A lesson's faces over the classroom: the teacher large at the top, the students small in a row under it. A shared
 * screen or the whiteboard takes the large place, and the teacher then joins the row.
 */
export function ClassCallStack({ call, me, extras, onPick, locked, teaching, sizes, opened, onEndLesson }: { call: RoomCall; me: string; extras: CallExtras; onPick: (id: string) => void;
  /** The teacher opened the lesson, and did not only start their video: the red button ends "the lesson". */ opened?: boolean;
  /** Told when the teacher presses "end lesson", before the video is left. */ onEndLesson?: () => void;
  /** The size the teacher gave each box, a step of `CLASS_STEPS`: `main` is the box at the top right, the others go by the person's key in the call. */ sizes?: Record<string, number>;
  /** Only the teacher and a shared screen can be opened large. */ locked?: boolean; /** This is the teacher's own screen. */ teaching?: boolean }) {
  const { t } = useUiLanguage();
  // The block stands at the top right and can be dragged anywhere over the room by its handle; where it was left is
  // kept. A double press on the handle sends it back to its corner.
  const block = useRef<HTMLElement>(null), [at, setAt] = useState({ x: 0, y: 0 }), drag = useRef<{ x: number; y: number; from: { x: number; y: number }; id: number; moved: boolean } | null>(null), placed = useRef(false);
  useEffect(() => { try { const kept = JSON.parse(window.localStorage.getItem(STACK_AT_KEY) ?? 'null') as { x?: unknown; y?: unknown } | null; if (kept && typeof kept.x === 'number' && typeof kept.y === 'number') { placed.current = true; setAt({ x: kept.x, y: kept.y }); } } catch { /* Nothing kept: the corner. */ } }, []);
  // Never further than the room's own edges, also after the window was made smaller.
  const within = (next: { x: number; y: number }) => {
    const el = block.current, room = el?.parentElement;
    if (!el || !room) return next;
    // Upwards it may go to the top of the whole classroom, over the strip kept free under the header.
    const box = el.getBoundingClientRect(), outer = room.getBoundingClientRect(), ceiling = (room.parentElement?.parentElement ?? room).getBoundingClientRect().top + 4, left = box.left - at.x, top = box.top - at.y;
    const x = Math.min(outer.right - box.width - left, Math.max(outer.left - left, next.x));
    // Under the room's own buttons at the top right it stops below them, so neither covers the other.
    const way = document.querySelector('[data-room-exit], [data-class-myroom]')?.parentElement;
    const over = way ? [...way.children, ...way.querySelectorAll('[data-class-acts] > *'), ...document.querySelectorAll('[data-class-card=slim]')].map(item => item.getBoundingClientRect()).filter(item => item.width && item.height && item.top < outer.top + 120 && item.left < left + x + box.width && item.right > left + x) : [];
    const roof = over.length ? Math.max(ceiling, Math.max(...over.map(item => item.bottom)) + 6) : ceiling;
    return { x, y: Math.max(roof - top, Math.min(outer.bottom - Math.max(60, floor + 8) - box.height - top, next.y)) };
  };
  const fit = useRef(within); fit.current = within;
  // The picture itself is the handle: pressed and pulled it moves; a press that does not travel stays a press, and the
  // buttons on the picture keep their own.
  const grab = (event: React.PointerEvent) => { if (event.button > 0 || (event.target as HTMLElement).closest('button, a, input, select')) return; drag.current = { x: event.clientX, y: event.clientY, from: at, id: event.pointerId, moved: false }; };
  const move = (event: React.PointerEvent) => {
    const held = drag.current;
    if (!held) return;
    const dx = event.clientX - held.x, dy = event.clientY - held.y;
    if (!held.moved) { if (Math.hypot(dx, dy) < 5) return; held.moved = true; event.currentTarget.setPointerCapture(held.id); }
    setAt(within({ x: held.from.x + dx, y: held.from.y + dy }));
  };
  const grab0 = (event: React.PointerEvent) => { drag.current = { x: event.clientX, y: event.clientY, from: at, id: event.pointerId, moved: false }; };
  // Its own corner is the top right, as high as the room's buttons leave free.
  const home = () => { placed.current = false; setAt(within({ x: 0, y: -9999 })); window.localStorage.removeItem(STACK_AT_KEY); };
  const drop = () => { const held = drag.current; drag.current = null; if (held?.moved) setAt(now => { placed.current = true; window.localStorage.setItem(STACK_AT_KEY, JSON.stringify(now)); return now; }); };
  const setSize = extras.teach?.setSize, mainStep = sizes?.main ?? CLASS_STEP, scale = CLASS_STEPS[mainStep] ?? 1, boardStep = sizes?.board ?? CLASS_STEP;
  // The boxes stay clear of the call's own buttons: the students' row stands above them, and the teacher's box cannot be dragged over them.
  const wrap = useRef<HTMLElement>(null), [floor, setFloor] = useState(0), on = call.phase === 'on';
  const [gaugeShown, flipGauge] = useMicGauge(), [picking, setPicking] = useState<'' | 'mic' | 'cam' | 'all'>('');
  useEffect(() => { setAt(now => { const next = within(placed.current ? now : { x: 0, y: -9999 }); return next.x === now.x && next.y === now.y ? now : next; }); }, [mainStep, boardStep, extras.boardOn, floor]); // eslint-disable-line react-hooks/exhaustive-deps -- a new size, or the room being laid out, can leave the box out of place
  useEffect(() => {
    if (!on) return;
    const measure = () => { const room = wrap.current?.getBoundingClientRect(), bar = document.querySelector('[role=toolbar][data-lesson-bar]')?.getBoundingClientRect(); if (room && bar && bar.height) setFloor(Math.max(0, Math.round(room.bottom - bar.top)));
      if (!drag.current) setAt(now => { const next = fit.current(placed.current ? now : { x: 0, y: -9999 }); return next.x === now.x && next.y === now.y ? now : next; }); };
    measure(); const timer = window.setInterval(measure, 1500); window.addEventListener('resize', measure);
    return () => { window.clearInterval(timer); window.removeEventListener('resize', measure); };
  }, [on]);
  if (call.phase !== 'on') return null;
  const faces = facesOf(call, me);
  const teacher = teaching ? faces[0] : faces.find(face => face.teacher && !face.screen);
  // The top right is the teacher's place, or a shared screen's: a student who is in before the teacher stays at the bottom left.
  const main = faces.find(face => face.screen && face.id !== screenTile(OWN)) ?? teacher;
  const rest = extras.boardOn ? faces : faces.filter(face => face !== main);
  // The own picture is the large one (the teacher's screen): its gauge hangs at its left and its buttons stand right under it.
  const ownMain = !extras.boardOn && main?.id === OWN;
  // The own picture's buttons, right under it: the gauge's switch, microphone, camera, and leaving the video.
  const teach = extras.teach;
  const gear = (kind: 'mic' | 'cam') => { const title = kind === 'mic' ? t('Choose a microphone', '마이크 고르기') : t('Choose a camera', '카메라 고르기');
    return (kind === 'mic' ? call.gear.mics : call.gear.cams).length > 0 && <button type="button" className={css.underPick} onClick={() => setPicking(now => now === kind ? '' : kind)} aria-expanded={picking === kind} aria-label={title} title={title} data-self-gear={kind}><ChevronDown size={15} aria-hidden /></button>; };
  const strip = <div className={css.stackUnder} data-stack-under="" data-teach={teaching ? '' : undefined}>
        <button type="button" onClick={flipGauge} aria-pressed={gaugeShown} data-mic-gauge-toggle="" title={t('Show or hide the microphone level', '마이크 음량 게이지 보이기·숨기기')}><Gauge size={16} aria-hidden /><span>{gaugeShown ? t('Gauge on', '게이지 켜짐') : t('Gauge off', '게이지 꺼짐')}</span></button>
        <span className={css.underPair}><button type="button" onClick={() => call.toggle('mic')} aria-pressed={call.mic} data-self-mic="" title={call.mic ? t('Mute', '마이크 끄기') : t('Unmute', '마이크 켜기')}>{call.mic ? <Mic size={16} aria-hidden /> : <MicOff size={16} aria-hidden />}<span>{call.mic ? t('Mic on', '마이크 켜짐') : t('Mic off', '마이크 꺼짐')}</span></button>{gear('mic')}</span>
        <span className={css.underPair}><button type="button" onClick={() => call.toggle('cam')} aria-pressed={call.cam} data-self-cam="" title={call.cam ? t('Camera off', '카메라 끄기') : t('Camera on', '카메라 켜기')}>{call.cam ? <Video size={16} aria-hidden /> : <VideoOff size={16} aria-hidden />}<span>{call.cam ? t('Camera on', '카메라 켜짐') : t('Camera off', '카메라 꺼짐')}</span></button>{gear('cam')}</span>
        {/* A small box (a phone) has no room for the gauge's switch and two arrows: one button opens all of them as a list. */}
        <button type="button" className={css.underMore} onClick={() => setPicking(now => now === 'all' ? '' : 'all')} aria-expanded={picking === 'all'} data-self-more="" aria-label={t('Choose a microphone or camera, show the gauge', '마이크·카메라 기기 고르기, 게이지 보기')} title={t('Choose a microphone or camera, show the gauge', '마이크·카메라 기기 고르기, 게이지 보기')}><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">settings</span><span>{t('Setup', '설정')}</span></button>
        {/* The teacher's say over the pictures: whether the students may enlarge each other. */}
        {teach && <button type="button" data-class-lock="" aria-pressed={teach.lock} onClick={() => teach.setLock(!teach.lock)}
          title={teach.lock ? t('Students cannot enlarge each other. Press to allow it', '학생끼리 크게 볼 수 없어요. 누르면 허용해요') : t('Students can enlarge each other. Press to lock', '학생끼리 크게 볼 수 있어요. 누르면 잠가요')}>
          {teach.lock ? <Lock size={16} aria-hidden /> : <LockOpen size={16} aria-hidden />}<span>{teach.lock ? t('Zoom locked', '확대 잠금') : t('Zoom open', '확대 허용')}</span></button>}
        {/* The teacher ends the video here; a student leaves by the call's own red button below. */}
        {teaching && <button type="button" onClick={() => onPick('')} data-stack-wide="" title={t('Show only the video, everyone at once', '화상만 크게, 모두 한눈에 보기')}><Maximize2 size={16} aria-hidden /><span>{t('Video only', '화상만 보기')}</span></button>}
        {teaching && <button type="button" onClick={() => { if (opened) onEndLesson?.(); call.leave(); }} data-end="" data-stack-end="" title={opened ? t('Turns your video off and ends the running class: attendance is written and the students may leave', '내 화상을 끄고 진행 중인 수업을 끝내요. 출석이 기록되고 학생들이 나갈 수 있어요') : t('Turns your video off. The class itself is ended in the class panel, where attendance is written', '내 화상을 꺼요. 수업 자체는 출석이 기록되는 수업 패널에서 끝내요')}><PhoneOff size={16} aria-hidden /><span>{opened ? t('End lesson', '수업 끝내기') : t('End video', '화상 끝내기')}</span></button>}
        {picking && <div className={css.underMenu} role="menu" aria-label={picking === 'mic' ? t('Choose a microphone', '마이크 고르기') : picking === 'cam' ? t('Choose a camera', '카메라 고르기') : t('Microphone, camera and gauge settings', '마이크·카메라·게이지 설정')} data-self-gear-list="" data-all={picking === 'all' ? '' : undefined}>
          {picking === 'all' && <button type="button" role="menuitemcheckbox" aria-checked={gaugeShown} onClick={flipGauge} data-self-more-gauge="">{gaugeShown ? <Check size={15} aria-hidden /> : <i />}<span>{t('Show the microphone level', '마이크 음량 게이지 보기')}</span></button>}
          {(picking === 'all' ? ['mic', 'cam'] as const : [picking]).map(kind => { const list = kind === 'mic' ? call.gear.mics : call.gear.cams;
            return !!list.length && <Fragment key={kind}>{picking === 'all' && <p>{kind === 'mic' ? t('Microphone', '마이크') : t('Camera', '카메라')}</p>}
              {list.map(item => { const used = item.id === (kind === 'mic' ? call.gear.micId : call.gear.camId);
                return <button key={item.id} type="button" role="menuitemradio" aria-checked={used} onClick={() => { call.pick(kind, item.id); setPicking(''); }}>{used ? <Check size={15} aria-hidden /> : <i />}<span translate="no">{item.label}</span></button>; })}</Fragment>; })}
        </div>}
  </div>;
  // A student's own picture stands first at the bottom left, with the same gauge and buttons as the teacher's.
  const mine = ownMain ? undefined : rest.find(face => face.id === OWN), others = rest.filter(face => face !== mine);
  const mineStep = call.self ? sizes?.[call.self] ?? CLASS_STEP : CLASS_STEP;
  // The teacher's box stands at the top right and is the one that moves; the students' boxes line up from the bottom left.
  return <section ref={wrap} className={css.stackWrap} data-class-stack="" data-count={faces.length} aria-label={t('Video call', '화상 대화')} data-scale={scale} style={{ '--scale': scale, ...(floor ? { '--floor': floor + 'px' } : {}) } as React.CSSProperties}>
    {(extras.boardOn || main) && <div ref={block as React.RefObject<HTMLDivElement>} className={css.stack} data-stack-box="" data-board={extras.boardOn ? boardStep : undefined} style={{ translate: at.x + 'px ' + at.y + 'px', ...(extras.boardOn ? { '--board': (BOARD_WIDTHS[boardStep] ?? 800) + 'px' } : {}) } as React.CSSProperties}>
      {/* The whiteboard is drawn on, so there the box keeps a handle of its own. */}
      {extras.boardOn && <div className={css.stackTools}>
        <button type="button" className={css.stackGrip} data-stack-grip="" title={t('Drag to move. Double press to put it back', '끌어서 옮기기 · 두 번 누르면 제자리로')} aria-label={t('Move', '옮기기')}
        onPointerDown={grab0} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop} onDoubleClick={home}><GripHorizontal size={18} aria-hidden /><span>{t('Move', '이동')}</span></button>
        {/* The size of the board is the teacher's to set, and it is the same on every student's screen. */}
        {setSize && <span className={css.boardSize} role="group" aria-label={t('Whiteboard size', '화이트보드 크기')} data-board-size="">
          <button type="button" data-board-smaller="" disabled={boardStep <= 0} onClick={() => setSize('board', boardStep - 1)} title={t('Smaller for everyone', '모두에게 작게')} aria-label={t('Make the whiteboard smaller', '화이트보드 작게')}><Minus size={16} aria-hidden /></button>
          <span aria-live="polite">{t('Size', '크기')} {boardStep + 1}/{BOARD_WIDTHS.length}</span>
          <button type="button" data-board-larger="" disabled={boardStep >= BOARD_WIDTHS.length - 1} onClick={() => setSize('board', boardStep + 1)} title={t('Larger for everyone', '모두에게 크게')} aria-label={t('Make the whiteboard larger', '화이트보드 크게')}><Plus size={16} aria-hidden /></button></span>}
      </div>}
      {extras.boardOn ? <div className={css.stackBoard}><CallBoard board={extras.board} onClose={() => extras.showBoard(false)} /></div>
        : main && <div className={css.stackHold} data-stack-drag="" title={t('Drag the picture to move it. Double press to put it back', '영상을 끌어서 옮겨요 · 두 번 누르면 제자리로')} onPointerDown={grab} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop} onDoubleClick={event => { if (!(event.target as HTMLElement).closest('button')) home(); }}>{ownMain && <MicGauge stream={call.own} on={call.mic} beside />}<ul className={css.stackMain} data-stack-main="">
          <Tile key={main.id} face={main} call={call} large onExpand={onPick} step={mainStep} onStep={setSize && (step => setSize('main', step))} /></ul></div>}
      {ownMain && strip}
    </div>}
    {/* A student's own picture stands at the top left; the others' pictures line up from the bottom left. */}
    {mine && <div className={css.ownCell} data-own-cell="" data-gauge={gaugeShown ? '' : undefined} style={{ '--scale': CLASS_STEPS[mineStep] ?? 1 } as React.CSSProperties}>
      <div className={css.stackHold}><MicGauge stream={call.own} on={call.mic} beside />
        <ul className={css.ownTile}><Tile face={mine} call={call} onExpand={onPick} step={mineStep} onStep={setSize && call.self ? step => setSize(call.self, step) : undefined} /></ul></div>
      {strip}
    </div>}
    {!!others.length && <div className={css.stackLow} data-stack-low="" data-mates={mine ? '' : undefined} data-crowd={others.length > 5 ? 'many' : others.length > 3 ? 'some' : undefined}>
      {!!others.length && <ul className={css.stackRow} data-stack-row="">{others.map(face => { const sized = !face.screen;
        return <Tile key={face.id} face={face} call={call} onExpand={!locked || face.teacher || face.screen ? onPick : undefined}
          step={sized ? sizes?.[face.id] ?? CLASS_STEP : CLASS_STEP} onStep={setSize && sized ? step => setSize(face.id, step) : undefined} />; })}</ul>}
    </div>}
  </section>;
}

/** The call's own strip of buttons, kept apart from the room and the character's controls. */
export function TeacherCallBar({ call, extras, onWiden, onUsed, bare }: { call: RoomCall; extras: CallExtras; onWiden: () => void; onUsed?: () => void; bare?: boolean }) {
  const { t } = useUiLanguage();
  if (call.phase !== 'on') return null;
  return <div className={css.strip} role="group" aria-label={t('Video call', '화상 대화')} onClick={event => { if (event.detail) onUsed?.(); }}>
    <Notes call={call} /><Controls call={call} extras={extras} onWiden={onWiden} bare={bare} />
  </div>;
}

/** The call filling a layer popup: on a narrow screen the whiteboard, or one face or shared screen large, with the others down the side. */
export function TeacherCallStage({ call, me, extras, featured, onPick, locked, focus, gallery }: { call: RoomCall; me: string; extras: CallExtras; featured?: string; onPick: (id: string) => void;
  /** The teacher's view: with no one picked, everyone is shown in one even grid. */ gallery?: boolean;
  /** Only the teacher and a shared screen can be opened large. */ locked?: boolean; /** The teacher chose to be shown large to the class. */ focus?: 'teacher' | 'close' }) {
  const { t } = useUiLanguage();
  if (call.phase !== 'on') return null;
  const faces = facesOf(call, me);
  // A shared screen comes first; else the face that was pressed; else the first colleague.
  const main = faces.find(face => face.id === featured) ?? faces.find(face => face.screen && face.id !== screenTile(OWN)) ?? faces[1] ?? faces[0];
  const rest = extras.boardOn ? faces : faces.filter(face => face !== main);
  const fill = focus && !main.screen ? focus : undefined;
  // Everyone at once, in the camera's own shape: the students first and the own picture last. Pressing a face shows it large.
  if (gallery && !extras.boardOn && !faces.some(face => face.id === featured) && !faces.some(face => face.screen)) {
    const all = [...faces.filter(face => face.id !== OWN), ...faces.filter(face => face.id === OWN)], cols = Math.ceil(Math.sqrt(all.length)), rows = Math.ceil(all.length / cols);
    return <section className={css.stage} data-gallery="" aria-label={t('Video call', '화상 대화')}>
      <ul className={css.gallery} data-call-gallery="" style={{ '--cols': cols, '--rows': rows, '--tall-cols': all.length <= 4 ? 1 : 2, '--tall-rows': all.length <= 4 ? all.length : Math.ceil(all.length / 2) } as React.CSSProperties}>{all.map(face => <Tile key={face.id} face={face} call={call} onPick={face.id === OWN ? undefined : onPick} />)}</ul>
      <div className={css.bar}><Notes call={call} /><Controls call={call} extras={extras} /></div>
    </section>;
  }
  return <section className={css.stage} data-focus={fill} aria-label={t('Video call', '화상 대화')}>
    <div className={css.view} data-board={extras.boardOn ? '' : undefined}>
      {extras.boardOn ? <CallBoard board={extras.board} onClose={() => extras.showBoard(false)} />
        : <ul className={css.main}><Tile key={main.id} face={main} call={call} large fill={fill} /></ul>}
      {!!rest.length && <ul className={css.column} data-many={rest.length > 2 ? '' : undefined} style={{ '--cols': rest.length <= 4 ? rest.length : Math.ceil(rest.length / 2) } as React.CSSProperties}>{rest.map(face => <Tile key={face.id} face={face} call={call} onPick={extras.boardOn || focus || (locked && !face.teacher && !face.screen && face.id !== OWN) ? undefined : onPick} />)}</ul>}
    </div>
    <div className={css.bar}><Notes call={call} /><Controls call={call} extras={extras} /></div>
  </section>;
}

/** Why a call could not be joined or ended by itself. A full call has its own card, `CallFull`. */
export function callNotice(call: RoomCall, t: (en: string, ko: string) => string) {
  if (call.phase !== 'off') return '';
  return call.notice === 'idle' ? t('The video was ended because nothing was done here for 15 minutes. Press the button to come back in.', '15분 동안 아무 동작이 없어 화상을 끝냈어요. 버튼을 누르면 다시 들어갈 수 있어요.')
    : call.notice === 'moved' ? t('You joined this call from another tab or device, so it ended here.', '다른 창이나 기기에서 이 통화에 들어가서, 여기서는 통화가 끝났어요.')
    : call.notice === 'offline' ? (call.lesson ? t('The video classroom could not be joined. It is open to the teacher and the booked students until the lesson is over.', '화상 교실에 들어가지 못했어요. 수업이 끝나기 전까지, 선생님과 예약한 학생만 들어갈 수 있어요.')
      : t('Could not connect to the call. Please try again.', '화상 대화에 연결하지 못했어요. 다시 시도해 주세요.')) : '';
}

/**
 * A call with no seat left: who is in it, and what can be done. When one of the seats is held by this same account
 * (another tab, or a phone left in the call), that one can be disconnected so this one gets in.
 */
export function CallFull({ call }: { call: RoomCall }) {
  const { t } = useUiLanguage();
  if (call.phase !== 'off' || call.notice !== 'full') return null;
  const mine = call.crowd.some(person => person.twin);
  return <div className={css.full} role="alertdialog" aria-label={t('The call is full', '통화가 가득 찼어요')} data-call-full="">
    <strong>{call.lesson ? t('The video classroom is full (' + call.seats + ' people).', '화상 교실이 가득 찼어요(' + call.seats + '명).') : t('The call is full (' + call.seats + ' people).', '화상 대화가 가득 찼어요(' + call.seats + '명).')}</strong>
    {call.crowd.length > 0 && <>
      <span>{t('In the call now', '지금 통화 중인 사람')}</span>
      <ul>{call.crowd.map((person, index) => <li key={index} data-twin={person.twin || undefined}>
        <b translate="no">{person.teacher ? teacherNickname(person.name) : person.name}</b>
        {person.twin && <i>{t('me, on another tab or device', '나 · 다른 창이나 기기')}</i>}</li>)}</ul>
    </>}
    <p>{mine ? t('You are already in this call somewhere else. Disconnect it there and join here?', '내 계정이 다른 창이나 기기에서 이미 이 통화에 들어가 있어요. 그쪽 접속을 끊고 여기서 들어갈까요?')
      : t('Ask someone to leave, then try again.', '통화 중인 분이 나가면 다시 들어갈 수 있어요.')}</p>
    <div>
      {mine && <button type="button" data-call-claim="" onClick={() => void call.join(true)}><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">call_end</span>{t('Disconnect there and join here', '그쪽 끊고 여기서 들어가기')}</button>}
      <button type="button" data-plain={mine ? '' : undefined} onClick={() => void call.join()}><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">refresh</span>{t('Try again', '다시 시도')}</button>
      <button type="button" data-plain="" onClick={call.dismiss}><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">close</span>{t('Close', '닫기')}</button>
    </div>
  </div>;
}
