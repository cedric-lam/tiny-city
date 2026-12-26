import { describe, expect, it } from "vitest";
import { CATALOG } from "../../src/game/catalog";
import { Game } from "../../src/game/game";
import { START_MONEY } from "../../src/game/sim";
import { findGrass } from "./helpers";

describe("undo, redo, move", () => {
  it("undo removes a placed building and refunds it; redo puts it back", () => {
    const g = new Game();
    const s = findGrass(g.city, 4, 4);
    expect(g.placeBuilding("bakery", s.x, s.z, 0).ok).toBe(true);
    expect(g.city.buildings.size).toBe(1);
    expect(g.sim.money).toBe(START_MONEY - CATALOG.bakery.cost);
    expect(g.undo().ok).toBe(true);
    expect(g.city.buildings.size).toBe(0);
    expect(g.sim.money).toBe(START_MONEY);
    expect(g.redo().ok).toBe(true);
    expect(g.city.buildings.size).toBe(1);
    expect(g.redo().ok).toBe(false);
  });

  it("undo restores a bulldozed area including roads and trees", () => {
    const g = new Game();
    const s = findGrass(g.city, 10, 10);
    g.placeRoad(s.x, s.z, s.x + 8, s.z);
    g.placeTree(s.x + 2, s.z + 3);
    g.placeBuilding("house", s.x + 4, s.z + 1, 0);
    const before = [Array.from(g.city.roads).join(""), Array.from(g.city.trees).join(""), g.city.buildings.size].join("|");
    g.bulldoze(s.x, s.z, s.x + 9, s.z + 9);
    expect(g.city.buildings.size).toBe(0);
    g.undo();
    expect([Array.from(g.city.roads).join(""), Array.from(g.city.trees).join(""), g.city.buildings.size].join("|")).toBe(before);
  });

  it("failed actions add no undo step; a new action clears redo", () => {
    const g = new Game();
    const s = findGrass(g.city, 4, 4);
    g.placeBuilding("house", s.x, s.z, 0);
    g.placeBuilding("house", s.x, s.z, 0); // occupied
    g.undo();
    expect(g.canUndo).toBe(false);
    expect(g.canRedo).toBe(true);
    g.placeBuilding("cafe", s.x + 2, s.z, 0);
    expect(g.canRedo).toBe(false);
  });

  it("pick up refunds and returns the kind; undo puts it back", () => {
    const g = new Game();
    const s = findGrass(g.city, 4, 4);
    g.placeBuilding("cafe", s.x, s.z, 0);
    const m = g.sim.money;
    const r = g.pickUp(s.x, s.z);
    expect(r.ok).toBe(true);
    expect(r.kind).toBe("cafe");
    expect(g.city.buildings.size).toBe(0);
    expect(g.sim.money).toBe(m + CATALOG.cafe.cost);
    g.undo();
    expect(g.city.buildings.size).toBe(1);
  });
});
