import { describe, expect, it } from "vitest";
import { SAVE_KEY } from "../../src/game/config";
import { Game } from "../../src/game/game";
import { decodeRle, encodeRle } from "../../src/game/save";
import { MemoryStore, findGrass } from "./helpers";

const snapshot = (g: Game) =>
  JSON.stringify({
    b: [...g.city.buildings.values()].map((b) => [b.kind, b.x, b.z, b.rot, b.variant, b.w, b.d]),
    r: Array.from(g.city.roads).join(""),
    t: Array.from(g.city.trees).join(""),
    l: g.city.myHouseLevel,
  });

describe("save and load", () => {
  it("run-length encoding round-trips", () => {
    const a = new Uint8Array([0, 0, 0, 1, 1, 2, 0, 0]);
    expect(Array.from(decodeRle(encodeRle(a), a.length, 2)!)).toEqual(Array.from(a));
    expect(decodeRle([0, 3], 8, 2)).toBeNull();
  });

  it("a saved city loads back exactly, including my house level and time", () => {
    const g = new Game();
    const s = findGrass(g.city, 8, 8);
    g.city.place("myhouse", s.x, s.z, 0);
    g.expandMyHouse();
    g.city.place("bakery", s.x + 5, s.z, 1);
    g.placeRoad(s.x, s.z + 4, s.x + 7, s.z + 4);
    g.placeTree(s.x + 6, s.z + 6);
    g.clock.setHour(3.5);
    const store = new MemoryStore();
    expect(g.saveTo(store, { target: [1, 2, 3] }).ok).toBe(true);
    const before = snapshot(g);

    const g2 = new Game();
    const r = g2.loadFrom(store);
    expect(r.ok, r.message).toBe(true);
    expect(snapshot(g2)).toBe(before);
    expect(g2.city.myHouse).toBeDefined();
    expect(g2.clock.hour).toBeCloseTo(3.5);
    expect(r.view).toEqual({ target: [1, 2, 3] });
  });

  it("a full auto-grown city fits comfortably in localStorage", () => {
    const g = new Game();
    g.toggleAutoGrow();
    while (g.autoGrowing) g.update(0.05);
    const store = new MemoryStore();
    g.saveTo(store);
    const size = store.getItem(SAVE_KEY)!.length;
    expect(size).toBeLessThan(1_000_000);
    const g2 = new Game();
    expect(g2.loadFrom(store).ok).toBe(true);
    expect(snapshot(g2)).toBe(snapshot(g));
  });

  it("a damaged save changes nothing", () => {
    const g = new Game();
    const s = findGrass(g.city, 2, 2);
    g.city.place("house", s.x, s.z, 0);
    const store = new MemoryStore();
    store.setItem(SAVE_KEY, "{not json");
    expect(g.loadFrom(store).ok).toBe(false);
    store.setItem(SAVE_KEY, JSON.stringify({ v: 1, seed: g.city.seed, size: g.city.size, roads: [0, 5], trees: [], buildings: [] }));
    expect(g.loadFrom(store).ok).toBe(false);
    expect(g.city.buildings.size).toBe(1);
  });
});
