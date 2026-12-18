'use client';

import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent } from 'react';
import { flushSync } from 'react-dom';
import { ChevronDown, Dices, MessageCircle, Pencil, Send, SlidersHorizontal, Users, Volume2, VolumeX } from 'lucide-react';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import { GATE_NAME, GATE_PEERS, GATE_SERVERS, GATE_TEXT } from '@/lib/campus/gate-room';
import type { GateRoom } from './useGateRoom';
import { useCampusKeyboardInset } from './useCampusKeyboardInset';
import hud from './CampusHud.module.css';
import styles from './Gate.module.css';

/**
 * Talk with the other people standing outside the gate. A guest picks a name and a random look;
 * a signed-in student (`member`) talks under their own name and character.
 */
export function GateChat({ room, startOpen, member = false, sound, classroom = false, teacher = false, roomTitle, onOpenChat }: {
  /** The classroom's teacher: the people in the room are students, not classmates. */ teacher?: boolean;
  room: GateRoom; startOpen: boolean; member?: boolean; sound: { enabled: boolean; toggle: () => void };
  /** A lesson's classroom: one room for the class, so there is no server to pick. */
  classroom?: boolean; roomTitle?: string; onOpenChat?: () => void;
}) {
  const { t } = useSchoolLanguage();
  const atGate = !classroom && !roomTitle;
  const [open, setOpen] = useState(startOpen);
  useEffect(() => { setOpen(startOpen); }, [startOpen]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [transparency, setTransparency] = useState(75);
  const toggle = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const openedFromMap = useRef(false);
  const bodyId = useId(), settingsId = useId();
  const [text, setText] = useState('');
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const [slow, setSlow] = useState(false);
  const [unread, setUnread] = useState(0);
  const composing = useRef(false), log = useRef<HTMLOListElement>(null), seen = useRef<string>();
  const box = useRef<HTMLElement>(null);
  const ready = room.online && !!room.self;
  const openComposer = useCallback((fromMap: boolean) => {
    openedFromMap.current = fromMap;
    // Mount and focus inside the gesture so the same Enter or tap can open the phone keyboard.
    flushSync(() => { onOpenChat?.(); setOpen(true); });
    input.current?.focus({ preventScroll: true });
  }, [onOpenChat]);
  useEffect(() => {
    const openFromMap = () => openComposer(true);
    window.addEventListener('campus-chat', openFromMap);
    return () => window.removeEventListener('campus-chat', openFromMap);
  }, [openComposer]);
  function closeComposer(toMap: boolean) {
    const stage = box.current?.closest('[data-campus-plaza]')?.querySelector<HTMLElement>('[data-plaza-stage]');
    openedFromMap.current = false;
    composing.current = false;
    setOpen(false);
    (toMap ? stage : toggle.current)?.focus({ preventScroll: true });
  }
  useEffect(() => {
    if (!atGate) return;
    try {
      const saved = Number(localStorage.getItem('gossaem-gate-chat-clarity'));
      if (localStorage.getItem('gossaem-gate-chat-clarity') !== null && Number.isInteger(saved) && saved >= 0 && saved <= 100) setTransparency(saved);
    } catch { /* Use the default when storage is unavailable. */ }
  }, [atGate]);
  function changeTransparency(value: number) {
    setTransparency(value);
    try { localStorage.setItem('gossaem-gate-chat-clarity', String(value)); } catch { /* Kept for this visit. */ }
  }
  useEffect(() => {
    const last = room.lines.at(-1)?.id;
    if (open || !last) {
      setUnread(0);
      if (log.current) log.current.scrollTop = log.current.scrollHeight;
    } else if (last !== seen.current) {
      const previous = room.lines.findIndex(line => line.id === seen.current);
      const incoming = room.lines.slice(previous + 1).filter(line => !line.own).length;
      setUnread(count => count + incoming);
    }
    seen.current = last;
  }, [room.lines, open]);
  useEffect(() => {
    if (!slow) return;
    const timer = setTimeout(() => setSlow(false), 1600);
    return () => clearTimeout(timer);
  }, [slow]);
  function send(value: string, fromInput: boolean) {
    if (!ready || !value.trim()) return;
    if (room.say(value)) { if (fromInput) setText(''); } else setSlow(true);
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!composing.current) send(text, true);
  }
  function saveName(event: FormEvent) {
    event.preventDefault();
    if (!composing.current && room.rename(name)) setNaming(false);
  }
  // Grow from the gripped corner so resizing also follows the layout on short screens.
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const drag = useRef<{ x: number; y: number; w: number; h: number; topEdge: boolean } | null>(null);
  // The gate chat is a tall, clear column, so it remembers its own size apart from the room chats.
  const sizeKey = atGate ? 'gossaem-gate-front-chat-size' : 'gossaem-gate-chat-size';
  useCampusKeyboardInset(box, open);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(sizeKey) || 'null') as { w?: unknown; h?: unknown } | null;
      if (saved && typeof saved.w === 'number' && typeof saved.h === 'number') setSize({ w: saved.w, h: saved.h });
    } catch { /* The default size is used. */ }
  }, [sizeKey]);
  function resizeStart(event: PointerEvent<HTMLElement>) {
    const rect = box.current!.getBoundingClientRect();
    drag.current = { x: event.clientX, y: event.clientY, w: rect.width, h: rect.height, topEdge: event.clientY < rect.top + rect.height / 2 };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function resizeMove(event: PointerEvent<HTMLElement>) {
    const from = drag.current;
    if (!from) return;
    const heightDelta = from.topEdge ? from.y - event.clientY : event.clientY - from.y;
    setSize({
      w: Math.round(Math.min(560, Math.max(240, from.w + event.clientX - from.x))),
      h: Math.round(Math.min(atGate ? 1200 : 720, Math.max(atGate ? 200 : 250, from.h + heightDelta))),
    });
  }
  function resizeEnd() {
    if (!drag.current) return;
    drag.current = null;
    try { if (size) localStorage.setItem(sizeKey, JSON.stringify(size)); } catch { /* Kept for this visit only. */ }
  }
  const [counts, setCounts] = useState<Record<number, number>>({});
  const countServers = room.countServers;
  const lookUp = () => { void countServers().then(setCounts); };
  const phrases: [string, string][] = classroom && teacher ? [['안녕하세요!', 'Hello!'], ['잘 들리나요?', 'Can you hear me?'], ['곧 시작할게요!', 'We’ll start soon!']]
    : classroom ? [['안녕하세요!', 'Hello!'], ['잘 부탁해요!', 'Glad to study with you!'], ['수업 기대돼요!', 'I can’t wait for class!']]
    : roomTitle ? [['안녕하세요!', 'Hello!'], ['반가워요!', 'Nice to meet you!'], ['같이 걸을까요?', 'Shall we walk together?']]
    : [['안녕하세요!', 'Hello!'], ['반가워요!', 'Nice to meet you!'], ['같이 입학해요!', 'Let’s enrol together!']];
  const title = roomTitle ? t(roomTitle + ' chat', roomTitle + ' 대화') : classroom ? t('Class chat', '교실 대화') : t('Gate chat', '교문 앞 대화');

  return <section ref={box} className={hud.panel + ' ' + styles.chat} data-gate-chat="" data-guest={(!member && atGate) || undefined} data-open={open} data-sized={open && size ? '' : undefined}
    style={{ width: open ? size?.w : undefined, height: open ? size?.h : undefined,
      '--chat-surface-opacity': atGate ? (100 - transparency) / 100 : undefined } as CSSProperties} aria-label={title}
    onCompositionStart={() => { composing.current = true; }} onCompositionEnd={() => { composing.current = false; }}
    onKeyDown={event => {
      if (!open) return;
      const ime = composing.current || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229;
      if (event.key === 'Enter' && (ime || event.repeat)) {
        event.preventDefault(); event.stopPropagation();
      } else if (event.key === 'Enter' && event.target === input.current && !input.current?.value.trim()) {
        event.preventDefault(); event.stopPropagation(); closeComposer(true);
      } else if (event.key === 'Escape' && !ime) {
        event.preventDefault(); event.stopPropagation();
        if (naming && event.target instanceof HTMLInputElement && event.target !== input.current) setNaming(false);
        else closeComposer(member || !atGate || openedFromMap.current);
      }
    }}>
    <button ref={toggle} type="button" className={hud.panelHead} data-gate-chat-toggle="" aria-expanded={open} aria-controls={open ? bodyId : undefined}
      onClick={() => open ? closeComposer(false) : openComposer(false)}>
      <span><MessageCircle size={16} aria-hidden />{title}</span>
      <span className={styles.here} data-online={room.online}><Users size={13} aria-hidden />{room.count}</span>
      {!open && unread > 0 && <i className={hud.dot} aria-label={t(unread + ' new', '새 메시지 ' + unread + '개')} />}
      <ChevronDown size={16} aria-hidden />
    </button>
    {atGate && open && <button type="button" className={styles.chatSettings} data-gate-chat-settings="" aria-controls={settingsId}
      aria-label={t('Chat settings', '채팅 설정')} title={t('Chat settings', '채팅 설정')} aria-expanded={settingsOpen}
      onClick={() => setSettingsOpen(value => !value)}><SlidersHorizontal size={17} aria-hidden /></button>}
    {open && <i className={styles.grip} data-gate-chat-grip="" title={t('Drag to resize', '끌어서 크기 조절')} onPointerDown={resizeStart} onPointerMove={resizeMove} onPointerUp={resizeEnd} onPointerCancel={resizeEnd} />}
    {open && <div className={styles.chatBody} id={bodyId}>
      <div className={styles.chatOptions} id={settingsId} hidden={atGate && !settingsOpen}>
      <div className={styles.me}>
        {naming ? <form onSubmit={saveName}>
          <input autoFocus aria-label={t('Your name at the gate', '교문 앞에서 쓸 이름')} maxLength={GATE_NAME} value={name} onChange={event => setName(event.target.value)} />
          <button type="submit" className={hud.primary}>{t('Save', '저장')}</button>
        </form> : <>
          {member ? <span className={styles.nameChip}><b translate="no">{room.self?.name ?? '…'}</b></span>
            : <button type="button" className={styles.nameChip} onClick={() => { setName(room.self?.name ?? ''); setNaming(true); }} disabled={!room.self}
              aria-label={t('Change your name', '이름 바꾸기')}><b translate="no">{room.self?.name ?? '…'}</b><Pencil size={12} aria-hidden /></button>}
          {!member && <button type="button" className={styles.dice} onClick={room.reroll} disabled={!room.self} title={t('Change skin tone', '피부색 바꾸기')}
            aria-label={t('Change skin tone', '피부색 바꾸기')}><Dices size={16} aria-hidden /></button>}
          <button type="button" className={styles.dice} onClick={sound.toggle} aria-pressed={sound.enabled} data-chat-sound="" title={sound.enabled ? t('Mute chat sound', '효과음 끄기') : t('Turn chat sound on', '효과음 켜기')}
            aria-label={t('Chat sound', '채팅 효과음')}>{sound.enabled ? <Volume2 size={16} aria-hidden /> : <VolumeX size={16} aria-hidden />}</button>
        </>}
      </div>
      {!classroom && !roomTitle && <label className={styles.server}><span>{t('Server', '서버')}</span>
        <select value={room.server} data-gate-server="" onFocus={lookUp} onPointerDown={lookUp} onChange={event => room.setServer(Number(event.target.value))}>
          {Array.from({ length: GATE_SERVERS }, (_, index) => index + 1).map(id => {
            const count = id === room.server ? room.count : counts[id];
            return <option key={id} value={id} disabled={id !== room.server && count !== undefined && count > GATE_PEERS}>
              {t('Server ' + id, id + '서버')}{count === undefined ? '' : ' · ' + count + '/' + (GATE_PEERS + 1)}</option>;
          })}
        </select></label>}
      {atGate && <label className={styles.transparency}>
        <span>{t('Background transparency', '배경 투명도')}<b>{transparency}%</b></span>
        <input type="range" min="0" max="100" step="5" value={transparency} data-gate-transparency="" aria-valuetext={transparency + '%'}
          onChange={event => changeTransparency(event.currentTarget.valueAsNumber)} />
      </label>}
      </div>
      <ol ref={log} className={styles.log} aria-live="polite" aria-relevant="additions">
        {!room.lines.length && <li className={styles.empty}>{!ready ? t('Connecting…', '연결 중…') : classroom && teacher ? t('Say hello to your students.', '학생들에게 먼저 인사해 보세요.') : classroom ? t('Say hello to your classmates.', '같은 반 친구에게 먼저 인사해 보세요.') : roomTitle ? t('Say hello to someone nearby.', '이곳에 있는 친구에게 인사해 보세요.') : t('Say hello to the visitors around you.', '주변 방문객에게 먼저 인사해 보세요.')}</li>}
        {room.lines.map(line => <li key={line.id} data-own={line.own || undefined} data-gate-line="">
          <b translate="no">{line.own ? t('Me', '나') : line.name}</b><p translate="no" dir="auto">{line.text}</p></li>)}
      </ol>
      <form className={styles.composer} onSubmit={submit}>
        <input ref={input} data-gate-chat-input="" aria-label={t('Message', '메시지')} autoComplete="off" maxLength={GATE_TEXT} enterKeyHint="send"
          placeholder={ready ? t('Say something…', '한마디 건네 보세요…') : t('Write while connecting…', '연결하는 동안 입력할 수 있어요…')} value={text}
          onChange={event => setText(event.target.value)} />
        <button type="submit" className={hud.primary} disabled={!ready || !text.trim()} aria-label={t('Send', '보내기')}><Send size={16} aria-hidden /></button>
      </form>
      <div className={styles.phrases}>{phrases.map(([ko, en]) => <button key={ko} type="button" disabled={!ready} title={en} onClick={() => send(ko, false)}><span lang="ko" translate="no">{ko}</span></button>)}</div>
      {(slow || !atGate) && <p className={styles.note} role="status">{slow ? t('One moment — a line every couple of seconds.', '잠시만요. 메시지는 2초에 한 번 보낼 수 있어요.')
        : classroom && teacher ? t('Only the students in the room right now see this. Nothing is saved.', '지금 교실에 있는 학생에게만 보이고, 저장되지 않아요.') : classroom ? t('Only classmates in the room right now see this. Nothing is saved.', '지금 교실에 있는 친구에게만 보이고, 저장되지 않아요.')
        : t('Only people here can see the chat.', '지금 이곳에 있는 사람에게만 보여요.')}</p>}
    </div>}
  </section>;
}
