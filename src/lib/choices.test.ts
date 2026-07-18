import { describe, expect, it } from "vitest";
import { seededShuffle, shuffleSeed, correctChoiceId } from "./choices";
import { MediaItem } from "./types";

const item = (id: string, kind: MediaItem["kind"], personName: string): MediaItem => ({
  id,
  kind,
  blobRef: id,
  isSample: false,
  personName,
  relation: "",
  era: "",
  uploadedAt: "2026-07-18T00:00:00Z",
});

describe("seededShuffle", () => {
  const items = ["a", "b", "c", "d"];

  it("is deterministic for the same seed", () => {
    expect(seededShuffle(items, 42)).toEqual(seededShuffle(items, 42));
  });

  it("preserves all items", () => {
    for (let seed = 0; seed < 20; seed++) {
      expect([...seededShuffle(items, seed)].sort()).toEqual(items);
    }
  });

  it("does not mutate the input", () => {
    const input = ["a", "b", "c", "d"];
    seededShuffle(input, 7);
    expect(input).toEqual(["a", "b", "c", "d"]);
  });

  it("varies the correct answer's position across games and sessions (position balance)", () => {
    // The target starts at index 0 (pack order). Across the seeds real
    // sessions use, it must land in several distinct positions and must not
    // stay glued to position 0 — the V2 audit's fixed-position bug.
    const positions = new Set<number>();
    let atZero = 0;
    let draws = 0;
    for (let session = 0; session < 6; session++) {
      for (let game = 0; game < 4; game++) {
        const shuffled = seededShuffle(items, shuffleSeed(session, game));
        const pos = shuffled.indexOf("a");
        positions.add(pos);
        if (pos === 0) atZero++;
        draws++;
      }
    }
    expect(positions.size).toBeGreaterThanOrEqual(3);
    expect(atZero).toBeLessThan(draws / 2);
  });

  it("handles empty and single-item lists", () => {
    expect(seededShuffle([], 1)).toEqual([]);
    expect(seededShuffle(["only"], 1)).toEqual(["only"]);
  });
});

describe("correctChoiceId", () => {
  it("is the target's own id for photo targets", () => {
    const target = item("p1", "photo", "Rose");
    const choices = [item("p2", "photo", "Joe"), target, item("p3", "photo", "Anna")];
    expect(correctChoiceId(target, choices)).toBe("p1");
  });

  it("is the same-person photo for audio targets, regardless of position", () => {
    const clip = item("a1", "audio", "Rose");
    const rosePhoto = item("p1", "photo", "Rose");
    const choices = [item("p2", "photo", "Joe"), item("p3", "photo", "Anna"), rosePhoto];
    expect(correctChoiceId(clip, choices)).toBe("p1");
  });

  it("falls back to the first choice when no same-person photo exists", () => {
    const clip = item("a1", "audio", "Rose");
    const choices = [item("p2", "photo", "Joe"), item("p3", "photo", "Anna")];
    expect(correctChoiceId(clip, choices)).toBe("p2");
  });
});
