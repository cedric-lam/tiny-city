import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { LEVEL_H } from "../../src/game/relief";
import { MemoryStore, findGrass } from "./helpers";

describe("hills and retaining walls", () => {
  it("raise makes a plateau with slopes at its edge; buildings need level ground and stand at their level", () => {
    const g = new Game();
    g.sim.money = 1e6;
    const s = findGrass(g.city, 16, 16);
    const money = g.sim.money;
    expect(g.terraformArea("raise", s.x + 4, s.z + 4, s.x + 9, s.z + 9).ok).toBe(true);
    expect(g.sim.money).toBe(money - 36 * 40);
    const R = g.city.relief;
    expect(R.hasRelief).toBe(true);
    expect(R.level(s.x + 6, s.z + 6)).toBe(1);
    // Inside: flat at one level. Edge: a slope down to the half level.
    expect(g.city.groundY(s.x + 6.5, s.z + 6.5)).toBeCloseTo(LEVEL_H);
    const edge = R.tileCorners(s.x + 4, s.z + 6);
    expect(edge[0]).toBeCloseTo(LEVEL_H / 2);
    expect(edge[1]).toBeCloseTo(LEVEL_H);
    // A house on the plateau stands at its level; a 2x2 across the edge is refused.
    expect(g.city.place("house", s.x + 6, s.z + 6, 0).ok).toBe(true);
    expect(g.city.levelY(s.x + 6, s.z + 6)).toBeCloseTo(LEVEL_H);
    expect(g.city.place("apartment", s.x + 3, s.z + 6, 0).message).toMatch(/not level/);
    // Far away the map is untouched.
    expect(g.city.groundY(s.x + 15.5, s.z + 15.5)).toBe(0);
  });

  it("roads climb one level per tile as ramps; steeper refused; held flat with walls when twisted", () => {
    const g = new Game();
    g.sim.money = 1e6;
    const s = findGrass(g.city, 20, 8);
    g.terraformArea("raise", s.x + 8, s.z, s.x + 19, s.z + 7);
    g.terraformArea("raise", s.x + 12, s.z, s.x + 19, s.z + 7);
    expect(g.city.relief.level(s.x + 14, s.z + 3)).toBe(2);
    // A road from level 0 up to level 2 over the two steps: fine.
    expect(g.placeRoad(s.x + 2, s.z + 3, s.x + 16, s.z + 3).ok).toBe(true);
    // The ramp tile at the first step is sloped along the road, not twisted.
    const c = g.city.relief.tileCorners(s.x + 8, s.z + 3);
    expect(c[0]).toBeCloseTo(c[3]);
    expect(c[1]).toBeCloseTo(c[2]);
    expect(c[1] - c[0]).toBeGreaterThan(0);
    // Make a two-level jump between neighbours: a path across it is refused.
    g.terraformArea("raise", s.x + 5, s.z + 6, s.x + 5, s.z + 6);
    g.terraformArea("raise", s.x + 5, s.z + 6, s.x + 5, s.z + 6);
    expect(g.placePath(s.x + 4, s.z + 6, s.x + 6, s.z + 6).message).toMatch(/Too steep/);
  });

  it("walls hold a tile flat; lower, level and smooth work; undo, save and load keep everything; old saves have none", () => {
    const g = new Game();
    g.sim.money = 1e6;
    const s = findGrass(g.city, 12, 12);
    g.terraformArea("raise", s.x + 3, s.z + 3, s.x + 8, s.z + 8);
    g.terraformArea("raise", s.x + 3, s.z + 3, s.x + 8, s.z + 8);
    expect(g.terraformArea("wall", s.x + 3, s.z + 3, s.x + 8, s.z + 3).ok).toBe(true);
    const w = g.city.relief.tileCorners(s.x + 5, s.z + 3);
    expect(w.every((v) => Math.abs(v - 2 * LEVEL_H) < 1e-6)).toBe(true);
    g.terraformArea("smooth", s.x + 2, s.z + 2, s.x + 9, s.z + 9);
    g.terraformArea("level", s.x + 6, s.z + 6, s.x + 7, s.z + 7);
    g.terraformArea("lower", s.x + 6, s.z + 6, s.x + 6, s.z + 6);
    const before = Array.from(g.city.relief.elev);
    const store = new MemoryStore();
    g.saveTo(store);
    const g2 = new Game();
    expect(g2.loadFrom(store).ok).toBe(true);
    expect(Array.from(g2.city.relief.elev)).toEqual(before);
    expect(g2.city.relief.walls[g2.city.index(s.x + 5, s.z + 3)]).toBe(1);
    // Undo all the way: flat again.
    for (let i = 0; i < 6; i++) g.undo();
    expect(g.city.relief.hasRelief).toBe(false);
    expect(g.city.groundY(s.x + 5.5, s.z + 5.5)).toBe(0);
    // Old save without levels.
    const raw = JSON.parse([...store.data.values()].find((v) => v.startsWith("{"))!);
    delete raw.ext.terrain;
    const g3 = new Game();
    expect(g3.importText(JSON.stringify(raw)).ok).toBe(true);
    expect(g3.city.relief.hasRelief).toBe(false);
  });

  it("the player cannot walk up a wall but can walk up a slope; dig only on low ground", () => {
    const g = new Game();
    g.sim.money = 1e6;
    const s = findGrass(g.city, 12, 6);
    g.terraformArea("raise", s.x + 6, s.z, s.x + 11, s.z + 5);
    g.terraformArea("raise", s.x + 6, s.z, s.x + 11, s.z + 5);
    expect(g.terraformArea("dig", s.x + 8, s.z + 2, s.x + 8, s.z + 2).message).toMatch(/low ground/);
    g.player.enter(s.x + 2.5, s.z + 2.5);
    g.player.x = s.x + 2.5;
    g.player.z = s.z + 2.5;
    for (let i = 0; i < 80; i++) g.player.move(1, 0, 0.05);
    expect(g.player.x).toBeGreaterThan(s.x + 7); // the slope is walkable
    g.terraformArea("wall", s.x + 6, s.z, s.x + 6, s.z + 5);
    g.player.x = s.x + 2.5;
    for (let i = 0; i < 80; i++) g.player.move(1, 0, 0.05);
    expect(g.player.x).toBeLessThan(s.x + 6.1); // the wall is not
  });
});
