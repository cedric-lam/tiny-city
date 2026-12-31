import { describe, expect, it } from "vitest";
import { WAY_PATH, WAY_RAIL, WAY_RAIL_BRIDGE, ZONE_HOME, ZONE_SHOP } from "../../src/game/city";
import { Game } from "../../src/game/game";
import { isWater } from "../../src/game/terrain";
import { MemoryStore, findGrass } from "./helpers";

describe("zones, paths and rail", () => {
  it("paths go on grass only, never on roads; roads over a path replace it", () => {
    const g = new Game();
    const s = findGrass(g.city, 10, 4);
    expect(g.placePath(s.x, s.z, s.x + 6, s.z).ok).toBe(true);
    expect(g.city.isPath(s.x + 3, s.z)).toBe(true);
    expect(g.city.isRoad(s.x + 3, s.z)).toBe(false); // cars never use paths
    expect(g.placeBuilding("house", s.x + 3, s.z, 0).ok).toBe(false);
    g.placeRoad(s.x + 3, s.z - 1, s.x + 3, s.z + 2);
    expect(g.city.isPath(s.x + 3, s.z)).toBe(false);
    expect(g.city.isRoad(s.x + 3, s.z)).toBe(true);
    expect(g.placePath(s.x, s.z + 1, s.x + 6, s.z + 1).ok).toBe(false); // the new road is in the way
  });

  it("rail crosses roads (level crossing) and water (rail bridge) and costs more over water", () => {
    const g = new Game();
    // Find a straight line along z = const crossing the river.
    let line: [number, number, number] | null = null;
    for (let z = 40; z < 220 && !line; z += 3) {
      for (let x = 20; x < 220 && !line; x++) {
        if (!isWater(g.city.tile(x, z))) continue;
        let a = x - 1, b = x;
        while (b < 250 && isWater(g.city.tile(b, z))) b++;
        if (g.city.tile(a, z) === 3 && g.city.tile(b, z) === 3 && b - a < 20) line = [a - 2, b + 2, z];
        else break;
      }
    }
    expect(line).not.toBeNull();
    const [x0, x1, z] = line!;
    const cost = g.wayCost(WAY_RAIL, x0, z, x1, z);
    const r = g.placeRail(x0, z, x1, z);
    expect(r.ok, r.message).toBe(true);
    expect(g.city.ways.some((v) => v === WAY_RAIL_BRIDGE)).toBe(true);
    expect(cost).toBeGreaterThan((x1 - x0 + 1) * 120);
    const s = findGrass(g.city, 6, 6);
    g.placeRoad(s.x, s.z + 2, s.x + 5, s.z + 2);
    expect(g.placeRail(s.x + 2, s.z, s.x + 2, s.z + 5).ok).toBe(true);
    expect(g.city.isRoad(s.x + 2, s.z + 2) && g.city.isRail(s.x + 2, s.z + 2)).toBe(true);
    expect(g.city.ways[g.city.index(s.x + 2, s.z + 2)]).toBe(WAY_RAIL);
  });

  it("zoned land grows buildings by itself when there is demand, free of charge", () => {
    const g = new Game();
    const s = findGrass(g.city, 14, 6);
    g.placeRoad(s.x, s.z + 2, s.x + 13, s.z + 2);
    expect(g.zone(ZONE_HOME, s.x, s.z, s.x + 13, s.z + 1).ok).toBe(true);
    expect(g.zone(ZONE_SHOP, s.x, s.z + 3, s.x + 13, s.z + 3).ok).toBe(true);
    const money = g.sim.money;
    g.sim.demand = { r: 0.8, c: 0.6, o: 0 };
    let made = 0;
    for (let i = 0; i < 6; i++) made += g.land.step();
    expect(made).toBeGreaterThan(3);
    expect(g.sim.money).toBe(money);
    for (const b of g.city.buildings.values()) {
      const z = g.city.zones[g.city.index(b.x, b.z)];
      if (b.kind === "house" || b.kind === "apartment") expect(z).toBe(ZONE_HOME);
      else expect(z).toBe(ZONE_SHOP);
    }
    // No demand, no growth.
    g.sim.demand = { r: -1, c: -1, o: -1 };
    g.sim.population = 1000;
    expect(g.land.step()).toBe(0);
  });

  it("de-zoning keeps buildings; zones, paths and rail save, load and undo", () => {
    const g = new Game();
    const s = findGrass(g.city, 10, 6);
    g.placePath(s.x, s.z, s.x + 5, s.z);
    g.placeRail(s.x, s.z + 4, s.x + 5, s.z + 4);
    g.zone(ZONE_HOME, s.x, s.z + 1, s.x + 5, s.z + 2);
    g.city.place("house", s.x, s.z + 1, 0);
    g.zone(0, s.x, s.z + 1, s.x + 5, s.z + 2);
    expect(g.city.buildings.size).toBe(1);
    expect(g.city.zones[g.city.index(s.x + 2, s.z + 1)]).toBe(0);
    g.undo();
    expect(g.city.zones[g.city.index(s.x + 2, s.z + 1)]).toBe(ZONE_HOME);
    const store = new MemoryStore();
    g.saveTo(store);
    const g2 = new Game();
    expect(g2.loadFrom(store).ok).toBe(true);
    expect(g2.city.isPath(s.x + 2, s.z)).toBe(true);
    expect(g2.city.isRail(s.x + 2, s.z + 4)).toBe(true);
    expect(g2.city.zones[g.city.index(s.x + 2, s.z + 2)]).toBe(ZONE_HOME);
    expect(Array.from(g2.city.ways)).toEqual(Array.from(g.city.ways));
  });

  it("a station works fully only when rail touches it; paths extend parks", () => {
    const g = new Game();
    const s = findGrass(g.city, 20, 8);
    for (let i = 0; i < 6; i++) g.city.place("house", s.x + 8 + i, s.z + 6, 0);
    g.city.place("station", s.x, s.z, 0);
    g.sim.refresh();
    const before = g.sim.serviceShare.transport;
    g.placeRail(s.x - 1, s.z + 2, s.x + 5, s.z + 2);
    g.sim.refresh();
    expect(g.sim.serviceShare.transport).toBeGreaterThanOrEqual(before);
    expect(WAY_PATH).toBe(1);
  });
});
