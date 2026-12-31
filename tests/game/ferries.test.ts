import { describe, expect, it } from "vitest";
import type { City } from "../../src/game/city";
import { pointAt, shoreDistance, waterRoute } from "../../src/game/ferries";
import { Game } from "../../src/game/game";
import { Tile, isWater } from "../../src/game/terrain";

/** A bare map for the router: all grass, with water painted in by `paint`. */
function map(size: number, paint: (x: number, z: number) => boolean): City {
  const tiles = new Uint8Array(size * size).fill(Tile.Grass);
  for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) if (paint(x, z)) tiles[z * size + x] = Tile.River;
  return { size, terrain: { size, tiles } } as unknown as City;
}

function onWater(c: City, pts: [number, number][]): boolean {
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    for (let t = 0; t <= 1; t += 0.05) {
      const x = Math.floor(ax + (bx - ax) * t), z = Math.floor(az + (bz - az) * t);
      if (!isWater(c.terrain.tiles[z * c.size + x])) return false;
    }
  }
  return true;
}

describe("ferry routes (phase 4, L4)", () => {
  it("cross a lake through open water instead of along the bank", () => {
    // A 40 x 40 lake; the docks are on the north bank, 30 tiles apart.
    const c = map(64, (x, z) => x >= 12 && x < 52 && z >= 12 && z < 52);
    const shore = shoreDistance(c);
    const from = 12 * 64 + 16, to = 12 * 64 + 46;
    const r = waterRoute(c, shore, from, to);
    expect(r).not.toBeNull();
    const pts = r!.pts;
    expect(onWater(c, pts)).toBe(true);
    const inner = pts.slice(3, -3);
    const nearBank = inner.filter(([x, z]) => shore[Math.floor(z) * 64 + Math.floor(x)] <= 1).length;
    expect(nearBank).toBe(0);
    // Every point after leaving the dock is at least two tiles from the bank.
    expect(inner.every(([x, z]) => shore[Math.floor(z) * 64 + Math.floor(x)] >= 2)).toBe(true);
    // And the route is not a long detour: under 1.4x the straight distance.
    expect(r!.len).toBeLessThan(30 * 1.4);
  });

  it("follow a narrow channel and keep to its middle", () => {
    // A three-tile channel with a right-angle bend.
    const c = map(48, (x, z) => (z >= 10 && z < 13 && x >= 4 && x < 40) || (x >= 37 && x < 40 && z >= 10 && z < 44));
    const shore = shoreDistance(c);
    const r = waterRoute(c, shore, 11 * 48 + 4, 43 * 48 + 38);
    expect(r).not.toBeNull();
    expect(onWater(c, r!.pts)).toBe(true);
    const mid = r!.pts.slice(2, -2).filter(([x, z]) => shore[Math.floor(z) * 48 + Math.floor(x)] >= 2).length;
    expect(mid / (r!.pts.length - 4)).toBeGreaterThan(0.7);
  });

  it("long winding routes (over the old 600-tile limit) are served and stay on water", () => {
    // A serpentine river: 15 runs of 60 tiles joined at alternate ends.
    const size = 80;
    const c = map(size, (x, z) => {
      if (x < 4 || x >= 76 || z < 2 || z >= 78) return false;
      const band = Math.floor((z - 2) / 5), inBand = (z - 2) % 5;
      if (inBand < 3) return true;
      return band % 2 === 0 ? x >= 72 : x < 8;
    });
    const shore = shoreDistance(c);
    const from = 3 * size + 5, to = 77 * size + 40;
    expect(isWater(c.terrain.tiles[to])).toBe(true);
    const r = waterRoute(c, shore, from, to);
    expect(r).not.toBeNull();
    expect(r!.len).toBeGreaterThan(600);
    expect(onWater(c, r!.pts)).toBe(true);
  });

  it("on the generated map, routes between far-apart docks are found quickly and ferries keep a short trip time", () => {
    const g = new Game();
    const c = g.city;
    // Two water tiles beside land, far apart on the same (sea) water.
    const docks: number[] = [];
    for (const [x0, z0] of [[0, 255], [255, 255]] as const) {
      let best = -1, bd = Infinity;
      for (let z = 0; z < c.size; z++)
        for (let x = 0; x < c.size; x++) {
          if (!isWater(c.tile(x, z)) || ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => c.inBounds(x + dx, z + dz) && !isWater(c.tile(x + dx, z + dz)))) continue;
          const d = Math.hypot(x - x0, z - z0);
          if (d < bd) (bd = d), (best = c.index(x, z));
        }
      docks.push(best);
    }
    const t0 = performance.now();
    const r = g.ferries.route(docks[0], docks[1]);
    const ms = performance.now() - t0;
    expect(r).not.toBeNull();
    expect(onWater(c, r!.pts)).toBe(true);
    expect(ms).toBeLessThan(400);
    // Reverse lookups come from the cache.
    const t1 = performance.now();
    const back = g.ferries.route(docks[1], docks[0]);
    expect(performance.now() - t1).toBeLessThan(20);
    expect(back!.len).toBeCloseTo(r!.len, 3);
    expect(pointAt(back!, 0)[0]).toBeCloseTo(r!.pts[r!.pts.length - 1][0], 5);
  });

  it("different waters have no route", () => {
    const c = map(32, (x) => x < 8 || x > 20);
    expect(waterRoute(c, shoreDistance(c), 5 * 32 + 2, 5 * 32 + 25)).toBeNull();
  });
});
