'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { cleanGateName } from '@/lib/campus/gate-room';

/** How many can be in one call. Everyone sends their picture straight to everyone else, so the number is kept small. */
export const CALL_SEATS = 4;
/** Public servers that only tell a browser its own address, so two browsers can find a direct path. No picture or sound goes through them. */
const ICE: RTCIceServer[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type CallParty = { id: string; name: string; stream?: MediaStream; mic: boolean; cam: boolean; state: RTCPeerConnectionState };
type Link = { pc: RTCPeerConnection; caller: boolean; waiting: RTCIceCandidateInit[]; stream?: MediaStream; retried: boolean };
type Signal = { from?: unknown; to?: unknown; kind?: unknown; data?: unknown };
type Card = { name?: unknown; mic?: unknown; cam?: unknown; at?: unknown };

async function openDevices() {
  const devices = navigator.mediaDevices;
  if (!devices?.getUserMedia) return null;
  const sound = { echoCancellation: true, noiseSuppression: true };
  try { return await devices.getUserMedia({ audio: sound, video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' } }); } catch { /* No camera, or it was refused: try the microphone alone. */ }
  try { return await devices.getUserMedia({ audio: sound }); } catch { return null; }
}

/**
 * A face-to-face call between the teachers in one room. Picture and sound go directly from browser to browser (WebRTC);
 * the room's private realtime topic only carries who is in the call and the messages that set the connections up.
 * Nothing is recorded or stored.
 */
export function useRoomCall(topic: string, name: string) {
  const [phase, setPhase] = useState<'off' | 'joining' | 'on'>('off');
  const [own, setOwn] = useState<MediaStream | null>(null);
  const [mic, setMic] = useState(false), [cam, setCam] = useState(false);
  const [parties, setParties] = useState<CallParty[]>([]);
  const [notice, setNotice] = useState<'' | 'full' | 'offline' | 'no-devices'>('');
  const call = useRef<{ leave: () => void; announce: (mic: boolean, cam: boolean) => void; stream: MediaStream | null }>();
  const title = useRef(name);
  useEffect(() => { title.current = name; }, [name]);

  const leave = useCallback(() => { call.current?.leave(); }, []);
  useEffect(() => () => call.current?.leave(), []);

  const join = useCallback(async () => {
    if (call.current || !process.env.NEXT_PUBLIC_SUPABASE_URL) return;
    setPhase('joining'); setNotice('');
    let gone = false;
    const links = new Map<string, Link>(), cards = new Map<string, { name: string; mic: boolean; cam: boolean }>();
    const me = crypto.randomUUID(), since = Date.now();
    const supabase = createClient();
    const room = supabase.channel(topic, { config: { private: true, broadcast: { self: false }, presence: { key: me } } });
    const handle = { stream: null as MediaStream | null,
      leave() {
        if (gone) return;
        gone = true;
        call.current = undefined;
        window.removeEventListener('pagehide', handle.leave);
        links.forEach(link => link.pc.close());
        links.clear();
        handle.stream?.getTracks().forEach(track => track.stop());
        void supabase.removeChannel(room);
        setOwn(null); setParties([]); setMic(false); setCam(false); setPhase('off');
      },
      announce(micOn: boolean, camOn: boolean) {
        if (room.state === 'joined') void room.track({ name: cleanGateName(title.current), mic: micOn, cam: camOn, at: since });
      } };
    call.current = handle;
    window.addEventListener('pagehide', handle.leave);

    const stream = await openDevices();
    if (gone) { stream?.getTracks().forEach(track => track.stop()); return; }
    handle.stream = stream;
    const hasMic = !!stream?.getAudioTracks().length, hasCam = !!stream?.getVideoTracks().length;
    setOwn(stream); setMic(hasMic); setCam(hasCam);
    if (!stream) setNotice('no-devices');

    const show = () => setParties(Array.from(links, ([id, link]) => ({ id, name: cards.get(id)?.name || 'Teacher', mic: cards.get(id)?.mic ?? false,
      cam: cards.get(id)?.cam ?? false, stream: link.stream, state: link.pc.connectionState })));
    const send = (to: string, kind: string, data?: unknown) => { void room.send({ type: 'broadcast', event: 'signal', payload: { from: me, to, kind, data } }); };
    const offer = async (id: string, link: Link, restart = false) => {
      try {
        await link.pc.setLocalDescription(await link.pc.createOffer({ iceRestart: restart }));
        send(id, 'offer', link.pc.localDescription);
      } catch { /* The connection was closed meanwhile. */ }
    };
    const connect = (id: string, caller: boolean) => {
      const pc = new RTCPeerConnection({ iceServers: ICE });
      const link: Link = { pc, caller, waiting: [], retried: false };
      links.set(id, link);
      pc.onicecandidate = event => { if (event.candidate) send(id, 'ice', event.candidate.toJSON()); };
      pc.ontrack = event => { link.stream = event.streams[0] ?? new MediaStream([event.track]); show(); };
      pc.onconnectionstatechange = () => {
        // A path that broke is looked for again once, by the side that called.
        if (pc.connectionState === 'failed' && caller && !link.retried) { link.retried = true; void offer(id, link, true); }
        if (pc.connectionState === 'connected') link.retried = false;
        if (!gone) show();
      };
      if (caller) {
        // The caller asks for both sound and picture, also when it has none to send itself.
        for (const kind of ['audio', 'video'] as const) {
          const track = stream?.getTracks().find(item => item.kind === kind);
          if (track && stream) pc.addTrack(track, stream); else pc.addTransceiver(kind, { direction: 'recvonly' });
        }
        void offer(id, link);
      }
      return link;
    };
    const drop = (id: string) => { links.get(id)?.pc.close(); links.delete(id); };

    room.on('presence', { event: 'sync' }, () => {
      const state = room.presenceState<Card>();
      const others = Object.entries(state).filter(([key]) => key !== me && UUID.test(key));
      // Those who were here first keep their seats: a latecomer to a full call steps out.
      const earlier = others.filter(([key, metas]) => { const at = Number(metas[0]?.at); return at < since || (at === since && key < me); });
      if (earlier.length >= CALL_SEATS) { handle.leave(); setNotice('full'); return; }
      cards.clear();
      for (const [key, metas] of others) cards.set(key, { name: cleanGateName(metas[0]?.name), mic: metas[0]?.mic === true, cam: metas[0]?.cam === true });
      for (const key of Array.from(links.keys())) if (!cards.has(key)) drop(key);
      // Of any two people, the one with the smaller id calls the other, so they never both call at once.
      for (const [key] of others.slice(0, CALL_SEATS)) if (!links.has(key) && me < key) connect(key, true);
      show();
    }).on('broadcast', { event: 'signal' }, async ({ payload }) => {
      const { from, to, kind, data } = (payload ?? {}) as Signal;
      if (to !== me || typeof from !== 'string' || !UUID.test(from) || !data || typeof data !== 'object') return;
      try {
        if (kind === 'offer') {
          let link = links.get(from);
          const fresh = !link;
          if (!link) { if (links.size >= CALL_SEATS) return; link = connect(from, false); }
          if (link.caller && !fresh && link.pc.signalingState !== 'stable') return;
          await link.pc.setRemoteDescription(data as RTCSessionDescriptionInit);
          if (fresh && stream) for (const track of stream.getTracks()) link.pc.addTrack(track, stream);
          await link.pc.setLocalDescription(await link.pc.createAnswer());
          send(from, 'answer', link.pc.localDescription);
          for (const candidate of link.waiting.splice(0)) await link.pc.addIceCandidate(candidate);
          show();
        } else if (kind === 'answer') {
          const link = links.get(from);
          if (!link || link.pc.signalingState !== 'have-local-offer') return;
          await link.pc.setRemoteDescription(data as RTCSessionDescriptionInit);
          for (const candidate of link.waiting.splice(0)) await link.pc.addIceCandidate(candidate);
        } else if (kind === 'ice') {
          const link = links.get(from);
          if (!link) return;
          if (link.pc.remoteDescription) await link.pc.addIceCandidate(data as RTCIceCandidateInit); else link.waiting.push(data as RTCIceCandidateInit);
        }
      } catch { /* A message for a connection that has since closed, or one a browser could not read: the call goes on without it. */ }
    }).subscribe(status => {
      if (gone) return;
      if (status === 'SUBSCRIBED') { setPhase('on'); handle.announce(hasMic, hasCam); }
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') { handle.leave(); setNotice('offline'); }
    });
  }, [topic]);

  /** Turns the microphone or the camera off and on. The others are told, so they see a muted mark instead of guessing. */
  const toggle = useCallback((kind: 'mic' | 'cam') => {
    const stream = call.current?.stream;
    const tracks = kind === 'mic' ? stream?.getAudioTracks() : stream?.getVideoTracks();
    if (!tracks?.length) return;
    const on = !tracks[0].enabled;
    tracks.forEach(track => { track.enabled = on; });
    const micOn = kind === 'mic' ? on : !!stream?.getAudioTracks()[0]?.enabled, camOn = kind === 'cam' ? on : !!stream?.getVideoTracks()[0]?.enabled;
    setMic(micOn); setCam(camOn);
    call.current?.announce(micOn, camOn);
  }, []);

  return { phase, own, mic, cam, hasMic: !!own?.getAudioTracks().length, hasCam: !!own?.getVideoTracks().length, parties, notice, join, leave, toggle };
}
export type RoomCall = ReturnType<typeof useRoomCall>;
