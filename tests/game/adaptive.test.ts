import { describe, expect, it } from "vitest";
import { ADAPTIVE_SCALES, AdaptiveQuality } from "../../src/render/adaptive";

const run = (a: AdaptiveQuality, fps: number, seconds: number) => {
  let changes = 0;
  for (let t = 0; t < seconds; t += 1 / fps) if (a.frame(1 / fps)) changes++;
  return changes;
};

describe("adaptive quality", () => {
  it("steps down when slow and back up when fast, one step at a time", () => {
    const a = new AdaptiveQuality();
    run(a, 30, 7);
    expect(a.level).toBe(1);
    run(a, 30, 30);
    expect(a.level).toBe(ADAPTIVE_SCALES.length - 1);
    run(a, 60, 10);
    expect(a.level).toBe(ADAPTIVE_SCALES.length - 1); // needs 12 s of fast frames first
    run(a, 60, 60);
    expect(a.level).toBeLessThan(ADAPTIVE_SCALES.length - 1);
  });

  it("never changes on a steady frame rate between the thresholds", () => {
    const a = new AdaptiveQuality();
    expect(run(a, 52, 300)).toBe(0);
  });

  it("does not oscillate on a frame rate that flips around the threshold", () => {
    const a = new AdaptiveQuality();
    // The load really alternates every 36 s for 12 minutes; following it down is fine, but going back up must
    // back off (frozen 2, then 4, 8 minutes after each down-up-down).
    let ups = 0;
    for (let i = 0; i < 20; i++) {
      run(a, 40, 6);
      const before = a.level;
      run(a, 70, 30);
      if (a.level < before) ups++;
    }
    expect(ups).toBeLessThanOrEqual(4);
  });

  it("manual override: disabled keeps full scale and ignores frames", () => {
    const a = new AdaptiveQuality();
    a.enabled = false;
    run(a, 10, 20);
    expect(a.scale).toBe(1);
    expect(a.level).toBe(0);
  });

  it("explains itself: lowered at a measured fps, raised again, manual when off (phase 4, O)", () => {
    const a = new AdaptiveQuality();
    expect(a.explain().key).toBe("full");
    for (let i = 0; i < 6 * 30; i++) a.frame(1 / 30);
    const r = a.explain();
    expect(r.key).toBe("down");
    expect(r.key === "down" && r.fps).toBeGreaterThan(25);
    for (let i = 0; i < 40 * 60; i++) a.frame(1 / 60);
    expect(["up", "full"]).toContain(a.explain().key);
    a.enabled = false;
    a.manual = 0.8;
    expect(a.scale).toBe(0.8);
    expect(a.explain()).toEqual({ key: "manual", pct: 80 });
  });
});
