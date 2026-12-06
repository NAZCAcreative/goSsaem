'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { useUiLanguage } from '@/lib/i18n/language';

import { useEffect, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react';
import { ChevronDown, Flower2, MessageCircle, Send, Volume2, VolumeX } from 'lucide-react';
import { CHAT_LENGTH, PLAZA_CAPACITY, type PlazaMember, type PlazaMessage } from '@/lib/campus/plaza-protocol';
import type { ConnectionState } from './usePlazaRoom';
import { AvatarPortrait } from './PlazaAvatar';
import { ProfileFlag } from '@/components/shared/ProfileFlag';
import { PlazaFlagSettings } from './PlazaFlagSettings';
import styles from './PlazaChat.module.css';

export const statusText: Record<ConnectionState, string> = {
  connecting: '광장 연결 중', reconnecting: '다시 연결 중', online: '실시간 연결', full: '광장이 가득 찼어요',
};

export function PlazaRoster({ members, self, status, retry, onPick }: {
  members: PlazaMember[]; self: string; status: ConnectionState; retry: () => void;
  /** Opens a student's card. */
  onPick?: (member: PlazaMember) => void;
}) {
  const { t } = useUiLanguage();
  const [open, setOpen] = useState(true);
  return <UiCopy><div className={styles.people}>
    <div className={styles.peopleHeading}><div><span className={styles.kicker}>SCHOOL LIFE</span><h2>친구들과 함께</h2></div><Flower2 size={30} strokeWidth={1.7} aria-hidden /></div>
    <div className={styles.online}><i data-online={status === 'online'} /><b>{status === 'online' ? t(members.length + ' online', members.length + '명 접속') : statusText[status]}</b><small>{t('Capacity ' + PLAZA_CAPACITY, '/ 정원 ' + PLAZA_CAPACITY + '명')}</small>
      {status === 'online' ? <small>Campus Plaza</small> : <button type="button" onClick={retry}>다시 연결</button>}</div>
    <button className={styles.rosterTitle} type="button" onClick={() => setOpen(!open)} aria-expanded={open}>접속 학생<ChevronDown size={14} style={{ rotate: open ? '180deg' : undefined }} /></button>
    {open && <ul className={styles.roster}>{members.map(member => <li key={member.id} data-roster-member={member.id} role={onPick ? 'button' : undefined} tabIndex={onPick ? 0 : undefined}
      style={onPick ? { cursor: 'pointer' } : undefined} title={onPick ? t('Open student ID', '학생증 보기') : undefined}
      onClick={() => onPick?.(member)} onKeyDown={event => { if (onPick && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); onPick(member); } }}>
      <span className={styles.portrait}><AvatarPortrait look={member.look} /></span>
      <span><b><span translate="no">{member.name}</span><ProfileFlag flag={member.displayFlag} /></b><small>{member.id === self ? '나의 아바타' : '광장에 있어요'}</small></span><i />
    </li>)}</ul>}
  </div></UiCopy>;
}

