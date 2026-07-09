import { GamePack, GameResult, GameSpec } from "./types";

export const FATIGUE_TIMEOUT_MS = 20000;
export const MAX_TIMEOUTS = 2;

export const PRAISE = [
  "Great memory!",
  "Wonderful! You found them!",
  "Beautiful! That's exactly right!",
  "You remembered! How lovely!",
];

export const REDIRECT = [
  "Let's look again together.",
  "Take your time. Here they are.",
  "Almost! Let's try once more, together.",
];

export const praiseFor = (gameIndex: number): string => PRAISE[gameIndex % PRAISE.length];
export const redirectFor = (attempt: number): string => REDIRECT[attempt % REDIRECT.length];

export const buildSessionPlan = (pack: GamePack): GameSpec[] => pack.games;

export const starsForSession = (games: GameResult[]): number => games.length;

export const treeDeltaForSession = (games: GameResult[]): number => (games.length > 0 ? 1 : 0);
