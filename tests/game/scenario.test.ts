import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { SAMPLE_SCENARIOS, SCENARIO_FORMAT, parseScenario, type Scenario } from "../../src/game/scenario";
import { MemoryStore, findGrass } from "./helpers";

const simple = (over: Partial<Scenario> = {}): Scenario => ({ format: SCENARIO_FORMAT, v: 1, name: "Test", description: "", days: 3, objectives: [{ type: "kind", target: 2, kind: "bakery" }], ...over });

describe("scenarios", () => {
  it("validates files", () => {
    for (const sc of SAMPLE_SCENARIOS) expect(parseScenario(JSON.stringify(sc)).ok).toBe(true);
    expect(parseScenario("nope").ok).toBe(false);
    // Format 2 is current since phase 5 (AB); 3 is from the future.
    expect(parseScenario({ ...simple(), v: 3 }).ok).toBe(false);
    expect(parseScenario({ ...simple(), objectives: [] }).ok).toBe(false);
    expect(parseScenario({ ...simple(), objectives: [{ type: "kind", target: 1, kind: "myhouse" }] }).ok).toBe(false);
    expect(parseScenario({ ...simple(), objectives: [{ type: "happiness", target: 140 }] }).ok).toBe(false);
    expect(parseScenario({ ...simple(), objectives: [{ type: "coverage", target: 50, service: "magic" }] }).ok).toBe(false);
    expect(parseScenario({ ...simple(), days: -1 }).ok).toBe(false);
    const r = parseScenario({ ...simple(), name: "x".repeat(500) });
    expect(r.ok && r.scenario.name.length).toBe(60);
  });

  it("is won when every goal is met, and lost when the days run out", () => {
    const g = new Game();
    g.sim.money = 1e6;
    expect(g.startScenario(simple()).ok).toBe(true);
    const s = findGrass(g.city, 6, 3);
    g.placeRoad(s.x, s.z + 2, s.x + 5, s.z + 2);
    g.city.place("bakery", s.x, s.z, 0);
    g.update(0.01);
    expect(g.scenario.active!.status).toBe("playing");
    g.city.place("bakery", s.x + 3, s.z, 0);
    g.update(0.01);
    expect(g.scenario.active!.status).toBe("won");
    expect(g.message.message).toMatch(/Scenario complete/);

    const h = new Game();
    h.startScenario(simple({ days: 1 }));
    h.clock.day += 1;
    h.update(0.01);
    expect(h.scenario.active!.status).toBe("lost");
  });

  it("can carry its own starting city and money, and progress survives a save", () => {
    const a = new Game();
    a.sim.money = 1e6;
    const s = findGrass(a.city, 6, 3);
    a.placeRoad(s.x, s.z + 2, s.x + 5, s.z + 2);
    const city = a.exportText();
    const b = new Game();
    expect(b.startScenario(simple({ city, startMoney: 12345 })).ok).toBe(true);
    expect(b.city.isRoad(s.x + 1, s.z + 2)).toBe(true);
    expect(b.sim.money).toBe(12345);
    const store = new MemoryStore();
    b.saveTo(store);
    const c = new Game();
    c.loadFrom(store);
    expect(c.scenario.active?.scenario.name).toBe("Test");
    expect(c.scenario.active?.scenario.city).toBeUndefined();
    expect(c.scenario.daysLeft(c.clock.day)).toBe(3);
  });
});
