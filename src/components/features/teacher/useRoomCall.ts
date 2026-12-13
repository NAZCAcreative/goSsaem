'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { cleanGateName } from '@/lib/campus/gate-room';
import { gateId } from '@/components/campus/useGateRoom';
import { GLOW_STEPS, type CameraEffects } from './camera-effects';

/** The most that can be in any call, the teacher included. Everyone sends their picture straight to everyone else, so each picture is sent smaller as the call fills. */
export const CALL_SEATS = 8;
export const CALL_REACTIONS = ['👍', '👏', '❤️', '😂', '🙏'] as const;
/** Public servers that only tell a browser its own address, so two browsers can find a direct path. No picture or sound goes through them. */
const ICE: RTCIceServer[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REACTION_TIME = 3500;
/** The teacher's own place in the lists of who is speaking and who reacted. */
export const OWN = 'me';

export type CallParty = { id: string; name: string; stream?: MediaStream; mic: boolean; cam: boolean; screen: boolean; hand: boolean; state: RTCPeerConnectionState;
  /** The same teacher in another tab or on another device. Their sound is not played here: it would only feed back into the microphone. */
  twin: boolean };
type Card = { name: string; mic: boolean; cam: boolean; screen: boolean; hand: boolean; twin: boolean };
type Link = { pc: RTCPeerConnection; polite: boolean; making: boolean; ignoring: boolean; waiting: RTCIceCandidateInit[]; stream?: MediaStream };
type Signal = { from?: unknown; to?: unknown; kind?: unknown; data?: unknown };
type Controls = {
  leave: () => void; setMic: (on: boolean) => void; setCam: (on: boolean) => void; setBlur: (on: boolean, keep?: boolean) => Promise<void>;
  setScreen: (on: boolean) => Promise<void>; setHand: (on: boolean) => void; react: (emoji: string) => void;
  setGlow: (level: number, keep?: boolean) => Promise<void>; setSlim: (on: boolean, keep?: boolean) => Promise<void>;
  flip: (kind: 'mic' | 'cam' | 'blur' | 'glow' | 'slim' | 'screen' | 'hand') => void;
  pick: (kind: 'mic' | 'cam', id: string) => Promise<void>;
  tell: (kind: string, data: unknown, to?: string) => void;
};
/** A message from someone else in the call, for the things built on top of it: the whiteboard and the chat. */
export type CallHeard = (data: unknown, from: string, name: string) => void;
export type CallDevice = { id: string; label: string };
const SOUND = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
const PICTURE = { width: { ideal: 640 }, height: { ideal: 480 } };
const NO_GEAR = { mics: [] as CallDevice[], cams: [] as CallDevice[], micId: '', camId: '' };

async function openDevices() {
  const devices = navigator.mediaDevices;
  if (!devices?.getUserMedia) return null;
  try { return await devices.getUserMedia({ audio: SOUND, video: { ...PICTURE, facingMode: 'user' } }); } catch { /* No camera, or it was refused: try the microphone alone. */ }
  try { return await devices.getUserMedia({ audio: SOUND }); } catch { return null; }
}
const lineOf = (pc: RTCPeerConnection, kind: 'audio' | 'video') => pc.getTransceivers().find(item => (item.sender.track ?? item.receiver.track).kind === kind);
const videoOf = (pc: RTCPeerConnection) => lineOf(pc, 'video');

/**
 * A face-to-face call between the teachers in one room. Picture and sound go directly from browser to browser (WebRTC);
 * the room's private realtime topic only carries who is in the call and the messages that set the connections up.
 * Nothing is recorded or stored.
 */
/** `seats` is how many the room's call holds, the teacher included: 2 for a one-to-one room. */
export function useRoomCall(topic: string, name: string, owner: string, seats = CALL_SEATS) {
  const [phase, setPhase] = useState<'off' | 'joining' | 'on'>('off');
  /** What the others see of this teacher: the camera, the camera with its background blurred, or the shared screen. */
  const [own, setOwn] = useState<MediaStream | null>(null);
  const [state, setState] = useState({ mic: false, cam: false, hasMic: false, hasCam: false, blur: false, blurring: false, glow: 0, slim: false, screen: false, hand: false });
  const [parties, setParties] = useState<CallParty[]>([]);
  const [speaking, setSpeaking] = useState<string[]>([]);
  const [reactions, setReactions] = useState<Record<string, { emoji: string; key: number }>>({});
  /** People whose sound the teacher switched off here, for themselves only: two teachers sitting in one real room, say. */
  const [silenced, setSilenced] = useState<string[]>([]);
  const silence = useCallback((id: string) => setSilenced(list => list.includes(id) ? list.filter(item => item !== id) : [...list, id]), []);
  const [notice, setNotice] = useState<'' | 'full' | 'offline' | 'no-devices' | 'no-blur' | 'no-switch'>('');
  /** The microphones and cameras this device has, and which of them are in use. */
  const [gear, setGear] = useState(NO_GEAR);
  const heard = useRef(new Map<string, Set<CallHeard>>());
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
    const now = { mic: false, cam: false, hasMic: false, hasCam: false, blur: false, blurring: false, glow: 0, slim: false, screen: false, hand: false };
    let devices: MediaStream | null = null, effects: CameraEffects | undefined, shared: MediaStream | undefined;
    // The same teacher in two tabs is told apart from two teachers by this mark: a digest, so the account's id is not shown to others.
    let mark = '';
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
    const scan = async () => {
      const all = await navigator.mediaDevices?.enumerateDevices?.().catch(() => []) ?? [];
      if (gone) return;
      // Names are only given once the browser's permission was granted; until then there is nothing to choose from.
      const list = (kind: MediaDeviceKind, word: string) => all.filter(item => item.kind === kind && item.deviceId && item.label)
        .map((item, index) => ({ id: item.deviceId, label: item.label || word + ' ' + (index + 1) }));
      setGear({ mics: list('audioinput', 'Microphone'), cams: list('videoinput', 'Camera'),
        micId: devices?.getAudioTracks()[0]?.getSettings().deviceId ?? '', camId: devices?.getVideoTracks()[0]?.getSettings().deviceId ?? '' });
    };
    const announce = () => {
      if (room.state === 'joined') void room.track({ name: cleanGateName(title.current), mic: now.mic, cam: now.cam, screen: now.screen, hand: now.hand, at: since, who: mark });
    };
    const show = () => { if (!gone) setParties(Array.from(links, ([id, link]) => ({ id, name: cards.get(id)?.name || 'Teacher', mic: cards.get(id)?.mic ?? false,
      cam: cards.get(id)?.cam ?? false, screen: cards.get(id)?.screen ?? false, hand: cards.get(id)?.hand ?? false, twin: cards.get(id)?.twin ?? false, stream: link.stream, state: link.pc.connectionState }))); };
    /** The picture being sent: the shared screen, else the camera (with its effects when any is on). */
    const picture = () => shared?.getVideoTracks()[0] ?? ((now.blur || now.glow || now.slim) && effects ? effects.track : devices?.getVideoTracks()[0]) ?? null;
    // With more people each picture is sent smaller, so eight faces need about what three did.
    const tune = () => {
      const others = Math.max(1, links.size), screen = !!shared;
      const maxBitrate = Math.round((screen ? 1_400_000 : 900_000) / Math.min(others, 4) / (others > 4 ? 1.6 : 1));
      links.forEach(link => {
        const sender = videoOf(link.pc)?.sender;
        if (!sender?.track) return;
        const settings = sender.getParameters();
        if (!settings.encodings?.length) return;
        settings.encodings[0].maxBitrate = maxBitrate;
        settings.encodings[0].maxFramerate = screen ? 12 : others > 4 ? 15 : 24;
        void sender.setParameters(settings).catch(() => {});
      });
    };
    /** Applies blur and glow. The redrawing only runs while one of them is on. */
    const applyEffects = async (blur: boolean, glow: number) => {
      const camera = devices?.getVideoTracks()[0];
      if (!camera) return;
      if (!blur && !glow && !now.slim) { effects?.stop(); effects = undefined; now.blur = false; now.glow = 0; return; }
      effects ??= await (await import('./camera-effects')).cameraEffects(camera);
      if (gone) { effects.stop(); effects = undefined; return; }
      now.glow = glow;
      await effects.set({ blur, glow, slim: now.slim });
      now.blur = blur;
    };
    const sendPicture = () => {
      const track = picture();
      setOwn(track || devices ? new MediaStream([...(track ? [track] : []), ...(devices?.getAudioTracks() ?? [])]) : null);
      links.forEach(link => {
        const line = videoOf(link.pc);
        if (!line) return;
        void line.sender.replaceTrack(track).then(tune).catch(() => {});
        // Someone who joined without a camera only received pictures; sharing a screen starts sending one.
        if (track && line.direction === 'recvonly') line.direction = 'sendrecv';
      });
    };
    // How a teacher likes to be seen (background blur, beauty filter, slimmer face) is kept in this browser under
    // their own account, and put back the next time they join a call.
    const kept = 'gossaem-call-look-' + owner;
    const remember = () => { try { localStorage.setItem(kept, JSON.stringify({ blur: now.blur, glow: now.glow, slim: now.slim })); } catch { /* Kept for this call only. */ } };
    const restore = async () => {
      let saved: { blur?: unknown; glow?: unknown; slim?: unknown } | null = null;
      try { saved = JSON.parse(localStorage.getItem(kept) || 'null'); } catch { /* Nothing was kept. */ }
      if (!saved || typeof saved !== 'object' || !now.hasCam) return;
      const glow = Math.max(0, Math.min(GLOW_STEPS, Math.round(Number(saved.glow) || 0)));
      if (glow) await controls.setGlow(glow, false);
      if (saved.slim === true && !gone) await controls.setSlim(true, false);
      if (saved.blur === true && !gone) await controls.setBlur(true, false);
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
        navigator.mediaDevices?.removeEventListener?.('devicechange', scan);
        clearInterval(hearing); timers.forEach(clearTimeout);
        links.forEach(link => link.pc.close());
        links.clear();
        effects?.stop();
        shared?.getTracks().forEach(track => track.stop());
        devices?.getTracks().forEach(track => track.stop());
        void audio?.close().catch(() => {});
        void supabase.removeChannel(room);
        setOwn(null); setParties([]); setSpeaking([]); setReactions({}); setSilenced([]); setGear(NO_GEAR); setPhase('off');
        setState({ mic: false, cam: false, hasMic: false, hasCam: false, blur: false, blurring: false, glow: 0, slim: false, screen: false, hand: false });
      },
      setMic(on) { devices?.getAudioTracks().forEach(track => { track.enabled = on; }); now.mic = on && now.hasMic; publish(); announce(); },
      setCam(on) { devices?.getVideoTracks().forEach(track => { track.enabled = on; }); now.cam = on && now.hasCam; publish(); announce(); },
      async setBlur(on, keep = true) {
        if (!now.hasCam || now.blurring || on === now.blur) return;
        now.blurring = true; publish(); setNotice('');
        try { await applyEffects(on, now.glow); } catch {
          // Blur could not start: whatever glow was on stays.
          if (!gone) { setNotice('no-blur'); await applyEffects(false, now.glow).catch(() => {}); }
        }
        now.blurring = false; publish(); sendPicture();
        if (keep) remember();
      },
      async setGlow(level, keep = true) {
        if (!now.hasCam || now.blurring) return;
        try { await applyEffects(now.blur, level); } catch { now.glow = 0; }
        publish(); sendPicture();
        if (keep) remember();
      },
      async setSlim(on, keep = true) {
        if (!now.hasCam || now.blurring || on === now.slim) return;
        now.blurring = true; now.slim = on; publish(); setNotice('');
        try { await applyEffects(now.blur, now.glow); } catch {
          // The face finder could not start: the other effects stay as they were.
          now.slim = false;
          if (!gone) { setNotice('no-blur'); await applyEffects(now.blur, now.glow).catch(() => {}); }
        }
        now.blurring = false; publish(); sendPicture();
        if (keep) remember();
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
        else if (kind === 'glow') void controls.setGlow((now.glow + 1) % (GLOW_STEPS + 1));
        else if (kind === 'slim') void controls.setSlim(!now.slim);
        else if (kind === 'screen') void controls.setScreen(!now.screen);
        else controls.setHand(!now.hand);
      },
      async pick(kind, id) {
        if (!navigator.mediaDevices?.getUserMedia || now.blurring) return;
        setNotice('');
        try {
          const got = await navigator.mediaDevices.getUserMedia(kind === 'mic' ? { audio: { ...SOUND, deviceId: { exact: id } } } : { video: { ...PICTURE, deviceId: { exact: id } } });
          const track = got.getTracks()[0];
          if (gone) { track.stop(); return; }
          const old = kind === 'mic' ? devices?.getAudioTracks()[0] : devices?.getVideoTracks()[0];
          const blur = now.blur, glow = now.glow;
          // The effects were drawing from the old camera: they start again on the new one.
          if (kind === 'cam') { effects?.stop(); effects = undefined; now.blur = false; now.glow = 0; }
          old?.stop();
          devices = new MediaStream([...(devices?.getTracks().filter(item => item !== old) ?? []), track]);
          if (kind === 'mic') {
            track.enabled = now.mic || !now.hasMic; now.hasMic = true; now.mic = track.enabled;
            links.forEach(link => {
              const line = lineOf(link.pc, 'audio');
              if (!line) return;
              void line.sender.replaceTrack(track).catch(() => {});
              if (line.direction === 'recvonly') line.direction = 'sendrecv';
            });
            listen(OWN, devices);
          } else {
            track.enabled = now.cam || !now.hasCam; now.hasCam = true; now.cam = track.enabled;
            if (blur || glow || now.slim) await applyEffects(blur, glow).catch(() => { now.slim = false; });
          }
          publish(); announce(); sendPicture(); void scan();
        } catch { if (!gone) setNotice('no-switch'); }
      },
      tell(kind, data, to) {
        if (room.state === 'joined') void room.send({ type: 'broadcast', event: 'extra', payload: { from: me, to, kind, data } });
      },
      react(emoji) {
        if (!CALL_REACTIONS.some(item => item === emoji) || room.state !== 'joined') return;
        void room.send({ type: 'broadcast', event: 'react', payload: { from: me, emoji } });
        react(OWN, emoji);
      },
    };
    call.current = controls;
    window.addEventListener('pagehide', controls.leave);

    [devices, mark] = await Promise.all([openDevices(), gateId('call:' + owner).catch(() => '')]);
    if (gone) { devices?.getTracks().forEach(track => track.stop()); return; }
    now.hasMic = now.mic = !!devices?.getAudioTracks().length;
    now.hasCam = now.cam = !!devices?.getVideoTracks().length;
    publish(); sendPicture(); listen(OWN, devices);
    if (!devices) setNotice('no-devices');
    void restore();
    void scan();
    navigator.mediaDevices?.addEventListener?.('devicechange', scan);

    const send = (to: string, kind: string, data?: unknown) => { void room.send({ type: 'broadcast', event: 'signal', payload: { from: me, to, kind, data } }); };
    // Either side may change what it sends (a shared screen, a lost path found again). When both ask at the same moment
    // the polite side gives way, so the two never wait on each other.
    const connect = (id: string, caller: boolean) => {
      const pc = new RTCPeerConnection({ iceServers: ICE });
      const link: Link = { pc, polite: !caller, making: false, ignoring: false, waiting: [] };
      links.set(id, link);
      pc.onicecandidate = event => { if (event.candidate) send(id, 'ice', event.candidate.toJSON()); };
      pc.ontrack = event => { link.stream = event.streams[0] ?? new MediaStream([event.track]); listen(id, link.stream); show(); };
      pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') pc.restartIce(); if (pc.connectionState === 'connected') tune(); show(); };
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
      const present = room.presenceState<{ name?: unknown; mic?: unknown; cam?: unknown; screen?: unknown; hand?: unknown; at?: unknown; who?: unknown }>();
      const others = Object.entries(present).filter(([key]) => key !== me && UUID.test(key));
      // Those who were here first keep their seats: a latecomer to a full call steps out.
      const earlier = others.filter(([key, metas]) => { const at = Number(metas[0]?.at); return at < since || (at === since && key < me); });
      if (earlier.length >= seats - 1) { controls.leave(); setNotice('full'); return; }
      cards.clear();
      for (const [key, metas] of others) cards.set(key, { name: cleanGateName(metas[0]?.name), mic: metas[0]?.mic === true, cam: metas[0]?.cam === true,
        screen: metas[0]?.screen === true, hand: metas[0]?.hand === true, twin: !!mark && metas[0]?.who === mark });
      for (const key of Array.from(links.keys())) if (!cards.has(key)) drop(key);
      // Of any two people, the one with the smaller id calls the other.
      for (const [key] of others.slice(0, seats - 1)) if (!links.has(key) && me < key) connect(key, true);
      tune(); show();
    }).on('broadcast', { event: 'react' }, ({ payload }) => {
      const from = payload?.from, emoji = CALL_REACTIONS.find(item => item === payload?.emoji);
      if (typeof from === 'string' && links.has(from) && emoji) react(from, emoji);
    }).on('broadcast', { event: 'extra' }, ({ payload }) => {
      const { from, to, kind, data } = (payload ?? {}) as Signal;
      if (typeof from !== 'string' || typeof kind !== 'string' || !cards.has(from) || (to !== undefined && to !== null && to !== me)) return;
      heard.current.get(kind)?.forEach(handle => handle(data, from, cards.get(from)?.name || 'Teacher'));
    }).on('broadcast', { event: 'signal' }, async ({ payload }) => {
      const { from, to, kind, data } = (payload ?? {}) as Signal;
      if (to !== me || typeof from !== 'string' || !UUID.test(from) || !data || typeof data !== 'object') return;
      let link = links.get(from);
      try {
        if (kind === 'offer' || kind === 'answer') {
          const fresh = !link;
          if (!link) { if (kind !== 'offer' || links.size >= seats - 1 || !cards.has(from)) return; link = connect(from, false); }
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
  }, [topic, owner, seats]);

  const leave = useCallback(() => { call.current?.leave(); }, []);
  /** Turns the microphone, camera, background blur, screen sharing or raised hand on and off. The others are told what they need to know. */
  const toggle = useCallback((kind: 'mic' | 'cam' | 'blur' | 'glow' | 'slim' | 'screen' | 'hand') => { call.current?.flip(kind); }, []);
  const react = useCallback((emoji: string) => { call.current?.react(emoji); }, []);
  /** Changes to another microphone or camera in the middle of the call. */
  const pick = useCallback((kind: 'mic' | 'cam', id: string) => { void call.current?.pick(kind, id); }, []);
  /** Sends something to everyone in the call, or to one of them. Only the people in the call get it; nothing is stored. */
  const tell = useCallback((kind: string, data: unknown, to?: string) => { call.current?.tell(kind, data, to); }, []);
  const hear = useCallback((kind: string, handle: CallHeard) => {
    const all = heard.current.get(kind) ?? new Set<CallHeard>();
    heard.current.set(kind, all.add(handle));
    return () => { all.delete(handle); };
  }, []);

  return { phase, seats, own, ...state, canShare: typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getDisplayMedia, parties, speaking, reactions, silenced, silence, notice, gear, pick, tell, hear, join, leave, toggle, react };
}
export type RoomCall = ReturnType<typeof useRoomCall>;
