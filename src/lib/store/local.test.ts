import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  loadState,
  addMedia,
  recordSession,
  _resetForTests,
  saveState,
  addMoment,
  deleteMoment,
  addPreference,
  setStoryConsent,
  AppState,
} from "./local";
import { MediaItem, SessionResult, Moment } from "../types";

const STORAGE_KEY = "memoryspark.v1";

function stubWindow(overrides: Partial<Storage> = {}) {
  const data = new Map<string, string>();
  const ls = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => { data.set(k, v); },
    removeItem: (k: string) => { data.delete(k); },
    ...overrides,
  };
  (globalThis as any).window = { localStorage: ls };
  return { data };
}

const media = (id: string): MediaItem => ({
  id, kind: "photo", blobRef: `/x/${id}.svg`, isSample: false,
  personName: "Joe", relation: "Uncle", era: "1970s", uploadedAt: "2026-07-07T00:00:00Z",
});
const session = (id: string): SessionResult => ({
  sessionId: id, startedAt: "2026-07-07T10:00:00Z", endedAt: "2026-07-07T10:06:00Z",
  endedEarly: false,
  games: [{ gameType: "photo-quiz", targetPerson: "Joe", correctFirstTry: true, durationMs: 9000, timeouts: 0 }],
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

describe("local store with a window/localStorage present", () => {
  beforeEach(() => _resetForTests());

  afterEach(() => {
    delete (globalThis as any).window;
    _resetForTests();
  });

  it("falls back to empty state when stored value is corrupted JSON", () => {
    const { data } = stubWindow();
    data.set(STORAGE_KEY, "{not json");

    const s = loadState();
    expect(s.media).toEqual([]);
    expect(s.progress.starsTotal).toBe(0);

    // subsequent writes still work via the memory fallback
    const next = addMedia(media("corrupt-1"));
    expect(next.media.map((m) => m.id)).toEqual(["corrupt-1"]);
  });

  it("falls back to memory when setItem throws (quota exceeded)", () => {
    stubWindow({
      setItem: (k: string) => {
        if (k === STORAGE_KEY) throw new Error("QuotaExceededError");
      },
    });

    let result: ReturnType<typeof addMedia> | undefined;
    expect(() => { result = addMedia(media("quota-1")); }).not.toThrow();
    expect(result?.media.map((m) => m.id)).toEqual(["quota-1"]);

    // second mutation should also succeed, continuing to use the memory fallback
    let result2: ReturnType<typeof addMedia> | undefined;
    expect(() => { result2 = addMedia(media("quota-2")); }).not.toThrow();
    expect(result2?.media.map((m) => m.id)).toEqual(["quota-1", "quota-2"]);
  });

  it("reads and writes through a working localStorage", () => {
    const { data } = stubWindow();

    addMedia(media("real-1"));
    expect(data.has(STORAGE_KEY)).toBe(true);

    const s = loadState();
    expect(s.media.map((m) => m.id)).toEqual(["real-1"]);
  });
});

describe("v2 fields and migration", () => {
  beforeEach(() => _resetForTests());

  it("defaults v2 fields on fresh state", () => {
    const s = loadState();
    expect(s.moments).toEqual([]);
    expect(s.preferences).toEqual([]);
    expect(s.settings).toEqual({ storyMomentsConsented: false });
  });

  it("migrates pre-v2 stored state in place", () => {
    // simulate a stored V1 blob without the new fields
    saveState({ media: [], packs: [], sessions: [], progress: { starsTotal: 2, treeMilestones: 1, sparkDates: [] } } as unknown as AppState);
    const s = loadState();
    expect(s.moments).toEqual([]);
    expect(s.settings.storyMomentsConsented).toBe(false);
    expect(s.progress.starsTotal).toBe(2); // untouched
  });

  it("adds, keeps, and deletes moments", () => {
    const m: Moment = { id: "mo1", sessionId: "s1", mediaId: "sample-1", promptText: "What do you love about Rose?", audioRef: "mo1", durationMs: 4000, createdAt: "2026-07-09T00:00:00Z" };
    addMoment(m);
    expect(loadState().moments).toHaveLength(1);
    deleteMoment("mo1");
    expect(loadState().moments).toHaveLength(0);
  });

  it("records preference taps and story consent", () => {
    addPreference({ pairId: "tot-1", choice: "a", at: "2026-07-09T00:00:00Z" });
    setStoryConsent(true);
    const s = loadState();
    expect(s.preferences).toHaveLength(1);
    expect(s.settings.storyMomentsConsented).toBe(true);
  });
});
