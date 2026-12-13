'use client';

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Armchair, ArrowUpRight, Footprints, Video, Hand, Heart, HeartHandshake, Landmark, Music2, Shirt, Sprout, Trophy, Users, X, Zap } from 'lucide-react';
import { Nanum_Brush_Script } from 'next/font/google';
import { useSearchParams } from 'next/navigation';
import { CharacterSprite } from '@/components/campus/CharacterView';
import type { SpriteHandle } from '@/components/campus/PlazaAvatar';
import { useRemoteActor, type PlazaPeer } from '@/components/campus/PlazaStage';
import { useGateRoom } from '@/components/campus/useGateRoom';
import type { CharacterLook } from '@/lib/campus/character-look';
import { mountPlaza, type PlazaController } from '@/components/campus/plaza-controller';
import type { Point } from '@/lib/campus/plaza-map';
import { TEACHER_WORLD, teacherPlaces, teacherScene, teacherSeats, type TeacherLink, type TeacherPlace, type TeacherPlaceId } from '@/lib/campus/teacher-world';
import { createClient } from '@/lib/supabase/client';
import { useUiLanguage } from '@/lib/i18n/language';
import { translateUi } from '@/lib/i18n/messages';
import { teacherNickname } from '@/lib/i18n/teacher-format';
import { startingTeacherLook, TeacherAvatarDialog, useTeacherAvatar } from './TeacherAvatar';
import { callNotice, TeacherCallDock, TeacherCallStage } from './TeacherCall';
import { useRoomCall } from './useRoomCall';
import css from './TeacherWorld.module.css';

const icons = { maru: Landmark, meeting: Users, staffroom: Armchair, counsel: HeartHandshake, garden: Sprout };
const idle = () => {};
/** The MVP's name is written large in a brush hand, like a name board in a hanok. Free to use (SIL Open Font License). */
const brush = Nanum_Brush_Script({ weight: '400', preload: false, display: 'swap' });

type MvpRow = { id: string; name: string; votes: number };
const spans = [['today', 'Today', '오늘'], ['week', 'This week', '이번 주'], ['month', 'This month', '이번 달'], ['year', 'This year', '올해']] as const;
type MvpBoard = Partial<Record<typeof spans[number][0], MvpRow[]>>;
/** Who colleagues and students have backed most today, this week, this month and this year. */
function useMvpBoard() {
  return useQuery({
    // The database signals each change (see `useLiveMvpBoard`); the minute lookup covers a missed signal.
    queryKey: ['ssaem-mvp-board'], staleTime: 60_000, refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await createClient().rpc('ssaem_mvp_board');
      if (error) throw error;
      return data as unknown as MvpBoard;
    },
  });
}
/** Redraws every MVP board the moment a recommendation or a vote changes the standings. Use once per page. */
function useLiveMvpBoard() {
  const queries = useQueryClient();
  useEffect(() => {
    const db = createClient();
    const signal = db.channel('ssaem-mvp-board').on('broadcast', { event: 'changed' }, () => {
      void queries.invalidateQueries({ queryKey: ['ssaem-mvp-board'] });
    }).subscribe();
    return () => { void db.removeChannel(signal); };
  }, [queries]);
}
/** The wall board: this month's MVP in large brush writing. The rankings of every period open from it. */
function MvpWall({ board }: { board?: MvpBoard }) {
  const { t, lang } = useUiLanguage();
  const shown = (row: MvpRow) => lang === 'ko' ? teacherNickname(row.name) : row.name;
  // Early in a month nobody may lead it yet; the year's leader holds the board until someone does.
  const span = spans.find(([key]) => key === (board?.month?.length ? 'month' : 'year'))!;
  const star = board?.[span[0]]?.[0];
  return <>
    <small>{star ? t(span[1] + '’s MVP', span[2] + '의 MVP') : t('This month’s MVP', '이번 달의 MVP')}</small>
    <em className={brush.className} translate="no" data-empty={star ? undefined : ''}>{star ? shown(star) : t('Who will it be?', '누가 될까요?')}</em>
  </>;
}
/** Every period's ranking, five names each with their counts. */
function MvpRanks({ board }: { board?: MvpBoard }) {
  const { t, lang } = useUiLanguage();
  return <div className={css.ranksFull}>{spans.map(([key, en, ko]) => {
    const rows = (board?.[key] ?? []).slice(0, 5);
    return <div key={key}>
      <b>{t(en, ko)}</b>
      {rows.length ? <ol>{rows.map((row, index) => <li key={row.id}>
        <i>{index + 1}</i><span translate="no">{lang === 'ko' ? teacherNickname(row.name) : row.name}</span>
        <small>{t(row.votes + ' votes', row.votes + '표')}</small>
      </li>)}</ol> : <p>{t('No recommendations yet.', '아직 추천이 없어요.')}</p>}
    </div>;
  })}</div>;
}

