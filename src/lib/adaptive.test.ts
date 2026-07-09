import { describe, expect, it } from "vitest";
import { initialAdaptive, nextAdaptive } from "./adaptive";

describe("adaptive difficulty", () => {
  it("starts at 2 options", () => {
    expect(initialAdaptive().optionCount).toBe(2);
  });

  it("widens to 3 after 2 consecutive correct, caps at 4", () => {
    let s = initialAdaptive();
    s = nextAdaptive(s, true);
    expect(s.optionCount).toBe(2);
    s = nextAdaptive(s, true);
    expect(s.optionCount).toBe(3);
    s = nextAdaptive(s, true);
    s = nextAdaptive(s, true);
    expect(s.optionCount).toBe(4);
    s = nextAdaptive(s, true);
    s = nextAdaptive(s, true);
    expect(s.optionCount).toBe(4); // cap
  });

  it("narrows on a miss, floors at 2, resets streak", () => {
    let s = { optionCount: 4, consecutiveCorrect: 1 };
    s = nextAdaptive(s, false);
    expect(s).toEqual({ optionCount: 3, consecutiveCorrect: 0 });
    s = nextAdaptive(s, false);
    s = nextAdaptive(s, false);
    expect(s.optionCount).toBe(2); // floor
  });
});
