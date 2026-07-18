import { describe, expect, it } from "vitest";
import { containRect } from "./image";

describe("containRect", () => {
  it("letterboxes a portrait image horizontally (full height, centered)", () => {
    const r = containRect(300, 400, 800, 800);
    expect(r.height).toBe(800);
    expect(r.width).toBe(600);
    expect(r.x).toBe(100);
    expect(r.y).toBe(0);
  });

  it("letterboxes a landscape image vertically", () => {
    const r = containRect(400, 300, 800, 800);
    expect(r.width).toBe(800);
    expect(r.height).toBe(600);
    expect(r.x).toBe(0);
    expect(r.y).toBe(100);
  });

  it("fills the box exactly for a matching aspect ratio", () => {
    expect(containRect(100, 100, 800, 800)).toEqual({ x: 0, y: 0, width: 800, height: 800 });
  });

  it("never exceeds the box (no cropping) for extreme aspect ratios", () => {
    for (const [w, h] of [
      [3024, 4032], // phone portrait
      [1080, 1920], // 9:16
      [4032, 3024], // phone landscape
      [100, 2000], // extreme tall
    ]) {
      const r = containRect(w, h, 800, 800);
      expect(r.width).toBeLessThanOrEqual(800);
      expect(r.height).toBeLessThanOrEqual(800);
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.y).toBeGreaterThanOrEqual(0);
      // Aspect ratio preserved.
      expect(r.width / r.height).toBeCloseTo(w / h, 5);
    }
  });

  it("degrades safely on zero dimensions", () => {
    expect(containRect(0, 100, 800, 800)).toEqual({ x: 0, y: 0, width: 800, height: 800 });
  });
});
