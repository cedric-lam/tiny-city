// Phase 6, AL: transport 2. Cycle lanes, bus priority, park-and-ride, timetabled ferries, delivery vans,
// incidents and roadworks, and the commute estimate; everything saved, older saves load.
import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { nextDeparture } from "../../src/game/ferries";
import { COMMUTE_MODES, FERRY_COST, FERRY_HEADWAYS, LANE_UPKEEP, NIGHT_WORKS_COST, PARK_RIDE_FEE } from "../../src/game/mobility";
import { PRIORITY_COST } from "../../src/game/lines";
import { VAN } from "../../src/game/traffic";
import { isWater } from "../../src/game/terrain";
import { MemoryStore } from "./helpers";
import { STRINGS } from "../../src/ui/i18n";

function town(difficulty: "sandbox" | "normal" = "sandbox"): Game {
  const g = new Game(5);
  g.setDifficulty(difficulty);
  g.generateCity(3, { maxBuildings: 900, services: true });
  g.update(0.01);
  return g;
}

/** A straight road tile (east-west, not a junction). */
function straight(g: Game): [number, number] {
  const c = g.city;
  for (let z = 60; z < 200; z++) for (let x = 60; x < 200; x++) if (c.isRoad(x, z) && c.roadMask(x, z) === 10 && c.isRoad(x + 1, z) && c.isRoad(x - 1, z)) return [x, z];
  throw new Error("no straight road");
}

/** Place stops of a kind beside roads, spread out. */
function stops(g: Game, kind: "busstop" | "subway", n: number, x0 = 100, z0 = 70): number[] {
  const ids: number[] = [], c = g.city, roadSide = kind === "busstop";
  for (let z = z0; z < 200 && ids.length < n; z += roadSide ? 1 : 9)
    for (let x = x0; x < 200 && ids.length < n; x += roadSide ? 1 : 13) {
      if (roadSide && (!c.isRoad(x, z - 1) || c.buildingAt(x, z) || ids.some((id) => Math.abs(c.buildings.get(id)!.x - x) + Math.abs(c.buildings.get(id)!.z - z) < 12))) continue;
      if (g.placeBuilding(kind, x, z, 0).ok) ids.push([...c.buildings.values()].find((b) => b.kind === kind && !ids.includes(b.id))!.id);
    }
  return ids;
}

