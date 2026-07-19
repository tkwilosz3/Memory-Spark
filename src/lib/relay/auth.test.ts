import { describe, it, expect } from "vitest";
import { passcodeMatches, makeSession, sessionValid, SESSION_TTL_MS } from "./auth";

describe("passcodeMatches", () => {
  it("accepts the right passcode, with whitespace forgiveness", () => {
    expect(passcodeMatches("lakehouse", "lakehouse")).toBe(true);
    expect(passcodeMatches("  lakehouse ", "lakehouse")).toBe(true);
  });
  it("rejects wrong, empty, and prefix passcodes", () => {
    expect(passcodeMatches("lake", "lakehouse")).toBe(false);
    expect(passcodeMatches("lakehousex", "lakehouse")).toBe(false);
    expect(passcodeMatches("", "lakehouse")).toBe(false);
  });
  it("nothing unlocks when no passcode is configured", () => {
    expect(passcodeMatches("", "")).toBe(false);
    expect(passcodeMatches("anything", "")).toBe(false);
  });
});

describe("sessions", () => {
  it("a fresh session is valid and expires after the TTL", () => {
    const s = makeSession("tok", "2026-07-19T10:00:00.000Z");
    expect(sessionValid(s, "2026-07-19T10:00:01.000Z")).toBe(true);
    const afterExpiry = new Date(
      new Date("2026-07-19T10:00:00.000Z").getTime() + SESSION_TTL_MS + 1000
    ).toISOString();
    expect(sessionValid(s, afterExpiry)).toBe(false);
  });
  it("a missing session is never valid", () => {
    expect(sessionValid(null, "2026-07-19T10:00:00.000Z")).toBe(false);
  });
});
