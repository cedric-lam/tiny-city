import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { Tile, isWater } from "../../src/game/terrain";
import { findGrass } from "./helpers";

/** Grass tiles on the shore (water to the east), at least `gap` tiles apart along z. */
function shoreSpots(g: Game, n: number, gap: number): [number, number][] {
  const out: [number, number][] = [];
  for (let z = 60; z < 220 && out.length < n; z++)
    for (let x = 40; x < 220; x++) {
      if (g.city.tile(x, z) !== Tile.Grass || g.city.tile(x + 1, z) !== Tile.Grass || !isWater(g.city.tile(x + 2, z))) continue;
      if (g.city.tile(x, z - 1) === Tile.Grass && out.every(([, oz]) => Math.abs(oz - z) >= gap)) out.push([x, z]);
      break;
    }
  return out;
}

describe("waterfront and landmarks", () => {
  it("piers and the harbour must stand by the water; the TV tower is one per city", () => {
    const g = new Game();
    const inland = findGrass(g.city, 6, 6);
    expect(g.city.place("pier", inland.x + 2, inland.z + 2, 0).ok).toBe(false);
    const [[x, z]] = shoreSpots(g, 1, 1);
    expect(g.city.place("pier", x, z, 0).ok).toBe(true);
    expect(g.city.place("tvtower", inland.x, inland.z, 0).ok).toBe(true);
    const other = findGrass(g.city, 4, 4, inland.x + 10, inland.z);
    expect(g.city.place("tvtower", other.x, other.z, 0).message).toMatch(/already has/);
    expect(g.city.place("temple", other.x, other.z, 0).ok).toBe(true);
  });

  it("two piers on the same water get ferries that travel between them", () => {
    const g = new Game();
    const spots = shoreSpots(g, 2, 12);
    expect(spots.length).toBe(2);
    for (const [x, z] of spots) expect(g.city.place("pier", x, z, 0).ok).toBe(true);
    g.update(0.05);
    expect(g.ferries.count).toBeGreaterThan(0);
    const start = { ...g.ferries.boats[0] };
    for (let i = 0; i < 200; i++) g.update(0.05);
    const b = g.ferries.boats[0];
    expect(Math.hypot(b.x - start.x, b.z - start.z)).toBeGreaterThan(1);
    expect(isWater(g.city.tile(Math.floor(b.x), Math.floor(b.z)))).toBe(true);
  });
});

describe("business hours", () => {
  it("open and closed by hour, weekend and rest day", async () => {
    const { isOpen } = await import("../../src/game/hours");
    expect(isOpen("cafe", 8, 0)).toBe(true);
    expect(isOpen("cafe", 22, 0)).toBe(false);
    expect(isOpen("office", 10, 2)).toBe(true);
    expect(isOpen("office", 10, 5)).toBe(false);
    expect(isOpen("bakery", 10, 1)).toBe(false);
    expect(isOpen("museum", 10, 0)).toBe(false);
    expect(isOpen("park", 3, 6)).toBe(true);
  });
});
