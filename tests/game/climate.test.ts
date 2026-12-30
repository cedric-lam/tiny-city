// Phase 4, V1: energy mix and emissions, climate stress, storms and floods with flood walls and drains,
// heatwaves and cooling, cold snaps, biodiversity and nature news, the weather the view sees, and the save.
import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { FLOOD_REPAIR, repairBill } from "../../src/game/climate";
import { isWater } from "../../src/game/terrain";

function town(): Game {
  const g = new Game(7);
  g.setDifficulty("sandbox");
  g.generateCity(3, { maxBuildings: 700, services: true });
  g.sim.refresh();
  g.update(0.01);
  return g;
}

/** A free grass tile next to the river, for a flood wall. */
function bank(g: Game, near: { x: number; z: number }): [number, number] | null {
  const c = g.city;
  for (let r = 1; r < 12; r++)
    for (let z = near.z - r; z <= near.z + r; z++)
      for (let x = near.x - r; x <= near.x + r; x++) if (c.inBounds(x, z) && c.canPlace("floodwall", x, z, 0).ok) return [x, z];
  return null;
}

describe("climate and nature (phase 4, V1)", () => {
  it("clean power is used first; gas fills the gap, makes emissions and raises climate stress over time", () => {
    const g = town();
    const C = g.climate;
    for (const b of [...g.city.buildings.values()]) if (b.kind === "power" || b.kind === "wind" || b.kind === "gasplant") g.city.removeBuilding(b.id);
    g.sim.importedCapacity.power = 0;
    g.sim.population = 10000;
    g.city.buildings.set(99001, { id: 99001, kind: "gasplant", x: 1, z: 1, rot: 0, variant: 0, w: 3, d: 3 });
    C.daily(1);
    expect(C.cleanShare).toBe(0);
    const dirty = C.emissions;
    expect(dirty).toBeGreaterThan(10);
    for (let d = 2; d < 60; d++) C.daily(d);
    expect(C.stress).toBeGreaterThan(0.5);
    // Clean power replaces it: the share goes to 100 % and stress falls again.
    for (let i = 0; i < 5; i++) g.city.buildings.set(99010 + i, { id: 99010 + i, kind: "wind", x: 1, z: 6 + i, rot: 0, variant: 0, w: 1, d: 1 });
    g.city.buildings.set(99020, { id: 99020, kind: "power", x: 5, z: 1, rot: 0, variant: 0, w: 3, d: 3 });
    C.daily(60);
    expect(C.cleanShare).toBe(1);
    expect(C.emissions).toBeLessThan(dirty);
    const high = C.stress;
    g.sim.population = 0;
    for (let d = 61; d < 120; d++) C.daily(d);
    expect(C.stress).toBeLessThan(high);
  }, 60_000);

  it("spells are decided day by day, the same every time, and more likely under climate stress", () => {
    const a = new Game(7), b = new Game(7);
    const list = (g: Game) => Array.from({ length: 730 }, (_, d) => g.climate.extremeOn(d));
    expect(list(a)).toEqual(list(b));
    // Asking about tomorrow (the forecast) never changes today.
    const e = new Game(7);
    for (let d = 0; d < 400; d++) {
      const today = e.climate.extremeOn(d);
      e.climate.extremeOn(d + 1);
      expect(e.climate.extremeOn(d)).toBe(today);
    }
    const calm = list(a).filter(Boolean).length;
    expect(calm).toBeGreaterThan(3);
    const c = new Game(7);
    c.climate.stress = 1;
    expect(list(c).filter(Boolean).length).toBeGreaterThan(calm);
    // The calendar shows the spell's weather.
    const d = list(a).findIndex((e) => e === "storm");
    expect(a.calendar.weather(d, a.dayOfYearOn(d))).toBe("rain");
    const h = list(a).findIndex((e) => e === "heatwave");
    if (h >= 0) expect(a.calendar.weather(h, a.dayOfYearOn(h))).toBe("clear");
  });

  it("a storm floods low buildings by the water, costs repairs, and a flood wall or storm drains keep them dry", () => {
    const g = town();
    const C = g.climate, c = g.city;
    C.force("storm", 5);
    C.daily(5);
    expect(C.flooded.length).toBeGreaterThan(0);
    // Phase 6, AM: repairs are capped at a quarter of a day's income (at least 300), and nothing in debt.
    expect(g.sim.climateCost).toBe(repairBill(C.flooded.length * FLOOD_REPAIR, g.sim.income, g.sim.money));
    expect(g.sim.climateCost).toBeGreaterThan(0);
    expect(g.sim.climateHappiness).toBeLessThan(0);
    expect(C.floodTiles.every((i) => !isWater(c.terrain.tiles[i]))).toBe(true);
    const before = C.flooded.length;
    // A flood wall by the first flooded building.
    const b = c.buildings.get(C.flooded[0])!;
    const spot = bank(g, b);
    expect(spot).not.toBeNull();
    expect(g.placeBuilding("floodwall", spot![0], spot![1], 0).ok).toBe(true);
    C.force("storm", 6);
    C.daily(6);
    expect(C.flooded).not.toContain(b.id);
    expect(C.saved).toBeGreaterThan(0);
    // Storm drains: only buildings right by the water flood.
    for (const w of [...c.buildings.values()]) if (w.kind === "floodwall") c.removeBuilding(w.id);
    g.sim.setPolicy("stormDrains", true);
    C.force("storm", 7);
    C.daily(7);
    expect(C.flooded.length).toBeLessThan(before);
    // The next day is dry again.
    C.daily(8);
    expect(C.flooded).toEqual([]);
    expect(g.sim.climateCost).toBe(0);
    expect(C.records.filter((r) => r.kind === "storm").length).toBe(3);
  }, 60_000);

  it("a flood wall must stand by the water", () => {
    const g = new Game(7);
    g.setDifficulty("sandbox");
    const c = g.city;
    let inland: [number, number] | null = null;
    for (let z = 100; z < 160 && !inland; z++) for (let x = 100; x < 160 && !inland; x++) if (c.checkArea(x, z, 1, 1).ok && ![[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].some(([dx, dz]) => isWater(c.tile(x + dx, z + dz)))) inland = [x, z];
    expect(g.placeBuilding("floodwall", inland![0], inland![1], 0).message).toMatch(/by the water/);
  });

  it("a heatwave costs happiness unless the town is cooled; a cold snap costs heating", () => {
    const g = town();
    const C = g.climate, s = g.sim;
    C.force("heatwave", 10);
    C.daily(10);
    const hot = s.climateHappiness;
    expect(hot).toBeLessThan(0);
    s.setPolicy("greenRoofs", true);
    s.setPolicy("coolingCentres", true);
    C.daily(11);
    expect(C.cooling).toBeGreaterThan(0);
    expect(s.climateHappiness).toBeGreaterThan(hot);
    C.force("coldsnap", 20);
    C.daily(20);
    expect(s.climateCost).toBeGreaterThan(0);
  }, 60_000);

  it("biodiversity follows trees and pollution; nature news comes once a season", () => {
    const g = town();
    const C = g.climate, c = g.city;
    C.daily(1);
    const base = C.biodiversity;
    expect(base).toBeGreaterThan(0);
    for (let i = 0; i < c.trees.length; i += 3) if (!isWater(c.terrain.tiles[i]) && !c.buildingAt(i % c.size, Math.floor(i / c.size))) c.trees[i] = 1;
    C.daily(2);
    expect(C.biodiversity).toBeGreaterThan(base);
    g.sim.avgPollution = 1;
    C.daily(3);
    expect(C.biodiversity).toBeLessThan(base + 0.5);
    // A year of mornings: blossom once, leaves once.
    C.takeNews();
    for (let d = 10; d < 375; d++) C.daily(d);
    const keys = C.takeNews().map((n) => n.key);
    expect(keys.filter((k) => k === "news.nature.blossom").length).toBe(1);
    expect(keys.filter((k) => k === "news.nature.leaves").length).toBe(1);
  }, 60_000);

  it("saves stress, the current spell and history; damaged blocks and old saves load", () => {
    const g = town();
    const C = g.climate;
    C.stress = 0.4;
    C.force("storm", g.clock.day);
    C.daily(g.clock.day);
    const json = g.exportText();
    const h = new Game(7);
    expect(h.importText(json).ok).toBe(true);
    expect(h.climate.stress).toBeCloseTo(0.4, 2);
    expect(h.climate.extremeOn(g.clock.day)).toBe("storm");
    expect(h.climate.records.length).toBe(C.records.length);
    C.load({ stress: 9, spells: [{ kind: "meteor" }], records: [{ kind: "storm", day: "x" }], notes: { blossom: "a" } });
    expect(C.stress).toBe(1);
    expect(C.spells).toEqual([]);
    expect(C.records[0].day).toBe(0);
    const old = JSON.parse(json);
    delete old.ext.climate;
    old.ext.sim && delete old.ext.sim.policies?.stormDrains;
    const k = new Game(7);
    expect(k.importText(JSON.stringify(old)).ok).toBe(true);
    expect(k.climate.stress).toBe(0);
    expect(k.sim.policies.stormDrains).toBe(false);
  }, 60_000);
});
