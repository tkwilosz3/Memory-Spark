import { EMPTY_PROGRESS, GamePack, MediaItem, Progress, SessionResult } from "../types";

export interface AppState {
  media: MediaItem[];
  packs: GamePack[];
  sessions: SessionResult[];
  progress: Progress;
}

const KEY = "memoryspark.v1";
const empty = (): AppState => ({ media: [], packs: [], sessions: [], progress: { ...EMPTY_PROGRESS } });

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
  if (memoryFallback) return memoryFallback;
  if (!storageAvailable()) return memoryFallback ?? (memoryFallback = empty());
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as AppState) : empty();
  } catch {
    return memoryFallback ?? (memoryFallback = empty());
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

export function _resetForTests(): void {
  memoryFallback = null;
  if (storageAvailable()) window.localStorage.removeItem(KEY);
}
