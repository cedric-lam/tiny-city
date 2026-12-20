import { describe, expect, it } from "vitest";
import { CAR } from "../../src/game/traffic";
import { Game } from "../../src/game/game";
import { Tile } from "../../src/game/terrain";

describe("terrain", () => {
  it("has sea, river, beach, grass and mountains, and is the same every time", () => {
    const a = new Game().city.terrain;
    const b = new Game().city.terrain;
    expect(Array.from(a.tiles)).toEqual(Array.from(b.tiles));
    const counts = [0, 0, 0, 0, 0];
    for (const t of a.tiles) counts[t]++;
    for (const t of [Tile.Sea, Tile.River, Tile.Beach, Tile.Grass, Tile.Mountain]) expect(counts[t]).toBeGreaterThan(300);
    // Buildable land is flat.
    const w = a.size + 1;
    for (let i = 0; i < a.tiles.length; i++) {
      if (a.tiles[i] !== Tile.Grass) continue;
      const x = i % a.size, z = Math.floor(i / a.size);
      expect(a.heights[z * w + x]).toBe(0);
    }
  });
});

describe("auto-grow", () => {
  it("grows a large city with roads, bridges and many kinds, deterministically", () => {
    const run = () => {
      const g = new Game();
      g.toggleAutoGrow();
      let steps = 0;
      while (g.autoGrowing && steps++ < 5000) g.update(0.05);
      return g;
    };
    const g = run();
    const s = g.city.stats();
    expect(s.buildings).toBeGreaterThan(3000);
    expect(s.bridges).toBeGreaterThan(10);
    const kinds = new Set([...g.city.buildings.values()].map((b) => b.kind));
    for (const k of ["house", "apartment", "office", "cafe", "bakery", "grocery", "bookshop", "park", "bank", "museum"]) expect(kinds.has(k as never), k).toBe(true);
    expect(run().city.stats()).toEqual(s);
  });
});

describe("traffic", () => {
  it("cars and walkers spawn on roads and always stay on them", () => {
    const g = new Game();
    g.toggleAutoGrow();
    for (let i = 0; i < 60; i++) g.update(0.05);
    g.toggleAutoGrow();
    for (let i = 0; i < 300; i++) {
      g.update(1 / 30);
      for (const a of g.traffic.agents) expect(g.city.isRoad(a.tx, a.tz)).toBe(true);
    }
    expect(g.traffic.count(CAR)).toBeGreaterThan(10);
    // Removing roads removes the agents on them.
    g.city.bulldoze(0, 0, 255, 255);
    g.update(0.016);
    expect(g.traffic.agents.length).toBe(0);
  });
});
