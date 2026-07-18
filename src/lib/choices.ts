import { MediaItem } from "./types";

// Deterministic seeded PRNG (mulberry32): rotation, not randomness — the same
// (sessionCount, gameIndex) always yields the same layout, so sessions are
// reproducible and testable, but the correct answer's position varies.
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle<T>(items: T[], seed: number): T[] {
  const rand = mulberry32(seed);
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Seed for a game's choice layout: distinct per session and per game slot. */
export const shuffleSeed = (sessionCount: number, gameIndex: number): number =>
  sessionCount * 101 + gameIndex * 7 + 13;

/**
 * The id of the correct choice, by identity — never by position.
 * For audio targets (song-match), the correct choice is the photo of the same
 * person; pack generation guarantees such a photo exists.
 */
export function correctChoiceId(target: MediaItem, choices: MediaItem[]): string {
  if (target.kind !== "audio") return target.id;
  return choices.find((c) => c.personName === target.personName)?.id ?? choices[0]?.id ?? target.id;
}
