'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { cleanGateName } from '@/lib/campus/gate-room';
import type { BlurredCamera } from './background-blur';

/** How many can be in one call. Everyone sends their picture straight to everyone else, so the number is kept small. */
export const CALL_SEATS = 4;
export const CALL_REACTIONS = ['👍', '👏', '❤️', '😂', '🙏'] as const;
/** Public servers that only tell a browser its own address, so two browsers can find a direct path. No picture or sound goes through them. */
const ICE: RTCIceServer[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REACTION_TIME = 3500;
/** The teacher's own place in the lists of who is speaking and who reacted. */
export const OWN = 'me';

export type CallParty = { id: string; name: string; stream?: MediaStream; mic: boolean; cam: boolean; screen: boolean; hand: boolean; state: RTCPeerConnectionState };
type Card = { name: string; mic: boolean; cam: boolean; screen: boolean; hand: boolean };
type Link = { pc: RTCPeerConnection; polite: boolean; making: boolean; ignoring: boolean; waiting: RTCIceCandidateInit[]; stream?: MediaStream };
type Signal = { from?: unknown; to?: unknown; kind?: unknown; data?: unknown };
type Controls = {
  leave: () => void; setMic: (on: boolean) => void; setCam: (on: boolean) => void; setBlur: (on: boolean) => Promise<void>;
  setScreen: (on: boolean) => Promise<void>; setHand: (on: boolean) => void; react: (emoji: string) => void;
  flip: (kind: 'mic' | 'cam' | 'blur' | 'screen' | 'hand') => void;
};

async function openDevices() {
  const devices = navigator.mediaDevices;
  if (!devices?.getUserMedia) return null;
  const sound = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
  try { return await devices.getUserMedia({ audio: sound, video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' } }); } catch { /* No camera, or it was refused: try the microphone alone. */ }
  try { return await devices.getUserMedia({ audio: sound }); } catch { return null; }
}
const videoOf = (pc: RTCPeerConnection) => pc.getTransceivers().find(item => (item.sender.track ?? item.receiver.track).kind === 'video');

/**
 * A face-to-face call between the teachers in one room. Picture and sound go directly from browser to browser (WebRTC);
 * the room's private realtime topic only carries who is in the call and the messages that set the connections up.
 * Nothing is recorded or stored.
 */
export function useRoomCall(topic: string, name: string) {
  const [phase, setPhase] = useState<'off' | 'joining' | 'on'>('off');
  /** What the others see of this teacher: the camera, the camera with its background blurred, or the shared screen. */
  const [own, setOwn] = useState<MediaStream | null>(null);
  const [state, setState] = useState({ mic: false, cam: false, hasMic: false, hasCam: false, blur: false, blurring: false, screen: false, hand: false });
  const [parties, setParties] = useState<CallParty[]>([]);
  const [speaking, setSpeaking] = useState<string[]>([]);
  const [reactions, setReactions] = useState<Record<string, { emoji: string; key: number }>>({});
  const [notice, setNotice] = useState<'' | 'full' | 'offline' | 'no-devices' | 'no-blur'>('');
  const call = useRef<Controls>();
  const title = useRef(name);
  useEffect(() => { title.current = name; }, [name]);
  useEffect(() => () => call.current?.leave(), []);

  const join = useCallback(async () => {
    if (call.current || !process.env.NEXT_PUBLIC_SUPABASE_URL) return;
    setPhase('joining'); setNotice('');
    let gone = false;
    const links = new Map<string, Link>(), cards = new Map<string, Card>();
    const me = crypto.randomUUID(), since = Date.now();
    const supabase = createClient();
    const room = supabase.channel(topic, { config: { private: true, broadcast: { self: false }, presence: { key: me } } });
    const now = { mic: false, cam: false, hasMic: false, hasCam: false, blur: false, blurring: false, screen: false, hand: false };
    let devices: MediaStream | null = null, blurred: BlurredCamera | undefined, shared: MediaStream | undefined;
    const timers = new Map<string, ReturnType<typeof setTimeout>>();
    // Who is speaking: the loudness of each voice is measured here, a few times a second.
    const ears = new Map<string, { node: MediaStreamAudioSourceNode; meter: AnalyserNode; of: MediaStream }>();
    let audio: AudioContext | undefined, loud = '';
    const listen = (id: string, stream?: MediaStream | null) => {
      const ear = ears.get(id);
      if (ear?.of === stream) return;
      ear?.node.disconnect(); ears.delete(id);
      if (!stream?.getAudioTracks().length) return;
      try {
        audio ??= new AudioContext();
        const node = audio.createMediaStreamSource(stream), meter = audio.createAnalyser();
        meter.fftSize = 512;
        node.connect(meter);
        ears.set(id, { node, meter, of: stream });
      } catch { /* Without it nobody is marked as speaking; the call itself is unaffected. */ }
    };
    const wave = new Uint8Array(512);
    const hearing = setInterval(() => {
      const voices: string[] = [];
      ears.forEach((ear, id) => {
        if (id === OWN && !now.mic) return;
        ear.meter.getByteTimeDomainData(wave);
        let sum = 0;
        for (const value of wave) sum += (value - 128) ** 2;
        if (Math.sqrt(sum / wave.length) > 6) voices.push(id);
      });
      const key = voices.join();
      if (key !== loud) { loud = key; setSpeaking(voices); }
    }, 250);

    const publish = () => { if (!gone) setState({ ...now }); };
    const announce = () => {
      if (room.state === 'joined') void room.track({ name: cleanGateName(title.current), mic: now.mic, cam: now.cam, screen: now.screen, hand: now.hand, at: since });
    };
    const show = () => { if (!gone) setParties(Array.from(links, ([id, link]) => ({ id, name: cards.get(id)?.name || 'Teacher', mic: cards.get(id)?.mic ?? false,
      cam: cards.get(id)?.cam ?? false, screen: cards.get(id)?.screen ?? false, hand: cards.get(id)?.hand ?? false, stream: link.stream, state: link.pc.connectionState }))); };
    /** The picture being sent: the shared screen, else the camera (blurred when asked). */
    const picture = () => shared?.getVideoTracks()[0] ?? blurred?.track ?? devices?.getVideoTracks()[0] ?? null;
    const sendPicture = () => {
      const track = picture();
      setOwn(track || devices ? new MediaStream([...(track ? [track] : []), ...(devices?.getAudioTracks() ?? [])]) : null);
      links.forEach(link => {
        const line = videoOf(link.pc);
        if (!line) return;
        void line.sender.replaceTrack(track).catch(() => {});
        // Someone who joined without a camera only received pictures; sharing a screen starts sending one.
        if (track && line.direction === 'recvonly') line.direction = 'sendrecv';
      });
    };
    const react = (id: string, emoji: string) => {
      setReactions(all => ({ ...all, [id]: { emoji, key: Date.now() } }));
      clearTimeout(timers.get(id));
      timers.set(id, setTimeout(() => setReactions(({ [id]: _done, ...rest }) => rest), REACTION_TIME));
    };

    const controls: Controls = {
      leave() {
        if (gone) return;
        gone = true;
        call.current = undefined;
        window.removeEventListener('pagehide', controls.leave);
        clearInterval(hearing); timers.forEach(clearTimeout);
        links.forEach(link => link.pc.close());
        links.clear();
        blurred?.stop();
        shared?.getTracks().forEach(track => track.stop());
        devices?.getTracks().forEach(track => track.stop());
        void audio?.close().catch(() => {});
        void supabase.removeChannel(room);
        setOwn(null); setParties([]); setSpeaking([]); setReactions({}); setPhase('off');
        setState({ mic: false, cam: false, hasMic: false, hasCam: false, blur: false, blurring: false, screen: false, hand: false });
      },
      setMic(on) { devices?.getAudioTracks().forEach(track => { track.enabled = on; }); now.mic = on && now.hasMic; publish(); announce(); },
      setCam(on) { devices?.getVideoTracks().forEach(track => { track.enabled = on; }); now.cam = on && now.hasCam; publish(); announce(); },
      async setBlur(on) {
        const camera = devices?.getVideoTracks()[0];
        if (!camera || now.blurring || on === now.blur) return;
        if (!on) { blurred?.stop(); blurred = undefined; now.blur = false; publish(); sendPicture(); return; }
        now.blurring = true; publish(); setNotice('');
        try {
          const made = await (await import('./background-blur')).blurBackground(camera);
          if (gone) { made.stop(); return; }
          blurred = made; now.blur = true;
        } catch { if (!gone) setNotice('no-blur'); }
        now.blurring = false; publish(); sendPicture();
      },
      async setScreen(on) {
        if (!on) {
          shared?.getTracks().forEach(track => track.stop());
          shared = undefined; now.screen = false; publish(); announce(); sendPicture();
          return;
        }
        if (shared || !navigator.mediaDevices?.getDisplayMedia) return;
        try {
          const screen = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 15 } }, audio: false });
          if (gone) { screen.getTracks().forEach(track => track.stop()); return; }
          shared = screen; now.screen = true;
          // The browser's own "stop sharing" bar ends it too.
          screen.getVideoTracks()[0].addEventListener('ended', () => { if (shared === screen) void controls.setScreen(false); });
          publish(); announce(); sendPicture();
        } catch { /* The teacher closed the picker without choosing a screen. */ }
      },
      setHand(on) { now.hand = on; publish(); announce(); },
      flip(kind) {
        if (kind === 'mic') controls.setMic(!now.mic);
        else if (kind === 'cam') controls.setCam(!now.cam);
        else if (kind === 'blur') void controls.setBlur(!now.blur);
        else if (kind === 'screen') void controls.setScreen(!now.screen);
        else controls.setHand(!now.hand);
      },
      react(emoji) {
        if (!CALL_REACTIONS.some(item => item === emoji) || room.state !== 'joined') return;
        void room.send({ type: 'broadcast', event: 'react', payload: { from: me, emoji } });
        react(OWN, emoji);
      },
    };
    call.current = controls;
    window.addEventListener('pagehide', controls.leave);

    devices = await openDevices();
    if (gone) { devices?.getTracks().forEach(track => track.stop()); return; }
    now.hasMic = now.mic = !!devices?.getAudioTracks().length;
    now.hasCam = now.cam = !!devices?.getVideoTracks().length;
    publish(); sendPicture(); listen(OWN, devices);
    if (!devices) setNotice('no-devices');

    const send = (to: string, kind: string, data?: unknown) => { void room.send({ type: 'broadcast', event: 'signal', payload: { from: me, to, kind, data } }); };
    // Either side may change what it sends (a shared screen, a lost path found again). When both ask at the same moment
    // the polite side gives way, so the two never wait on each other.
    const connect = (id: string, caller: boolean) => {
      const pc = new RTCPeerConnection({ iceServers: ICE });
      const link: Link = { pc, polite: !caller, making: false, ignoring: false, waiting: [] };
      links.set(id, link);
      pc.onicecandidate = event => { if (event.candidate) send(id, 'ice', event.candidate.toJSON()); };
      pc.ontrack = event => { link.stream = event.streams[0] ?? new MediaStream([event.track]); listen(id, link.stream); show(); };
      pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') pc.restartIce(); show(); };
      pc.onnegotiationneeded = async () => {
        try {
          link.making = true;
          await pc.setLocalDescription();
          send(id, 'offer', pc.localDescription);
        } catch { /* The connection was closed meanwhile. */ } finally { link.making = false; }
      };
      // The caller asks for both sound and picture, also when it has none to send itself.
      if (caller) attach(pc, true);
      return link;
    };
    const attach = (pc: RTCPeerConnection, ask: boolean) => {
      const stream = devices ?? new MediaStream(), sound = devices?.getAudioTracks()[0], seen = picture();
      if (sound) pc.addTrack(sound, stream); else if (ask) pc.addTransceiver('audio', { direction: 'recvonly' });
      if (seen) pc.addTrack(seen, stream); else if (ask) pc.addTransceiver('video', { direction: 'recvonly' });
    };
    const drop = (id: string) => { links.get(id)?.pc.close(); links.delete(id); listen(id, null); };

    room.on('presence', { event: 'sync' }, () => {
      const present = room.presenceState<{ name?: unknown; mic?: unknown; cam?: unknown; screen?: unknown; hand?: unknown; at?: unknown }>();
      const others = Object.entries(present).filter(([key]) => key !== me && UUID.test(key));
      // Those who were here first keep their seats: a latecomer to a full call steps out.
      const earlier = others.filter(([key, metas]) => { const at = Number(metas[0]?.at); return at < since || (at === since && key < me); });
      if (earlier.length >= CALL_SEATS) { controls.leave(); setNotice('full'); return; }
      cards.clear();
      for (const [key, metas] of others) cards.set(key, { name: cleanGateName(metas[0]?.name), mic: metas[0]?.mic === true, cam: metas[0]?.cam === true,
        screen: metas[0]?.screen === true, hand: metas[0]?.hand === true });
      for (const key of Array.from(links.keys())) if (!cards.has(key)) drop(key);
      // Of any two people, the one with the smaller id calls the other.
      for (const [key] of others.slice(0, CALL_SEATS)) if (!links.has(key) && me < key) connect(key, true);
      show();
    }).on('broadcast', { event: 'react' }, ({ payload }) => {
      const from = payload?.from, emoji = CALL_REACTIONS.find(item => item === payload?.emoji);
      if (typeof from === 'string' && links.has(from) && emoji) react(from, emoji);
    }).on('broadcast', { event: 'signal' }, async ({ payload }) => {
      const { from, to, kind, data } = (payload ?? {}) as Signal;
      if (to !== me || typeof from !== 'string' || !UUID.test(from) || !data || typeof data !== 'object') return;
      let link = links.get(from);
      try {
        if (kind === 'offer' || kind === 'answer') {
          const fresh = !link;
          if (!link) { if (kind !== 'offer' || links.size >= CALL_SEATS || !cards.has(from)) return; link = connect(from, false); }
          const clash = kind === 'offer' && (link.making || link.pc.signalingState !== 'stable');
          link.ignoring = !link.polite && clash;
          if (link.ignoring) return;
          await link.pc.setRemoteDescription(data as RTCSessionDescriptionInit);
          for (const candidate of link.waiting.splice(0)) await link.pc.addIceCandidate(candidate).catch(() => {});
          if (kind === 'offer') {
            if (fresh) attach(link.pc, false);
            await link.pc.setLocalDescription();
            send(from, 'answer', link.pc.localDescription);
          }
          show();
        } else if (kind === 'ice' && link) {
          if (link.pc.remoteDescription) await link.pc.addIceCandidate(data as RTCIceCandidateInit); else link.waiting.push(data as RTCIceCandidateInit);
        }
      } catch { /* A message for a connection that has since closed, or one set aside on purpose: the call goes on without it. */ }
    }).subscribe(status => {
      if (gone) return;
      if (status === 'SUBSCRIBED') { setPhase('on'); announce(); }
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') { controls.leave(); setNotice('offline'); }
    });
  }, [topic]);

  const leave = useCallback(() => { call.current?.leave(); }, []);
  /** Turns the microphone, camera, background blur, screen sharing or raised hand on and off. The others are told what they need to know. */
  const toggle = useCallback((kind: 'mic' | 'cam' | 'blur' | 'screen' | 'hand') => { call.current?.flip(kind); }, []);
  const react = useCallback((emoji: string) => { call.current?.react(emoji); }, []);

  return { phase, own, ...state, canShare: typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getDisplayMedia, parties, speaking, reactions, notice, join, leave, toggle, react };
}
export type RoomCall = ReturnType<typeof useRoomCall>;
