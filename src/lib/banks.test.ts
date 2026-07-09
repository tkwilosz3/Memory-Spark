import { describe, expect, it } from "vitest";
import { SAYINGS, TOT_PAIRS, CROSSWORDS, SEARCH_WORDS, SEASONS, seasonForMonth } from "./banks";

describe("content banks", () => {
  it("meets minimum sizes", () => {
    expect(SAYINGS.length).toBeGreaterThanOrEqual(30);
    expect(TOT_PAIRS.length).toBeGreaterThanOrEqual(12);
    expect(CROSSWORDS.length).toBeGreaterThanOrEqual(15);
    expect(SEARCH_WORDS.length).toBeGreaterThanOrEqual(20);
    expect(SEASONS).toHaveLength(4);
  });
  it("sayings are well-formed: answer not in distractors, 2 distractors", () => {
    for (const s of SAYINGS) {
      expect(s.distractors).toHaveLength(2);
      expect(s.distractors).not.toContain(s.answer);
      expect(s.prompt).toContain("___");
    }
  });
  it("crosswords: choices contain the answer plus 2 others; ids unique", () => {
    const ids = new Set(CROSSWORDS.map((c) => c.id));
    expect(ids.size).toBe(CROSSWORDS.length);
    for (const c of CROSSWORDS) {
      expect(c.choices).toContain(c.answer);
      expect(c.choices).toHaveLength(3);
      expect(c.gridWords.length).toBeGreaterThanOrEqual(2);
      expect(c.answer).toMatch(/^[A-Z]{3,6}$/);
    }
  });
  it("search words are 3-6 letters uppercase", () => {
    for (const w of SEARCH_WORDS) expect(w).toMatch(/^[A-Z]{3,6}$/);
  });
  it("seasonForMonth maps correctly", () => {
    expect(seasonForMonth(6).season).toBe("summer");
    expect(seasonForMonth(11).season).toBe("winter");
    expect(seasonForMonth(3).season).toBe("spring");
    expect(seasonForMonth(9).season).toBe("autumn");
  });
});