export function PlazaChat({ self, members, messages, status, send, soundEnabled, onToggleSound, inputRef, onReturnToMap, compact = false, children }: {
  self: string; members: PlazaMember[]; messages: PlazaMessage[]; status: ConnectionState; send: (text: string) => Promise<boolean>;
  soundEnabled: boolean; onToggleSound: () => void;
  inputRef: RefObject<HTMLInputElement>; onReturnToMap: () => void;
  /** The surrounding panel already shows the chat title and starter phrases stay on one row. */
  compact?: boolean;
  children?: ReactNode;
}) {
  const { lang, t } = useUiLanguage();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const composing = useRef(false), busy = useRef(false), follow = useRef(true);
  const log = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const list = log.current!;
    // The mobile log first mounts inside a closed native dialog. Its readable
    // height also changes when the on-screen keyboard opens or closes.
    const observer = new ResizeObserver(() => {
      if (follow.current && list.clientHeight) list.scrollTop = list.scrollHeight;
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (log.current && (follow.current || messages[messages.length - 1]?.studentId === self)) log.current.scrollTop = log.current.scrollHeight;
  }, [messages, self]);
  async function submit(phrase: string, fromInput: boolean) {
    const value = phrase.trim();
    if (!value || status !== 'online' || busy.current) return;
    busy.current = true; setSending(true); setError('');
    try {
      if (await send(value)) {
        if (fromInput) setText(current => current.trim() === value ? '' : current);
      } else setError('전송을 확인하지 못했어요. 다시 보내 주세요.');
    } finally { busy.current = false; setSending(false); }
  }
  function sendForm(event: FormEvent) {
    event.preventDefault();
    if (!composing.current) void submit(text, true);
  }
  return <UiCopy><section className={styles.chat} data-plaza-chat="" data-compact={compact || undefined} aria-label="광장 채팅 · Plaza chat">
    <div className={styles.chatHead}>{!compact && <span><MessageCircle size={16} /><h3>캠퍼스 채팅</h3></span>}{children}
      <PlazaFlagSettings owner={self} /><button type="button" className={styles.sound} data-chat-sound="" aria-pressed={soundEnabled}
        aria-label="채팅 효과음 · Chat sound" title={soundEnabled ? '효과음 끄기 · Mute' : '효과음 켜기 · Unmute'} onClick={onToggleSound}>
        {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}</button></div>
    <ol ref={log} className={styles.log} aria-label="채팅 기록" aria-live="polite" aria-relevant="additions"
      onScroll={event => { const el = event.currentTarget; follow.current = el.scrollHeight - el.clientHeight - el.scrollTop < 36; }}>
      {!messages.length && <li className={styles.empty}>{t('Say hello to a classmate.', '광장에서 첫인사를 건네 보세요.')}</li>}
      {messages.map(line => <li key={line.id} data-chat-message={line.id} data-sender={line.studentId} data-own={line.studentId === self} className={styles.line}>
        <span className={styles.byline}><b translate={line.studentId === self ? undefined : 'no'}>{line.studentId === self ? t('Me', '나') : line.name}</b><ProfileFlag flag={members.find(member => member.id === line.studentId)?.displayFlag} /><time dateTime={new Date(line.sentAt).toISOString()}>{new Date(line.sentAt).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' })}</time></span>
        <p translate="no" dir="auto">{line.text}</p>
      </li>)}
    </ol>
    <form className={styles.composer} onSubmit={sendForm}>
      <input ref={inputRef} aria-label="광장 메시지 · Message" data-chat-input="" autoComplete="off" maxLength={CHAT_LENGTH} enterKeyHint="send"
        placeholder={status === 'online' ? '한국어로 인사해 보세요…' : statusText[status]} value={text}
        onChange={event => setText(event.target.value)} onCompositionStart={() => { composing.current = true; }} onCompositionEnd={() => { composing.current = false; }}
        onKeyDown={event => {
          if (event.key !== 'Escape' && event.key !== 'Enter') return;
          if (composing.current || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229 ||
            (event.key === 'Enter' && event.repeat)) {
            event.preventDefault();
            return;
          }
          if (event.key === 'Escape' || (event.key === 'Enter' && !text.trim())) {
            event.preventDefault();
            event.stopPropagation();
            onReturnToMap();
          }
        }} />
      <button aria-label="메시지 보내기 · Send" data-chat-submit="" type="submit" disabled={status !== 'online' || !text.trim() || sending}><Send size={17} /></button>
    </form>
    {error && <p role="alert" className={styles.error}>{error}</p>}
    <div className={styles.starters} aria-label="빠른 인사말">{[['안녕하세요!', 'Hello!'], ['같이 공부해요', 'Let’s study together'], ['같이 카페에 갈까요?', 'Shall we go to the café together?']].map(([phrase, meaning]) =>
      <button key={phrase} disabled={sending || status !== 'online'} onClick={() => { void submit(phrase, false); }}><span lang="ko" translate="no">{phrase}</span>{lang === 'en' && <small> · {meaning}</small>}</button>)}</div>
  </section></UiCopy>;
}
