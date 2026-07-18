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
}

export type GameType =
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
