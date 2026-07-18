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

  it("builds 2-5 games from photos, no song-match without audio", () => {
    const pack = generatePack(SAMPLE_FAMILY, "p1", "2026-07-07T00:00:00Z");
    expect(pack.games.length).toBeGreaterThanOrEqual(2);
    expect(pack.games.length).toBeLessThanOrEqual(5);
    expect(pack.games.some((g) => g.gameType === "song-match")).toBe(false);
    for (const g of pack.games) expect(g.mediaIds.length).toBeGreaterThan(0);
  });

  it("includes memory-pairs whenever two photos exist, with 2-3 photo ids", () => {
    const pack = generatePack(SAMPLE_FAMILY, "p1", "2026-07-07T00:00:00Z");
    const pairs = pack.games.find((g) => g.gameType === "memory-pairs");
    expect(pairs).toBeDefined();
    expect(pairs!.mediaIds.length).toBeGreaterThanOrEqual(2);
    expect(pairs!.mediaIds.length).toBeLessThanOrEqual(3);
  });

  it("keeps song-match in the pack even when all game types qualify", () => {
    const audio: MediaItem = {
      id: "a1", kind: "audio", blobRef: "a1", isSample: false,
      personName: "Rose", relation: "Wife", era: "1960s", uploadedAt: "2026-07-07T00:00:00Z",
    };
    const pack = generatePack([...SAMPLE_FAMILY, audio], "p5", "2026-07-07T00:00:00Z");
    expect(pack.games.some((g) => g.gameType === "song-match")).toBe(true);
    expect(pack.games.some((g) => g.gameType === "memory-pairs")).toBe(true);
  });

  it("includes song-match when audio media exists", () => {
    const audio: MediaItem = {
      id: "a1", kind: "audio", blobRef: "a1", isSample: false,
      personName: "Rose", relation: "Wife", era: "1960s", uploadedAt: "2026-07-07T00:00:00Z",
    };
    const pack = generatePack([...SAMPLE_FAMILY, audio], "p2", "2026-07-07T00:00:00Z");
    expect(pack.games.some((g) => g.gameType === "song-match")).toBe(true);
  });

  it("puts the audio person's photo first so the correct answer matches the tag", () => {
    // Anna (sample-3) is NOT the first sorted photo, so a naive slice would mark
    // the wrong face correct.
    const audio: MediaItem = {
      id: "a1", kind: "audio", blobRef: "a1", isSample: false,
      personName: "Anna", relation: "Daughter", era: "1980s", uploadedAt: "2026-07-07T00:00:00Z",
    };
    const pack = generatePack([...SAMPLE_FAMILY, audio], "p3", "2026-07-07T00:00:00Z");
    const song = pack.games.find((g) => g.gameType === "song-match");
    expect(song).toBeDefined();
    const annaId = SAMPLE_FAMILY.find((m) => m.personName === "Anna")!.id;
    expect(song!.mediaIds[0]).toBe("a1"); // audio clip
    expect(song!.mediaIds[1]).toBe(annaId); // correct photo = the audio person
    expect(song!.mediaIds).not.toContain(undefined);
  });

  it("skips song-match when no photo matches the audio person", () => {
    const audio: MediaItem = {
      id: "a1", kind: "audio", blobRef: "a1", isSample: false,
      personName: "Stranger", relation: "Friend", era: "1990s", uploadedAt: "2026-07-07T00:00:00Z",
    };
    const pack = generatePack([...SAMPLE_FAMILY, audio], "p4", "2026-07-07T00:00:00Z");
    expect(pack.games.some((g) => g.gameType === "song-match")).toBe(false);
  });

  it("recognition games use one photo per person (real families repeat people)", () => {
    const dup = (id: string, name: string): MediaItem => ({
      id, kind: "photo", blobRef: id, isSample: false,
      personName: name, relation: "Daughter", era: "1980s", uploadedAt: "2026-07-18T00:00:00Z",
    });
    // Two Debra photos sort FIRST (ids "a-1"/"a-2" precede "sample-*"), the
    // real-family case that used to produce "Tap Debra" with two Debra tiles.
    const media = [dup("a-1", "Debra"), dup("a-2", "debra"), ...SAMPLE_FAMILY];
    const pack = generatePack(media, "p6", "2026-07-18T00:00:00Z");
    const byId = (id: string) => media.find((m) => m.id === id)!;
    for (const g of pack.games) {
      if (g.gameType !== "photo-quiz" && g.gameType !== "name-drag") continue;
      const names = g.mediaIds.map((id) => byId(id).personName.toLowerCase());
      expect(new Set(names).size, `${g.gameType} repeats a person`).toBe(names.length);
    }
    const quiz = pack.games.find((g) => g.gameType === "photo-quiz")!;
    expect(quiz.mediaIds.length).toBeGreaterThanOrEqual(2);
  });

  it("song-match distractors are different people from the match", () => {
    const audio: MediaItem = {
      id: "a1", kind: "audio", blobRef: "a1", isSample: false,
      personName: "Rose", relation: "Wife", era: "1960s", uploadedAt: "2026-07-18T00:00:00Z",
    };
    const extraRose: MediaItem = {
      id: "a-0", kind: "photo", blobRef: "a-0", isSample: false,
      personName: "Rose", relation: "Wife", era: "1960s", uploadedAt: "2026-07-18T00:00:00Z",
    };
    const pack = generatePack([extraRose, ...SAMPLE_FAMILY, audio], "p7", "2026-07-18T00:00:00Z");
    const song = pack.games.find((g) => g.gameType === "song-match")!;
    const media = [extraRose, ...SAMPLE_FAMILY, audio];
    const names = song.mediaIds.slice(1).map((id) => media.find((m) => m.id === id)!.personName);
    expect(new Set(names).size).toBe(names.length);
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
