'use client';

import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent } from 'react';
import { ChevronDown, Dices, MessageCircle, Pencil, Send, Users, Volume2, VolumeX } from 'lucide-react';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import { GATE_NAME, GATE_PEERS, GATE_SERVERS, GATE_TEXT } from '@/lib/campus/gate-room';
import type { GateRoom } from './useGateRoom';
import hud from './CampusHud.module.css';
import styles from './Gate.module.css';

/**
 * Talk with the other people standing outside the gate. A guest picks a name and a random look;
 * a signed-in student (`member`) talks under their own name and character.
 */
export function GateChat({ room, startOpen, member = false, sound, classroom = false }: {
  room: GateRoom; startOpen: boolean; member?: boolean; sound: { enabled: boolean; toggle: () => void };
  /** A lesson's classroom: one room for the class, so there is no server to pick. */
  classroom?: boolean;
}) {
  const { t } = useSchoolLanguage();
  const [open, setOpen] = useState(startOpen);
  const [text, setText] = useState('');
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const [slow, setSlow] = useState(false);
  const [unread, setUnread] = useState(0);
  const composing = useRef(false), log = useRef<HTMLOListElement>(null), seen = useRef(0);
  useEffect(() => { setOpen(startOpen); }, [startOpen]);
  useEffect(() => {
    if (open) { seen.current = room.lines.length; setUnread(0); if (log.current) log.current.scrollTop = log.current.scrollHeight; }
    else setUnread(room.lines.slice(seen.current).filter(line => !line.own).length);
  }, [room.lines, open]);
  useEffect(() => {
    if (!slow) return;
    const timer = setTimeout(() => setSlow(false), 1600);
    return () => clearTimeout(timer);
  }, [slow]);
  function send(value: string, fromInput: boolean) {
    if (!value.trim()) return;
    if (room.say(value)) { if (fromInput) setText(''); } else setSlow(true);
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!composing.current) send(text, true);
  }
  function saveName(event: FormEvent) {
    event.preventDefault();
    if (room.rename(name)) setNaming(false);
  }
  // Drag the top-right corner to make the window wider or taller. The size is kept on this device.
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const box = useRef<HTMLElement>(null), drag = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('gossaem-gate-chat-size') || 'null') as { w?: unknown; h?: unknown } | null;
      if (saved && typeof saved.w === 'number' && typeof saved.h === 'number') setSize({ w: saved.w, h: saved.h });
    } catch { /* The default size is used. */ }
  }, []);
  function resizeStart(event: PointerEvent<HTMLElement>) {
    const rect = box.current!.getBoundingClientRect();
    drag.current = { x: event.clientX, y: event.clientY, w: rect.width, h: rect.height };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function resizeMove(event: PointerEvent<HTMLElement>) {
    const from = drag.current;
    if (!from) return;
    setSize({ w: Math.round(Math.min(560, Math.max(240, from.w + event.clientX - from.x))), h: Math.round(Math.min(720, Math.max(250, from.h - (event.clientY - from.y)))) });
  }
  function resizeEnd() {
    if (!drag.current) return;
    drag.current = null;
    try { if (size) localStorage.setItem('gossaem-gate-chat-size', JSON.stringify(size)); } catch { /* Kept for this visit only. */ }
  }
  const [counts, setCounts] = useState<Record<number, number>>({});
  const countServers = room.countServers;
  const lookUp = () => { void countServers().then(setCounts); };
  const ready = room.online && !!room.self;
  const phrases: [string, string][] = classroom ? [['안녕하세요!', 'Hello!'], ['잘 부탁해요!', 'Glad to study with you!'], ['수업 기대돼요!', 'I can’t wait for class!']]
    : [['안녕하세요!', 'Hello!'], ['반가워요!', 'Nice to meet you!'], ['같이 입학해요!', 'Let’s enrol together!']];
  const title = classroom ? t('Class chat', '교실 대화') : t('Gate chat', '교문 앞 대화');

  return <section ref={box} className={hud.panel + ' ' + styles.chat} data-gate-chat="" data-open={open} data-sized={open && size ? '' : undefined}
    style={open && size ? { width: size.w, height: size.h } as CSSProperties : undefined} aria-label={title}>
    <button type="button" className={hud.panelHead} aria-expanded={open} onClick={() => setOpen(value => !value)}>
      <span><MessageCircle size={16} aria-hidden />{title}</span>
      <span className={styles.here} data-online={room.online}><Users size={13} aria-hidden />{room.count}</span>
      {!open && unread > 0 && <i className={hud.dot} aria-label={t(unread + ' new', '새 메시지 ' + unread + '개')} />}
      <ChevronDown size={16} aria-hidden />
    </button>
    {open && <i className={styles.grip} data-gate-chat-grip="" title={t('Drag to resize', '끌어서 크기 조절')} onPointerDown={resizeStart} onPointerMove={resizeMove} onPointerUp={resizeEnd} onPointerCancel={resizeEnd} />}
    {open && <div className={styles.chatBody}>
      <div className={styles.me}>
        {naming ? <form onSubmit={saveName}>
          <input autoFocus aria-label={t('Your name at the gate', '교문 앞에서 쓸 이름')} maxLength={GATE_NAME} value={name} onChange={event => setName(event.target.value)}
            onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); setNaming(false); } }} />
          <button type="submit" className={hud.primary}>{t('Save', '저장')}</button>
        </form> : <>
          {member ? <span className={styles.nameChip}><b translate="no">{room.self?.name ?? '…'}</b></span>
            : <button type="button" className={styles.nameChip} onClick={() => { setName(room.self?.name ?? ''); setNaming(true); }} disabled={!room.self}
              aria-label={t('Change your name', '이름 바꾸기')}><b translate="no">{room.self?.name ?? '…'}</b><Pencil size={12} aria-hidden /></button>}
          {!member && <button type="button" className={styles.dice} onClick={room.reroll} disabled={!room.self} title={t('Try another look', '다른 모습으로 바꾸기')}
            aria-label={t('Try another look', '다른 모습으로 바꾸기')}><Dices size={16} aria-hidden /></button>}
          <button type="button" className={styles.dice} onClick={sound.toggle} aria-pressed={sound.enabled} data-chat-sound="" title={sound.enabled ? t('Mute chat sound', '효과음 끄기') : t('Turn chat sound on', '효과음 켜기')}
            aria-label={t('Chat sound', '채팅 효과음')}>{sound.enabled ? <Volume2 size={16} aria-hidden /> : <VolumeX size={16} aria-hidden />}</button>
        </>}
      </div>
      {!classroom && <label className={styles.server}><span>{t('Server', '서버')}</span>
        <select value={room.server} data-gate-server="" onFocus={lookUp} onPointerDown={lookUp} onChange={event => room.setServer(Number(event.target.value))}>
          {Array.from({ length: GATE_SERVERS }, (_, index) => index + 1).map(id => {
            const count = id === room.server ? room.count : counts[id];
            return <option key={id} value={id} disabled={id !== room.server && count !== undefined && count > GATE_PEERS}>
              {t('Server ' + id, id + '서버')}{count === undefined ? '' : ' · ' + count + '/' + (GATE_PEERS + 1)}</option>;
          })}
        </select></label>}
      <ol ref={log} className={styles.log} aria-live="polite" aria-relevant="additions">
        {!room.lines.length && <li className={styles.empty}>{!ready ? t('Connecting…', '연결 중…') : classroom ? t('Say hello to your classmates.', '같은 반 친구에게 먼저 인사해 보세요.') : t('Say hello to the visitors around you.', '주변 방문객에게 먼저 인사해 보세요.')}</li>}
        {room.lines.map(line => <li key={line.id} data-own={line.own || undefined} data-gate-line="">
          <b translate="no">{line.own ? t('Me', '나') : line.name}</b><p translate="no" dir="auto">{line.text}</p></li>)}
      </ol>
      <form className={styles.composer} onSubmit={submit}>
        <input data-gate-chat-input="" aria-label={t('Message', '메시지')} autoComplete="off" maxLength={GATE_TEXT} disabled={!ready}
          placeholder={ready ? t('Say something…', '한마디 건네 보세요…') : t('Connecting…', '연결 중…')} value={text}
          onChange={event => setText(event.target.value)} onCompositionStart={() => { composing.current = true; }} onCompositionEnd={() => { composing.current = false; }}
          onKeyDown={event => { if (event.key === 'Enter' && (composing.current || event.nativeEvent.isComposing)) event.preventDefault(); }} />
        <button type="submit" className={hud.primary} disabled={!ready || !text.trim()} aria-label={t('Send', '보내기')}><Send size={16} aria-hidden /></button>
      </form>
      <div className={styles.phrases}>{phrases.map(([ko, en]) => <button key={ko} type="button" disabled={!ready} title={en} onClick={() => send(ko, false)}><span lang="ko" translate="no">{ko}</span></button>)}</div>
      <p className={styles.note} role="status">{slow ? t('One moment — a line every couple of seconds.', '잠시만요. 메시지는 2초에 한 번 보낼 수 있어요.')
        : classroom ? t('Only classmates in the room right now see this. Nothing is saved.', '지금 교실에 있는 친구에게만 보이고, 저장되지 않아요.')
        : t('Visitors only see this while they are here. Nothing is saved.', '지금 교문 앞에 있는 방문객에게만 보이고, 저장되지 않아요.')}</p>
    </div>}
  </section>;
}
