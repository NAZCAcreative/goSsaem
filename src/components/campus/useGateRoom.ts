'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import { characterBodies, characterGenders, randomCharacterLook, readCharacterLook, type CharacterLook } from '@/lib/campus/character-look';
import { GATE_LOG, GATE_PACE, GATE_PEERS, GATE_SERVERS, cleanGateName, cleanGateText, gateChannel, readGatePose } from '@/lib/campus/gate-room';
import { BUBBLE_DURATION, encodeTravelPose } from '@/lib/campus/plaza-protocol';
import { defaultLook, readAvatarLook, type AvatarLook, type PlazaPose } from '@/lib/campus/plaza-avatar';
import type { SceneMap } from '@/lib/campus/scene-map';
import type { PlazaPeer } from './PlazaStage';

export type GateGuest = { id: string; name: string; look: CharacterLook; flag?: string; avatar?: AvatarLook };
/** A signed-in student with a custom character or the campus avatar from their wardrobe. */
export type GateMember = { name: string; look?: CharacterLook | null; avatar?: AvatarLook; flag?: string; /** The student's id: one student is one figure, however many tabs or devices are open. */ key?: string };
export type GateLine = { id: string; who: string; name: string; text: string; own: boolean };
type Remote = GateGuest & { pose: PlazaPose; speech: string; speechId?: string; /** Counts their waves, bows and dances, so one done twice in a row starts again. */ acted?: number };
const ACTS = ['jump', 'wave', 'bow', 'dance'] as const;
type Act = typeof ACTS[number];

const STORE = 'gossaem-gate-guest', SERVER_STORE = 'gossaem-gate-server';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const randomLook = () => randomCharacterLook({ body: pick(characterBodies), gender: pick(characterGenders) });
const baseLook = defaultLook();
const readFlag = (value: unknown) => typeof value === 'string' && /^[A-Z]{2}$/.test(value) ? value : '';
const card = (guest: GateGuest) => ({ name: guest.name, look: guest.look, avatar: guest.avatar, flag: guest.flag ?? '' });

function loadGuest(): GateGuest {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORE) || 'null') as Partial<GateGuest> | null;
    const look = readCharacterLook(saved?.look), name = cleanGateName(saved?.name);
    if (saved && typeof saved.id === 'string' && UUID.test(saved.id) && look && name) return { id: saved.id, name, look };
  } catch { /* A fresh guest is made below. */ }
  return { id: crypto.randomUUID(), name: 'Guest-' + Math.floor(100 + Math.random() * 900), look: randomLook() };
}

/** The id a signed-in student is seen under in a shared room: a digest, so their real id never reaches the others. */
export async function gateId(key: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('gate:' + key));
  const hex = Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20, 32)].join('-');
}

/**
 * Live movement and chat. The gate has numbered servers, and each campus map or lesson uses its own topic.
 * A `staff` topic is a teachers' room: it is private (the database decides who may join it) and teachers' costumes are accepted.
 */
