import { describe, expect, it } from "vitest";
import { generatePack } from "./packgen";
import { SAMPLE_FAMILY } from "./sample-family";
import { MediaItem } from "./types";

describe("generatePack", () => {
  it("is deterministic for the same input", () => {
    const a = generatePack(SAMPLE_FAMILY, "p1", "2026-07-07T00:00:00Z");
    const b = generatePack(SAMPLE_FAMILY, "p1", "2026-07-07T00:00:00Z");
    expect(a).toEqual(b);
  });

  it("builds 2-4 games from photos, no song-match without audio", () => {
    const pack = generatePack(SAMPLE_FAMILY, "p1", "2026-07-07T00:00:00Z");
    expect(pack.games.length).toBeGreaterThanOrEqual(2);
    expect(pack.games.length).toBeLessThanOrEqual(4);
    expect(pack.games.some((g) => g.gameType === "song-match")).toBe(false);
    for (const g of pack.games) expect(g.mediaIds.length).toBeGreaterThan(0);
  });

  it("includes song-match when audio media exists", () => {
    const audio: MediaItem = {
      id: "a1", kind: "audio", blobRef: "a1", isSample: false,
      personName: "Rose", relation: "Wife", era: "1960s", uploadedAt: "2026-07-07T00:00:00Z",
    };
    const pack = generatePack([...SAMPLE_FAMILY, audio], "p2", "2026-07-07T00:00:00Z");
    expect(pack.games.some((g) => g.gameType === "song-match")).toBe(true);
  });

  it("sample family has 6 tagged photos", () => {
    expect(SAMPLE_FAMILY).toHaveLength(6);
    for (const m of SAMPLE_FAMILY) {
      expect(m.kind).toBe("photo");
      expect(m.isSample).toBe(true);
      expect(m.personName).not.toBe("");
      expect(m.blobRef.startsWith("/sample-family/")).toBe(true);
    }
  });
});
