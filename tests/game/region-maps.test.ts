// Phase 4, R1: map sizes and styles, tunnels, the container port and the airport.
import { describe, expect, it } from "vitest";
import { City } from "../../src/game/city";
import { districtCentre } from "../../src/game/districts";
import { Game, ROAD_COST } from "../../src/game/game";
import { Tile, isWater } from "../../src/game/terrain";
import { findGrass } from "./helpers";

function share(c: City, t: number): number {
  let n = 0;
  for (const v of c.terrain.tiles) if (v === t) n++;
  return n / c.terrain.tiles.length;
}

describe("map sizes and styles (phase 4, R1)", () => {
  it("islands: mostly sea, land in separate islands, Downtown on land; mainland unchanged", () => {
    const isl = new City(20261220, 256, "islands");
    const main = new City(20261220, 256);
    expect(share(isl, Tile.Sea)).toBeGreaterThan(0.45);
    expect(share(main, Tile.Sea)).toBeLessThan(0.4);
    const [dx, dz] = districtCentre(0, 256);
    expect(isl.tile(dx, dz)).not.toBe(Tile.Sea);
    // The north-east island is cut off from the main island by sea.
    expect(isWater(isl.tile(175, 80)) || isl.tile(175, 80) === Tile.Beach).toBe(true);
    expect(isl.tile(205, 52)).not.toBe(Tile.Sea);
  });

  it("a large map works end to end: building, growth, save and load; a save from another map is refused", () => {
    const g = new Game(7, 384);
    expect(g.city.size).toBe(384);
    const [cx, cz] = districtCentre(0, 384);
    expect([cx, cz]).toEqual([225, 156]);
    g.generateCity(3, { maxBuildings: 400 });
    expect(g.city.buildings.size).toBeGreaterThan(300);
    const text = g.exportText();
    const h = new Game(7, 384);
    expect(h.importText(text).ok).toBe(true);
    expect(h.city.buildings.size).toBe(g.city.buildings.size);
    expect(new Game(7, 256).importText(text).message).toMatch(/different map/);
    expect(new Game(7, 384, "islands").importText(text).message).toMatch(/different map/);
  }, 60_000);

  it("small islands map also generates and grows", () => {
    const g = new Game(5, 192, "islands");
    g.generateCity(1, { maxBuildings: 200 });
    expect(g.city.buildings.size).toBeGreaterThan(50);
  }, 60_000);
});

describe("tunnels, port and airport (phase 4, R1)", () => {
  /** A straight east-west line from grass, through mountains, back to grass. */
  function tunnelLine(c: City): { z: number; x0: number; x1: number; mountains: number } | null {
    for (let z = 10; z < c.size - 10; z++)
      for (let x = 4; x < c.size - 44; x++) {
        if (c.tile(x, z) !== Tile.Grass || c.tile(x + 1, z) !== Tile.Grass || c.tile(x + 2, z) !== Tile.Mountain) continue;
        let m = x + 2;
        while (m < c.size - 3 && c.tile(m, z) === Tile.Mountain) m++;
        const n = m - (x + 2);
        if (n >= 3 && n <= 40 && c.tile(m, z) === Tile.Grass && c.tile(m + 1, z) === Tile.Grass) return { z, x0: x, x1: m + 1, mountains: n };
      }
    return null;
  }

  it("a road through the mountains is a tunnel, priced as one; one ending inside is refused", () => {
    const g = new Game(20261220, 256, "islands");
    const line = tunnelLine(g.city);
    expect(line, "a ridge crossing").not.toBeNull();
    const { z, x0, x1, mountains } = line!;
    const path = g.city.planRoad(x0, z, x1, z);
    expect(g.roadCost(path)).toBe(mountains * ROAD_COST.tunnel + (path.length - mountains) * ROAD_COST.road);
    expect(g.city.placeRoad(g.city.planRoad(x0, z, x0 + 3, z)).message).toMatch(/come out on the other side/);
    const money = g.sim.money;
    expect(g.placeRoad(x0, z, x1, z).ok).toBe(true);
    expect(money - g.sim.money).toBe(mountains * ROAD_COST.tunnel + (path.length - mountains) * ROAD_COST.road);
    expect(g.city.isTunnel(x0 + 3, z)).toBe(true);
    expect(g.city.isTunnel(x0, z)).toBe(false);
  });

  it("the container port stands by the water; the airport is one per city", () => {
    const g = new Game();
    g.setDifficulty("sandbox");
    const inland = findGrass(g.city, 8, 6);
    expect(g.city.place("port", inland.x, inland.z, 0).message).toMatch(/by the water/);
    expect(g.city.place("airport", inland.x, inland.z, 0).ok).toBe(true);
    const other = findGrass(g.city, 8, 6, inland.x + 12, inland.z);
    expect(g.city.place("airport", other.x, other.z, 0).message).toMatch(/already has/);
  });
});
