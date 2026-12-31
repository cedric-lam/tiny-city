import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { Tile, isWater } from "../../src/game/terrain";
import { MemoryStore, findGrass } from "./helpers";

describe("terrain tools", () => {
  it("dig a pond, fill it back, with costs, undo and flat grass around", () => {
    const g = new Game();
    g.sim.money = 1e5;
    const s = findGrass(g.city, 8, 8);
    const money = g.sim.money;
    const r = g.terraformArea("dig", s.x + 2, s.z + 2, s.x + 4, s.z + 4);
    expect(r.ok, r.message).toBe(true);
    expect(isWater(g.city.tile(s.x + 3, s.z + 3))).toBe(true);
    expect(g.sim.money).toBe(money - 9 * 60);
    // The middle corners dip; grass corners stay at 0, so the grass next to it is still buildable.
    const w = g.city.size + 1;
    expect(g.city.terrain.heights[(s.z + 3) * w + s.x + 3]).toBeLessThan(-0.4);
    expect(g.city.terrain.heights[(s.z + 2) * w + s.x + 2]).toBe(0);
    expect(g.city.place("house", s.x + 1, s.z + 1, 0).ok).toBe(true);
    expect(g.city.place("house", s.x + 3, s.z + 3, 0).ok).toBe(false);
    // Rail may cross the new water as a bridge; a road needs the bridge tool.
    expect(g.city.checkRoad([[s.x + 3, s.z + 3]]).ok).toBe(false);
    g.undo();
    expect(g.city.tile(s.x + 3, s.z + 3)).toBe(Tile.Grass);
    g.undo();
    expect(g.city.tile(s.x + 3, s.z + 3)).toBe(Tile.Grass);
    expect(g.sim.money).toBe(money);
  });

  it("fill water into land; buildings on filled land survive a save and load", () => {
    const g = new Game();
    g.sim.money = 1e6;
    // A river tile with grass beside it.
    let spot: [number, number] | null = null;
    for (let z = 60; z < 200 && !spot; z++) for (let x = 40; x < 200 && !spot; x++) if (g.city.tile(x, z) === Tile.River && g.city.tile(x - 1, z) === Tile.Grass) spot = [x, z];
    const [x, z] = spot!;
    expect(g.terraformArea("fill", x, z, x + 1, z + 1).ok).toBe(true);
    expect(g.city.tile(x, z)).toBe(Tile.Grass);
    expect(g.city.place("house", x, z, 0).ok).toBe(true);
    const store = new MemoryStore();
    g.saveTo(store);
    const g2 = new Game();
    expect(g2.loadFrom(store).ok).toBe(true);
    expect(g2.city.tile(x, z)).toBe(Tile.Grass);
    expect(g2.city.buildingAt(x, z)?.kind).toBe("house");
    // A new city brings the river back.
    g2.newCity();
    expect(g2.city.tile(x, z)).toBe(Tile.River);
  });

  it("refuses oversize areas and leaves roads alone", () => {
    const g = new Game();
    g.sim.money = 1e6;
    const s = findGrass(g.city, 10, 4);
    expect(g.terraformArea("dig", s.x, s.z, s.x + 40, s.z).ok).toBe(false);
    g.placeRoad(s.x, s.z + 1, s.x + 5, s.z + 1);
    g.terraformArea("dig", s.x, s.z, s.x + 5, s.z + 2);
    expect(g.city.isRoad(s.x + 2, s.z + 1)).toBe(true);
    expect(g.city.tile(s.x + 2, s.z + 1)).toBe(Tile.Grass);
    expect(isWater(g.city.tile(s.x + 2, s.z))).toBe(true);
    // Damaged block: ignored.
    const store = new MemoryStore();
    g.saveTo(store);
    const raw = JSON.parse([...store.data.values()][0]);
    raw.ext.terrain = { edits: [[-5, 1], [0, 99], "x"] };
    const g2 = new Game();
    expect(g2.importText(JSON.stringify(raw)).ok).toBe(true);
    expect(g2.terraform.edits.size).toBe(0);
  });
});