export function useGateRoom(scene: Pick<SceneMap, 'walkable' | 'world' | 'spawn'>, member?: GateMember, topic?: string, staff = false) {
  const memberKey = member?.key;
  const [identity, setSelf] = useState<(GateGuest & { memberKey?: string }) | null>(null);
  const guest = identity?.memberKey === memberKey ? identity : null;
  const memberName = member?.name, memberLook = member?.look, memberFlag = member?.flag;
  const avatar = memberLook ? undefined : member?.avatar;
  const self = useMemo<GateGuest | null>(() => {
    if (!guest || memberName === undefined) return guest;
    if (memberLook === undefined) return null;
    return { ...guest, name: cleanGateName(memberName) || guest.name, look: memberLook ?? guest.look, avatar, flag: readFlag(memberFlag) };
  }, [guest, memberName, memberLook, memberFlag, avatar]);
  const [remotes, setRemotes] = useState<Record<string, Remote>>({});
  const [lines, setLines] = useState<GateLine[]>([]);
  const [online, setOnline] = useState(false);
  // The gate runs several servers of 30. `picked` is true once the visitor chose one; until then a full server passes them on.
  const [server, setServerState] = useState(1), picked = useRef(false);
  useEffect(() => {
    if (topic) return;
    try {
      const saved = Number(sessionStorage.getItem(SERVER_STORE));
      if (Number.isInteger(saved) && saved >= 1 && saved <= GATE_SERVERS) { picked.current = true; setServerState(saved); }
    } catch { /* Server 1. */ }
  }, [topic]);
  const [bubble, setBubble] = useState<{ id: string; text: string } | null>(null);
  const channel = useRef<RealtimeChannel | null>(null);
  const pose = useRef<PlazaPose | null>(null), sentPose = useRef(''), lastSaid = useRef(0);
  const selfRef = useRef<GateGuest | null>(null);
  /** Sends the pose now instead of at the next beat: set while the room is joined. */
  const flush = useRef<() => void>();

  useEffect(() => {
    let live = true;
    const fresh = loadGuest();
    if (!memberKey || !crypto.subtle) { setSelf({ ...fresh, memberKey }); return; }
    gateId(memberKey).then(id => { if (live) setSelf({ ...fresh, id, memberKey }); }).catch(() => { if (live) setSelf({ ...fresh, memberKey }); });
    return () => { live = false; };
  }, [memberKey]);
  useEffect(() => {
    if (!guest || memberKey) return;
    try { sessionStorage.setItem(STORE, JSON.stringify(guest)); } catch { /* Private browsing: the guest lasts for this page only. */ }
  }, [guest, memberKey]);
  useEffect(() => {
    selfRef.current = self;
    if (self && channel.current?.state === 'joined') void channel.current.track(card(self));
  }, [self]);

  const id = self?.id;
  useEffect(() => {
    if (!id || !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return;
    const supabase = createClient();
    const room = supabase.channel(topic ?? gateChannel(server), { config: { broadcast: { self: false }, presence: { key: id }, private: staff } });
    const heard = new Map<string, number>(), timers = new Map<string, ReturnType<typeof setTimeout>>();
    const poseKey = (now: PlazaPose | null) => now ? Math.round(now.x) + '|' + Math.round(now.y) + '|' + now.facing + '|' + now.motion : '';
    let sentAt = 0;
    const sendPose = () => {
      if (!pose.current || room.state !== 'joined') return;
      sentPose.current = poseKey(pose.current); sentAt = Date.now();
      void room.send({ type: 'broadcast', event: 'pose', payload: { id, pose: encodeTravelPose(pose.current) } });
    };
    flush.current = sendPose;
    // A pose can arrive before the list of who is here does: it is kept and used when that person appears.
    const known = new Map<string, PlazaPose>();
    const act = (kind: Act) => { if (room.state === 'joined') void room.send({ type: 'broadcast', event: 'act', payload: { id, act: kind } }); };
    const jumped = () => act('jump'), performed = (event: Event) => { const kind = (event as CustomEvent<unknown>).detail; if (kind === 'wave' || kind === 'bow' || kind === 'dance') act(kind); };
    window.addEventListener('campus-jump', jumped);
    window.addEventListener('campus-perform', performed);
    let greet: ReturnType<typeof setTimeout> | undefined;
    room.on('presence', { event: 'sync' }, () => {
      const state = room.presenceState<{ name?: unknown; look?: unknown; flag?: unknown; avatar?: unknown }>();
      // Arrived at a full server without choosing it: step on to the next one.
      if (!topic && !picked.current && server < GATE_SERVERS && Object.keys(state).filter(key => key !== id).length >= GATE_PEERS) { setServerState(server + 1); return; }
      setRemotes(previous => {
        const next: Record<string, Remote> = {};
        for (const [key, metas] of Object.entries(state)) {
          if (key === id || !UUID.test(key) || Object.keys(next).length >= GATE_PEERS) continue;
          const before = previous[key], look = readCharacterLook(metas[0]?.look, staff ? 'teacher' : 'student');
          next[key] = {
            id: key, name: cleanGateName(metas[0]?.name) || 'Guest', flag: readFlag(metas[0]?.flag),
            avatar: readAvatarLook(metas[0]?.avatar) ?? undefined,
            // The same look keeps its object, so a figure is not redrawn every time someone else arrives.
            look: before && (!look || JSON.stringify(look) === JSON.stringify(before.look)) ? before.look : look ?? randomLook(),
            pose: before?.pose ?? known.get(key) ?? { x: scene.spawn.x, y: scene.spawn.y, facing: 'front', motion: 'idle' },
            speech: before?.speech ?? '', speechId: before?.speechId,
          };
        }
        for (const key of Array.from(known.keys())) if (!state[key] && known.size > GATE_PEERS) known.delete(key);
        return next;
      });
    // A newcomer is told where everyone stands, and once more shortly after in case they were not listening yet.
    }).on('presence', { event: 'join' }, () => { sendPose(); clearTimeout(greet); greet = setTimeout(sendPose, 700); })
      .on('broadcast', { event: 'pose' }, ({ payload }) => {
        const who = payload?.id, next = readGatePose(payload?.pose, scene);
        if (typeof who !== 'string' || who === id || !UUID.test(who) || !next) return;
        if (known.size < GATE_PEERS * 2 || known.has(who)) known.set(who, next);
        setRemotes(previous => previous[who] ? { ...previous, [who]: { ...previous[who], pose: next } } : previous);
      })
      .on('broadcast', { event: 'act' }, ({ payload }) => {
        const who = payload?.id, kind = ACTS.find(item => item === payload?.act);
        if (typeof who !== 'string' || who === id || !UUID.test(who) || !kind) return;
        if (kind === 'jump') {
          // The same short hop the jumper sees, on their figure here.
          const figure = document.querySelector<HTMLElement>('[data-plaza-peer="guest-' + who + '"]');
          if (!figure || figure.hasAttribute('data-jump') || figure.dataset.motion === 'sit') return;
          figure.setAttribute('data-jump', '');
          setTimeout(() => figure.removeAttribute('data-jump'), 600);
          return;
        }
        setRemotes(previous => previous[who] ? { ...previous, [who]: { ...previous[who], pose: { ...previous[who].pose, motion: kind }, acted: (previous[who].acted ?? 0) + 1 } } : previous);
      })
      .on('broadcast', { event: 'say' }, ({ payload }) => {
        const who = payload?.id, text = cleanGateText(payload?.text), mid = typeof payload?.mid === 'string' && UUID.test(payload.mid) ? payload.mid : '';
        const now = Date.now();
        if (typeof who !== 'string' || who === id || !UUID.test(who) || !text || !mid || now - (heard.get(who) ?? 0) < GATE_PACE - 300) return;
        const speaker = room.presenceState<{ name?: unknown }>()[who]?.[0];
        if (!speaker) return;
        heard.set(who, now);
        const name = cleanGateName(speaker.name) || 'Guest';
        setLines(log => log.some(line => line.id === mid) ? log : [...log, { id: mid, who, name, text, own: false }].slice(-GATE_LOG));
        setRemotes(previous => previous[who] ? { ...previous, [who]: { ...previous[who], speech: text, speechId: mid } } : previous);
        clearTimeout(timers.get(who));
        timers.set(who, setTimeout(() => setRemotes(previous => previous[who]?.speechId === mid ? { ...previous, [who]: { ...previous[who], speech: '', speechId: undefined } } : previous), BUBBLE_DURATION));
      })
      .subscribe(status => {
        const joined = status === 'SUBSCRIBED';
        setOnline(joined);
        if (joined && selfRef.current) { void room.track(card(selfRef.current)); sendPose(); }
      });
    channel.current = room;
    const beat = setInterval(() => {
      // Movement is sent as it changes. Standing still, the place is repeated now and then, so a missed message heals itself.
      const key = poseKey(pose.current);
      if (key && (key !== sentPose.current || Date.now() - sentAt > 4000)) sendPose();
    }, 220);
    return () => {
      clearInterval(beat); clearTimeout(greet);
      flush.current = undefined;
      window.removeEventListener('campus-jump', jumped);
      window.removeEventListener('campus-perform', performed);
      timers.forEach(clearTimeout);
      channel.current = null;
      setOnline(false);
      void supabase.removeChannel(room);
    };
  }, [id, scene, server, topic, staff]);

  const bubbleTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(bubbleTimer.current), []);
  /** Says a line to everyone at the gate. False when it is empty, too soon after the last one, or the gate is offline. */
  const say = useCallback((value: string) => {
    const me = selfRef.current, room = channel.current, text = cleanGateText(value), now = Date.now();
    if (!me || !room || room.state !== 'joined' || !text || now - lastSaid.current < GATE_PACE) return false;
    lastSaid.current = now;
    const mid = crypto.randomUUID();
    void room.send({ type: 'broadcast', event: 'say', payload: { id: me.id, mid, text } });
    setLines(log => [...log, { id: mid, who: me.id, name: me.name, text, own: true }].slice(-GATE_LOG));
    setBubble({ id: mid, text });
    clearTimeout(bubbleTimer.current);
    bubbleTimer.current = setTimeout(() => setBubble(current => current?.id === mid ? null : current), BUBBLE_DURATION);
    return true;
  }, []);
  const rename = useCallback((value: string) => {
    const name = cleanGateName(value);
    if (name) setSelf(current => current && { ...current, name });
    return !!name;
  }, []);
  const reroll = useCallback(() => setSelf(current => current && { ...current, look: randomLook() }), []);
  // Starting or stopping, sitting down, a wave: a change of motion is sent at once. Steps in between go out on the beat.
  const publishPose = useCallback((next: PlazaPose) => {
    const changed = pose.current?.motion !== next.motion;
    pose.current = next;
    if (changed) flush.current?.();
  }, []);
  const setServer = useCallback((next: number) => {
    if (!Number.isInteger(next) || next < 1 || next > GATE_SERVERS) return;
    picked.current = true;
    try { sessionStorage.setItem(SERVER_STORE, String(next)); } catch { /* Kept for this page only. */ }
    setRemotes({}); setLines([]); sentPose.current = '';
    setServerState(next);
  }, []);
  /** How many people stand at each server right now: looked up once, when the visitor opens the list. */
  const countServers = useCallback(async () => {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return {};
    const supabase = createClient(), counts: Record<number, number> = {};
    await Promise.all(Array.from({ length: GATE_SERVERS }, (_, index) => index + 1).filter(other => other !== server).map(other => new Promise<void>(resolve => {
      // A separate topic suffix is not possible, so this joins the server's channel as a silent onlooker for a moment.
      const probe = supabase.channel(gateChannel(other), { config: { presence: { key: 'count-' + crypto.randomUUID() } } });
      const done = () => { clearTimeout(timer); void supabase.removeChannel(probe); resolve(); };
      const timer = setTimeout(done, 2500);
      probe.on('presence', { event: 'sync' }, () => { counts[other] = Object.keys(probe.presenceState()).filter(key => UUID.test(key)).length; done(); }).subscribe();
    })));
    return counts;
  }, [server]);

  const peers = useMemo<PlazaPeer[]>(() => Object.values(remotes).map(remote => ({
    ...remote.pose, id: 'guest-' + remote.id, name: remote.name, displayFlag: remote.flag ?? '', look: remote.avatar ?? baseLook, character: remote.avatar ? undefined : remote.look,
    speech: remote.speech, speechId: remote.speechId, acted: remote.acted,
  })), [remotes]);

  return { self, peers, lines, online, bubble, count: peers.length + (self ? 1 : 0), say, rename, reroll, publishPose, server, setServer, countServers };
}
export type GateRoom = ReturnType<typeof useGateRoom>;
