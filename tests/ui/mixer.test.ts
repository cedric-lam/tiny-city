import { describe, expect, it } from "vitest";
import { CAPTION_OFF, CAPTION_ON, CaptionTimer, EVENT_HOLD, LOUDEST, SAFE_DEFAULTS, audible, db, duckLevel, loopNoise, masterGain, mixFor, peakSum, type Scene } from "../../src/ui/mixer";

const day: Scene = { night: 0, weather: "clear", near: 0.6, cars: 0.5, festival: false };
const full = { master: 1, ambience: 1, nature: 1, events: 1, interface: 1 };

describe("sound mix (phase 4, L5; unheard)", () => {
  it("never clips: the loudest possible mix at full volume stays under full scale", () => {
    for (const v of [0.3, 0.6, 1]) expect(peakSum(LOUDEST) * masterGain(v)).toBeLessThan(0.96);
    // Every weather, hour, distance and category setting at full master volume.
    for (const weather of ["clear", "cloudy", "rain", "snow"] as const)
      for (const night of [0, 0.5, 1])
        for (const near of [0, 1])
          for (const festival of [false, true]) expect(peakSum(mixFor({ night, weather, near, cars: 1, festival }, full)) * masterGain(1)).toBeLessThan(0.96);
  });

  it("safe defaults: off until asked, a moderate master and a quiet busy afternoon", () => {
    expect(SAFE_DEFAULTS.master).toBeLessThanOrEqual(0.7);
    const m = mixFor(day, SAFE_DEFAULTS);
    // Worst-case peak of a normal afternoon at default volume is below -10 dBFS (measured peaks: -15 to -21).
    expect(db(peakSum(m) * masterGain(SAFE_DEFAULTS.master))).toBeLessThan(-10);
    // The volume slider is linear in gain all the way up (no dead top end).
    expect(masterGain(1)).toBeCloseTo(2 * masterGain(0.5));
  });

  it("categories scale only their own voices, and zero mutes them", () => {
    const m0 = mixFor({ ...day, festival: true }, full);
    const m1 = mixFor({ ...day, festival: true }, { ...full, nature: 0 });
    expect(m1.birds).toBe(0);
    expect(m1.wind).toBe(m0.wind);
    expect(m1.drums).toBe(m0.drums);
    const m2 = mixFor({ ...day, festival: true }, { ...full, ambience: 0.5 });
    expect(m2.wind).toBeCloseTo(m0.wind / 2);
    expect(m2.traffic).toBeCloseTo(m0.traffic / 2);
    expect(m2.birds).toBe(m0.birds);
  });

  it("night and weather mixes", () => {
    const night = mixFor({ ...day, night: 1 }, full), noon = mixFor(day, full);
    expect(night.birds).toBe(0);
    expect(night.crickets).toBeGreaterThan(0);
    expect(night.traffic).toBeLessThan(noon.traffic * 0.5);
    const rain = mixFor({ ...day, weather: "rain" }, full);
    expect(rain.rain).toBeGreaterThan(0);
    expect(rain.birds).toBe(0);
    expect(rain.wind).toBeGreaterThan(noon.wind);
    const snow = mixFor({ ...day, weather: "snow", night: 1 }, full);
    expect(snow.crickets).toBe(0);
    expect(snow.windHz).toBeLessThan(noon.windHz);
    expect(audible(rain)).toContain("cap.rain");
    expect(audible(night)).toContain("cap.crickets");
    expect(audible(mixFor(day, { ...full, nature: 0 }))).not.toContain("cap.birds");
  });

  it("ducking dips the beds under a chime and recovers within a second", () => {
    expect(duckLevel(0)).toBeLessThan(0.6);
    expect(duckLevel(0.4)).toBeGreaterThan(duckLevel(0));
    expect(duckLevel(1)).toBe(1);
    expect(duckLevel(-1)).toBe(1);
  });

  it("caption timing: no flicker, events stay long enough to read", () => {
    const c = new CaptionTimer();
    let out: string[] = [];
    // A sound must last CAPTION_ON before it is captioned.
    for (let t = 0; t < CAPTION_ON - 0.15; t += 0.1) out = c.update(0.1, ["cap.wind"]);
    expect(out).not.toContain("cap.wind");
    for (let t = 0; t < 0.3; t += 0.1) out = c.update(0.1, ["cap.wind"]);
    expect(out).toContain("cap.wind");
    // A short gap does not remove it.
    out = c.update(0.5, []);
    expect(out).toContain("cap.wind");
    out = c.update(0.1, ["cap.wind"]);
    expect(out).toContain("cap.wind");
    for (let t = 0; t < CAPTION_OFF + 0.2; t += 0.1) out = c.update(0.1, []);
    expect(out).not.toContain("cap.wind");
    // A chime is shown for EVENT_HOLD.
    out = c.update(0.1, [], ["cap.chime"]);
    expect(out).toContain("cap.chime");
    for (let t = 0; t < EVENT_HOLD - 0.3; t += 0.1) out = c.update(0.1, []);
    expect(out).toContain("cap.chime");
    for (let t = 0; t < 0.5; t += 0.1) out = c.update(0.1, []);
    expect(out).not.toContain("cap.chime");
    // Flicker check: a sound toggling every 0.2 s changes the captions at most twice in 5 s.
    const f = new CaptionTimer();
    let changes = 0, last = "";
    for (let i = 0; i < 50; i++) {
      const s = f.update(0.1, i % 4 < 2 ? ["cap.traffic"] : []).join();
      if (s !== last) changes++;
      last = s;
    }
    expect(changes).toBeLessThanOrEqual(2);
  });

  it("the noise loop has no click or level dip at its seam", () => {
    const n = 44100;
    const buf = loopNoise(n, 7);
    let peak = 0, sum = 0, dc = 0;
    for (const v of buf) (peak = Math.max(peak, Math.abs(v))), (sum += v * v), (dc += v);
    expect(peak).toBeLessThan(0.981);
    expect(Math.abs(dc / n)).toBeLessThan(0.01);
    const rms = Math.sqrt(sum / n);
    // Level across the seam (last 50 ms + first 50 ms) within 1 dB of the whole loop.
    const w = 2205;
    let s2 = 0;
    for (let i = 0; i < w; i++) s2 += buf[n - 1 - i] ** 2 + buf[i] ** 2;
    expect(Math.abs(db(Math.sqrt(s2 / (2 * w))) - db(rms))).toBeLessThan(1);
    // Low-passed (as the wind and traffic beds are), the step across the seam is no bigger than elsewhere.
    const lp = (x: Float32Array, k = 0.02) => {
      const out = new Float32Array(x.length);
      let y = 0;
      for (let pass = 0; pass < 2; pass++) for (let i = 0; i < x.length; i++) out[i] = y += k * (x[i] - y);
      return out;
    };
    const twice = new Float32Array(2 * n);
    twice.set(buf, 0);
    twice.set(buf, n);
    const f = lp(twice);
    let maxStep = 0;
    for (let i = n / 2; i < n - 10; i++) maxStep = Math.max(maxStep, Math.abs(f[i + 1] - f[i]));
    expect(Math.abs(f[n] - f[n - 1])).toBeLessThanOrEqual(maxStep);
  });
});
