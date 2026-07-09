import { beforeEach, describe, expect, it } from "vitest";
import { loadState, addMedia, recordSession, _resetForTests } from "./local";
import { MediaItem, SessionResult } from "../types";

const media = (id: string): MediaItem => ({
  id, kind: "photo", blobRef: `/x/${id}.svg`, isSample: false,
  personName: "Joe", relation: "Uncle", era: "1970s", uploadedAt: "2026-07-07T00:00:00Z",
});
const session = (id: string): SessionResult => ({
  sessionId: id, startedAt: "2026-07-07T10:00:00Z", endedAt: "2026-07-07T10:06:00Z",
  endedEarly: false,
  games: [{ gameType: "photo-quiz", correctFirstTry: true, durationMs: 9000, timeouts: 0 }],
});

describe("local store", () => {
  beforeEach(() => _resetForTests());

  it("starts empty", () => {
    const s = loadState();
    expect(s.media).toEqual([]);
    expect(s.progress.starsTotal).toBe(0);
  });

  it("persists media across loads (in-memory fallback in node)", () => {
    addMedia(media("m1"));
    expect(loadState().media.map((m) => m.id)).toEqual(["m1"]);
  });

  it("recordSession accumulates stars monotonically and adds spark date", () => {
    recordSession(session("s1"), 3, 1);
    const s = recordSession(session("s2"), 2, 1);
    expect(s.progress.starsTotal).toBe(5);
    expect(s.progress.treeMilestones).toBe(2);
    expect(s.progress.sparkDates).toEqual(["2026-07-07"]); // deduped
    expect(s.sessions).toHaveLength(2);
  });

  it("never decreases progress even with negative deltas", () => {
    recordSession(session("s1"), 3, 1);
    const s = recordSession(session("s2"), -5 as number, -2 as number);
    expect(s.progress.starsTotal).toBe(3);
    expect(s.progress.treeMilestones).toBe(1);
  });
});
