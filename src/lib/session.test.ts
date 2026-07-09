import { describe, expect, it } from "vitest";
import { buildSessionPlan, starsForSession, treeDeltaForSession, praiseFor, redirectFor, MAX_TIMEOUTS, FATIGUE_TIMEOUT_MS } from "./session";
import { generatePack } from "./packgen";
import { SAMPLE_FAMILY } from "./sample-family";
import { GameResult } from "./types";

const g = (correct: boolean): GameResult => ({ gameType: "photo-quiz", targetPerson: "Joe", correctFirstTry: correct, durationMs: 5000, timeouts: 0 });

describe("session engine logic", () => {
  it("plans the pack's games in order", () => {
    const pack = generatePack(SAMPLE_FAMILY, "p1", "2026-07-07T00:00:00Z");
    expect(buildSessionPlan(pack)).toEqual(pack.games);
  });

  it("awards 1 star per completed game regardless of accuracy", () => {
    expect(starsForSession([g(true), g(false), g(false)])).toBe(3);
    expect(starsForSession([g(false)])).toBe(1);
    expect(starsForSession([])).toBe(0);
  });

  it("tree grows 1 per session with any games", () => {
    expect(treeDeltaForSession([g(false)])).toBe(1);
    expect(treeDeltaForSession([])).toBe(0);
  });

  it("praise and redirect copy are always non-empty and positive", () => {
    for (let i = 0; i < 8; i++) {
      expect(praiseFor(i).length).toBeGreaterThan(0);
      expect(redirectFor(i).toLowerCase()).not.toContain("wrong");
      expect(redirectFor(i).toLowerCase()).not.toContain("no");
    }
  });

  it("fatigue constants match spec", () => {
    expect(FATIGUE_TIMEOUT_MS).toBe(20000);
    expect(MAX_TIMEOUTS).toBe(2);
  });
});
