import { describe, expect, it } from "vitest";
import { CATALOG } from "../../src/game/catalog";
import { Game } from "../../src/game/game";
import { GRANT_FLOOR, MILESTONES, SERVICES, START_MONEY } from "../../src/game/sim";
import { MemoryStore, findGrass } from "./helpers";
import { DIFFICULTIES } from "../../src/game/difficulty";

function town(g: Game, n = 6) {
  const s = findGrass(g.city, 12, 12);
  for (let i = 0; i < n; i++) g.city.place("house", s.x + i, s.z, 0);
  return s;
}
const day = (g: Game, days = 1) => {
  g.clock.speedIndex = 3;
  for (let i = 0; i < days * 24 * 60 / 20 / 0.5 + 2; i++) g.update(0.5);
};

describe("simulation", () => {
  it("starts with money, recomputes without NaN on an empty map", () => {
    const g = new Game();
    g.sim.refresh();
    expect(g.sim.money).toBe(START_MONEY);
    for (const v of [g.sim.happiness, g.sim.avgLandValue, g.sim.demand.r, g.sim.demand.c, g.sim.demand.o]) expect(Number.isFinite(v)).toBe(true);
  });

  it("a clinic covers nearby homes and raises happiness there", () => {
    const g = new Game();
    const s = town(g);
    g.sim.refresh();
    const before = g.sim.happiness;
    expect(g.city.place("clinic", s.x, s.z + 2, 0).ok).toBe(true);
    g.sim.refresh();
    expect(g.sim.serviceShare.health).toBeGreaterThan(0.9);
    expect(g.sim.happiness).toBeGreaterThan(before);
  });

  it("offices pollute; green roofs halve it", () => {
    const g = new Game();
    const s = town(g, 2);
    for (let i = 0; i < 4; i++) g.city.place("office", s.x + i * 2, s.z + 1, 0);
    g.sim.refresh();
    const dirty = g.sim.avgPollution;
    g.sim.setPolicy("greenRoofs", true);
    g.sim.refresh();
    expect(g.sim.avgPollution).toBeLessThan(dirty);
  });

  it("buildings cost money; free building makes them free; unlocks wait for population", () => {
    const g = new Game();
    const s = findGrass(g.city, 6, 6);
    const r = g.placeBuilding("house", s.x, s.z, 0);
    expect(r.ok, r.message).toBe(true);
    expect(g.sim.money).toBe(START_MONEY - CATALOG.house.cost);
    expect(g.placeBuilding("station", s.x + 2, s.z + 2, 0).ok).toBe(false);
    g.sim.setPolicy("freeBuilding", true);
    const m = g.sim.money;
    g.placeBuilding("cafe", s.x + 2, s.z, 0);
    expect(g.sim.money).toBe(m);
  });

  it("never soft-locks: when broke, the daily grant tops the budget up and building works again", () => {
    const g = new Game();
    const s = town(g, 3);
    g.sim.money = 10;
    const r = g.placeBuilding("office", s.x, s.z + 3, 0);
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/Not enough money/);
    day(g);
    // Phase 4, M: the grant tops up towards the floor by at most grantCap a day.
    expect(g.sim.money).toBeGreaterThanOrEqual(10 + DIFFICULTIES.normal.grantCap - 50);
    expect(g.sim.money).toBeLessThanOrEqual(GRANT_FLOOR);
    expect(g.sim.news.some((n) => n.key === "news.grant")).toBe(true);
    expect(g.placeBuilding("house", s.x, s.z + 3, 0).ok).toBe(true);
  });

  it("a day pays income minus upkeep and records history", () => {
    const g = new Game();
    town(g, 20);
    g.sim.refresh();
    const m = g.sim.money, inc = g.sim.income, up = g.sim.upkeep;
    day(g);
    expect(g.sim.history.length).toBeGreaterThanOrEqual(1);
    expect(Math.abs(g.sim.money - (m + inc - up))).toBeLessThan(Math.max(50, inc * 0.5 + 600));
  });

  it("milestones reward once and are saved", () => {
    const g = new Game();
    const s = findGrass(g.city, 20, 20);
    for (let i = 0; i < 6; i++) g.city.place("apartment", s.x + i * 2, s.z, 0);
    g.sim.occupancy = 1;
    g.sim.refresh();
    expect(g.sim.milestonesReached).toContain(MILESTONES[0]);
    const m = g.sim.money;
    g.sim.refresh();
    expect(g.sim.money).toBe(m);
    const store = new MemoryStore();
    g.sim.setTax(0.12);
    g.saveTo(store);
    const g2 = new Game();
    expect(g2.loadFrom(store).ok).toBe(true);
    expect(g2.sim.milestonesReached).toEqual(g.sim.milestonesReached);
    expect(g2.sim.taxRate).toBeCloseTo(0.12);
    expect(g2.sim.money).toBe(Math.round(g.sim.money));
  });

  it("damaged sim block falls back to defaults; bad news keys are dropped", () => {
    const g = new Game();
    g.sim.load({ money: "lots", taxRate: 9, news: [{ key: "<script>", day: 1 }, { key: "news.daily", day: 2 }], policies: { cycling: "yes" } });
    expect(g.sim.money).toBe(START_MONEY);
    expect(g.sim.taxRate).toBe(0.2);
    expect(g.sim.news.map((n) => n.key)).toEqual(["news.daily"]);
    expect(g.sim.policies.cycling).toBe(false);
  });

  it("utilities have a regional floor so a new city is never dark", () => {
    const g = new Game();
    town(g, 4);
    g.sim.refresh();
    expect(g.sim.coverage.power[0]).toBeGreaterThanOrEqual(0.6);
    expect(SERVICES).toContain("transport");
  });
});
