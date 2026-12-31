import { describe, expect, it } from "vitest";
import { BUILDING_KINDS, WATERFRONT, NEAR_MOUNTAIN, footprint } from "../../src/game/catalog";
import { Tile } from "../../src/game/terrain";
import { findGrass, newCity } from "./helpers";

describe("placement", () => {
  it("places every kind on empty grass and fills its footprint", () => {
    const city = newCity();
    let z = 60, x0 = 100;
    // Waterfront kinds: waterfront.test.ts; kinds that need the mountains (the hot spring): nature.test.ts.
    const inland = BUILDING_KINDS.filter((k) => !WATERFRONT.has(k) && !NEAR_MOUNTAIN.has(k));
    for (const kind of inland) {
      // A new column of spots when the last one reaches the south of the map (more kinds than fit in one).
      if (z > 200) (z = 60), (x0 += 12);
      const fp = footprint(kind, 0, city.myHouseLevel);
      const spot = findGrass(city, Math.max(5, fp.w + 1), Math.max(5, fp.d + 1), x0, z);
      const r = city.place(kind, spot.x, spot.z, 0);
      expect(r.ok, `${kind}: ${r.message}`).toBe(true);
      const { w, d } = footprint(kind, 0, city.myHouseLevel);
      expect(city.buildingAt(spot.x + w - 1, spot.z + d - 1)?.kind).toBe(kind);
      z = spot.z + Math.max(6, fp.d + 2);
    }
    expect(city.buildings.size).toBe(inland.length);
  });

  it("refuses overlap, water, roads and a second own house", () => {
    const city = newCity();
    const s = findGrass(city, 6, 6);
    expect(city.place("apartment", s.x, s.z, 0).ok).toBe(true);
    expect(city.place("house", s.x + 1, s.z + 1, 0).ok).toBe(false);
    city.placeRoad(city.planRoad(s.x + 3, s.z, s.x + 3, s.z + 3));
    expect(city.place("house", s.x + 3, s.z + 1, 0).message).toMatch(/road/i);
    let water = -1;
    for (let i = 0; i < city.terrain.tiles.length; i++) if (city.terrain.tiles[i] === Tile.River) { water = i; break; }
    expect(city.place("house", water % city.size, Math.floor(water / city.size), 0).ok).toBe(false);
    expect(city.place("myhouse", s.x + 4, s.z + 4, 0).ok).toBe(true);
    expect(city.place("myhouse", s.x, s.z + 4, 0).ok).toBe(false);
  });

  it("rotated footprints swap width and depth", () => {
    const city = newCity();
    const s = findGrass(city, 3, 3);
    city.place("shop_furniture", s.x, s.z, 1);
    expect(city.buildingAt(s.x, s.z + 1)?.kind).toBe("shop_furniture");
    expect(city.buildingAt(s.x + 1, s.z)).toBeUndefined();
  });

  it("faces the nearest road automatically", () => {
    const city = newCity();
    const s = findGrass(city, 3, 3);
    city.placeRoad(city.planRoad(s.x, s.z + 1, s.x + 2, s.z + 1));
    expect(city.bestFacing("house", s.x + 1, s.z, 0)).toBe(0);
    expect(city.bestFacing("house", s.x + 1, s.z + 2, 0)).toBe(2);
  });

  it("clears trees under a new building", () => {
    const city = newCity();
    const s = findGrass(city, 2, 2);
    city.placeTree(s.x, s.z);
    expect(city.trees[city.index(s.x, s.z)]).toBeGreaterThan(0);
    city.place("house", s.x, s.z, 0);
    expect(city.trees[city.index(s.x, s.z)]).toBe(0);
  });
});

describe("roads and bridges", () => {
  it("lays an L-shaped road and refuses water", () => {
    const city = newCity();
    const s = findGrass(city, 6, 6);
    const path = city.planRoad(s.x, s.z, s.x + 5, s.z + 3);
    expect(path.length).toBe(9);
    expect(city.placeRoad(path).ok).toBe(true);
    expect(city.roadMask(s.x + 5, s.z)).toBe(4 | 8);
  });

  it("bridges the river and only where it crosses water", () => {
    const city = newCity();
    // Walk east along a row until we cross the river.
    const z = 130;
    let start = -1;
    let end = -1;
    for (let x = 90; x < 160; x++) {
      if (city.tile(x, z) === Tile.River && start < 0) start = x - 2;
      if (start >= 0 && city.tile(x, z) === Tile.Grass && x > start + 2) { end = x + 1; break; }
    }
    expect(start).toBeGreaterThan(0);
    expect(city.placeRoad(city.planRoad(start, z, end, z)).ok).toBe(false);
    const r = city.placeBridge(city.planBridge(start, z, end, z));
    expect(r.ok, r.message).toBe(true);
    expect(city.roads[city.index(start + 3, z)]).toBe(2);
    expect(city.roads[city.index(start, z)]).toBe(1);
    const s = findGrass(city, 4, 1);
    expect(city.placeBridge(city.planBridge(s.x, s.z, s.x + 3, s.z)).ok).toBe(false);
  });
});

describe("removal", () => {
  it("removes the top thing on a tile, then the next", () => {
    const city = newCity();
    const s = findGrass(city, 3, 3);
    city.placeRoad([[s.x, s.z + 2]]);
    city.place("house", s.x, s.z, 0);
    expect(city.removeAt(s.x, s.z).ok).toBe(true);
    expect(city.buildings.size).toBe(0);
    expect(city.removeAt(s.x, s.z + 2).ok).toBe(true);
    expect(city.isRoad(s.x, s.z + 2)).toBe(false);
    expect(city.removeAt(s.x, s.z).ok).toBe(false);
  });

  it("bulldozes an area but never your own house", () => {
    const city = newCity();
    const s = findGrass(city, 8, 8);
    city.place("myhouse", s.x, s.z, 0);
    city.place("house", s.x + 3, s.z, 0);
    city.place("apartment", s.x + 4, s.z + 3, 0);
    city.placeRoad(city.planRoad(s.x, s.z + 6, s.x + 7, s.z + 6));
    const r = city.bulldoze(s.x, s.z, s.x + 7, s.z + 7);
    expect(r.ok).toBe(true);
    expect(city.buildings.size).toBe(1);
    expect(city.myHouse).toBeDefined();
    expect(city.isRoad(s.x + 2, s.z + 6)).toBe(false);
  });
});

describe("my house", () => {
  it("expands while there is room and stops when blocked", () => {
    const city = newCity();
    const s = findGrass(city, 6, 6);
    city.place("myhouse", s.x, s.z, 0);
    expect(city.expandMyHouse().ok).toBe(true);
    expect(city.myHouse!.w).toBe(3);
    city.place("house", s.x + 3, s.z, 0);
    const r = city.expandMyHouse();
    expect(r.ok).toBe(false);
    expect(city.myHouseLevel).toBe(2);
    city.removeAt(s.x + 3, s.z);
    expect(city.expandMyHouse().ok).toBe(true);
    expect(city.buildingAt(s.x + 3, s.z + 3)?.kind).toBe("myhouse");
  });
});