/** Another teacher in the same room, drawn where they stand and moving as they move. */
function Colleague({ peer }: { peer: PlazaPeer }) {
  const { anchor, sprite } = useRemoteActor(peer, idle);
  const start = useRef(peer).current;
  return <div ref={anchor} className={css.actor} data-plaza-peer={peer.id} style={{ transform: 'translate(' + start.x + 'px,' + start.y + 'px)', zIndex: Math.round(start.y * 10) }}>
    {peer.character && <div className={css.figure}><CharacterSprite ref={sprite} look={peer.character} /></div>}
    <div className={css.name} translate="no">{teacherNickname(peer.name)}</div>
  </div>;
}

/** One room, walked with the same engine as the student campus: held keys, running, dragging the view and all. */
function WalkableRoom({ place, from, look, name, owner, hintId, onOpen, onBoard, controller }: {
  controller: MutableRefObject<PlazaController | undefined>; owner: string;
  place: TeacherPlace; from?: TeacherPlaceId; look: CharacterLook; name: string; hintId: string; onOpen: (link: TeacherLink) => void; onBoard: () => void;
}) {
  const { t, lang } = useUiLanguage();
  const stage = useRef<HTMLDivElement>(null), world = useRef<HTMLDivElement>(null);
  const player = useRef<HTMLDivElement>(null), destination = useRef<HTMLSpanElement>(null);
  const sprite = useRef<SpriteHandle>(null);
  // Coming through a door, you start at the door you came through.
  const start = (from && place.links.find(link => link.to === from)?.at) || place.spawn;
  const scene = useMemo(() => teacherScene(place, start), [place, start]);
  const spot = useRef<Point>(start);
  const seats = teacherSeats(place);
  /** The door, object or cushion the teacher asked for; it is used once they stand in front of it. */
  const wanted = useRef<{ at: Point; use: () => void; direct: boolean }>();
  /** The last press: what kind of pointer, and where, so a drag of the view is not taken for a press. */
  const press = useRef({ pointer: '', x: 0, y: 0 });
  // Starting in a doorway, the door stays shut until the teacher has stepped away from it.
  const armed = useRef(scene.entranceAt(start) === null);
  const open = useRef(onOpen), readBoard = useRef(onBoard);
  /** Goes through a door once, however it was reached: walking into it and arriving at a pressed door can both report it. */
  const left = useRef(false);
  const enter = useCallback((link: TeacherLink) => {
    if (left.current) return;
    left.current = !!link.to;
    controller.current?.suspend();
    open.current(link);
  }, [controller]);
  useLayoutEffect(() => { open.current = onOpen; readBoard.current = onBoard; });
  const mvp = useMvpBoard();
  // Teachers in the same room see each other. A cushion is not floor, so a colleague's place on or beside one is accepted too.
  const shared = useMemo(() => ({ world: scene.world, spawn: scene.spawn,
    walkable: (point: Point) => scene.walkable(point) || teacherSeats(place).some(seat => Math.hypot(seat.x - point.x, seat.y - point.y) < 90) }), [scene, place]);
  const live = useGateRoom(shared, { key: owner, name, look }, 'teacher-room-' + place.id, true);
  const publish = useRef(live.publishPose);
  useLayoutEffect(() => { publish.current = live.publishPose; });
  const arrive = useCallback(() => {
    const goal = wanted.current;
    if (!goal || Math.hypot(spot.current.x - goal.at.x, spot.current.y - goal.at.y) > 2) return;
    wanted.current = undefined;
    goal.use();
  }, []);
  useLayoutEffect(() => {
    const made = mountPlaza({ stage: stage.current!, world: world.current!, player: player.current!, destination: destination.current! },
      (...frame) => sprite.current?.show(...frame), door => {
        const link = door && armed.current ? place.links.find(item => item.id === door) : undefined;
        if (!door) armed.current = true;
        if (link) enter(link);
      }, idle,
      pose => { spot.current = pose; publish.current(pose); if (pose.motion === 'idle') arrive(); }, idle, () => false, scene);
    controller.current = made;
    return () => { controller.current = undefined; made.destroy(); };
  }, [scene, arrive, controller, place, enter]);
  const goalOf = (target: EventTarget) => {
    const id = (target as Element).closest<HTMLElement>('[data-entrance]')?.dataset.entrance;
    const link = place.links.find(item => item.id === id), seat = seats.find(item => item.id === id);
    // A door to another room is walked to and then gone through. An object that opens a teacher page opens at once.
    if (link) return { at: link.at, direct: !link.to, use() { enter(link); } };
    if (seat) return { at: seat.at, direct: false, use() { controller.current?.sitAt(seat, seat.facing); } };
    if (id === 'mvp' && place.board) return { at: place.board.at, direct: true, use() { controller.current?.suspend(); readBoard.current(); } };
  };

  return <div ref={stage} className={css.viewport} tabIndex={0} role="group"
    aria-label={translateUi(place.name, lang)} aria-describedby={hintId}
    onPointerDownCapture={event => { wanted.current = goalOf(event.target); press.current = { pointer: event.pointerType, x: event.clientX, y: event.clientY }; }}
    onKeyDown={event => { if (event.target === event.currentTarget) wanted.current = undefined; }}
    onClick={event => {
      // On a touch screen the engine walks to what was pressed and it is used on arrival.
      // With a mouse or the keyboard an object or the board opens at once; a door or a cushion is walked to first.
      const touch = event.detail !== 0 && press.current.pointer === 'touch';
      const goal = event.detail === 0 ? goalOf(event.target) : wanted.current;
      const dragged = event.detail !== 0 && Math.hypot(event.clientX - press.current.x, event.clientY - press.current.y) >= 7;
      if (touch || !goal || dragged) { arrive(); return; }
      wanted.current = undefined;
      if (goal.direct) goal.use();
      else { wanted.current = goal; controller.current?.walkTo(goal.at); }
    }}>
    <div ref={world} className={css.scene} style={TEACHER_WORLD}>
      <div className={css.art} style={{ backgroundImage: 'url(' + scene.image + ')' }} />
      {place.links.map(link => {
        const [left, top, right, bottom] = link.box;
        const middle = (left + right) / 2 / TEACHER_WORLD.width;
        // Labels stay inside the picture: at the edges they hug the door's outer side, at the bottom they sit low.
        const side = middle < .15 ? 'left' : middle > .85 ? 'right' : undefined;
        const low = bottom > .95 * TEACHER_WORLD.height;
        return <button key={link.id} type="button" aria-haspopup={link.to ? undefined : 'dialog'} className={css.link} data-entrance={link.id} data-door={link.to ? '' : undefined}
          data-side={side} data-low={low ? '' : undefined} style={{ left, top, width: right - left, height: bottom - top }}>
          <span>{translateUi(link.name, lang)}</span>
        </button>;
      })}
      {place.board && <button type="button" className={css.board} data-entrance="mvp" aria-haspopup="dialog"
        style={{ left: place.board.box[0], top: place.board.box[1], width: place.board.box[2] - place.board.box[0], height: place.board.box[3] - place.board.box[1] }}>
        <strong><Trophy size={20} aria-hidden />{t('MVP Teachers', 'MVP 선생님')}</strong>
        {mvp.isError ? <p>{t('Could not load the ranking.', '순위를 불러오지 못했어요.')}</p> : <MvpWall board={mvp.data} />}
      </button>}
      {seats.map(seat => <button key={seat.id} type="button" className={css.seat} data-entrance={seat.id}
        style={{ left: seat.x, top: seat.y }} aria-label={t('Sit on the cushion', '방석에 앉기')} />)}
      <span ref={destination} hidden className={css.destination} aria-hidden="true" />
      {live.peers.map(peer => <Colleague key={peer.id} peer={peer} />)}
      <div ref={player} className={css.actor} data-plaza-player="">
        <div className={css.figure}><CharacterSprite ref={sprite} look={look} lead /></div>
        <div className={css.name} translate="no">{teacherNickname(name)}</div>
      </div>
    </div>
  </div>;
}

