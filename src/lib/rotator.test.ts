import { describe, expect, it } from "vitest";
import { buildSession } from "./rotator";
import { generatePack } from "./packgen";
import { SAMPLE_FAMILY } from "./sample-family";

const pack = generatePack(SAMPLE_FAMILY, "p1", "2026-07-09T00:00:00Z");
const opts = { storyEnabled: true, monthIndex: 6 };

describe("session rotator", () => {
  it("consecutive sessions have different lineups (n=0..5)", () => {
    for (let n = 0; n < 5; n++) {
      const a = buildSession(pack, SAMPLE_FAMILY, n, opts).map((g) => g.gameType).join(",");
      const b = buildSession(pack, SAMPLE_FAMILY, n + 1, opts).map((g) => g.gameType).join(",");
      expect(a).not.toBe(b);
    }
  });
  it("starts with a recognition media game; story follows it targeting the same person", () => {
    const plan = buildSession(pack, SAMPLE_FAMILY, 0, opts);
    expect(["photo-quiz", "name-drag", "picture-puzzle", "song-match"]).toContain(plan[0].gameType);
    expect(plan[1].gameType).toBe("story-moment");
    expect(plan[1].mediaIds[0]).toBe(plan[0].mediaIds[0]);
  });
  it("respects mix ratio: 1-2 narrative slots of 4 when story enabled", () => {
    for (let n = 0; n < 8; n++) {
      const plan = buildSession(pack, SAMPLE_FAMILY, n, opts);
      const narrative = plan.filter((g) => g.gameType === "story-moment" || g.gameType === "this-or-that").length;
      expect(narrative).toBeGreaterThanOrEqual(1);
      expect(narrative).toBeLessThanOrEqual(2);
      expect(plan.length).toBe(4);
    }
  });
  it("no story-moment when disabled", () => {
    for (let n = 0; n < 8; n++) {
      const plan = buildSession(pack, SAMPLE_FAMILY, n, { storyEnabled: false, monthIndex: 6 });
      expect(plan.some((g) => g.gameType === "story-moment")).toBe(false);
    }
  });
  it("is deterministic", () => {
    expect(buildSession(pack, SAMPLE_FAMILY, 3, opts)).toEqual(buildSession(pack, SAMPLE_FAMILY, 3, opts));
  });
});
