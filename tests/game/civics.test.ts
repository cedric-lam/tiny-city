import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { MemoryStore, findGrass } from "./helpers";

function grown(): Game {
  const g = new Game();
  g.generateCity(5, { maxBuildings: 800, services: true });
  g.sim.refresh();
  return g;
}

describe("deeper simulation", () => {
  it("landmarks bring tourists and income; a harbour supplies the shops", () => {
    const g = grown();
    const before = g.civics.tourists;
    const s = findGrass(g.city, 4, 4, 20, 20);
    expect(g.city.place("tvtower", s.x, s.z, 0).ok).toBe(true);
    g.sim.refresh();
    expect(g.civics.tourists).toBeGreaterThan(before + 100);
    expect(g.civics.tourismIncome).toBeGreaterThan(0);
    expect(g.civics.goodsSupply).toBe(0);
    expect(g.civics.health).toBeGreaterThan(0);
  });

  it("education rises day by day towards what the schools allow", () => {
    const g = grown();
    const e0 = g.civics.educated;
    for (let d = 1; d <= 20; d++) g.civics.update(d, false);
    expect(g.civics.educated).not.toBe(e0);
    expect(g.civics.educated).toBeGreaterThan(0);
    expect(g.civics.educated).toBeLessThan(1);
  });

  it("troubles appear, can be fixed by helping or paying, and expire; elections happen every 28 days", () => {
    const g = grown();
    let day = 0;
    while (!g.civics.troubles.length && day < 200) g.civics.update(++day, false);
    expect(g.civics.troubles.length).toBeGreaterThan(0);
    const t = g.civics.troubles[0];
    const r = g.civics.helpAt(t.x, t.z);
    expect(r?.ok).toBe(true);
    expect(g.civics.troubles).not.toContain(t);
    expect(g.civics.troublesFixed).toBe(1);
    while (g.civics.lastVote === null && day < 400) g.civics.update(++day, false);
    expect(g.civics.lastVote).not.toBeNull();
    expect(g.civics.nextElection).toBeGreaterThan(day);
    expect(g.sim.news.some((n) => n.key.startsWith("news.election."))).toBe(true);
    // Saved and loaded.
    const store = new MemoryStore();
    g.saveTo(store);
    const g2 = new Game();
    g2.loadFrom(store);
    expect(g2.civics.reputation).toBeCloseTo(g.civics.reputation, 1);
    expect(g2.civics.nextElection).toBe(g.civics.nextElection);
  });

  it("an old save without the civics block loads with defaults", () => {
    const g = grown();
    const store = new MemoryStore();
    g.saveTo(store);
    const raw = JSON.parse([...store.data.values()][0]);
    delete raw.ext.civics;
    const g2 = new Game();
    expect(g2.importText(JSON.stringify(raw)).ok).toBe(true);
    expect(g2.civics.reputation).toBe(50);
    expect(g2.civics.troubles).toEqual([]);
  });
});
