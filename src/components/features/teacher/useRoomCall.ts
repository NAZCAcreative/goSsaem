'use client';

import { isCameraScene } from './camera-scenes';
import { noteError } from '@/lib/errorLog';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { cleanGateName } from '@/lib/campus/gate-room';
import { gateId } from '@/components/campus/useGateRoom';
import { teacherNickname } from '@/lib/i18n/teacher-format';
import { GLOW_STEPS, type CameraEffects } from './camera-effects';

/** The most that can be in any call, the teacher included. Everyone sends their picture straight to everyone else, so each picture is sent smaller as the call fills. */
export const CALL_SEATS = 8;
export const CALL_REACTIONS = ['👍', '👏', '❤️', '😂', '🙏'] as const;
/** Public servers that only tell a browser its own address, so two browsers can find a direct path. No picture or sound goes through them. */
const ICE: RTCIceServer[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
/**
 * Relay servers, for two browsers that cannot find a direct path (a strict firewall, some mobile networks): picture and
 * sound then travel through the relay. The server hands out a short-lived login for them; it is asked once and kept for
 * a few minutes. With no relay set up, or when it cannot be reached, the list is empty and calls are direct, as before.
 */
type Relays = { list: RTCIceServer[]; /** Every call through the relay: the administrators' choice. */ only: boolean };
let relays: (Relays & { until: number }) | undefined, asking: Promise<Relays> | undefined;
function relayServers(): Promise<Relays> {
  if (relays && relays.until > Date.now()) return Promise.resolve(relays);
  return asking ??= fetch('/api/call/ice', { cache: 'no-store', signal: AbortSignal.timeout(7000) })
    .then(async answer => { const told = answer.ok ? (await answer.json()) as { iceServers?: RTCIceServer[]; policy?: string } : null; const list = Array.isArray(told?.iceServers) ? told.iceServers : []; return { list, only: told?.policy === 'relay' && list.some(server => server.username) }; })
    .catch(() => ({ list: [] as RTCIceServer[], only: false }))
    // Kept a few minutes only, so a change of the administrators' choice reaches the next call soon.
    .then(got => { relays = { ...got, until: Date.now() + (got.list.length ? 5 : 2) * 60_000 }; asking = undefined; return got; });
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REACTION_TIME = 3500;
/** The teacher's own place in the lists of who is speaking and who reacted. */
export const OWN = 'me';
/** A call left alone or out of sight this long, with nothing pressed, is ended. */
export const IDLE_AFTER = 15 * 60_000;

export type CallParty = { id: string; name: string; stream?: MediaStream; /** The screen they are sharing, beside their camera. */ screenStream?: MediaStream; mic: boolean; cam: boolean; screen: boolean; hand: boolean; state: RTCPeerConnectionState;
  /** The same teacher in another tab or on another device. Their sound is not played here: it would only feed back into the microphone. */
  twin: boolean; /** A teacher, as opposed to a student in a lesson's classroom. */ teacher: boolean };
type Card = { name: string; mic: boolean; cam: boolean; screen: boolean; hand: boolean; twin: boolean; teacher: boolean };
type Link = { pc: RTCPeerConnection; polite: boolean; making: boolean; ignoring: boolean; waiting: RTCIceCandidateInit[]; stream?: MediaStream; screen?: MediaStream };
type Signal = { from?: unknown; to?: unknown; kind?: unknown; data?: unknown };
type Controls = {
  leave: () => void; setMic: (on: boolean) => void; setCam: (on: boolean) => void; setBlur: (on: boolean, keep?: boolean) => Promise<void>;
  setScreen: (on: boolean) => Promise<void>; setHand: (on: boolean) => void; react: (emoji: string) => void;
  setGlow: (level: number, keep?: boolean) => Promise<void>; setSlim: (on: boolean, keep?: boolean) => Promise<void>;
  /** A painted picture behind the person, or '' for their own room. */ setScene: (scene: string, keep?: boolean) => Promise<void>;
  flip: (kind: 'mic' | 'cam' | 'blur' | 'glow' | 'slim' | 'screen' | 'hand') => void;
  pick: (kind: 'mic' | 'cam', id: string) => Promise<void>;
  tell: (kind: string, data: unknown, to?: string) => void;
};
/** A message from someone else in the call, for the things built on top of it: the whiteboard and the chat. */
export type CallHeard = (data: unknown, from: string, name: string) => void;
export type CallDevice = { id: string; label: string };
// One clear voice: the browser removes the echo of its own loudspeaker, steady noise and level jumps. `voiceIsolation` is newer and
// is simply ignored where it is unknown.
const SOUND = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1, sampleRate: 48000, voiceIsolation: true } as MediaTrackConstraints;
/** How much of a second a voice may use on the way out: about twice what a browser sends by default, for clearer speech. */
const VOICE_BITRATE = 64_000;
const PICTURE = { width: { ideal: 640 }, height: { ideal: 480 } };
/** A lesson's teacher is shown across most of each student's screen, so that one picture is taken and sent sharper. */
const SHARP = { width: { ideal: 960 }, height: { ideal: 540 } };
const NO_GEAR = { mics: [] as CallDevice[], cams: [] as CallDevice[], micId: '', camId: '' };

async function openDevices(picture: typeof PICTURE = PICTURE) {
  const devices = navigator.mediaDevices;
  if (!devices?.getUserMedia) return null;
  try { return forSpeech(await devices.getUserMedia({ audio: SOUND, video: { ...picture, facingMode: 'user' } })); } catch { /* No camera, or it was refused: try the microphone alone. */ }
  try { return forSpeech(await devices.getUserMedia({ audio: SOUND })); } catch { return null; }
}
const lineOf = (pc: RTCPeerConnection, kind: 'audio' | 'video') => pc.getTransceivers().find(item => (item.sender.track ?? item.receiver.track).kind === kind);
const videoOf = (pc: RTCPeerConnection) => lineOf(pc, 'video');
/** A shared screen travels on a line of its own, the second picture line of a connection, so the camera stays on beside it. */
const screenOf = (pc: RTCPeerConnection) => pc.getTransceivers().filter(item => (item.sender.track ?? item.receiver.track).kind === 'video')[1];
/** Tells the browser a microphone carries speech, so it favours clear words over even loudness. */
const forSpeech = (stream: MediaStream | null) => { stream?.getAudioTracks().forEach(track => { try { track.contentHint = 'speech'; } catch { /* An older browser: the voice is sent as before. */ } }); return stream; };

/**
 * A face-to-face call between the teachers in one room. Picture and sound go directly from browser to browser (WebRTC);
 * the room's private realtime topic only carries who is in the call and the messages that set the connections up.
 * Nothing is recorded or stored.
 */
/**
 * `seats` is how many the room's call holds, the teacher included: 2 for a one-to-one room.
 * The same call serves a lesson's video classroom (topic `lesson-call-<session>`), where `role` says whether this is
 * the teacher or one of the students; in the teachers' own rooms everyone is a teacher.
 */
export function useRoomCall(topic: string, name: string, owner: string, seats = CALL_SEATS, role: 'teacher' | 'student' = 'teacher') {
  const lesson = topic.startsWith('lesson-call-');
  const sharp = lesson && role === 'teacher';
  const [phase, setPhase] = useState<'off' | 'joining' | 'on'>('off');
  /** What the others see of this teacher: the camera, or the camera with its effects. */
  const [own, setOwn] = useState<MediaStream | null>(null);
  /** The screen this teacher is sharing, shown to them beside their own face. */
  const [ownScreen, setOwnScreen] = useState<MediaStream | null>(null);
  const [state, setState] = useState({ mic: false, cam: false, hasMic: false, hasCam: false, blur: false, blurring: false, glow: 0, slim: false, scene: '', screen: false, hand: false });
  const [parties, setParties] = useState<CallParty[]>([]);
  const [speaking, setSpeaking] = useState<string[]>([]);
  /** The key this tab is known by in the call, as the others see it in `parties`. */
  const selfKey = useRef('');
  const [reactions, setReactions] = useState<Record<string, { emoji: string; key: number }>>({});
  /** People whose sound the teacher switched off here, for themselves only: two teachers sitting in one real room, say. */
  const [silenced, setSilenced] = useState<string[]>([]);
  /** A feedback whistle was heard in this microphone: the others are played quietly here until it has passed. */
  const [howling, setHowling] = useState(false);
  const silence = useCallback((id: string) => setSilenced(list => list.includes(id) ? list.filter(item => item !== id) : [...list, id]), []);
  const [notice, setNotice] = useState<'' | 'full' | 'moved' | 'offline' | 'idle' | 'no-devices' | 'no-blur' | 'no-switch' | 'no-cam' | 'no-mic'>('');
  /** Who holds the seats of a call that was full: shown to the person who could not get in. `twin` is this same account, on another tab or device. */
  const [crowd, setCrowd] = useState<{ name: string; twin: boolean; teacher: boolean }[]>([]);
  const again = useRef<(claim?: unknown, skip?: string) => void>();
  /** The microphones and cameras this device has, and which of them are in use. */
  const [gear, setGear] = useState(NO_GEAR);
  const heard = useRef(new Map<string, Set<CallHeard>>());
  const call = useRef<Controls>();
  const title = useRef(name);
  useEffect(() => { title.current = name; }, [name]);
  useEffect(() => () => call.current?.leave(), []);

  /** With `claim` the person asked to take the seat their own other tab or device is holding: that one is told to step out. */
  const join = useCallback(async (claim?: unknown, /** The tab that just gave up its seat: it may still be listed for a moment. */ skip?: string) => {
    if (call.current || !process.env.NEXT_PUBLIC_SUPABASE_URL) return;
    setPhase('joining'); setNotice(''); setCrowd([]);
    // Asked for while the camera opens, so entering takes no longer.
    let relay: RTCIceServer[] = [], relayOnly = false;
    const relayReady = relayServers().then(got => { relay = got.list; relayOnly = got.only; });
    let asked = '';
    let gone = false;
    const links = new Map<string, Link>(), cards = new Map<string, Card>();
    const me = crypto.randomUUID(), since = Date.now();
    selfKey.current = me;
    const supabase = createClient();
    let inside = false, lost = 0;
    const room = supabase.channel(topic, { config: { private: true, broadcast: { self: false }, presence: { key: me } } });
    const now = { mic: false, cam: false, hasMic: false, hasCam: false, blur: false, blurring: false, glow: 0, slim: false, scene: '', screen: false, hand: false };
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
    // What is sent of the microphone is the band a voice lives in, about 110 Hz to 7 kHz: the hum of a computer and
    // its fan below, and the hiss above, are cut away, and loud and quiet speech are evened out a little. The browser's
    // own echo and noise handling comes before this. While the sound engine is not running (a browser may hold it
    // until the page is pressed) the plain microphone is sent, so nobody goes silent because of it.
    let voice: { raw: MediaStreamTrack; node: MediaStreamAudioSourceNode; out: MediaStreamTrack } | undefined, watched = false;
    const dropVoice = () => { voice?.node.disconnect(); voice?.out.stop(); voice = undefined; };
    const spoken = (): MediaStreamTrack | undefined => {
      const raw = devices?.getAudioTracks()[0];
      if (!raw) { dropVoice(); return undefined; }
      if (voice?.raw !== raw) {
        dropVoice();
        try {
          const engine = audio ??= new AudioContext();
          const band = (type: BiquadFilterType, at: number) => { const filter = engine.createBiquadFilter(); filter.type = type; filter.frequency.value = at; filter.Q.value = .707; return filter; };
          const node = engine.createMediaStreamSource(new MediaStream([raw])), even = engine.createDynamicsCompressor(), out = engine.createMediaStreamDestination();
          even.threshold.value = -24; even.knee.value = 20; even.ratio.value = 3; even.attack.value = .004; even.release.value = .2;
          // Two of each: the edges of the band fall away steeply.
          [band('highpass', 110), band('highpass', 110), band('lowpass', 7000), band('lowpass', 7000), even, out].reduce<AudioNode>((from, to) => { from.connect(to); return to; }, node);
          const track = out.stream.getAudioTracks()[0];
          try { track.contentHint = 'speech'; } catch { /* An older browser. */ }
          voice = { raw, node, out: track };
          if (!watched) { watched = true; engine.addEventListener('statechange', () => { if (!gone) sendSound(); }); }
          if (engine.state === 'suspended') void engine.resume().catch(() => {});
        } catch { return raw; }
      }
      return voice && audio?.state === 'running' ? voice.out : raw;
    };
    const sendSound = () => {
      const track = spoken();
      if (!track) return;
      links.forEach(link => { const line = lineOf(link.pc, 'audio'); if (line?.sender.track && line.sender.track !== track) void line.sender.replaceTrack(track).catch(() => {}); });
    };
    const wave = new Uint8Array(512), tones = new Uint8Array(256);
    // A loudspeaker feeding a microphone makes one steady, narrow tone. Speech never does: its sound is spread over many pitches.
    let whistle = 0, hushedUntil = 0;
    const feedback = () => {
      const ear = ears.get(OWN);
      if (!ear || !now.mic || !links.size) { whistle = 0; return; }
      ear.meter.getByteFrequencyData(tones);
      let total = 0, peak = 0, at = 0;
      for (let bin = 3; bin < tones.length; bin++) { total += tones[bin]; if (tones[bin] > peak) { peak = tones[bin]; at = bin; } }
      const narrow = peak > 150 && total > 0 && (tones[at - 1] + peak + (tones[at + 1] ?? 0)) / total > .42;
      whistle = narrow ? whistle + 1 : 0;
      if (whistle >= 4) { if (!hushedUntil) setHowling(true); hushedUntil = Date.now() + 6000; }
      else if (hushedUntil && Date.now() > hushedUntil) { hushedUntil = 0; setHowling(false); }
    };
    const hearing = setInterval(() => {
      feedback();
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
      if (room.state !== 'joined') return;
      void room.track({ name: cleanGateName(title.current), mic: now.mic, cam: now.cam, screen: now.screen, hand: now.hand, at: since, who: mark, role });
      // The list of who is here takes a moment to go round; a camera or microphone switched on or off is said straight
      // away as well, so the others' screens follow the press at once.
      void room.send({ type: 'broadcast', event: 'state', payload: { from: me, mic: now.mic, cam: now.cam, screen: now.screen, hand: now.hand } });
    };
    const show = () => { if (!gone) setParties(Array.from(links, ([id, link]) => ({ id, name: cards.get(id)?.name || 'Teacher', mic: cards.get(id)?.mic ?? false,
      cam: cards.get(id)?.cam ?? false, screen: cards.get(id)?.screen ?? false, hand: cards.get(id)?.hand ?? false, twin: cards.get(id)?.twin ?? false, teacher: cards.get(id)?.teacher ?? !lesson, stream: link.stream, screenStream: cards.get(id)?.screen ? link.screen : undefined, state: link.pc.connectionState }))); };
    /** The camera's picture being sent (with its effects when any is on). A shared screen goes beside it, on its own line. */
    const picture = () => ((now.blur || now.glow || now.slim || now.scene) && effects ? effects.track : devices?.getVideoTracks()[0]) ?? null;
    // With more people each picture is sent smaller, so eight faces need about what three did.
    const tune = () => {
      const others = Math.max(1, links.size);
      const maxBitrate = sharp ? Math.max(700_000, Math.round(2_000_000 / Math.min(others, 4))) : Math.round(900_000 / Math.min(others, 4) / (others > 4 ? 1.6 : 1));
      links.forEach(link => {
        const sender = videoOf(link.pc)?.sender;
        if (!sender?.track) return;
        const settings = sender.getParameters();
        if (!settings.encodings?.length) return;
        settings.encodings[0].maxBitrate = maxBitrate;
        settings.encodings[0].maxFramerate = others > 4 ? 15 : 24;
        void sender.setParameters(settings).catch(() => {});
      });
      // A shared screen: sharper and slower than a face, since it is read and not watched.
      links.forEach(link => {
        const sender = screenOf(link.pc)?.sender;
        if (!sender?.track) return;
        const settings = sender.getParameters();
        if (!settings.encodings?.length) return;
        settings.encodings[0].maxBitrate = Math.round(1_400_000 / Math.min(others, 4)); settings.encodings[0].maxFramerate = 12;
        void sender.setParameters(settings).catch(() => {});
      });
      // The voice comes first: it is sent clearer than a browser's default and keeps its share when the line is busy.
      links.forEach(link => {
        const sender = lineOf(link.pc, 'audio')?.sender;
        if (!sender?.track) return;
        const settings = sender.getParameters();
        if (!settings.encodings?.length) return;
        settings.encodings[0].maxBitrate = VOICE_BITRATE; settings.encodings[0].priority = 'high'; settings.encodings[0].networkPriority = 'high';
        void sender.setParameters(settings).catch(() => {});
      });
    };
    /** Applies blur and glow. The redrawing only runs while one of them is on. */
    const applyEffects = async (blur: boolean, glow: number) => {
      const camera = devices?.getVideoTracks()[0];
      if (!camera) return;
      if (!blur && !glow && !now.slim && !now.scene) { effects?.stop(); effects = undefined; now.blur = false; now.glow = 0; return; }
      effects ??= await (await import('./camera-effects')).cameraEffects(camera);
      if (gone) { effects.stop(); effects = undefined; return; }
      now.glow = glow;
      await effects.set({ blur, glow, slim: now.slim, scene: now.scene });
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
    /** Starts or stops sending the shared screen to one person. Only once they are connected: the camera's line has to exist first. */
    const screenTo = (link: Link) => {
      if (link.pc.connectionState !== 'connected') return;
      const track = shared?.getVideoTracks()[0] ?? null, line = screenOf(link.pc);
      if (track && !line) link.pc.addTransceiver(track, { direction: 'sendonly', streams: [shared!] });
      else if (line && line.sender.track !== track) {
        void line.sender.replaceTrack(track).then(tune).catch(() => {});
        const receiving = line.direction === 'recvonly' || line.direction === 'sendrecv';
        line.direction = track ? (receiving ? 'sendrecv' : 'sendonly') : (receiving ? 'recvonly' : 'inactive');
      }
    };
    const sendScreen = () => { setOwnScreen(shared ?? null); links.forEach(screenTo); tune(); };
    // How a teacher likes to be seen (background blur, beauty filter, slimmer face) is kept in this browser under
    // their own account, and put back the next time they join a call.
    const kept = 'gossaem-call-look-' + owner;
    const remember = () => { try { localStorage.setItem(kept, JSON.stringify({ blur: now.blur, glow: now.glow, slim: now.slim, scene: now.scene })); } catch { /* Kept for this call only. */ } };
    const restore = async () => {
      let saved: { blur?: unknown; glow?: unknown; slim?: unknown; scene?: unknown } | null = null;
      try { saved = JSON.parse(localStorage.getItem(kept) || 'null'); } catch { /* Nothing was kept. */ }
      if (!saved || typeof saved !== 'object' || !now.hasCam) return;
      const glow = Math.max(0, Math.min(GLOW_STEPS, Math.round(Number(saved.glow) || 0)));
      if (glow) await controls.setGlow(glow, false);
      if (saved.slim === true && !gone) await controls.setSlim(true, false);
      if (isCameraScene(saved.scene) && !gone) await controls.setScene(saved.scene, false);
      else if (saved.blur === true && !gone) await controls.setBlur(true, false);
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
        clearInterval(hearing); clearInterval(mending); timers.forEach(clearTimeout);
        links.forEach(link => link.pc.close());
        links.clear();
        effects?.stop();
        shared?.getTracks().forEach(track => track.stop());
        devices?.getTracks().forEach(track => track.stop());
        dropVoice();
        void audio?.close().catch(() => {});
        void supabase.removeChannel(room);
        setOwn(null); setOwnScreen(null); setParties([]); setSpeaking([]); setReactions({}); setSilenced([]); setHowling(false); setGear(NO_GEAR); setPhase('off');
        setState({ mic: false, cam: false, hasMic: false, hasCam: false, blur: false, blurring: false, glow: 0, slim: false, scene: '', screen: false, hand: false });
      },
      setMic(on) { devices?.getAudioTracks().forEach(track => { track.enabled = on; }); now.mic = on && now.hasMic; publish(); announce(); },
      setCam(on) { devices?.getVideoTracks().forEach(track => { track.enabled = on; }); now.cam = on && now.hasCam; publish(); announce(); },
      async setBlur(on, keep = true) {
        if (!now.hasCam || now.blurring || on === now.blur) return;
        const scene = now.scene;
        now.blurring = true; if (on) now.scene = ''; publish(); setNotice('');
        try { await applyEffects(on, now.glow); } catch {
          // Blur could not start: whatever glow was on stays.
          now.scene = scene;
          if (!gone) { setNotice('no-blur'); await applyEffects(false, now.glow).catch(() => {}); }
        }
        now.blurring = false; publish(); sendPicture();
        if (keep) remember();
      },
      async setScene(scene, keep = true) {
        const next = isCameraScene(scene) ? scene : '';
        if (!now.hasCam || now.blurring || next === now.scene) return;
        const before = now.scene, blurred = now.blur;
        // A scene takes the place of the blur: both hide the room, and only one is drawn.
        now.blurring = true; now.scene = next; publish(); setNotice('');
        try { await applyEffects(next ? false : blurred, now.glow); } catch {
          now.scene = before;
          if (!gone) { setNotice('no-blur'); await applyEffects(blurred, now.glow).catch(() => { now.scene = ''; }); }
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
          shared = undefined; now.screen = false; publish(); announce(); sendScreen();
          return;
        }
        if (shared || !navigator.mediaDevices?.getDisplayMedia) return;
        try {
          const screen = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 15 } }, audio: false });
          if (gone) { screen.getTracks().forEach(track => track.stop()); return; }
          shared = screen; now.screen = true;
          // The browser's own "stop sharing" bar ends it too.
          screen.getVideoTracks()[0].addEventListener('ended', () => { if (shared === screen) void controls.setScreen(false); });
          publish(); announce(); sendScreen();
        } catch { /* The teacher closed the picker without choosing a screen. */ }
      },
      setHand(on) { now.hand = on; publish(); announce(); },
      flip(kind) {
        // No microphone or camera was found on the way in (another program had it, or it was plugged in later):
        // pressing its button looks for one again.
        if (kind === 'mic') { if (now.hasMic) controls.setMic(!now.mic); else void controls.pick('mic', ''); }
        else if (kind === 'cam') { if (now.hasCam) controls.setCam(!now.cam); else void controls.pick('cam', ''); }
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
          const got = await navigator.mediaDevices.getUserMedia(kind === 'mic' ? { audio: { ...SOUND, ...(id ? { deviceId: { exact: id } } : {}) } } : { video: { ...(sharp ? SHARP : PICTURE), ...(id ? { deviceId: { exact: id } } : { facingMode: 'user' }) } });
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
              void line.sender.replaceTrack(spoken() ?? track).catch(() => {});
              if (line.direction === 'recvonly') line.direction = 'sendrecv';
            });
            listen(OWN, devices);
          } else {
            track.enabled = now.cam || !now.hasCam; now.hasCam = true; now.cam = track.enabled;
            if (blur || glow || now.slim || now.scene) await applyEffects(blur, glow).catch(() => { now.slim = false; now.scene = ''; });
          }
          publish(); announce(); sendPicture(); void scan();
        } catch { if (!gone) setNotice(id ? 'no-switch' : kind === 'mic' ? 'no-mic' : 'no-cam'); }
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

    [devices, mark] = await Promise.all([openDevices(sharp ? SHARP : PICTURE), gateId('call:' + owner).catch(() => ''), relayReady]);
    if (gone) { devices?.getTracks().forEach(track => track.stop()); return; }
    if (!devices) noteError('call', 'No microphone or camera could be opened', { topic, role });
    now.hasMic = !!devices?.getAudioTracks().length;
    // A lesson is entered silent as well as unseen: nobody is heard before they mean to be.
    now.mic = now.hasMic && !lesson;
    if (lesson) devices?.getAudioTracks().forEach(track => { track.enabled = false; });
    now.hasCam = !!devices?.getVideoTracks().length;
    // A lesson is entered with the camera off: each person turns their own on when they are ready to be seen.
    now.cam = now.hasCam && !lesson;
    if (lesson) devices?.getVideoTracks().forEach(track => { track.enabled = false; });
    publish(); sendPicture(); listen(OWN, devices);
    if (!devices) setNotice('no-devices');
    void restore();
    void scan();
    navigator.mediaDevices?.addEventListener?.('devicechange', scan);

    const send = (to: string, kind: string, data?: unknown) => { void room.send({ type: 'broadcast', event: 'signal', payload: { from: me, to, kind, data } }); };
    // Either side may change what it sends (a shared screen, a lost path found again). When both ask at the same moment
    // the polite side gives way, so the two never wait on each other.
    // Which path a connection took, direct or through the relay, is written down once for each pair (by the side that
    // called) for the administrators; a path that changes later, after a lost one is found again, is written again.
    const noted = new Map<string, string>();
    const notePath = async (id: string, pc: RTCPeerConnection) => {
      try {
        await new Promise(done => setTimeout(done, 1500));
        if (pc.connectionState !== 'connected') return;
        const stats = await pc.getStats(), all: Record<string, unknown>[] = [];
        stats.forEach(entry => all.push(entry as Record<string, unknown>));
        const transport = all.find(entry => entry.type === 'transport' && entry.selectedCandidatePairId);
        const pair = all.find(entry => entry.type === 'candidate-pair' && (transport ? entry.id === transport.selectedCandidatePairId : entry.nominated === true && entry.state === 'succeeded'));
        if (!pair) return;
        const kind = (end: unknown) => all.find(entry => entry.id === end)?.candidateType;
        const path = kind(pair.localCandidateId) === 'relay' || kind(pair.remoteCandidateId) === 'relay' ? 'relay' : 'direct';
        if (noted.get(id) === path) return;
        noted.set(id, path);
        await supabase.rpc('call_path_note', { p_topic: topic.slice(0, 160), p_path: path });
      } catch { /* A record that could not be written is no reason to disturb the call. */ }
    };
    const connect = (id: string, caller: boolean) => {
      const pc = new RTCPeerConnection({ iceServers: [...ICE, ...relay], iceTransportPolicy: relayOnly ? 'relay' : 'all' });
      const link: Link = { pc, polite: !caller, making: false, ignoring: false, waiting: [] };
      links.set(id, link);
      pc.onicecandidate = event => { if (event.candidate) send(id, 'ice', event.candidate.toJSON()); };
      pc.ontrack = event => {
        // The second picture line is their shared screen; everything else is their face and voice.
        if (event.track.kind === 'video' && event.transceiver !== videoOf(pc)) { link.screen = new MediaStream([event.track]); show(); return; }
        link.stream = event.streams[0] ?? new MediaStream([event.track]); listen(id, link.stream); show();
      };
      pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') pc.restartIce(); if (pc.connectionState === 'connected') { screenTo(link); tune(); if (caller) void notePath(id, pc); } show(); };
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
      const stream = devices ?? new MediaStream(), sound = spoken(), seen = picture();
      if (sound) pc.addTrack(sound, stream); else if (ask) pc.addTransceiver('audio', { direction: 'recvonly' });
      if (seen) pc.addTrack(seen, stream); else if (ask) pc.addTransceiver('video', { direction: 'recvonly' });
    };
    const drop = (id: string) => { links.get(id)?.pc.close(); links.delete(id); listen(id, null); };
    // A first call can be lost on the way (the line of one side dropped for a moment just then): the two would then
    // wait on each other for good, one seeing an empty picture and the other nobody at all. So every few seconds each
    // pair that has not come together is looked at: the one whose turn it is to call calls again from a clean start,
    // and the one who waits asks for it.
    const waitingSince = new Map<string, number>();
    const recall = (id: string) => { waitingSince.set(id, Date.now()); send(id, 'reset', { again: true }); drop(id); connect(id, true); show(); };
    const mending = setInterval(() => {
      if (gone || room.state !== 'joined') return;
      const time = Date.now();
      for (const id of cards.keys()) {
        const pc = links.get(id)?.pc;
        if (pc && (pc.connectionState === 'connected' || (pc.connectionState === 'connecting' && pc.remoteDescription))) { waitingSince.delete(id); continue; }
        const from = waitingSince.get(id);
        if (from === undefined) { waitingSince.set(id, time); continue; }
        if (time - from < 12_000) continue;
        console.warn('[call] no connection with', id.slice(0, 8), pc ? pc.connectionState : 'none', me < id ? '→ calling again' : '→ asking to be called');
        noteError('call', 'Video did not connect within 12 seconds', { topic, state: pc?.connectionState ?? 'none', ice: pc?.iceConnectionState ?? 'none', relayOffered: relay.length > 0, relayOnly, role });
        if (me < id) recall(id); else { waitingSince.set(id, time); send(id, 'again', { ask: true }); }
      }
      for (const id of Array.from(waitingSince.keys())) if (!cards.has(id)) waitingSince.delete(id);
    }, 4000);

    // A call that arrives before this side has heard that its sender came in is kept, and answered once it has.
    // (Dropped, the two would wait on each other for good: the sender does not ask twice.)
    const early = new Map<string, { offer?: Signal; ice: RTCIceCandidateInit[] }>();
    const signal = async (payload: unknown) => {
      const { from, to, kind, data } = (payload ?? {}) as Signal;
      if (to !== me || typeof from !== 'string' || !UUID.test(from) || !data || typeof data !== 'object') return;
      let link = links.get(from);
      try {
        // The caller starts over: whatever is left here of the earlier try is put away, so its new call is taken afresh.
        if (kind === 'reset') { if (from < me && link) { drop(from); show(); } return; }
        // The one who waits for a call that never came asks for it again.
        if (kind === 'again') { if (me < from && cards.has(from) && link?.pc.connectionState !== 'connected') recall(from); return; }
        if (kind === 'offer' || kind === 'answer') {
          const fresh = !link;
          if (!link) {
            if (kind !== 'offer' || links.size >= seats - 1) return;
            if (!cards.has(from)) { early.set(from, { offer: payload as Signal, ice: early.get(from)?.ice ?? [] }); return; }
            link = connect(from, false);
            link.waiting.push(...(early.get(from)?.ice ?? [])); early.delete(from);
          }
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
        } else if (kind === 'ice') {
          const held = early.get(from) ?? { ice: [] };
          if (held.ice.length < 40) held.ice.push(data as RTCIceCandidateInit);
          early.set(from, held);
        }
      } catch { /* A message for a connection that has since closed, or one set aside on purpose: the call goes on without it. */ }
    };

    room.on('presence', { event: 'sync' }, () => {
      const present = room.presenceState<{ name?: unknown; mic?: unknown; cam?: unknown; screen?: unknown; hand?: unknown; at?: unknown; who?: unknown; role?: unknown }>();
      const others = Object.entries(present).filter(([key]) => key !== me && key !== skip && UUID.test(key));
      // Those who were here first keep their seats: a latecomer to a full call steps out.
      const earlier = others.filter(([key, metas]) => { const at = Number(metas[0]?.at); return at < since || (at === since && key < me); });
      if (earlier.length >= seats) {
        const twin = mark ? earlier.find(([, metas]) => metas[0]?.who === mark) : undefined;
        if (claim === true && twin && !asked) {
          // Their other tab is asked to give up its seat; this one waits a moment for it to go.
          asked = twin[0];
          // Asked more than once: the other tab only agrees once it has seen who is asking.
          for (const wait of [500, 2000, 4000]) timers.set('yield-' + wait, setTimeout(() => { void room.send({ type: 'broadcast', event: 'yield', payload: { from: me, to: twin[0] } }); }, wait));
          timers.set('yield-late', setTimeout(() => { if (!gone) { controls.leave(); setNotice('full'); } }, 10000));
          return;
        }
        if (asked) return;
        setCrowd(earlier.map(([, metas]) => ({ name: cleanGateName(metas[0]?.name), twin: !!mark && metas[0]?.who === mark, teacher: lesson ? metas[0]?.role === 'teacher' : true })));
        controls.leave(); setNotice('full'); return;
      }
      // The seat was given up: the call is entered afresh, so everyone connects to this tab from a clean start.
      if (asked) { const freed = asked; controls.leave(); setTimeout(() => again.current?.(false, freed), 400); return; }
      // Someone who came to a full call is on their way out again: the people seated do not call them or count them.
      const when = (metas: { at?: unknown }[]) => Number(metas[0]?.at);
      const seated = others.filter(([key, metas]) => {
        const at = when(metas), ahead = others.filter(([other, theirs]) => other !== key && (when(theirs) < at || (when(theirs) === at && other < key))).length;
        return ahead + (since < at || (since === at && me < key) ? 1 : 0) < seats;
      });
      cards.clear();
      for (const [key, metas] of seated) cards.set(key, { name: cleanGateName(metas[0]?.name), mic: metas[0]?.mic === true, cam: metas[0]?.cam === true,
        screen: metas[0]?.screen === true, hand: metas[0]?.hand === true, twin: !!mark && metas[0]?.who === mark, teacher: lesson ? metas[0]?.role === 'teacher' : true });
      for (const key of Array.from(links.keys())) if (!cards.has(key)) drop(key);
      // Of any two people, the one with the smaller id calls the other.
      for (const [key] of seated) if (!links.has(key) && me < key) connect(key, true);
      for (const key of Array.from(early.keys())) if (!present[key]) early.delete(key);
      for (const [key] of seated) { const held = early.get(key)?.offer; if (held && !links.has(key)) void signal(held); }
      tune(); show();
    }).on('broadcast', { event: 'yield' }, ({ payload }) => {
      // Only the same account, in the room right now, may take this tab's seat.
      if (payload?.to !== me || !mark || typeof payload?.from !== 'string') return;
      const asker = room.presenceState<{ who?: unknown }>()[payload.from]?.[0];
      if (asker?.who !== mark) return;
      // The asker is told at once, then this tab steps out.
      void room.send({ type: 'broadcast', event: 'yielded', payload: { from: me, to: payload.from } });
      setTimeout(() => { controls.leave(); setNotice('moved'); }, 200);
    }).on('broadcast', { event: 'yielded' }, ({ payload }) => {
      if (payload?.to !== me || !asked || payload?.from !== asked) return;
      const freed = asked;
      controls.leave(); setTimeout(() => again.current?.(false, freed), 700);
    }).on('broadcast', { event: 'state' }, ({ payload }) => {
      const card = typeof payload?.from === 'string' ? cards.get(payload.from) : undefined;
      if (!card) return;
      card.mic = payload.mic === true; card.cam = payload.cam === true; card.screen = payload.screen === true; card.hand = payload.hand === true;
      show();
    }).on('broadcast', { event: 'react' }, ({ payload }) => {
      const from = payload?.from, emoji = CALL_REACTIONS.find(item => item === payload?.emoji);
      if (typeof from === 'string' && links.has(from) && emoji) react(from, emoji);
    }).on('broadcast', { event: 'extra' }, ({ payload }) => {
      const { from, to, kind, data } = (payload ?? {}) as Signal;
      if (typeof from !== 'string' || typeof kind !== 'string' || !cards.has(from) || (to !== undefined && to !== null && to !== me)) return;
      const card = cards.get(from), shown = card?.teacher ? teacherNickname(card.name) : card?.name;
      heard.current.get(kind)?.forEach(handle => handle(data, from, shown || 'Guest'));
    }).on('broadcast', { event: 'signal' }, ({ payload }) => { void signal(payload); }
    ).subscribe((status, problem) => {
      if (gone) return;
      if (status === 'SUBSCRIBED') { inside = true; window.clearTimeout(lost); lost = 0; setPhase('on'); announce(); }
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        console.warn('[call] channel', status, problem?.message ?? '', inside ? '(inside)' : '(joining)');
        noteError('call', inside ? 'Call line was lost during a call' : 'Call could not be joined', { topic, status, problem: problem?.message ?? '', role });
        // Never got in: the call cannot be joined. Already inside, a hiccup of the line does not end the call: the
        // pictures run between the browsers themselves and the channel joins again by itself. Only when it stays
        // away for long is the call given up.
        if (!inside) { controls.leave(); setNotice('offline'); }
        else if (!lost) lost = window.setTimeout(() => { if (!gone) { controls.leave(); setNotice('offline'); } }, 45_000);
      }
    });
  }, [topic, owner, seats, role, lesson, sharp]);

  useEffect(() => { again.current = join; }, [join]);
  // A session nobody is using is ended, so it does not hold a seat: after fifteen minutes without a press, a key or a
  // move of the pointer, when the person is alone in the call or has had this page hidden. Someone who sits and
  // listens to a lesson with the others there and the page in view is not put out.
  const alone = useRef(true);
  alone.current = parties.length === 0;
  useEffect(() => {
    if (phase !== 'on') return;
    let last = Date.now(), seen = Date.now();
    const touch = () => { last = Date.now(); };
    const shown = () => { if (!document.hidden) seen = Date.now(); };
    const events = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const;
    events.forEach(name => window.addEventListener(name, touch, { passive: true }));
    document.addEventListener('visibilitychange', shown);
    const timer = window.setInterval(() => {
      if (!document.hidden) seen = Date.now();
      const now = Date.now();
      if (now - last < IDLE_AFTER) return;
      if (alone.current || now - seen >= IDLE_AFTER) { call.current?.leave(); setNotice('idle'); }
    }, 20_000);
    return () => { events.forEach(name => window.removeEventListener(name, touch)); document.removeEventListener('visibilitychange', shown); window.clearInterval(timer); };
  }, [phase]);
  const leave = useCallback(() => { call.current?.leave(); }, []);
  // A note about a device that could not be used is read once and goes by itself; pressing the button again brings it back.
  useEffect(() => {
    if (!notice.startsWith('no-')) return;
    const timer = window.setTimeout(() => setNotice(now => now === notice ? '' : now), 7000);
    return () => window.clearTimeout(timer);
  }, [notice]);
  const dismiss = useCallback(() => { setNotice(''); setCrowd([]); }, []);
  /** Turns the microphone, camera, background blur, screen sharing or raised hand on and off. The others are told what they need to know. */
  const toggle = useCallback((kind: 'mic' | 'cam' | 'blur' | 'glow' | 'slim' | 'screen' | 'hand') => { call.current?.flip(kind); }, []);
  const react = useCallback((emoji: string) => { call.current?.react(emoji); }, []);
  /** Changes to another microphone or camera in the middle of the call. */
  const pick = useCallback((kind: 'mic' | 'cam', id: string) => { void call.current?.pick(kind, id); }, []);
  /** Puts a painted picture behind the person, or takes it away with ''. */
  const setScene = useCallback((scene: string) => { void call.current?.setScene(scene); }, []);
  /** Sends something to everyone in the call, or to one of them. Only the people in the call get it; nothing is stored. */
  const tell = useCallback((kind: string, data: unknown, to?: string) => { call.current?.tell(kind, data, to); }, []);
  const hear = useCallback((kind: string, handle: CallHeard) => {
    const all = heard.current.get(kind) ?? new Set<CallHeard>();
    heard.current.set(kind, all.add(handle));
    return () => { all.delete(handle); };
  }, []);

  return { phase, seats, lesson, self: selfKey.current, own, ownScreen, ...state, canShare: typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getDisplayMedia, parties, speaking, reactions, silenced, silence, howling, notice, crowd, dismiss, gear, pick, setScene, tell, hear, join, leave, toggle, react };
}
export type RoomCall = ReturnType<typeof useRoomCall>;