/**
 * The controls, as one quiet row under the map: the keys that move the character, then the same actions
 * a student has on the campus (wave, bow, dance), which are buttons. A touch screen gets taps in place of keys.
 */
function ControlGuide({ controller }: { controller: MutableRefObject<PlazaController | undefined> }) {
  const { t } = useUiLanguage();
  const key = (...caps: string[]) => caps.map((cap, index) => <kbd key={index}>{cap}</kbd>);
  const hints: { on: 'keys' | 'touch'; mark: ReactNode; title: string }[] = [
    { on: 'keys', mark: key('←', '↑', '↓', '→'), title: t('Walk', '걷기') },
    { on: 'keys', mark: key(t('Arrow twice', '화살표 두 번')), title: t('Run', '달리기') },
    { on: 'keys', mark: key('C'), title: t('Sit', '앉기') },
    { on: 'keys', mark: key('Space'), title: t('Jump', '점프') },
    { on: 'touch', mark: <Footprints size={18} aria-hidden />, title: t('Tap to walk', '누르면 걷기') },
    { on: 'touch', mark: <Zap size={18} aria-hidden />, title: t('Tap twice to run', '두 번 누르면 달리기') },
  ];
  const actions: { on?: 'touch'; icon: ReactNode; title: string; shortcut?: string; run: (made: PlazaController) => void }[] = [
    { on: 'touch', icon: <Armchair size={17} aria-hidden />, title: t('Sit', '앉기'), run: made => made.toggleSit() },
    { icon: <Hand size={17} aria-hidden />, title: t('Wave', '인사하기'), shortcut: '1', run: made => made.perform('wave') },
    { icon: <Heart size={17} aria-hidden />, title: t('Bow', '목례하기'), shortcut: '2', run: made => made.perform('bow') },
    { icon: <Music2 size={17} aria-hidden />, title: t('Dance', '춤추기'), shortcut: '3', run: made => made.perform('dance') },
  ];
  // The number keys do the same as the buttons.
  useEffect(() => {
    const act = (event: Event) => controller.current?.perform((event as CustomEvent<'wave' | 'bow' | 'dance'>).detail);
    window.addEventListener('campus-action', act);
    return () => window.removeEventListener('campus-action', act);
  }, [controller]);
  return <ul className={css.guide} aria-label={t('Character controls', '캐릭터 조작')}>
    {hints.map(hint => <li key={hint.on + hint.title} className={css.hint} data-on={hint.on}><span className={css.mark}>{hint.mark}</span>{hint.title}</li>)}
    {actions.map(action => <li key={action.title} data-on={action.on}>
      <button type="button" onClick={event => {
        const made = controller.current;
        if (!made) return;
        action.run(made);
        // After a mouse press the keys go back to the map, so the arrows keep working.
        if (event.detail) made.recenter();
      }} aria-keyshortcuts={action.shortcut}>{action.shortcut && <kbd>{action.shortcut}</kbd>}{action.icon}{action.title}</button>
    </li>)}
  </ul>;
}

function WorldDialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { t } = useUiLanguage();
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return <dialog ref={dialog} className={css.dialog} aria-label={title} onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className={css.dialogHead}><h2>{title}</h2><button type="button" onClick={onClose} aria-label={t('Close', '닫기')}><X size={21} /></button></div>
    {children}
  </dialog>;
}

type RoomLocation = { place: TeacherPlace; from?: TeacherPlaceId };
type WorldPage = { href: string; name: string };

function RoomView({ place, from, name, owner, look, visit, openPage, openAvatar, openBoard }: RoomLocation & {
  openBoard: () => void; owner: string;
  name: string; look: CharacterLook; visit: (id: TeacherPlaceId, from?: TeacherPlaceId) => void;
  openPage: (page: WorldPage) => void; openAvatar: () => void;
}) {
  const { t, lang } = useUiLanguage();
  const hintId = useId();
  const controller = useRef<PlazaController>();
  const action = place.href && place.action ? { href: place.href, name: place.action } : null;
  // The counselling room has a face-to-face call. It belongs to the room: walking out of the room leaves it.
  const call = useRoomCall('teacher-room-' + place.id + '-call', name);
  const leaveCall = call.leave;
  useEffect(() => leaveCall, [place.id, leaveCall]);
  const callProblem = callNotice(call, t);
  // The call sits beside the room: faces down the left edge. A pressed face, or a screen someone starts sharing, opens large in a layer popup.
  const [callWide, setCallWide] = useState(false), [featured, setFeatured] = useState<string>();
  const sharing = call.parties.find(party => party.screen)?.id;
  useEffect(() => { if (sharing) { setFeatured(sharing); setCallWide(true); } }, [sharing]);
  const me = t('Me', '나');
  return <section className={css.room} aria-label={translateUi(place.name, lang)}>
      <div className={css.roomHeading}>
        <nav aria-label={t('Travel to a place', '장소 이동')} className={css.places}>{teacherPlaces.map(item => {
          const Icon = icons[item.id];
          return <button key={item.id} type="button" onClick={() => visit(item.id)}
            aria-current={place.id === item.id ? 'location' : undefined}><Icon size={17} />{translateUi(item.name, lang)}</button>;
        })}</nav>
        <div className={css.tools}>
          {place.call && call.phase !== 'on' && <button type="button" className={css.action} onClick={() => { setCallWide(false); setFeatured(undefined); void call.join(); }} disabled={call.phase === 'joining'}>
            <Video size={17} aria-hidden />{call.phase === 'joining' ? t('Joining…', '참여하는 중…') : t('Video call', '화상 대화')}</button>}
          {action ? <button type="button" className={css.action} aria-haspopup="dialog"
            onClick={() => openPage(action)}>{translateUi(action.name, lang)}<ArrowUpRight size={16} /></button> :
            place.note && <span className={css.note}>{translateUi(place.note, lang)}</span>}
          <button type="button" className={css.avatar} aria-haspopup="dialog" onClick={openAvatar}>
            <Shirt size={17} />{t('Avatar settings', '아바타 설정')}
          </button>
        </div>
      </div>
      <div className={css.stage} style={{ backgroundImage: 'linear-gradient(#1d3327d9, #1d3327d9), url(/img/teacher/world-' + place.id + '.webp)' }}>
        <WalkableRoom key={place.id + (from ?? '')} place={place} from={from} name={name} owner={owner} look={look} hintId={hintId} onBoard={openBoard} controller={controller}
          onOpen={link => link.to ? visit(link.to, place.id) : openPage({ href: link.href, name: link.name })} />
        {place.call && !callWide && <TeacherCallDock call={call} me={me} onUsed={() => controller.current?.recenter()} onWiden={() => { setFeatured(undefined); setCallWide(true); }} onPick={id => { setFeatured(id); setCallWide(true); }} />}
        {place.call && callWide && call.phase === 'on' && <WorldDialog title={t('Video call', '화상 대화')} onClose={() => setCallWide(false)}>
          <TeacherCallStage call={call} me={me} featured={featured} onPick={setFeatured} />
        </WorldDialog>}
        {callProblem && <p className={css.callProblem} role="alert">{callProblem}</p>}
        <p id={hintId} className={css.unseen}>{t('Walk with the arrow keys or by tapping the floor. Tap a door to go in or a cushion to sit. The row below the map lists the keys, with buttons to wave, bow and dance.', '방향키나 바닥 누르기로 걸어요. 문을 누르면 들어가고, 방석을 누르면 앉아요. 맵 아래 줄에 조작 키와 인사·목례·춤 버튼이 있어요.')}</p>
      </div>
      <ControlGuide controller={controller} />
    </section>;
}

