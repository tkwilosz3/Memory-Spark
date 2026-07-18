import { describe, expect, it } from "vitest";
import { kindForFile, canonicalName } from "./upload";

describe("kindForFile", () => {
  it("maps images to photo", () => {
    expect(kindForFile("image/jpeg")).toBe("photo");
    expect(kindForFile("image/png")).toBe("photo");
    expect(kindForFile("image/heic")).toBe("photo");
  });

  it("maps audio to audio", () => {
    expect(kindForFile("audio/mpeg")).toBe("audio");
    expect(kindForFile("audio/wav")).toBe("audio");
  });

  it("maps video to video", () => {
    expect(kindForFile("video/mp4")).toBe("video");
    expect(kindForFile("video/quicktime")).toBe("video");
  });

  it("rejects everything else", () => {
    expect(kindForFile("application/pdf")).toBeNull();
    expect(kindForFile("text/plain")).toBeNull();
    expect(kindForFile("")).toBeNull();
  });
});

describe("canonicalName", () => {
  const existing = ["Mom", "Uncle Joe", "Anna"];

  it("resolves case-insensitively to the existing spelling", () => {
    expect(canonicalName("mom", existing)).toBe("Mom");
    expect(canonicalName("MOM", existing)).toBe("Mom");
    expect(canonicalName("uncle joe", existing)).toBe("Uncle Joe");
  });

  it("ignores surrounding and doubled whitespace", () => {
    expect(canonicalName("  mom  ", existing)).toBe("Mom");
    expect(canonicalName("uncle  joe", existing)).toBe("Uncle Joe");
  });

  it("passes new names through trimmed", () => {
    expect(canonicalName("  Debra ", existing)).toBe("Debra");
    expect(canonicalName("Debra", [])).toBe("Debra");
  });
});
