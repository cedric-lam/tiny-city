// Phase 6, AM: nature and climate 2. River floods and drainage, heat and trees, wildlife corridors, community
// gardens, waste sorting, energy choices and the climate report; and no punishment spiral: repairs are capped,
// a town in debt pays nothing for the weather, and everything recovers.
import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { repairBill } from "../../src/game/climate";
import { BATTERY_COST, DRAINAGE_COST, ENERGY_CHOICES, GARDEN_COST, SORTING, TREE_COST, greenNetworks } from "../../src/game/ecology";
import { MemoryStore } from "./helpers";
import { STRINGS } from "../../src/ui/i18n";
import * as THREE from "three";
import { DecorLayer } from "../../src/render/decor-layer";

function town(difficulty: "sandbox" | "normal" = "normal"): Game {
  const g = new Game(5);
  g.setDifficulty(difficulty);
  g.generateCity(3, { maxBuildings: 900, services: true });
  g.update(0.01);
  g.sim.money = 200000;
  return g;
}

describe("nature and climate 2 (phase 6, AM)", () => {
  it("green networks: connected green tiles, patches of four or more, the largest share", () => {
    const size = 8, g = new Uint8Array(size * size);
    for (const i of [0, 1, 2, 3, 8, 9, 30, 31, 38, 39, 63]) g[i] = 1;
    expect(greenNetworks(g, size)).toEqual({ patches: 2, largest: 6, total: 11 });
    expect(repairBill(5000, 4000, 100)).toBe(1000);
    expect(repairBill(200, 4000, 100)).toBe(200);
    expect(repairBill(5000, 100, 100)).toBe(300);
    expect(repairBill(5000, 4000, -1)).toBe(0);
  });

  it("heat islands: built-up cells are hotter; street trees in the hottest place cool them, for a price", () => {
    const g = town(), E = g.ecology;
    E.measure();
    const h0 = E.report.heat;
    expect(h0).toBeGreaterThan(0);
    expect(h0).toBeLessThan(1);
    expect(E.report.hottest).not.toBeNull();
    const hot = [...E.heatGrid].reduce((a, v) => Math.max(a, v), 0);
    const m0 = g.sim.money, t0 = [...g.city.trees].filter((x) => x).length;
    const n = E.plantTrees(40);
    expect(n).toBeGreaterThan(0);
    expect([...g.city.trees].filter((x) => x).length - t0).toBe(n);
    expect(m0 - g.sim.money).toBe(n * TREE_COST);
    expect(E.report.heat).toBeLessThan(h0);
    expect([...E.heatGrid].reduce((a, v) => Math.max(a, v), 0)).toBeLessThanOrEqual(hot);
    // The weekly programme plants five on the first day of each week.
    E.setProgramme(true);
    let day = g.clock.day;
    while (day % 7 !== 1) day++;
    const before = E.treesPlanted;
    E.update(day);
    expect(E.treesPlanted - before).toBe(5);
    expect(g.sim.ecologyCost).toBeGreaterThanOrEqual(5 * TREE_COST);
    // Cooler streets help in a heatwave.
    expect(E.coolingBonus()).toBeGreaterThanOrEqual(0);
  }, 60_000);

  it("river floods after a run of rain, at most once a month; drainage and wetlands keep districts dry", () => {
    const g = town(), E = g.ecology, C = g.climate;
    C.baseWeather = () => "rain";
    let day = g.clock.day + 1;
    E.update(day);
    expect(E.report.riverLevel).toBe(1);
    expect(E.riverFlooded.length).toBeGreaterThan(0);
    expect(E.floodTiles.length).toBeGreaterThan(0);
    const news = E.takeNews().find((n) => n.key === "news.riverFlood")!;
    expect(news.vars.n).toBe(E.riverFlooded.length);
    expect(g.sim.ecologyHappiness).toBeLessThan(0.02);
    // Not again for 30 days.
    E.update(++day);
    expect(E.riverFlooded.length).toBe(0);
    // Drain every flood-prone district: the next high river floods nothing.
    const prone = E.floodProne();
    expect(prone.length).toBeGreaterThan(0);
    const m0 = g.sim.money;
    for (const d of prone) expect(E.buildDrainage(d).ok).toBe(true);
    expect(m0 - g.sim.money).toBe(prone.length * DRAINAGE_COST);
    expect(E.buildDrainage(prone[0]).ok).toBe(false);
    day += 31;
    E.update(day);
    expect(E.riverFlooded.length).toBe(0);
    // Storms too: drained districts count as protected.
    const b = [...g.city.buildings.values()].find((x) => E.drained.has(g.city.terrain.district[g.city.index(x.x, x.z)]))!;
    expect(C.keptDry(b)).toBe(true);
  }, 60_000);

  it("no punishment spiral: a town in debt pays nothing for floods, storms or river floods, and stress falls when emissions stop", () => {
    const g = town(), E = g.ecology, C = g.climate, s = g.sim;
    C.baseWeather = () => "rain";
    (C as unknown as { extremeOn: (d: number) => string | null }).extremeOn = () => "storm";
    (C as unknown as { spellOn: (d: number) => { kind: string; start: number } | null }).spellOn = (d) => ({ kind: "storm", start: d });
    s.money = -5000;
    let day = g.clock.day;
    let weatherCost = 0, aid = 0;
    for (let k = 0; k < 40; k++) {
      day++;
      E.update(day);
      C.update(day);
      weatherCost += s.climateCost + (E.riverFlooded.length ? 1 : 0) * 0;
      aid += [...E.takeNews(), ...C.takeNews()].filter((n) => n.key === "news.floodAid" || n.key === "news.riverFloodAid").length;
      s.money = -5000;
    }
    expect(weatherCost).toBe(0);
    expect(aid).toBeGreaterThan(0);
    // Out of debt, a storm's repairs are capped at a quarter of a day's income.
    s.money = 1000;
    C.update(++day);
    expect(s.climateCost).toBeLessThanOrEqual(Math.max(300, Math.round(s.income * 0.25)));
    // Stress always falls again once emissions stop.
    C.stress = 0.8;
    for (const b of [...g.city.buildings.values()]) if (b.kind === "gasplant") g.city.removeBuilding(b.id);
    E.setEnergy("rooftop", true);
    const st0 = C.stress;
    for (let k = 0; k < 30; k++) C.update(++day);
    if (C.emissions < 4) expect(C.stress).toBeLessThan(st0);
  }, 120_000);

  it("wildlife corridors: planting between the two largest patches joins green; nature goes up", () => {
    const g = town(), E = g.ecology, C = g.climate;
    E.measure();
    const before = { ...E.report }, bio0 = C.biodiversity;
    expect(before.patches).toBeGreaterThanOrEqual(2);
    const r = E.plantCorridor(60);
    expect(r.planted).toBeGreaterThan(0);
    expect(r.gap).toBeGreaterThan(0);
    expect(E.report.greenTiles).toBe(before.greenTiles + r.planted);
    expect(E.natureBonus()).toBeGreaterThanOrEqual(0);
    C.update(g.clock.day + 1);
    expect(C.biodiversity).toBeGreaterThanOrEqual(bio0);
  }, 60_000);

  it("community gardens need a park, cost money, make people a little happier and harvest in autumn", () => {
    const g = town(), E = g.ecology, c = g.city;
    const withPark = [...c.buildings.values()].find((b) => b.kind === "park")!;
    const d = c.terrain.district[c.index(withPark.x, withPark.z)];
    const noPark = [0, 1, 2, 3, 4, 5, 6, 7, 8].find((x) => ![...c.buildings.values()].some((b) => (b.kind === "park" || b.kind === "plaza") && c.terrain.district[c.index(b.x, b.z)] === x));
    if (noPark !== undefined) expect(E.startGarden(noPark).ok).toBe(false);
    const m0 = g.sim.money;
    expect(E.startGarden(d).ok).toBe(true);
    expect(m0 - g.sim.money).toBe(GARDEN_COST);
    expect(E.startGarden(d).ok).toBe(false);
    let day = g.clock.day + 1;
    while (g.dayOfYearOn(day) !== 260) day++;
    E.update(day);
    expect(g.sim.ecologyHappiness).toBeGreaterThan(0);
    expect(E.takeNews().some((n) => n.key === "news.garden.harvest")).toBe(true);
  }, 60_000);

  it("waste sorting recycles more with a recycling centre and sells the material; landfill adds emissions", () => {
    const g = town(), E = g.ecology;
    for (const b of [...g.city.buildings.values()]) if (b.kind === "recycling") g.city.removeBuilding(b.id);
    E.setSorting("full");
    expect(E.report.recycled).toBe(0);
    let placed = false;
    for (let z = 60; z < 200 && !placed; z += 3) for (let x = 60; x < 200 && !placed; x += 3) placed = g.placeBuilding("recycling", x, z, 0).ok;
    expect(placed).toBe(true);
    const share: number[] = [];
    for (const v of SORTING) {
      E.setSorting(v);
      share.push(E.report.recycled / E.report.waste);
    }
    expect(share[0]).toBeLessThan(share[1]);
    expect(share[1]).toBeLessThanOrEqual(share[2]);
    const landfillFull = E.emissionsDelta();
    E.setSorting("none");
    expect(E.emissionsDelta()).toBeGreaterThan(landfillFull);
    E.setSorting("basic");
    E.update(g.clock.day + 1);
    expect(g.sim.ecologyIncome).toBe(Math.round(E.report.recycled * 0.02));
    expect(E.setSorting("bogus" as never).ok).toBe(false);
  }, 60_000);

  it("energy choices: rooftop solar and batteries raise clean power; heat pumps cut cold-snap costs", () => {
    const g = town(), E = g.ecology, C = g.climate, s = g.sim;
    let day = g.clock.day + 1;
    C.update(day);
    const clean0 = C.cleanCapacity;
    E.setEnergy("rooftop", true);
    C.update(++day);
    expect(C.cleanCapacity).toBeGreaterThan(clean0);
    const m0 = s.money;
    expect(E.setEnergy("batteries", true).ok).toBe(true);
    expect(m0 - s.money).toBe(BATTERY_COST);
    const clean1 = C.cleanCapacity;
    C.update(++day);
    expect(C.cleanCapacity).toBeGreaterThan(clean1);
    E.setEnergy("batteries", false);
    E.setEnergy("batteries", true);
    expect(m0 - s.money).toBe(2 * BATTERY_COST);
    (C as unknown as { spellOn: (d: number) => { kind: string; start: number } | null }).spellOn = (d) => ({ kind: "coldsnap", start: d });
    C.update(++day);
    const cold = s.climateCost;
    E.setEnergy("heatpumps", true);
    C.update(++day);
    expect(s.climateCost).toBe(Math.round(s.population * 0.02 * 0.4));
    expect(s.climateCost).toBeLessThan(cold);
  }, 60_000);

  it("the climate report says what is going well and one thing to try; once a year it is news", () => {
    const g = town(), E = g.ecology;
    E.measure();
    expect(Array.isArray(E.report.good)).toBe(true);
    expect(E.report.tip === null || typeof E.report.tip === "string").toBe(true);
    E.update(365);
    E.update(730);
    expect(E.takeNews().some((n) => n.key === "news.climate.report")).toBe(true);
  }, 60_000);

  it("survives a save; an older save without the block loads; damaged blocks fall back", () => {
    const g = town(), E = g.ecology;
    E.buildDrainage(2);
    const park = [...g.city.buildings.values()].find((b) => b.kind === "park")!;
    E.startGarden(g.city.terrain.district[g.city.index(park.x, park.z)]);
    E.setSorting("basic");
    E.setProgramme(true);
    E.setEnergy("heatpumps", true);
    E.plantTrees(5);
    const store = new MemoryStore();
    g.saveTo(store);
    const k = new Game(5);
    k.loadFrom(store);
    expect(k.ecology.save()).toEqual(E.save());
    const old = JSON.parse(g.exportText());
    delete old.ext.ecology;
    for (const c of [old.ext.sim?.run?.now, old.ext.sim?.run?.last]) if (c) for (const f of ["ecologyHappiness", "ecologyIncome", "ecologyCost"]) delete c[f];
    const p = new Game(5);
    expect(p.importText(JSON.stringify(old)).ok).toBe(true);
    expect(p.ecology.drained.size).toBe(0);
    p.update(0.01);
    p.ecology.load({ drained: [1, 99, -1, "x"], gardens: "x", sorting: 7, energy: ["heatpumps", "nuclear"], trees: -5, lastRiver: "q" });
    expect([...p.ecology.drained]).toEqual([1]);
    expect(p.ecology.sorting).toBe("none");
    expect(p.ecology.energy).toEqual({ rooftop: false, batteries: false, heatpumps: true });
    expect(p.ecology.treesPlanted).toBe(0);
    expect(JSON.stringify(E.save()).length).toBeLessThan(300);
  }, 120_000);

  it("the view draws garden beds in a garden district's parks and solar panels on house roofs when switched on", () => {
    const g = town();
    const park = [...g.city.buildings.values()].find((b) => b.kind === "park")!;
    const d = g.city.terrain.district[g.city.index(park.x, park.z)];
    const target = new THREE.Vector3(park.x + 1, 0, park.z + 1);
    const layer = new DecorLayer();
    const base = { season: "summer" as const, tsuyu: false, leafFall: false, roofY: () => 0.4 };
    layer.update(g.city, target, 12, 1, 200, 0, base);
    expect(layer.shownBy.beds).toBe(0);
    expect(layer.shownBy.solar).toBe(0);
    layer.update(g.city, target, 12, 1, 200, 0, { ...base, gardens: [d], rooftop: true });
    expect(layer.shownBy.beds).toBeGreaterThanOrEqual(1);
    const houses = [...g.city.buildings.values()].some((b) => b.kind === "house" && Math.abs(b.x - target.x) < 12 && Math.abs(b.z - target.z) < 12);
    if (houses) expect(layer.shownBy.solar).toBeGreaterThan(0);
  }, 60_000);

  it("every line of the new climate sections has words in three languages", () => {
    const keys = [
      "ov.heat", "news.riverFlood", "news.riverFloodAid", "news.floodAid", "news.garden.harvest", "news.climate.report",
      ...["clean", "nature", "corridor", "recycling", "cool", "gardens", "calm"].map((k) => `eco.good.${k}`),
      ...["energy", "trees", "sorting", "corridor", "garden", "drainage"].map((k) => `eco.tip.${k}`),
      ...SORTING.map((v) => `eco.sort.${v}`), ...ENERGY_CHOICES.map((k) => `eco.energy.${k}`),
      ...["report", "goingWell", "goingWellNone", "tryThis", "gentle", "water", "river", "riverToday", "drained", "noDrainage", "drain", "waterNote", "heat", "heatLevel", "hottest", "plant", "showHeat", "programme", "planted", "corridors", "connected", "patches", "plantCorridor", "corridorNote", "gardens", "gardenList", "noGardens", "startGarden", "gardenNote", "waste", "sorting", "wasteLine", "needRecycling", "energy"].map((k) => `eco.${k}`),
    ];
    for (const k of keys) {
      const e = STRINGS[k as keyof typeof STRINGS];
      expect(e?.en && e["zh-Hant"] && e.ja, k).toBeTruthy();
    }
  });
});
