import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { searchMap } from "../../src/ui/places";
import { findGrass } from "../game/helpers";

describe("map search", () => {
  it("finds districts, coordinates and buildings nearest first", () => {
    const g = new Game();
    expect(searchMap(g, "old", 0, 0).map((h) => h.label)).toContain("Old Town");
    const c = searchMap(g, "150, 104", 0, 0);
    expect(c[0]).toMatchObject({ x: 150, z: 104 });
    expect(searchMap(g, "999, 999", 0, 0).length).toBe(0);
    const a = findGrass(g.city, 2, 2);
    const b = findGrass(g.city, 2, 2, a.x + 40, a.z);
    expect(g.city.place("bakery", a.x, a.z, 0).ok).toBe(true);
    expect(g.city.place("bakery", b.x, b.z, 0).ok).toBe(true);
    const hits = searchMap(g, "bakery", b.x, b.z);
    expect(hits.length).toBe(2);
    expect(hits[0].x).toBeGreaterThan(a.x + 20);
    expect(searchMap(g, "   ", 0, 0)).toEqual([]);
  });
});