export function TeacherWorld({ owner, name, place: first, from: door }: RoomLocation & { owner: string; name: string }) {
  const { t, lang } = useUiLanguage();
  const saved = useTeacherAvatar(owner);
  // The address says which room is shown. Going to another place only changes the address, so the room
  // changes at once without asking the server again; Back and a reload still land in the right room.
  const address = useSearchParams();
  const place = teacherPlaces.find(item => item.id === address.get('place')) ?? (address.has('place') ? first : teacherPlaces[0]);
  const from = address.has('place') || address.has('from') ? teacherPlaces.find(item => item.id === address.get('from'))?.id : door;
  // Every room's painting is fetched ahead, so the first visit to a room does not wait for it.
  useEffect(() => { for (const item of teacherPlaces) new Image().src = '/img/teacher/world-' + item.id + '.webp'; }, []);
  const [page, setPage] = useState<WorldPage | null>(null);
  const [avatarOpen, setAvatarOpen] = useState(false), [boardOpen, setBoardOpen] = useState(false);
  const mvp = useMvpBoard();
  useLiveMvpBoard();
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    if (!page) return;
    function returnToRoom(event: MessageEvent) {
      if (event.origin === location.origin && event.source === frame.current?.contentWindow && event.data?.source === 'teacher-world-return') {
        setPage(null);
      }
    }
    window.addEventListener('message', returnToRoom);
    return () => window.removeEventListener('message', returnToRoom);
  }, [page]);
  function visit(id: TeacherPlaceId, origin?: TeacherPlaceId) {
    if (id !== place.id) window.history.pushState(null, '', '/teacher/world?place=' + id + (origin ? '&from=' + origin : ''));
  }
  const controls = {
    name, owner, look: saved.data ?? startingTeacherLook, openPage: setPage, openAvatar: () => setAvatarOpen(true),
    visit, openBoard: () => setBoardOpen(true),
  };
  return <main className={css.world} data-campus-plaza="">
    <h1 className={css.unseen}>{t('GoSsaem World', '고쌤월드')}</h1>
    <RoomView place={place} from={from} {...controls} />
    {page && <WorldDialog title={translateUi(page.name, lang)} onClose={() => setPage(null)}>
      <iframe ref={frame} name="teacher-world-page" title={translateUi(page.name, lang)} src={page.href} className={css.page} />
    </WorldDialog>}
    {boardOpen && <WorldDialog title={t('MVP Teachers', 'MVP 선생님')} onClose={() => setBoardOpen(false)}>
      <div className={css.boardPage}>
        <p>{t('Teachers backed most by colleagues’ material recommendations and students’ votes, by Korean time.', '동료의 자료 추천과 학생 투표를 가장 많이 받은 선생님이에요. 한국 시간 기준으로 집계해요.')}</p>
        {mvp.isError ? <p role="alert">{t('Could not load the ranking.', '순위를 불러오지 못했어요.')}</p> : <MvpRanks board={mvp.data} />}
      </div>
    </WorldDialog>}
    {avatarOpen && <TeacherAvatarDialog owner={owner} onClose={() => setAvatarOpen(false)} />}
  </main>;
}
