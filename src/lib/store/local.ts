import {
  EMPTY_PROGRESS,
  GamePack,
  MediaItem,
  Moment,
  PreferenceTap,
  Progress,
  Settings,
  SessionResult,
  VoiceClip,
} from "../types";

export interface AppState {
  media: MediaItem[];
  packs: GamePack[];
  sessions: SessionResult[];
  progress: Progress;
  moments: Moment[];
  preferences: PreferenceTap[];
  settings: Settings;
  voiceClips: VoiceClip[];
  /** Relay media ids that arrived but haven't had their arrival moment yet. */
  arrivals: string[];
}

const KEY = "memoryspark.v1";
const empty = (): AppState => ({
  media: [], packs: [], sessions: [],
  progress: { ...EMPTY_PROGRESS },
  moments: [], preferences: [],
  settings: { storyMomentsConsented: false },
  voiceClips: [], arrivals: [],
});

function withDefaults(s: AppState): AppState {
  return {
    ...s,
    // V3 fill-missing migration: media saved before the relay era gets an
    // explicit local source; new collections default to empty.
    media: (s.media ?? []).map((m) => (m.source ? m : { ...m, source: "local" as const })),
    moments: s.moments ?? [],
    preferences: s.preferences ?? [],
    settings: s.settings ?? { storyMomentsConsented: false },
    voiceClips: s.voiceClips ?? [],
    arrivals: s.arrivals ?? [],
  };
}

let memoryFallback: AppState | null = null;

function storageAvailable(): boolean {
  try {
    if (typeof window === "undefined" || !window.localStorage) return false;
    window.localStorage.setItem("__ms_probe", "1");
    window.localStorage.removeItem("__ms_probe");
    return true;
  } catch {
    return false;
  }
}

export function loadState(): AppState {
  // Once we've fallen back to in-memory state this session (e.g. a prior
  // save hit a quota error), keep reading from it — the persisted copy in
  // localStorage is stale and would otherwise silently lose writes.
  if (memoryFallback) return withDefaults(memoryFallback);
  if (!storageAvailable()) return withDefaults(memoryFallback ?? (memoryFallback = empty()));
  try {
    const raw = window.localStorage.getItem(KEY);
    return withDefaults(raw ? (JSON.parse(raw) as AppState) : empty());
  } catch {
    return withDefaults(memoryFallback ?? (memoryFallback = empty()));
  }
}

export function saveState(s: AppState): void {
  if (!storageAvailable()) { memoryFallback = s; return; }
  try {
    window.localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    memoryFallback = s; // quota exceeded → keep session working in memory
  }
}

export function addMedia(item: MediaItem): AppState {
  const s = loadState();
  const next = { ...s, media: [...s.media, item] };
  saveState(next);
  return next;
}

export function addPack(p: GamePack): AppState {
  const s = loadState();
  const next = { ...s, packs: [...s.packs, p] };
  saveState(next);
  return next;
}

export function recordSession(r: SessionResult, starsEarned: number, treeDelta: number): AppState {
  const s = loadState();
  const day = r.startedAt.slice(0, 10);
  const next: AppState = {
    ...s,
    sessions: [...s.sessions, r],
    progress: {
      starsTotal: s.progress.starsTotal + Math.max(0, starsEarned),
      treeMilestones: s.progress.treeMilestones + Math.max(0, treeDelta),
      sparkDates: s.progress.sparkDates.includes(day)
        ? s.progress.sparkDates
        : [...s.progress.sparkDates, day],
    },
  };
  saveState(next);
  return next;
}

export function addMoment(m: Moment): AppState {
  const s = loadState();
  const next = { ...s, moments: [...s.moments, m] };
  saveState(next);
  return next;
}

export function deleteMoment(id: string): AppState {
  const s = loadState();
  const next = { ...s, moments: s.moments.filter((m) => m.id !== id) };
  saveState(next);
  return next;
}

export function addPreference(p: PreferenceTap): AppState {
  const s = loadState();
  const next = { ...s, preferences: [...s.preferences, p] };
  saveState(next);
  return next;
}

export function setStoryConsent(v: boolean): AppState {
  const s = loadState();
  const next = { ...s, settings: { ...s.settings, storyMomentsConsented: v } };
  saveState(next);
  return next;
}

export function addVoiceClip(clip: VoiceClip): AppState {
  const s = loadState();
  const next = { ...s, voiceClips: [...s.voiceClips, clip] };
  saveState(next);
  return next;
}

/** Record freshly-synced relay media so its arrival can be celebrated once. */
export function addArrivals(mediaIds: string[]): AppState {
  const s = loadState();
  const next = { ...s, arrivals: [...s.arrivals, ...mediaIds.filter((id) => !s.arrivals.includes(id))] };
  saveState(next);
  return next;
}

/** The arrival moment happened — never announce the same item twice. */
export function consumeArrival(mediaId: string): AppState {
  const s = loadState();
  const next = { ...s, arrivals: s.arrivals.filter((id) => id !== mediaId) };
  saveState(next);
  return next;
}

export function _resetForTests(): void {
  memoryFallback = null;
  if (storageAvailable()) window.localStorage.removeItem(KEY);
}
