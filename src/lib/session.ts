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

export const GREETING = "Hello! Let's look at some wonderful memories together.";
export const GREETING_RETURN =
  "Welcome back! It's so good to see you. Let's look at some wonderful memories together.";
export const CHECKIN_PROMPT = "Shall we look at another one?";

/** Warm, guilt-free greeting: returning after a gap is welcomed, never counted. */
export function greetingFor(daysSinceLastSession: number | null): string {
  return daysSinceLastSession !== null && daysSinceLastSession >= 3 ? GREETING_RETURN : GREETING;
}

/**
 * Session-level wind-down policy: only after two consecutive games with no
 * interaction at all (each exhausted its own re-prompt budget). Ordinary
 * pauses — even one fully-quiet game — never end the visit on their own.
 */
export function shouldWindDown(results: GameResult[]): boolean {
  if (results.length < 2) return false;
  const lastTwo = results.slice(-2);
  return lastTwo.every((g) => g.timeouts >= MAX_TIMEOUTS);
}

/** A game the patient sat through without interacting (budget exhausted). */
export const wasIdle = (g: GameResult): boolean => g.timeouts >= MAX_TIMEOUTS;

export const buildSessionPlan = (pack: GamePack): GameSpec[] => pack.games;

export const starsForSession = (games: GameResult[]): number => games.length;

export const treeDeltaForSession = (games: GameResult[]): number => (games.length > 0 ? 1 : 0);
