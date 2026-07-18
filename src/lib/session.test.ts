import { describe, expect, it } from "vitest";
import { buildSessionPlan, starsForSession, treeDeltaForSession, praiseFor, redirectFor, MAX_TIMEOUTS, FATIGUE_TIMEOUT_MS, shouldWindDown, wasIdle, greetingFor, GREETING, GREETING_RETURN } from "./session";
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

const idle = (): GameResult => ({ ...g(false), timeouts: MAX_TIMEOUTS });
const paused = (): GameResult => ({ ...g(true), timeouts: 1 });

describe("wind-down policy", () => {
  it("never winds down with fewer than two games", () => {
    expect(shouldWindDown([])).toBe(false);
    expect(shouldWindDown([idle()])).toBe(false);
  });

  it("winds down only after two consecutive fully-idle games", () => {
    expect(shouldWindDown([g(true), idle(), idle()])).toBe(true);
    expect(shouldWindDown([idle(), idle()])).toBe(true);
  });

  it("ordinary pauses never end the visit (the V2 40-second-budget bug)", () => {
    // Two single-re-prompt pauses spread across games: session continues.
    expect(shouldWindDown([paused(), paused(), paused()])).toBe(false);
    // An idle game followed by re-engagement: session continues.
    expect(shouldWindDown([idle(), g(true)])).toBe(false);
    expect(shouldWindDown([idle(), g(true), idle()])).toBe(false);
  });

  it("wasIdle marks only budget-exhausted games", () => {
    expect(wasIdle(idle())).toBe(true);
    expect(wasIdle(paused())).toBe(false);
    expect(wasIdle(g(true))).toBe(false);
  });
});

describe("greeting selection", () => {
  it("uses the standard greeting for first-ever and recent sessions", () => {
    expect(greetingFor(null)).toBe(GREETING);
    expect(greetingFor(0)).toBe(GREETING);
    expect(greetingFor(2)).toBe(GREETING);
  });

  it("welcomes back after a 3+ day gap", () => {
    expect(greetingFor(3)).toBe(GREETING_RETURN);
    expect(greetingFor(14)).toBe(GREETING_RETURN);
  });

  it("never references missed time or loss", () => {
    for (const line of [GREETING, GREETING_RETURN]) {
      expect(line.toLowerCase()).not.toContain("missed");
      expect(line.toLowerCase()).not.toContain("away");
      expect(line.toLowerCase()).not.toContain("while");
    }
  });
});
