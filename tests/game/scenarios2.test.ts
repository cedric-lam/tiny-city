// Phase 5, AB: scenario format 2 (maps, setups, rules, score bonus, new goal types), pack 2, the Journeys order.
import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { PACK2_SCENARIOS, SCENARIO_FORMAT, parseScenario } from "../../src/game/scenario";
import { JOURNEYS } from "../../src/ui/scenarios";

describe("scenario pack 2 (phase 5, AB)", () => {
  it("eight scenarios, all valid format 2, each with its own goals and a score bonus; Journeys holds them all", () => {
    expect(PACK2_SCENARIOS.length).toBeGreaterThanOrEqual(8);
    const sigs = new Set<string>();
    for (const sc of PACK2_SCENARIOS) {
      const r = parseScenario(JSON.parse(JSON.stringify(sc)));
      expect(r.ok, sc.key).toBe(true);
      if (r.ok) expect(r.scenario).toEqual(sc);
      expect(sc.bonus).toBeDefined();
      sigs.add(sc.objectives.map((o) => o.type).sort().join(","));
    }
    expect(sigs.size).toBe(PACK2_SCENARIOS.length);
    expect([...JOURNEYS].sort()).toEqual(PACK2_SCENARIOS.map((s) => s.key!).sort());
  });

  it("format 2 fields are checked, and refused in format 1", () => {
    const base = { format: SCENARIO_FORMAT, v: 2, name: "X", days: 10, objectives: [{ type: "transit", target: 20 }] };
    expect(parseScenario(base).ok).toBe(true);
    expect(parseScenario({ ...base, v: 1 }).ok).toBe(false);
    expect(parseScenario({ ...base, v: 1, objectives: [{ type: "population", target: 5 }], setup: "grown" }).ok).toBe(false);
    expect(parseScenario({ ...base, map: { style: "moon", size: 256, seed: 1 } }).ok).toBe(false);
    expect(parseScenario({ ...base, setup: "chaos" }).ok).toBe(false);
    expect(parseScenario({ ...base, constraints: { banned: ["castle"] } }).ok).toBe(false);
    expect(parseScenario({ ...base, constraints: { maxTax: 50 } }).ok).toBe(false);
    expect(parseScenario({ ...base, bonus: { type: "kind", weight: 1 } }).ok).toBe(false);
    expect(parseScenario({ ...base, objectives: [{ type: "transit", target: 150 }] }).ok).toBe(false);
    expect(parseScenario({ ...base, v: 3 }).ok).toBe(false);
  });

  it("rules hold while playing: banned kinds, a road cap, a tax ceiling", () => {
    const g = new Game(20261220);
    g.setDifficulty("sandbox");
    const green = PACK2_SCENARIOS.find((s) => s.key === "greenCity")!;
    expect(g.startScenario(green).ok).toBe(true);
    expect(g.city.buildings.size).toBe(0);
    expect(g.placeBuilding("gasplant", 120, 120, 0).message).toMatch(/does not allow a Gas power station/);
    const transit = PACK2_SCENARIOS.find((s) => s.key === "transitFirst")!;
    g.startScenario(transit);
    // Short roads on land until the cap says no.
    let capped = false;
    for (let z = 60; z < 220 && !capped; z += 3)
      for (let x = 60; x < 220 && !capped; x += 21) {
        g.placeRoad(x, z, x + 20, z);
        capped = /at most 700 road tiles/.test(g.message.message);
      }
    expect(capped).toBe(true);
    let roads = 0;
    for (const v of g.city.roads) if (v) roads++;
    expect(roads).toBeLessThanOrEqual(700);
    const bust = PACK2_SCENARIOS.find((s) => s.key === "boomBust")!;
    g.startScenario(bust);
    expect(g.city.buildings.size).toBeGreaterThan(1000);
    expect(g.gov.crisis).not.toBeNull();
    g.sim.setTax(0.18);
    g.scenario.check(g.clock.day);
    expect(g.sim.taxRate).toBeCloseTo(0.12, 5);
  }, 120_000);

  it("setups: an ageing town is mostly retired with no children; a map scenario asks for its own map", () => {
    const g = new Game(20261220);
    const ageing = PACK2_SCENARIOS.find((s) => s.key === "ageingTown")!;
    expect(g.startScenario(ageing).ok).toBe(true);
    const ages = [...g.folk.people.values()].map((p) => p.age);
    expect(ages.filter((a) => a >= 62).length / ages.length).toBeGreaterThan(0.6);
    expect(g.folk.childCount()).toBe(0);
    expect(g.scenario.value({ type: "children", target: 20 })).toBe(0);
    const island = PACK2_SCENARIOS.find((s) => s.key === "islandStart")!;
    const r = g.startScenario(island);
    expect(r.ok).toBe(false);
    expect(r.needsMap).toBe(true);
    const h = new Game(island.map!.seed, island.map!.size, island.map!.style);
    expect(h.startScenario(island).ok).toBe(true);
    expect(h.scenario.active?.scenario.key).toBe("islandStart");
  }, 120_000);

  it("scores and stars: a quick win gets three stars and more points than a slow one; a loss gets none", () => {
    const g = new Game(20261220);
    const sc = { ...PACK2_SCENARIOS.find((s) => s.key === "greenCity")!, setup: undefined, objectives: [{ type: "population" as const, target: 10 }] };
    g.startScenario(sc);
    g.sim.population = 20;
    const quick = g.scenario.score(g.clock.day + 10, true);
    const slow = g.scenario.score(g.clock.day + 140, true);
    expect(quick.stars).toBe(3);
    expect(slow.stars).toBe(1);
    expect(quick.score).toBeGreaterThan(slow.score);
    expect(g.scenario.score(g.clock.day + 150, false).stars).toBe(0);
    expect(g.scenario.check(g.clock.day)).toBe("won");
    expect(g.scenario.active!.result!.stars).toBe(3);
    const json = g.exportText();
    const h = new Game(20261220);
    h.importText(json);
    expect(h.scenario.active?.result).toEqual(g.scenario.active!.result);
  });

  it("twinning can be proposed with a linked neighbour, which starts the vote", () => {
    const g = new Game(20261220);
    g.gov.linkedTowns = () => [2];
    g.gov.reputationNow = () => 60;
    g.update(0.01);
    expect(g.gov.proposeTwin(3).ok).toBe(false);
    expect(g.gov.proposeTwin(2).ok).toBe(true);
    expect(g.gov.vote).toMatchObject({ question: "twinTown", town: 2 });
    expect(g.gov.proposeTwin(2).message).toMatch(/Wait/);
  });
});
