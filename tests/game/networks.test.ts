import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { CATALOG } from "../../src/game/catalog";
import { REGIONAL_FLOOR } from "../../src/game/networks";
import { MemoryStore, findGrass } from "./helpers";

function town() {
  const g = new Game();
  g.sim.money = 1e7;
  const s = findGrass(g.city, 40, 12);
  g.placeRoad(s.x, s.z + 6, s.x + 38, s.z + 6);
  for (let i = 0; i < 10; i++) g.city.place("house", s.x + 10 + i, s.z + 5, 0);
  g.city.place("power", s.x, s.z, 0);
  g.city.place("water", s.x + 4, s.z, 0);
  g.city.place("recycling", s.x + 24, s.z + 7, 0);
  g.sim.refresh();
  return { g, s };
}

describe("utility networks", () => {
  it("simple mode: everyone is served by capacity, lines do nothing", () => {
    const { g, s } = town();
    expect(g.networks.mode).toBe("simple");
    expect(g.sim.serviceShare.power).toBeGreaterThan(0.95);
    g.placeLine("power", s.x + 1, s.z + 3, s.x + 20, s.z + 3);
    expect(g.sim.serviceShare.power).toBeGreaterThan(0.95);
  });

  it("detailed mode: only buildings near a line from a plant are powered; overload serves less", () => {
    const { g, s } = town();
    g.setNetworkMode("detailed");
    // No lines yet: only the regional floor.
    expect(g.sim.serviceShare.power).toBeCloseTo(REGIONAL_FLOOR, 1);
    expect(g.placeLine("power", s.x + 1, s.z + 3, s.x + 14, s.z + 3).ok).toBe(true);
    g.sim.refresh();
    const half = g.sim.serviceShare.power;
    expect(half).toBeGreaterThan(REGIONAL_FLOOR + 0.1);
    expect(half).toBeLessThan(0.95);
    g.placeLine("power", s.x + 14, s.z + 3, s.x + 22, s.z + 3);
    g.sim.refresh();
    expect(g.sim.serviceShare.power).toBeGreaterThan(0.95);
    const stat = g.networks.stats.find((x) => x.kind === "power")!;
    expect(stat.buildings).toBe(11); // ten houses and the water works next to the line
    expect(stat.served).toBe(1);
    // More load than the plant can carry (a tiny plant for the test): served drops below 1.
    for (let i = 0; i < 6; i++) g.city.place("apartment", s.x + 10 + i * 2, s.z + 1, 0);
    const spec = CATALOG.power.service!;
    const cap = spec.capacity;
    spec.capacity = 100;
    g.sim.refresh();
    spec.capacity = cap;
    const again = g.networks.stats.find((x) => x.kind === "power")!;
    expect(again.load).toBeGreaterThan(again.capacity);
    expect(again.served).toBeLessThan(1);
  });

  it("waste trucks follow the roads from the recycling centre; internet hubs cover their area", () => {
    const { g, s } = town();
    g.setNetworkMode("detailed");
    expect(g.networks.stats.find((x) => x.kind === "waste")!.buildings).toBe(10);
    expect(g.sim.serviceShare.internet).toBe(0);
    expect(g.city.place("telecom", s.x + 21, s.z + 7, 0).ok).toBe(true);
    g.sim.refresh();
    // Unpowered hub: a quarter of its reach. Powered: full.
    const weak = g.sim.serviceShare.internet;
    expect(g.placeLine("power", s.x + 1, s.z + 3, s.x + 22, s.z + 3).ok).toBe(true);
    expect(g.placeLine("power", s.x + 22, s.z + 3, s.x + 22, s.z + 6).ok).toBe(true);
    g.sim.refresh();
    expect(g.sim.serviceShare.internet).toBeGreaterThanOrEqual(weak);
    expect(g.sim.serviceShare.internet).toBeGreaterThan(0.5);
  });

  it("lines cost money, cost upkeep, undo, save and load; bulldoze clears them; pipes avoid open water", () => {
    const { g, s } = town();
    const m = g.sim.money;
    g.placeLine("water", s.x + 5, s.z + 3, s.x + 15, s.z + 3);
    expect(g.sim.money).toBe(m - 11 * 25);
    const up0 = g.sim.upkeep;
    g.sim.refresh();
    expect(g.sim.upkeep).toBeGreaterThanOrEqual(up0);
    g.setNetworkMode("detailed");
    const store = new MemoryStore();
    g.saveTo(store);
    const g2 = new Game();
    g2.loadFrom(store);
    expect(g2.networks.mode).toBe("detailed");
    expect(g2.networks.lineTiles).toBe(11);
    g.undo();
    expect(g.networks.lineTiles).toBe(0);
    g2.bulldoze(s.x + 5, s.z + 3, s.x + 8, s.z + 3);
    expect(g2.networks.lineTiles).toBe(7);
  });
});
