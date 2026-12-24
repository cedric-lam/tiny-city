import { describe, expect, it } from "vitest";
import { SAVE_KEY, SAVE_VERSION } from "../../src/game/config";
import { Game, type GameSystem } from "../../src/game/game";
import { migrateSave } from "../../src/game/save";
import { MemoryStore, findGrass } from "./helpers";

/** A save exactly as rounds 1-5 wrote it (version 1: no day, no ext). */
function v1Save(g: Game): string {
  const s = JSON.parse(JSON.stringify({ v: 1, seed: g.city.seed, size: g.city.size }));
  const n = g.city.size * g.city.size;
  return JSON.stringify({ ...s, roads: [0, n], trees: [0, n], buildings: [["house", findGrass(g.city, 1, 1).x, findGrass(g.city, 1, 1).z, 0, 2]], myHouseLevel: 1, rng: 12345, hour: 9.25, clockSpeed: 1, view: { a: 1 } });
}

class Counter implements GameSystem {
  readonly id = "counter";
  n = 0;
  save() { return { n: this.n }; }
  load(d: unknown) { const v = (d as { n?: unknown } | undefined)?.n; this.n = typeof v === "number" && Number.isFinite(v) ? v : 0; }
  reset() { this.n = 0; }
}

describe("save versioning", () => {
  it("current version is 2", () => expect(SAVE_VERSION).toBe(2));

  it("a version-1 save from rounds 1-5 loads and gets day 0 and empty extensions", () => {
    const g = new Game();
    const store = new MemoryStore();
    store.setItem(SAVE_KEY, v1Save(g));
    const r = g.loadFrom(store);
    expect(r.ok, r.message).toBe(true);
    expect(g.city.buildings.size).toBe(1);
    expect(g.clock.hour).toBeCloseTo(9.25);
    expect(g.clock.day).toBe(0);
    expect(r.view).toEqual({ a: 1 });
  });

  it("migration does not change its input", () => {
    const raw = { v: 1, x: 1 };
    const m = migrateSave(raw);
    expect(m.ok).toBe(true);
    expect(raw).toEqual({ v: 1, x: 1 });
  });

  it("a save from a newer game is refused with a clear message and changes nothing", () => {
    const g = new Game();
    const s = findGrass(g.city, 1, 1);
    g.city.place("house", s.x, s.z, 0);
    const store = new MemoryStore();
    store.setItem(SAVE_KEY, JSON.stringify({ ...JSON.parse(v1Save(g)), v: 99 }));
    const r = g.loadFrom(store);
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/newer/);
    expect(g.city.buildings.size).toBe(1);
  });

  it("day counter and system blocks round-trip; a missing or damaged block falls back to defaults", () => {
    const g = new Game();
    const c = new Counter();
    g.systems.push(c);
    c.n = 7;
    g.clock.day = 41;
    const store = new MemoryStore();
    g.saveTo(store);
    const g2 = new Game();
    const c2 = new Counter();
    g2.systems.push(c2);
    expect(g2.loadFrom(store).ok).toBe(true);
    expect(c2.n).toBe(7);
    expect(g2.clock.day).toBe(41);
    const raw = JSON.parse(store.getItem(SAVE_KEY)!);
    raw.ext.counter = "garbage";
    store.setItem(SAVE_KEY, JSON.stringify(raw));
    expect(g2.loadFrom(store).ok).toBe(true);
    expect(c2.n).toBe(0);
  });

  it("the clock counts days and day of year wraps", () => {
    const g = new Game();
    g.clock.setHour(23.9);
    g.clock.speedIndex = 3;
    for (let i = 0; i < 100; i++) g.clock.update(0.1);
    expect(g.clock.day).toBe(1);
    g.clock.setDayOfYear(10);
    expect(g.clock.dayOfYear).toBe(10);
  });
});
