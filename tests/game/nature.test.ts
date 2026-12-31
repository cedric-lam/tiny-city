// Phase 4, V2: Lakeland map style and waterfalls, hot springs near the mountains, nature reserves, hiking
// trails on the mountains, camping with stars and the rare aurora, hot-spring baths.
import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { generateTerrain, Tile, waterfallSpots } from "../../src/game/terrain";
import { BATH_PRICE } from "../../src/game/activities";
import { MemoryStore } from "./helpers";

/** A spot where `kind` fits, as the hover tile placeBuilding takes (the footprint's corner is up-left of it). */
function find(g: Game, kind: Parameters<Game["placeBuilding"]>[0], from = 20, to = 240): [number, number] | null {
  for (let z = from; z < to; z++) for (let x = from; x < to; x++) {
    const a = g.city.anchorFor(kind, x, z, 0);
    if (g.city.canPlace(kind, a.x, a.z, 0).ok) return [x, z];
  }
  return null;
}

describe("nature places (phase 4, V2)", () => {
  it("Lakeland has lakes and waterfalls, the same every time; the mainland map is unchanged", () => {
    const water = (t: ReturnType<typeof generateTerrain>) => t.tiles.filter((x) => x === Tile.River).length;
    const main = generateTerrain(7, 256, "mainland"), lakes = generateTerrain(7, 256, "lakes");
    expect(water(lakes)).toBeGreaterThan(water(main) + 300);
    expect(Array.from(generateTerrain(7, 256, "lakes").tiles)).toEqual(Array.from(lakes.tiles));
    const falls = waterfallSpots(lakes);
    expect(falls.length).toBeGreaterThan(0);
    for (const a of falls) {
      expect(lakes.tiles[a.z * 256 + a.x]).toBe(Tile.River);
      for (const b of falls) if (a !== b) expect(Math.abs(a.x - b.x) + Math.abs(a.z - b.z)).toBeGreaterThanOrEqual(16);
    }
    const g = new Game(7, 256, "lakes");
    expect(g.city.mapStyle).toBe("lakes");
    const store = new MemoryStore();
    expect(g.saveTo(store).ok).toBe(true);
    expect(new Game(7, 256, "lakes").loadFrom(store).ok).toBe(true);
    expect(new Game(7).loadFrom(store).ok).toBe(false);
  });

  it("a hot spring must be near the mountains; a bath costs 200 once a day and counts towards an achievement", () => {
    const g = new Game(7);
    g.setDifficulty("sandbox");
    const far = (() => {
      for (let z = 120; z < 200; z++) for (let x = 120; x < 200; x++) if (g.city.checkArea(x, z, 2, 2).ok) {
        // (x, z) is the hover tile; the 2x2 footprint starts there too.
        let hills = false;
        for (let dz = -3; dz < 5; dz++) for (let dx = -3; dx < 5; dx++) if (g.city.tile(x + dx, z + dz) === Tile.Mountain) hills = true;
        if (!hills) return [x, z];
      }
      return null;
    })()!;
    expect(g.placeBuilding("onsen", far[0], far[1], 0).message).toMatch(/near the mountains/);
    const spot = find(g, "onsen")!;
    expect(spot).not.toBeNull();
    expect(g.placeBuilding("onsen", spot[0], spot[1], 0).ok).toBe(true);
    const A = g.activities;
    g.player.enter(0, 0);
    A.spots = [];
    g.player.x = spot[0] + 1;
    g.player.z = spot[1] + 2.4;
    g.clock.setHour(15);
    g.life.wallet = 1000;
    expect(A.actionAt(g.player.x, g.player.z, 15, g.clock.day)?.type).toBe("onsen");
    expect(g.interact().ok).toBe(true);
    expect(g.life.wallet).toBe(1000 - BATH_PRICE);
    expect(g.interact().message).toMatch(/already/);
    for (let d = 1; d <= 2; d++) {
      g.clock.day++;
      g.interact();
    }
    g.update(0.01);
    expect(A.stats.baths).toBe(3);
    expect(A.unlocked.onsenLover).toBeDefined();
  });

  it("footpaths climb the mountains as trails: walkable, at mountain height, counted", () => {
    const g = new Game(7);
    g.setDifficulty("sandbox");
    const c = g.city;
    let run: [number, number] | null = null;
    for (let z = 10; z < 60 && !run; z++) for (let x = 30; x < 200 && !run; x++) {
      let ok = true;
      for (let k = 0; k < 6 && ok; k++) ok = c.tile(x + k, z) === Tile.Mountain && !c.isRoad(x + k, z) && !c.buildingAt(x + k, z) && c.checkWay(1, [[x + k, z]]).ok;
      if (ok) run = [x, z];
    }
    expect(run).not.toBeNull();
    const [x, z] = run!;
    expect(g.placePath(x, z, x + 5, z).ok).toBe(true);
    expect(c.surfaceY(x + 2.5, z + 0.5)).toBeGreaterThan(1);
    expect(c.surfaceY(x + 2.5, z + 0.5)).toBeCloseTo(c.groundY(x + 2.5, z + 0.5), 5);
    expect(g.player.walkable(x + 2.5, z + 0.5)).toBe(true);
    g.climate.daily(1);
    expect(g.climate.trails).toBeGreaterThanOrEqual(6);
  });

  it("camping after 19:00: you sleep till 6:00, see the stars on clear nights and, rarely in winter, an aurora", () => {
    const g = new Game(7);
    g.setDifficulty("sandbox");
    const spot = find(g, "campsite", 100, 200)!;
    expect(g.placeBuilding("campsite", spot[0], spot[1], 0).ok).toBe(true);
    const A = g.activities, C = g.climate;
    g.player.enter(0, 0);
    A.spots = [];
    g.player.x = spot[0] + 1;
    g.player.z = spot[1] + 2.4;
    g.clock.setHour(15);
    expect(A.actionAt(g.player.x, g.player.z, 15, g.clock.day)?.type).not.toBe("camp");
    // A clear night with an aurora (searched for, the same every time).
    let night = 0;
    while (!(C.auroraOn(night) && C.clearNight(night))) night++;
    expect(night).toBeLessThan(800);
    g.clock.day = night;
    g.clock.setHour(21);
    const r = g.interact();
    expect(r.message).toMatch(/aurora/);
    expect(g.clock.day).toBe(night + 1);
    expect(g.clock.hour).toBe(6);
    expect(A.stats.stars).toBe(1);
    expect(A.stats.auroras).toBe(1);
    // Auroras only in the winter months, a handful a year.
    let n = 0;
    for (let d = 0; d < 365; d++) if (C.auroraOn(d)) {
      n++;
      const doy = g.dayOfYearOn(d);
      expect(doy >= 325 || doy < 60).toBe(true);
    }
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThan(15);
  });

  it("a nature reserve raises biodiversity and nature visitors", () => {
    const g = new Game(7);
    g.setDifficulty("sandbox");
    g.climate.daily(1);
    const before = g.climate.biodiversity, v0 = g.climate.natureVisitors;
    for (let k = 0; k < 3; k++) {
      const s = find(g, "reserve", 100 + k * 10, 230)!;
      const pr = g.placeBuilding("reserve", s[0], s[1], 0);
      expect(pr.ok, pr.message).toBe(true);
    }
    g.climate.daily(2);
    expect(g.climate.places.reserve).toBe(3);
    expect(g.climate.biodiversity).toBeGreaterThan(before);
    expect(g.climate.natureVisitors).toBeGreaterThan(v0);
  });
});
