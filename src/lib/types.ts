export type MediaKind = "photo" | "audio" | "video";

export interface MediaItem {
  id: string;
  kind: MediaKind;
  /** IndexedDB key for uploaded blobs, or a /public URL for sample media */
  blobRef: string;
  isSample: boolean;
  personName: string;
  relation: string;
  era: string;
  uploadedAt: string; // ISO
  /** Where it came from: caregiver upload ("local") or family relay. */
  source?: "local" | "relay";
  /** Family member who sent it through the relay. */
  contributorName?: string;
  /** Caregiver-assigned theme at approval (Workstream C builds packs from it). */
  packTheme?: string;
  /** Soft-blocked from prompts unless explicitly enabled (e.g. deceased). */
  sensitive?: boolean;
}

/** A family voice recording, approved through the relay. One clip serves one
 *  purpose: personal praise, a photo intro, or the Whose Voice game. */
export interface VoiceClip {
  id: string;
  contributorName: string;
  purpose: "praise" | "intro" | "voice-game";
  /** Photo this clip was recorded about, if any. */
  mediaId?: string;
  blobRef: string; // IndexedDB key
  createdAt: string; // ISO
}

export type GameType =
  | "whose-voice"
  | "watch-together"
  | "photo-quiz"
  | "name-drag"
  | "picture-puzzle"
  | "song-match"
  | "this-or-that"
  | "memory-pairs"
  | "finish-saying"
  | "season-sense"
  | "crossword-lite"
  | "word-search"
  | "story-moment";

export interface GameSpec {
  gameType: GameType;
  /** media ids involved; first entry is the target */
  mediaIds: string[];
  /** bank/prompt id for non-media games */
  contentId?: string;
}

export interface GamePack {
  id: string;
  createdAt: string;
  games: GameSpec[];
}

export interface GameResult {
  gameType: GameType;
  /** personName of the game's target media item, for recognition stats */
  targetPerson: string;
  correctFirstTry: boolean;
  durationMs: number;
  /** CONSECUTIVE unanswered re-prompts when the game ended; any interaction
   *  resets the count, so MAX_TIMEOUTS here means truly no engagement. */
  timeouts: number;
  /** True only for shuffled recognition games with a wrong answer possible —
   *  always-win games never masquerade as recognition signal (V3 decision 4). */
  signalBearing?: boolean;
}

export interface SessionResult {
  sessionId: string;
  startedAt: string;
  endedAt: string;
  endedEarly: boolean; // fatigue wind-down
  games: GameResult[];
}

export interface Progress {
  starsTotal: number;
  treeMilestones: number; // leaves/branches earned; monotonic
  sparkDates: string[]; // ISO dates (YYYY-MM-DD) with ≥1 session
}

export const EMPTY_PROGRESS: Progress = { starsTotal: 0, treeMilestones: 0, sparkDates: [] };

export interface Moment {
  id: string;
  sessionId: string;
  mediaId: string;
  promptText: string;
  audioRef: string; // IndexedDB key in the existing blob store
  durationMs: number;
  createdAt: string; // ISO
}

export interface PreferenceTap {
  pairId: string;
  choice: "a" | "b";
  at: string;
}

export interface Settings {
  storyMomentsConsented: boolean;
}
