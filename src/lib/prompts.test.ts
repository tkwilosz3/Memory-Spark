import { describe, expect, it } from "vitest";
import { storyPromptFor, STORY_TEMPLATES } from "./prompts";
import { SAMPLE_FAMILY } from "./sample-family";

describe("story prompts", () => {
  it("has exactly the 4 spec templates", () => {
    expect(STORY_TEMPLATES).toHaveLength(4);
  });
  it("resolves {name} and {era} and rotates by sessionCount", () => {
    const rose = SAMPLE_FAMILY[0];
    const p0 = storyPromptFor(rose, 0);
    const p1 = storyPromptFor(rose, 1);
    expect(p0.text).not.toBe(p1.text);
    expect(p0.text).not.toContain("{name}");
    expect(storyPromptFor(rose, 3).text).toContain(rose.era);
  });
  it("is deterministic", () => {
    expect(storyPromptFor(SAMPLE_FAMILY[1], 2)).toEqual(storyPromptFor(SAMPLE_FAMILY[1], 2));
  });
});
