import { describe, expect, it } from "vitest";
import { BLUEPRINT_FORMAT, parseBlueprint, rotateBlueprint } from "../../src/game/blueprint";
import { CATALOG } from "../../src/game/catalog";
import { Game, ROAD_COST } from "../../src/game/game";
import { findGrass } from "./helpers";

/** A small block: a road along the south edge, two houses and an apartment facing it, a tree and a homes zone. */
function block(g: Game) {
  const s = findGrass(g.city, 40, 12);
  g.sim.money = 1e6;
  expect(g.placeRoad(s.x, s.z + 3, s.x + 7, s.z + 3).ok).toBe(true);
  expect(g.placeBuilding("house", s.x, s.z + 2, 0).ok).toBe(true);
  expect(g.placeBuilding("house", s.x + 1, s.z + 2, 0).ok).toBe(true);
  expect(g.city.place("apartment", s.x + 3, s.z + 1, 0).ok).toBe(true);
  g.city.placeTree(s.x + 6, s.z);
  g.zone(1, s.x, s.z, s.x + 1, s.z + 1);
  return s;
}

describe("area copy and blueprints", () => {
  it("copies roads, whole buildings, trees and zones, and pastes them all or nothing with one undo step", () => {
    const g = new Game();
    const s = block(g);
    const bp = g.copyArea(s.x, s.z, s.x + 7, s.z + 3)!;
    expect(bp.w).toBe(8);
    expect(bp.d).toBe(4);
    expect(bp.roads.length).toBe(8);
    expect(bp.buildings.length).toBe(3);
    expect(bp.trees.length).toBe(1);
    expect(bp.zones.length).toBeGreaterThan(0);

    const t = findGrass(g.city, 10, 10, s.x + 20, s.z);
    const check = g.checkPaste(bp, t.x, t.z);
    expect(check.ok, check.message).toBe(true);
    expect(check.cost).toBe(8 * ROAD_COST.road + 2 * CATALOG.house.cost + CATALOG.apartment.cost);
    const before = g.city.buildings.size;
    const money = g.sim.money;
    const r = g.pasteBlueprint(bp, t.x, t.z);
    expect(r.ok, r.message).toBe(true);
    expect(g.city.buildings.size).toBe(before + 3);
    expect(g.sim.money).toBe(money - check.cost);
    expect(g.city.isRoad(t.x + 4, t.z + 3)).toBe(true);
    expect(g.city.buildingAt(t.x + 3, t.z + 1)?.kind).toBe("apartment");

    // Pasting over itself is refused and changes nothing.
    const again = g.pasteBlueprint(bp, t.x, t.z);
    expect(again.ok).toBe(false);
    expect(g.city.buildings.size).toBe(before + 3);

    g.undo();
    expect(g.city.buildings.size).toBe(before);
    expect(g.city.isRoad(t.x + 4, t.z + 3)).toBe(false);
    expect(g.sim.money).toBe(money);
  });

  it("partly covered buildings and your own house are left out", () => {
    const g = new Game();
    const s = block(g);
    const bp = g.copyArea(s.x, s.z, s.x + 3, s.z + 3)!; // cuts the apartment (x+3..x+4) in half
    expect(bp.buildings.map((b) => b[0])).toEqual(["house", "house"]);
  });

  it("rotating four times gives the same blueprint; one turn swaps the size and keeps buildings facing the road", () => {
    const g = new Game();
    const s = block(g);
    const bp = g.copyArea(s.x, s.z, s.x + 7, s.z + 3)!;
    const r4 = rotateBlueprint(bp, 4);
    expect(r4).toEqual(bp);
    expect(rotateBlueprint(rotateBlueprint(bp, 1), 3)).toEqual(bp);
    const r1 = rotateBlueprint(bp, 1);
    expect(r1.w).toBe(4);
    expect(r1.d).toBe(8);
    // Paste the turned block and check every building still has road in front of it.
    const t = findGrass(g.city, 10, 10, s.x + 20, s.z);
    const res = g.pasteBlueprint(r1, t.x, t.z);
    expect(res.ok, res.message).toBe(true);
    for (const [kind, dx, dz, rot] of r1.buildings) {
      const b = g.city.buildingAt(t.x + dx, t.z + dz)!;
      expect(b.kind).toBe(kind);
      expect(b.rot).toBe(rot);
      // rot 3 faces west (-x): the column left of the footprint must be road.
      expect(rot).toBe(3);
      expect(g.city.isRoad(b.x - 1, b.z)).toBe(true);
    }
  });

  it("blueprint files are validated and survive a round trip", () => {
    const g = new Game();
    const s = block(g);
    const bp = g.copyArea(s.x, s.z, s.x + 7, s.z + 3, "Corner block")!;
    const back = parseBlueprint(JSON.stringify(bp));
    expect(back.ok).toBe(true);
    if (back.ok) expect(back.bp).toEqual(bp);
    expect(parseBlueprint("not json").ok).toBe(false);
    expect(parseBlueprint({ format: "other" }).ok).toBe(false);
    expect(parseBlueprint({ ...bp, v: 2 }).ok).toBe(false);
    expect(parseBlueprint({ ...bp, w: 1000 }).ok).toBe(false);
    expect(parseBlueprint({ ...bp, buildings: [["myhouse", 0, 0, 0, 0]] }).ok).toBe(false);
    expect(parseBlueprint({ ...bp, buildings: [["apartment", 7, 3, 0, 0]] }).ok).toBe(false); // sticks out
    expect(parseBlueprint({ ...bp, roads: [[0, 0, 9]] }).ok).toBe(false);
    expect(parseBlueprint({ format: BLUEPRINT_FORMAT, v: 1, w: 2, d: 2, buildings: [] }).ok).toBe(true);
  });

  it("the cost preview refuses when money is short", () => {
    const g = new Game();
    const s = block(g);
    const bp = g.copyArea(s.x, s.z, s.x + 7, s.z + 3)!;
    g.sim.money = 100;
    const t = findGrass(g.city, 10, 10, s.x + 20, s.z);
    const c = g.checkPaste(bp, t.x, t.z);
    expect(c.ok).toBe(false);
    expect(c.message).toMatch(/Not enough money/);
  });
});
