// Phase 4, R2–R3: neighbours and links, commuting, trade, shared services, tourism, satellite towns, district
// character, heritage, redevelopment and gentrification.
import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { BUY_CAPACITY, BUY_PRICE, SIDES } from "../../src/game/region";
import { MemoryStore } from "./helpers";

function day(g: Game, n = 1) {
  g.setClockSpeed(3);
  for (let i = 0; i < 24 * n; i++) g.update(3);
}

/** A road from inland to the map's west edge (x = 0) along a row of grass and mountains (a tunnel to the edge). */
function roadWest(g: Game): boolean {
  const c = g.city;
  for (let z = 60; z < 200; z++) {
    let ok = true;
    for (let x = 0; x < 90 && ok; x++) ok = (c.tile(x, z) === 3 || c.tile(x, z) === 4) && !c.buildingAt(x, z) && (!c.isRoad(x, z) || x > 0);
    if (ok && c.tile(89, z) === 3 && g.placeRoad(0, z, 89, z).ok) return true;
  }
  return false;
}

describe("region (phase 4, R2)", () => {
  it("four neighbours, the same for the same map; none linked on an empty map", () => {
    const a = new Game(), b = new Game();
    expect(a.region.neighbours.map((n) => n.name)).toEqual(b.region.neighbours.map((n) => n.name));
    expect(new Set(a.region.neighbours.map((n) => n.name)).size).toBe(4);
    a.region.computeLinks();
    expect(a.region.connected).toBe(0);
  });

  it("a road to the west edge links the west town; an airport links them all", () => {
    const g = new Game();
    g.setDifficulty("sandbox");
    expect(roadWest(g)).toBe(true);
    g.region.computeLinks();
    expect(g.region.links.west.road).toBe(true);
    expect(g.region.reach("west")).toBeGreaterThan(0);
    expect(g.region.links.east.road).toBe(false);
    g.generateCity(3, { maxBuildings: 300 });
    roadWest(g);
    let placed = false;
    for (let z = 60; z < 200 && !placed; z += 3) for (let x = 60; x < 200 && !placed; x += 3) placed = g.placeBuilding("airport", x, z, 0).ok;
    expect(placed).toBe(true);
    g.region.computeLinks();
    expect(SIDES.every((s) => g.region.links[s].air)).toBe(true);
  }, 60_000);

  it("connected towns trade commuters, tourists and money, and grow; unconnected ones do not", () => {
    const g = new Game();
    g.setDifficulty("sandbox");
    g.generateCity(3, { maxBuildings: 600, services: true });
    day(g, 2);
    const before = g.region.neighbours.map((n) => n.population);
    const lonely = { ...g.region.flows };
    expect(lonely.tourists).toBe(0);
    expect(roadWest(g)).toBe(true);
    day(g, 3);
    const f = g.region.flows;
    expect(f.commutersIn + f.commutersOut).toBeGreaterThan(0);
    expect(f.tourists).toBeGreaterThan(0);
    expect(f.income).toBeGreaterThan(0);
    expect(g.sim.regionIncome).toBe(f.income);
    const west = g.region.neighbours.findIndex((n) => n.side === "west");
    const east = g.region.neighbours.findIndex((n) => n.side === "east");
    const grown = (i: number) => g.region.neighbours[i].population / before[i];
    expect(grown(west)).toBeGreaterThan(grown(east));
  }, 60_000);

  it("buying power from the region raises the supplied share, costs a daily fee, and is saved", () => {
    const g = new Game();
    g.generateCity(3, { maxBuildings: 1500 });
    g.sim.refresh();
    const share0 = g.sim.serviceShare.power, upkeep0 = g.sim.upkeep;
    g.region.setBuying("power", true);
    expect(g.sim.serviceShare.power).toBeGreaterThan(share0);
    expect(g.sim.upkeep).toBe(upkeep0 + BUY_PRICE);
    expect(g.sim.importedCapacity.power).toBe(BUY_CAPACITY);
    const store = new MemoryStore();
    g.saveTo(store);
    const h = new Game();
    h.loadFrom(store);
    expect(h.region.buying.power).toBe(true);
    h.sim.refresh();
    expect(h.sim.serviceShare.power).toBeCloseTo(g.sim.serviceShare.power, 3);
  }, 60_000);
});

describe("districts (phase 4, R3)", () => {
  it("districts get a character; heritage stops redevelopment and is saved; redevelopment rebuilds old houses elsewhere", () => {
    const g = new Game();
    g.toggleAutoGrow();
    for (let i = 0; i < 6000 && g.autoGrowing; i++) g.update(0.05);
    // Make land valuable everywhere so redevelopment happens quickly in the test.
    const lv = g.sim.landValue;
    day(g, 1);
    expect(g.region.districts.some((d) => d.character !== "empty" && d.character !== "mixed")).toBe(true);
    g.region.setHeritage(1, true);
    const oldIn = (id: number) => [...g.city.buildings.values()].filter((b) => b.kind === "house" && b.variant < 4 && g.city.terrain.district[g.city.index(b.x, b.z)] === id).length;
    const old1 = oldIn(1);
    lv.fill(0.9);
    const orig = g.sim.refresh.bind(g.sim);
    g.sim.refresh = () => {};
    (g.sim as unknown as { recompute: (h: number) => void }).recompute = () => lv.fill(0.9);
    day(g, 30);
    g.sim.refresh = orig;
    expect(oldIn(1)).toBe(old1);
    expect(g.region.districts.reduce((a, d) => a + d.redeveloped, 0)).toBeGreaterThan(0);
    const store = new MemoryStore();
    g.saveTo(store);
    const h = new Game();
    h.loadFrom(store);
    expect(h.region.districts[1].heritage).toBe(true);
  }, 120_000);

  it("fast-rising land value marks a district as gentrifying and costs a little happiness", () => {
    const g = new Game();
    g.generateCity(3, { maxBuildings: 800 });
    day(g, 7 - (g.clock.day % 7));
    const st = g.region.districts[0];
    st.lvWeek = 0.3;
    const rep = g.sim.districts.find((d) => d.id === 0)!;
    rep.population = 500;
    rep.landValue = 0.6;
    (g.region as unknown as { updateDistricts(day: number): void }).updateDistricts(7);
    expect(st.gentrifying).toBe(true);
    expect(g.sim.regionHappiness).toBeLessThan(0);
    g.region.setHeritage(0, true);
    st.lvWeek = 0.3;
    (g.region as unknown as { updateDistricts(day: number): void }).updateDistricts(14);
    expect(st.gentrifying).toBe(false);
  }, 60_000);
});
