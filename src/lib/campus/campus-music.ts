import type { RoomId } from './room-maps';

/** Background music for the campus maps. The files live in public/gossaem_music_up. */
export type MusicMap = 'gate' | 'plaza' | 'dorm' | RoomId;
export type MusicTrack = { id: string; title: string; file: string };

const FOLDER = '/gossaem_music_up/';
const main = (title: string): MusicTrack => ({ id: slug(title), title, file: title + ' - AIsoundFix.mp3' });
/** A second mix of the same tune. */
const beside = (title: string): MusicTrack => ({ id: slug(title) + '-beside', title: title + ' (Beside)', file: title + '_beside.mp3' });
function slug(title: string) { return title.normalize('NFD').replace(/[^A-Za-z ]/g, '').trim().toLowerCase().replace(/ +/g, '-'); }

export const MUSIC_TRACKS: readonly MusicTrack[] = [
  main('Spring Morning Welcome'), main('Fountain Greeting'), main('Campus Café Groove'), main('Sunlit Hanok Library'),
  main('Sunlit School Lobby'), main('Waiting for the bell'), main('Seoul Student Jam'), main('Familiar Corner Turn'),
  main('Peaceful Afternoon Calm'), main('Curious Pulse'), main('Pale Stone Path'), main('Festival Groove'),
  main('Seoul Jam'), main('Quietly Magical'), main('Open Map Pulse'),
  beside('Campus Café Groove'), beside('Sunlit School Lobby'), beside('Waiting for the bell'), beside('Peaceful Afternoon Calm'),
  beside('Pale Stone Path'), beside('Festival Groove'), beside('Quietly Magical'),
];

/** The tune each map starts with. A student may pick another one for a map; that choice is kept on the device. */
export const MAP_MUSIC: Record<MusicMap, string> = {
  gate: 'spring-morning-welcome',
  plaza: 'fountain-greeting',
  // A student's own room: most of them come in just before a lesson and leave after it, so the room has a quiet tune of its own.
  dorm: 'quietly-magical',
  cafe: 'campus-cafe-groove',
  library: 'sunlit-hanok-library',
  hall: 'sunlit-school-lobby',
  classroom: 'waiting-for-the-bell',
  club: 'seoul-student-jam',
  living: 'familiar-corner-turn',
  garden: 'peaceful-afternoon-calm',
  learning: 'curious-pulse',
  hill: 'pale-stone-path',
  festival: 'festival-groove',
};

export type MusicState = {
  /** The student's switch. Music may still be silent until the browser allows sound (`waiting`). */
  enabled: boolean; volume: number; map: MusicMap | null; track: string | null;
  /** The browser has not let sound start yet: it begins with the first tap or key press. */
  waiting: boolean; choices: Partial<Record<MusicMap, string>>;
};

const STORE = 'gossaem-campus-music', FADE = 450;
export const MUSIC_INITIAL: MusicState = { enabled: true, volume: .35, map: null, track: null, waiting: false, choices: {} };
let state = MUSIC_INITIAL;
const listeners = new Set<() => void>();
let player: HTMLAudioElement | undefined, loaded = false, fading = 0, leaving = 0, wired = false;
const known = (id: unknown): id is string => typeof id === 'string' && MUSIC_TRACKS.some(track => track.id === id);
const trackOf = (id: string) => MUSIC_TRACKS.find(track => track.id === id)!;

function change(next: Partial<MusicState>, keep = false) {
  state = { ...state, ...next };
  if (keep) try { localStorage.setItem(STORE, JSON.stringify({ enabled: state.enabled, volume: state.volume, choices: state.choices })); } catch { /* private mode */ }
  for (const listener of listeners) listener();
}
function restore() {
  if (loaded) return;
  loaded = true;
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? 'null');
    if (!saved || typeof saved !== 'object') return;
    const choices: MusicState['choices'] = {};
    for (const [map, id] of Object.entries(saved.choices ?? {})) if (map in MAP_MUSIC && known(id)) choices[map as MusicMap] = id;
    state = { ...state, choices, enabled: saved.enabled !== false,
      volume: typeof saved.volume === 'number' && saved.volume >= 0 && saved.volume <= 1 ? saved.volume : state.volume };
  } catch { /* an unreadable setting falls back to the defaults */ }
}

function fadeTo(target: number, then?: () => void) {
  const audio = player!;
  cancelAnimationFrame(fading);
  const from = audio.volume, started = performance.now();
  const step = (now: number) => {
    const part = Math.min(1, Math.max(0, (now - started) / FADE));
    audio.volume = from + (target - from) * part;
    if (part < 1) fading = requestAnimationFrame(step); else then?.();
  };
  // A hidden tab runs no animation frames, so finish at once there.
  if (document.hidden || from === target) { audio.volume = target; then?.(); } else fading = requestAnimationFrame(step);
}
function start() {
  const audio = player!;
  if (!state.enabled || !state.track || document.hidden) return;
  audio.play().then(() => { if (state.waiting) change({ waiting: false }); fadeTo(state.volume); }, error => {
    // Browsers hold sound back until the visitor has touched the page.
    if (error?.name === 'NotAllowedError' && !state.waiting) change({ waiting: true });
  });
}
function wire() {
  if (wired) return;
  wired = true;
  player = new Audio();
  player.loop = true; player.preload = 'none'; player.volume = 0;
  const wake = () => { if (state.waiting) start(); };
  window.addEventListener('pointerdown', wake, true);
  window.addEventListener('keydown', wake, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) player!.pause(); else start(); });
}
function play(id: string | null) {
  wire();
  const audio = player!;
  if (id === state.track && (audio.src || !id)) { start(); return; }
  change({ track: id });
  const swap = () => {
    audio.pause();
    if (!id) { audio.removeAttribute('src'); return; }
    audio.src = FOLDER + encodeURIComponent(trackOf(id).file);
    audio.volume = 0;
    start();
  };
  if (audio.paused || !audio.src) swap(); else fadeTo(0, swap);
}

export const campusMusic = {
  subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  snapshot: () => state,
  /** A map came on screen: its tune plays. Moving between maps with the same tune does not restart it. */
  enter(map: MusicMap) {
    restore();
    window.clearTimeout(leaving);
    change({ map });
    play(state.choices[map] ?? MAP_MUSIC[map]);
  },
  /** The map went away. Another map usually follows at once; if none does, the music stops. */
  leave(map: MusicMap) {
    window.clearTimeout(leaving);
    leaving = window.setTimeout(() => { if (state.map !== map || !player) return; change({ map: null }); fadeTo(0, () => play(null)); }, 700);
  },
  /** Plays this tune here from now on. Choosing the map's own tune clears the choice. */
  choose(id: string) {
    const map = state.map;
    if (!map || !known(id)) return;
    const choices = { ...state.choices };
    if (id === MAP_MUSIC[map]) delete choices[map]; else choices[map] = id;
    change({ choices, enabled: true }, true);
    play(id);
  },
  step(by: 1 | -1) {
    const index = MUSIC_TRACKS.findIndex(track => track.id === state.track);
    campusMusic.choose(MUSIC_TRACKS[(index + by + MUSIC_TRACKS.length) % MUSIC_TRACKS.length].id);
  },
  toggle() {
    const enabled = !state.enabled || state.waiting;
    change({ enabled }, true);
    if (!player) return;
    if (enabled) start(); else fadeTo(0, () => player!.pause());
  },
  setVolume(volume: number) {
    change({ volume: Math.min(1, Math.max(0, volume)) }, true);
    if (player && !player.paused) { cancelAnimationFrame(fading); player.volume = state.volume; }
  },
};