describe("transport 2 (phase 6, AL)", () => {
  it("cycle lanes: one click paints a street, costs paint and upkeep, more people ride, fewer cars, a little happier", () => {
    const g = town("normal"), M = g.mobility, s = g.sim;
    M.daily();
    const cars0 = s.carShare, share0 = g.traffic.cycleShare;
    const [x, z] = straight(g);
    const m0 = s.money;
    const r = g.toggleCycleLane(x, z);
    expect(r.ok).toBe(true);
    const tiles = M.report.laneTiles;
    expect(tiles).toBeGreaterThan(1);
    expect(m0 - s.money).toBe(tiles * 40);
    expect(g.traffic.cycleShare).toBeGreaterThan(share0);
    expect(s.carShare).toBeLessThan(cars0);
    expect(s.mobilityHappiness).toBeGreaterThan(0);
    expect(s.mobilityCost).toBe(Math.round(tiles * LANE_UPKEEP));
    // Recounting the same day does not cut cars twice.
    const cars1 = s.carShare;
    M.daily();
    M.daily();
    expect(s.carShare).toBeCloseTo(cars1, 9);
    // The commute estimate shifts towards bikes.
    const bike1 = M.report.commute.split.bike;
    for (let zz = 60; zz < 200; zz += 3) for (let xx = 60; xx < 200; xx += 3) if (g.city.isRoad(xx, zz) && !g.streets.cycle[g.city.index(xx, zz)]) g.streets.toggleCycle(xx, zz);
    M.daily();
    expect(M.report.cycleCoverage).toBeGreaterThan(0.2);
    expect(M.report.commute.split.bike).toBeGreaterThan(bike1);
    // Removing a lane: free, and the street is clear again.
    g.toggleCycleLane(x, z);
    expect(g.streets.cycle[g.city.index(x, z)]).toBe(0);
    expect(g.toggleCycleLane(0, 0).ok).toBe(false);
  }, 60_000);

  it("bus priority takes a line's delays away for a daily cost; only road lines can have it", () => {
    const g = town(), L = g.lines;
    const ids = stops(g, "busstop", 3);
    const l = L.create("bus")!;
    for (const id of ids) L.toggleStop(l.id, id);
    (g.traffic as unknown as { congestion: () => number }).congestion = () => 0.5;
    L.recompute();
    const before = L.stats.get(l.id)!;
    expect(before.delay).toBeGreaterThan(0);
    expect(L.setPriority(l.id, true).ok).toBe(true);
    L.recompute();
    const after = L.stats.get(l.id)!;
    expect(after.delay).toBe(0);
    expect(after.cost - before.cost).toBe(PRIORITY_COST);
    const sub = L.create("subway")!;
    expect(L.setPriority(sub.id, true).ok).toBe(false);
    expect(L.setPriority(999, true).ok).toBe(false);
    const k = new Game(5);
    const store = new MemoryStore();
    g.saveTo(store);
    k.loadFrom(store);
    expect(k.lines.lines.find((x) => x.id === l.id)!.priority).toBe(true);
  }, 60_000);

  it("park and ride: a car park beside a rail stop on a line has users who pay a fee", () => {
    const g = town(), M = g.mobility;
    const ids = stops(g, "subway", 2);
    expect(ids.length).toBe(2);
    const l = g.lines.create("subway")!;
    for (const id of ids) g.lines.toggleStop(l.id, id);
    M.daily();
    expect(M.report.parkRide.sites).toBe(0);
    const st = g.city.buildings.get(ids[0])!;
    let placed = false;
    for (let dz = -3; dz <= 3 && !placed; dz++) for (let dx = -3; dx <= 3 && !placed; dx++) placed = g.placeBuilding("carpark", st.x + dx, st.z + dz, 0).ok;
    expect(placed).toBe(true);
    M.daily();
    expect(M.report.parkRide.sites).toBe(1);
    expect(M.report.parkRide.users).toBeGreaterThan(0);
    expect(g.sim.mobilityIncome).toBeGreaterThanOrEqual(M.report.parkRide.users * PARK_RIDE_FEE);
  }, 60_000);

  it("ferry timetables: departures every 20, 30 or 60 minutes from 06:00 to 22:00, and boats wait for them", () => {
    const D = 1440;
    expect(nextDeparture(5 * 60, 30)).toBe(6 * 60);
    expect(nextDeparture(6 * 60 + 10, 30)).toBe(6 * 60 + 30);
    expect(nextDeparture(6 * 60 + 30, 30)).toBe(6 * 60 + 30);
    expect(nextDeparture(21 * 60 + 50, 20)).toBe(22 * 60);
    expect(nextDeparture(22 * 60 + 5, 30)).toBe(D + 6 * 60);
    expect(nextDeparture(3 * D + 7 * 60 + 1, 60)).toBe(3 * D + 8 * 60);
    // Two piers on the same water.
    const g = town(), c = g.city;
    const piers: number[] = [];
    for (let z = 0; z < c.size && piers.length < 2; z += 2)
      for (let x = 0; x < c.size && piers.length < 2; x += 2)
        for (let rot = 0; rot < 4 && piers.length < 2; rot++) {
          if (isWater(c.tile(x, z)) || ![[2, 0], [-2, 0], [0, 2], [0, -2]].some(([dx, dz]) => c.inBounds(x + dx, z + dz) && isWater(c.tile(x + dx, z + dz)))) continue;
          if (piers.length && Math.hypot(c.buildings.get(piers[0])!.x - x, c.buildings.get(piers[0])!.z - z) < 30) continue;
          if (g.placeBuilding("pier", x, z, rot).ok) piers.push([...c.buildings.values()].find((b) => b.kind === "pier" && !piers.includes(b.id))!.id);
        }
    expect(piers.length).toBe(2);
    g.ferries.update(0.01);
    expect(g.ferries.ferries.length).toBeGreaterThan(0);
    expect(g.mobility.setFerryHeadway(30).ok).toBe(true);
    expect(g.mobility.setFerryHeadway(25).ok).toBe(false);
    let minute = 5 * 60;
    g.ferries.now = () => minute;
    const f = g.ferries.ferries[0];
    f.wait = 0;
    for (let i = 0; i < 50; i++) g.ferries.update(0.1);
    expect(f.s).toBe(0);
    expect(g.ferries.timetable()[0].next).toBe(6 * 60);
    minute = 6 * 60;
    for (let i = 0; i < 50; i++) g.ferries.update(0.1);
    expect(f.s).toBeGreaterThan(0);
    expect(g.ferries.timetable()[0].next).toBeNull();
    // Riders, fares and running costs by timetable.
    g.mobility.daily();
    const R = g.mobility.report.ferry;
    expect(R.routes).toBe(g.ferries.ferries.length);
    expect(R.cost).toBe(R.routes * FERRY_COST[30]);
    expect(R.riders).toBeGreaterThan(0);
  }, 60_000);

  it("delivery vans drive from depots to shops and back, more vans for more shops", () => {
    const g = town(), T = g.traffic;
    g.mobility.daily();
    expect(T.vanTarget).toBeGreaterThan(0);
    for (let i = 0; i < 40; i++) T.update(0.25);
    expect(T.count(VAN)).toBeGreaterThan(0);
    expect(T.count(VAN)).toBeLessThanOrEqual(T.vanTarget);
    const vans = T.agents.filter((a) => a.kind === VAN);
    expect(vans.some((a) => a.goal !== undefined)).toBe(true);
    for (let i = 0; i < 400; i++) T.update(0.25);
    expect(T.count(VAN)).toBeGreaterThan(0);
    expect(g.mobility.report.vans.deliveries).toBeGreaterThan(0);
  }, 60_000);

  it("incidents slow a busy road for a few hours; weekly maintenance, by day or at night for a cost", () => {
    const g = town(), M = g.mobility, st = g.streets;
    M.roadLoad = () => 1;
    let day = g.clock.day;
    while (!M.incidents.length && day < g.clock.day + 30) M.update(++day, day * 1440 + 8 * 60);
    expect(M.incidents.length).toBeGreaterThan(0);
    const inc = M.incidents[0];
    expect(inc.until - day * 1440).toBe(8 * 60 + 240);
    expect(st.incidents).toContain(inc.tile);
    expect(st.weight(inc.tile)).toBeGreaterThanOrEqual(3);
    expect(M.takeNews().some((n) => n.key === "news.traffic.incident")).toBe(true);
    M.update(day, inc.until + 1);
    expect(M.incidents.find((i) => i.tile === inc.tile && i.until === inc.until)).toBeUndefined();
    // Emergency priority clears them in two hours.
    g.lines.emergencyPriority = true;
    M.incidents = [];
    for (let k = 0; k < 30 && !M.incidents.length; k++) M.update(++day, day * 1440 + 9 * 60);
    expect(M.incidents[0].until - day * 1440).toBe(9 * 60 + 120);
    // Maintenance on the third day of each week.
    while (day % 7 !== 3) M.update(++day, day * 1440);
    expect(M.maintenance.length).toBe(2);
    const w = M.maintenance[0].tile;
    const plain = st.junction[w] === 2 ? 0.6 : st.junction[w] === 1 ? 0.8 : 1;
    expect(st.weight(w)).toBeCloseTo(plain * 1.5 * (st.incidents.includes(w) ? 3 : 1), 6);
    const cost0 = g.sim.mobilityCost;
    M.setNightWorks(true);
    expect(st.weight(w)).toBeCloseTo(plain * (st.incidents.includes(w) ? 3 : 1), 6);
    expect(g.sim.mobilityCost - cost0).toBe(NIGHT_WORKS_COST);
    M.update(day + 2, (day + 2) * 1440);
    expect(M.maintenance.length).toBe(0);
  }, 60_000);

  it("the commute estimate: minutes, a mode split that adds up, a map and district figures", () => {
    const g = town(), M = g.mobility;
    M.daily();
    const C = M.report.commute;
    expect(C.minutes).toBeGreaterThan(3);
    expect(C.minutes).toBeLessThan(90);
    const sum = COMMUTE_MODES.reduce((a, m) => a + C.split[m], 0);
    expect(sum).toBeCloseTo(1, 2);
    expect(C.split.car).toBeGreaterThan(0);
    expect([...M.commuteGrid].filter((v) => v > 0).length).toBeGreaterThan(20);
    expect(C.byDistrict.filter((v) => v !== null).length).toBeGreaterThanOrEqual(3);
  }, 60_000);

  it("survives a save; older saves without lanes or the block load", () => {
    const g = town(), M = g.mobility;
    const [x, z] = straight(g);
    g.toggleCycleLane(x, z);
    M.setFerryHeadway(20);
    M.setNightWorks(true);
    M.incidents = [{ tile: g.city.index(x, z), until: g.clock.day * 1440 + 900, mishap: "breakdown" }];
    M.maintenance = [{ tile: g.city.index(x + 1, z), until: g.clock.day + 1 }];
    const store = new MemoryStore();
    g.saveTo(store);
    const k = new Game(5);
    k.loadFrom(store);
    expect(k.mobility.save()).toEqual(M.save());
    expect([...k.streets.cycle]).toEqual([...g.streets.cycle]);
    expect(k.streets.incidents).toEqual([g.city.index(x, z)]);
    expect(k.ferries.headway).toBe(20);
    expect(k.sim.carShare).toBeCloseTo(g.sim.carShare, 9);
    // A recount after loading does not cut cars twice.
    k.mobility.daily();
    expect(k.sim.carShare).toBeCloseTo(g.sim.carShare, 4);
    const old = JSON.parse(g.exportText());
    delete old.ext.mobility;
    delete old.ext.streets.cycle;
    for (const c of [old.ext.sim?.run?.now, old.ext.sim?.run?.last]) if (c) for (const f of ["mobilityHappiness", "mobilityIncome", "mobilityCost"]) delete c[f];
    const p = new Game(5);
    expect(p.importText(JSON.stringify(old)).ok).toBe(true);
    expect([...p.streets.cycle].every((v) => v === 0)).toBe(true);
    expect(p.mobility.ferryHeadway).toBe(0);
    p.update(0.01);
    p.mobility.load({ ferry: 25, night: "yes", inc: [[-1, 5], [10, 5, 1], "x"], works: [[1e9, 1]], cut: [5, 5] });
    expect(p.mobility.ferryHeadway).toBe(0);
    expect(p.mobility.nightWorks).toBe(false);
    expect(p.mobility.incidents).toEqual([{ tile: 10, until: 5, mishap: "breakdown" }]);
    expect(p.mobility.maintenance).toEqual([]);
    expect(FERRY_HEADWAYS).toContain(p.mobility.ferryHeadway);
  }, 120_000);

  it("every line of the Getting around section has words in three languages", () => {
    const keys = [
      "tool.cycle", "hint.cycle", "ov.commute", "transit.linePriority", "news.traffic.incident", "news.roadworks.planned", "news.roadworks.night",
      ...COMMUTE_MODES.map((m) => `mob.mode.${m}`), "mob.mishap.bump", "mob.mishap.breakdown",
      ...["title", "cycling", "cycleLine", "cycleHint", "parkRide", "parkRideLine", "parkRideNone", "ferries", "timetable", "every", "shuttle", "noFerries", "sailing", "shuttling", "next", "route", "ferryLine", "deliveries", "vanLine", "noShops", "noDepot", "incidents", "clear", "incident", "works", "nightWorks", "commute", "commuteLine", "noCommute", "byDistrict", "showMap"].map((k) => `mob.${k}`),
    ];
    for (const k of keys) {
      const e = STRINGS[k as keyof typeof STRINGS];
      expect(e?.en && e["zh-Hant"] && e.ja, k).toBeTruthy();
    }
  });
});
