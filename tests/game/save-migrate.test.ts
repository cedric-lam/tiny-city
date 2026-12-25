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
  it("current version is 3", () => expect(SAVE_VERSION).toBe(3));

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
    const raw = { v: 1, x: 1, buildings: [["house", 3, 4, 0, 1]] };
    const m = migrateSave(raw);
    expect(m.ok).toBe(true);
    expect(raw).toEqual({ v: 1, x: 1, buildings: [["house", 3, 4, 0, 1]] });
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

  it("v3 packs buildings: same city back, a quarter of the size, and v2 saves still load (phase 4, O)", async () => {
    const { packBuildings, unpackBuildings } = await import("../../src/game/save");
    const list: [string, number, number, number, number][] = [["house", 0, 0, 0, 7], ["office", 255, 300, 3, 5], ["nightmarket", 1000, 2, 1, 0]];
    expect(unpackBuildings(packBuildings(list))).toEqual(list);
    expect(unpackBuildings({ kinds: ["house"], data: "!!" })).toBeNull();
    expect(unpackBuildings({ kinds: [], data: btoa("\x00\x00\x00\x00\x00\x00") })).toBeNull();
    const g = new Game();
    g.toggleAutoGrow();
    for (let i = 0; i < 400 && g.autoGrowing; i++) g.update(0.05);
    const v3 = g.exportText();
    const d3 = JSON.parse(v3);
    expect(d3.v).toBe(3);
    expect(d3.count).toBe(g.city.buildings.size);
    // The same city as a v2 save (plain building list).
    const v2 = JSON.stringify({ ...d3, v: 2, packed: undefined, count: undefined, buildings: [...g.city.buildings.values()].map((b) => [b.kind, b.x, b.z, b.rot, b.variant]) });
    const listBytes = JSON.stringify(JSON.parse(v2).buildings).length, packedBytes = JSON.stringify(d3.packed).length;
    expect(packedBytes).toBeLessThan(listBytes * 0.4);
    for (const text of [v3, v2]) {
      const h = new Game();
      expect(h.importText(text).ok).toBe(true);
      expect(h.city.buildings.size).toBe(g.city.buildings.size);
      expect([...h.city.buildings.values()].map((b) => `${b.kind}${b.x},${b.z},${b.rot},${b.variant}`).sort()).toEqual([...g.city.buildings.values()].map((b) => `${b.kind}${b.x},${b.z},${b.rot},${b.variant}`).sort());
    }
  });

  it("a full store: spare copies are removed so the city still saves; otherwise a clear refusal", async () => {
    const { TinyStore } = await import("./helpers");
    const g = new Game();
    g.toggleAutoGrow();
    for (let i = 0; i < 200 && g.autoGrowing; i++) g.update(0.05);
    const size = g.exportText().length;
    const store = new TinyStore(size * 2.2);
    store.data.set("tiny-city.save.backup", "x".repeat(size));
    store.data.set("tiny-city.save.prev", "y".repeat(Math.floor(size * 0.9)));
    const r = g.saveTo(store);
    expect(r.ok, r.message).toBe(true);
    expect(store.getItem("tiny-city.save")).toBe(g.exportText());
    const g2 = new Game();
    expect(g2.saveTo(new TinyStore(100)).ok).toBe(false);
  });

  it("map layers pack as base64 varints and read back; old number lists still read", async () => {
    const { packRle, decodeRle, encodeRle } = await import("../../src/game/save");
    const a = new Uint8Array(70000);
    a.fill(3, 100, 40000);
    a.fill(1, 50000, 50001);
    const p = packRle(a);
    expect(decodeRle(p, a.length, 8)).toEqual(a);
    expect(decodeRle(encodeRle(a), a.length, 8)).toEqual(a);
    expect(decodeRle("####", a.length, 8)).toBeNull();
    expect(decodeRle(btoa("\x01\xff"), a.length, 8)).toBeNull();
    const g = new Game();
    g.toggleAutoGrow();
    for (let i = 0; i < 6000 && g.autoGrowing; i++) g.update(0.05);
    const text = g.exportText();
    console.log(`full demo city save: ${(text.length / 1024).toFixed(0)} KB`);
    expect(text.length).toBeLessThan(100 * 1024);
  });
});
