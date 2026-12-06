'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { AvatarLook, PlazaPose } from '@/lib/campus/plaza-avatar';
import type { PlazaArrivalEntrance } from '@/lib/campus/plaza-map';
import { BUBBLE_DURATION, CHAT_HISTORY, PLAZA_CAPACITY, type PlazaAction, type PlazaEvent, type PlazaMember, type PlazaMessage, type PlazaServer } from '@/lib/campus/plaza-protocol';
import { requestHostedPlaza, subscribeHostedPlaza } from './hosted-plaza';

export type ConnectionState = 'connecting' | 'online' | 'reconnecting' | 'full';
type Session = { client: string; session: string; lifetime: AbortController };
const endpoint = '/api/campus/plaza';
function samePose(a: PlazaPose | null, b: PlazaPose) {
  return a && a.x === b.x && a.y === b.y && a.motion === b.motion && a.facing === b.facing;
}

export function usePlazaRoom(id: string, placeAt: (position: PlazaPose) => void, onMessage: (incoming: boolean) => void, hosted: boolean, arrive?: PlazaArrivalEntrance) {
  const [status, setStatus] = useState<ConnectionState>('connecting');
  const [members, setMembers] = useState<PlazaMember[]>([]);
  const [messages, setMessages] = useState<PlazaMessage[]>([]);
  const [bubbles, setBubbles] = useState<Record<string, PlazaMessage>>({});
  // The hosted plaza runs several servers. `wanted` is the one the student picked; null lets the plaza choose.
  const [wanted, setWanted] = useState<number | null>(null);
  const [server, setServer] = useState<{ id: number; list: PlazaServer[]; capacity: number } | null>(null);
  const [refused, setRefused] = useState(0);
  const active = useRef<Session | null>(null);
  const arrivalEntrance = useRef(arrive);
  const pendingPose = useRef<PlazaPose | null>(null);
  const retryConnection = useRef<() => void>();
  const pendingChat = useRef<{ text: string; nonce: string }>();
  const post = useCallback(async (action: PlazaAction, session = active.current) => {
    if (!session) return false;
    try {
      const signal = AbortSignal.any([session.lifetime.signal, AbortSignal.timeout(8000)]);
      const response = hosted ? await requestHostedPlaza(id, session.client, session.session, action, signal) :
        await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ client: session.client, session: session.session, ...action }), signal });
      if (active.current !== session) return false;
      if ([401, 403, 409].includes(response.status)) retryConnection.current?.();
      return response.status >= 200 && response.status < 300;
    } catch { return false; }
  }, [id, hosted]);
  const move = useCallback((pose: PlazaPose) => { pendingPose.current = pose; }, []);
  const send = useCallback(async (text: string) => {
    const pending = pendingChat.current?.text === text ? pendingChat.current : { text, nonce: crypto.randomUUID() };
    pendingChat.current = pending;
    const sent = await post({ kind: 'message', ...pending });
    if (sent && pendingChat.current === pending) pendingChat.current = undefined;
    return sent;
  }, [post]);
  const equip = useCallback((look: AvatarLook) => post({ kind: 'equip', look }), [post]);

  useEffect(() => {
    let alive = true, joined = false, sequence = 0, poseInFlight = false;
    let lastPose: PlazaPose | null = null;
    let source: { close(): void } | null = null;
    let retryTimer: ReturnType<typeof setTimeout>;
    const client = crypto.randomUUID();
    const seenMessages = new Set<string>();
    function disconnect() {
      clearTimeout(retryTimer);
      source?.close();
      source = null;
      active.current?.lifetime.abort();
      active.current = null;
    }
    function retry() {
      disconnect();
      if (!alive) return;
      setStatus('reconnecting');
      if (navigator.onLine) retryTimer = setTimeout(connect, 1200);
    }
    function connect() {
      disconnect();
      if (!alive) return;
      if (hosted) {
        source = subscribeHostedPlaza(id, client, onEvent, retry, wanted ?? undefined, arrivalEntrance.current);
        return;
      }
      const params = new URLSearchParams({ client });
      if (arrivalEntrance.current) params.set('entrance', arrivalEntrance.current);
      const stream = new EventSource(endpoint + '?' + params);
      source = stream;
      stream.onerror = () => { if (source === stream) retry(); };
      stream.onmessage = ({ data }) => {
        if (source === stream) onEvent(JSON.parse(data) as PlazaEvent);
      };
    }
    function onEvent(event: PlazaEvent) {
      if (!alive) return;
      switch (event.kind) {
        case 'snapshot': {
          active.current = { client, session: event.session, lifetime: new AbortController() };
          seenMessages.clear();
          for (const message of event.messages) seenMessages.add(message.id);
          setMembers(event.members);
          setMessages(event.messages);
          setStatus('online');
          if (event.channel && event.channels) setServer({ id: event.channel, list: event.channels, capacity: event.capacity ?? PLAZA_CAPACITY });
          const self = event.members.find(member => member.id === id);
          if (!joined && self) {
            // Door arrivals can already walk while the connection opens. Publish their latest pose.
            if (!arrivalEntrance.current) {
              placeAt(self);
              pendingPose.current = self;
            }
            arrivalEntrance.current = undefined;
            joined = true;
          }
          lastPose = null;
          break;
        }
        case 'member':
          setMembers(previous => {
            const existing = previous.find(member => member.id === event.member.id);
            if (existing && existing.id === id && existing.name === event.member.name &&
              existing.displayFlag === event.member.displayFlag && JSON.stringify(existing.look) === JSON.stringify(event.member.look)) return previous;
            return existing ? previous.map(member => member.id === existing.id ? event.member : member) : [...previous, event.member];
          });
          break;
        case 'left': setMembers(previous => previous.filter(member => member.id !== event.id)); break;
        case 'message': {
          const message = event.message;
          if (seenMessages.has(message.id)) break;
          seenMessages.add(message.id);
          if (seenMessages.size > CHAT_HISTORY * 2) seenMessages.delete(seenMessages.values().next().value!);
          setMessages(previous => [...previous, message].slice(-CHAT_HISTORY));
          onMessage(message.studentId !== id);
          break;
        }
        case 'servers': setServer(previous => ({ id: event.channel, list: event.channels, capacity: previous?.capacity ?? PLAZA_CAPACITY })); break;
        // The server the student picked filled up first: fall back to wherever there is room.
        case 'full': disconnect(); if (wanted) { setRefused(count => count + 1); setWanted(null); } else setStatus('full'); break;
      }
    }
    async function flushPose() {
      const pose = pendingPose.current, session = active.current;
      if (!session || poseInFlight || !pose || samePose(lastPose, pose)) return;
      poseInFlight = true;
      try { if (await post({ kind: 'pose', pose, sequence: ++sequence }, session)) lastPose = pose; }
      finally { poseInFlight = false; }
    }
    function leave() {
      const session = active.current;
      if (session) navigator.sendBeacon(endpoint, new Blob([JSON.stringify({ client: session.client, session: session.session, kind: 'leave', expectedOwner:id })], { type: 'application/json' }));
      disconnect();
    }
    const wake = (event: PageTransitionEvent) => { if (event.persisted) connect(); };
    retryConnection.current = retry;
    window.addEventListener('offline', retry);
    window.addEventListener('online', connect);
    window.addEventListener('pagehide', leave);
    window.addEventListener('pageshow', wake);
    connect();
    const movement = setInterval(() => { void flushPose(); }, hosted ? 165 : 100);
    const heartbeat = hosted ? undefined : setInterval(() => { if (active.current) void post({ kind: 'heartbeat' }); }, 18000);
    return () => {
      alive = false;
      retryConnection.current = undefined;
      leave();
      clearInterval(movement); clearInterval(heartbeat);
      window.removeEventListener('offline', retry);
      window.removeEventListener('online', connect);
      window.removeEventListener('pagehide', leave);
      window.removeEventListener('pageshow', wake);
    };
  }, [id, placeAt, post, onMessage, hosted, wanted]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function expire() {
      const live: Record<string, PlazaMessage> = {};
      let next = Infinity;
      const now = Date.now();
      for (const message of messages) {
        const remaining = message.sentAt + BUBBLE_DURATION - now;
        if (remaining <= 0) continue;
        live[message.studentId] = message;
        next = Math.min(next, remaining);
      }
      setBubbles(live);
      if (Number.isFinite(next)) timer = setTimeout(expire, Math.ceil(next) + 1);
    }
    expire();
    return () => clearTimeout(timer);
  }, [messages]);
  const switchServer = useCallback((next: number) => { setStatus('connecting'); setMembers([]); setMessages([]); setWanted(next); }, []);
  return { status, members, messages, bubbles, move, send, equip, retry: () => retryConnection.current?.(), server, switchServer, refused };
}
