// Phase 4, S: transit lines (route editor, timetables, fares, riders, transfers, crowding, delays, station
// display, park and ride), street rules (one-way, junctions, roadworks), policies and freight trains.
import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { MemoryStore, findGrass } from "./helpers";

function town(): Game {
  const g = new Game();
  g.setDifficulty("sandbox");
  g.generateCity(3, { maxBuildings: 1200, services: true });
  g.sim.refresh();
  return g;
}

/** Place stops of a kind on free spots beside roads, spread out. Returns their ids. */
function stops(g: Game, kind: "tramstop" | "subway" | "monorail" | "busstop", n: number): number[] {
  const ids: number[] = [];
  const c = g.city;
  const roadSide = kind === "tramstop" || kind === "busstop";
  for (let z = 70; z < 200 && ids.length < n; z += roadSide ? 1 : 9)
    for (let x = 100; x < 200 && ids.length < n; x += roadSide ? 1 : 13) {
      if (roadSide && (!c.isRoad(x, z - 1) || c.buildingAt(x, z) || ids.some((id) => Math.abs(c.buildings.get(id)!.x - x) + Math.abs(c.buildings.get(id)!.z - z) < 12))) continue;
      const r = g.placeBuilding(kind, x, z, 0);
      if (r.ok) ids.push([...g.city.buildings.values()].find((b) => b.kind === kind && !ids.includes(b.id))!.id);
    }
  return ids;
}

describe("transit lines (phase 4, S1)", () => {
  it("a line needs two stops of its own kind; it then carries riders, earns fares and costs vehicles", () => {
    const g = town();
    const ids = stops(g, "subway", 4);
    expect(ids.length).toBe(4);
    const l = g.lines.create("subway")!;
    expect(g.lines.toggleStop(l.id, ids[0]).ok).toBe(true);
    const bus = stops(g, "busstop", 1)[0];
    expect(g.lines.toggleStop(l.id, bus).message).toMatch(/needs a Subway station/);
    g.lines.recompute();
    expect(g.lines.stats.get(l.id)).toBeUndefined();
    for (const id of ids.slice(1)) g.lines.toggleStop(l.id, id);
    g.lines.recompute();
    const st = g.lines.stats.get(l.id)!;
    expect(st.riders).toBeGreaterThan(50);
    expect(st.vehicles).toBeGreaterThanOrEqual(1);
    expect(st.income).toBeGreaterThan(0);
    expect(g.sim.transitRiders).toBe(st.riders);
    expect(g.sim.carShare).toBeLessThan(1);
    // Clicking the last stop again removes it.
    expect(g.lines.toggleStop(l.id, ids[3]).message).toMatch(/removed/);
  }, 60_000);

  it("shorter waits and lower fares bring more riders; a shared stop gives transfers", () => {
    const g = town();
    const ids = stops(g, "subway", 4);
    const a = g.lines.create("subway")!;
    for (const id of ids.slice(0, 3)) g.lines.toggleStop(a.id, id);
    g.lines.set(a.id, { headway: 30, fare: 300 });
    g.lines.recompute();
    const slow = g.lines.stats.get(a.id)!.riders;
    g.lines.set(a.id, { headway: 5, fare: 50 });
    g.lines.recompute();
    expect(g.lines.stats.get(a.id)!.riders).toBeGreaterThan(slow * 2);
    const b = g.lines.create("subway")!;
    g.lines.toggleStop(b.id, ids[2]);
    g.lines.toggleStop(b.id, ids[3]);
    g.lines.recompute();
    expect(g.lines.stats.get(b.id)!.transfers).toBeGreaterThan(0);
  }, 60_000);

  it("road modes are delayed by traffic unless bus lanes are on; the station display counts down", () => {
    const g = town();
    const ids = stops(g, "tramstop", 3);
    const l = g.lines.create("tram")!;
    for (const id of ids) g.lines.toggleStop(l.id, id);
    const jam = { v: 0.2 };
    (g.lines as unknown as { congestion: () => number }).congestion = () => jam.v;
    g.lines.recompute();
    expect(g.lines.stats.get(l.id)!.delay).toBeGreaterThan(0);
    g.lines.busLanes = true;
    g.lines.recompute();
    expect(g.lines.stats.get(l.id)!.delay).toBe(0);
    const d = g.lines.departures(ids[1], 8.25);
    expect(d[0].minutes.length).toBe(3);
    expect(d[0].minutes[1] - d[0].minutes[0]).toBe(l.headway);
    expect(g.lines.departures(ids[1], 2)[0].minutes).toEqual([]);
    // Trams follow the roads between stops.
    expect(g.lines.route(l).length).toBeGreaterThan(ids.length);
  }, 60_000);

  it("a car park by a subway station adds park-and-ride riders; lines and policies are saved", () => {
    const g = town();
    const ids = stops(g, "subway", 2);
    const l = g.lines.create("subway")!;
    for (const id of ids) g.lines.toggleStop(l.id, id);
    g.lines.recompute();
    const before = g.lines.stats.get(l.id)!.riders;
    const s = g.city.buildings.get(ids[0])!;
    let placed = false;
    for (const [dx, dz] of [[2, 0], [-2, 0], [0, 2], [0, -2], [2, 2], [-2, -2], [2, -2], [-2, 2]]) if (!placed) placed = g.city.place("carpark", s.x + dx, s.z + dz, 0).ok;
    if (!placed) {
      g.bulldoze(s.x + 2, s.z, s.x + 3, s.z + 1);
      placed = g.city.place("carpark", s.x + 2, s.z, 0).ok;
    }
    expect(placed).toBe(true);
    g.lines.recompute();
    expect(g.lines.stats.get(l.id)!.riders).toBeGreaterThan(before);
    g.lines.congestionCharge = true;
    g.lines.set(l.id, { headway: 5, fare: 200 });
    const store = new MemoryStore();
    g.saveTo(store);
    const h = new Game();
    h.loadFrom(store);
    expect(h.lines.lines.length).toBe(1);
    expect(h.lines.lines[0]).toMatchObject({ mode: "subway", headway: 5, fare: 200, stops: g.lines.lines[0].stops });
    expect(h.lines.congestionCharge).toBe(true);
  }, 60_000);
});

describe("street rules, policies and freight (phase 4, S2)", () => {
  it("one-way streets on straight roads only; cars never drive against them", () => {
    const g = new Game();
    g.setDifficulty("sandbox");
    const s = findGrass(g.city, 30, 6);
    g.placeRoad(s.x, s.z + 2, s.x + 28, s.z + 2);
    g.placeRoad(s.x + 14, s.z, s.x + 14, s.z + 5);
    expect(g.toggleOneWay(s.x + 14, s.z + 2).message).toMatch(/Junctions and corners/);
    for (let x = s.x + 1; x < s.x + 13; x++) expect(g.toggleOneWay(x, s.z + 2).ok).toBe(true); // all east
    const i = g.city.index(s.x + 5, s.z + 2);
    expect(g.streets.oneWay[i]).toBe(2);
    g.setClockSpeed(1);
    let against = 0;
    for (let k = 0; k < 600; k++) {
      g.update(0.05);
      for (const a of g.traffic.agents) if (a.kind === 0 && g.streets.oneWay[g.city.index(a.tx, a.tz)] === 2 && a.outDir === 3) against++;
    }
    expect(against).toBe(0);
    // Saved.
    const h = new Game();
    h.importText(g.exportText());
    expect(h.streets.oneWay[i]).toBe(2);
  }, 60_000);

  it("junctions cycle signals and roundabout; roundabouts count less congestion; roadworks put cones down", () => {
    const g = new Game();
    g.setDifficulty("sandbox");
    const s = findGrass(g.city, 12, 12);
    g.placeRoad(s.x, s.z + 5, s.x + 10, s.z + 5);
    g.placeRoad(s.x + 5, s.z, s.x + 5, s.z + 10);
    const j = g.city.index(s.x + 5, s.z + 5);
    expect(g.cycleJunction(s.x + 2, s.z + 5).ok).toBe(false);
    expect(g.cycleJunction(s.x + 5, s.z + 5).message).toMatch(/signals/);
    expect(g.cycleJunction(s.x + 5, s.z + 5).message).toMatch(/Roundabout/);
    expect(g.streets.weight(j)).toBeLessThan(1);
    g.streets.daily(3, true);
    expect(g.streets.works.length).toBe(3);
    expect(g.streets.weight(g.streets.works[0])).toBeGreaterThan(1);
    g.streets.daily(4, false);
    expect(g.streets.works.length).toBe(0);
  });

  it("emergency priority lets fire stations reach further; a congestion charge brings income and fewer cars", () => {
    const g = town();
    g.sim.refresh();
    const fire0 = g.sim.serviceShare.fire;
    g.lines.emergencyPriority = true;
    g.sim.emergencyPriority = true;
    g.sim.refresh();
    expect(g.sim.serviceShare.fire).toBeGreaterThanOrEqual(fire0);
    g.lines.recompute();
    const cars0 = g.sim.carShare;
    g.lines.congestionCharge = true;
    g.lines.recompute();
    expect(g.sim.carShare).toBeLessThan(cars0);
    expect(g.sim.transitIncome).toBeGreaterThan(0);
  }, 60_000);

  it("a railway that reaches a harbour runs freight wagons", () => {
    const g = new Game();
    g.setDifficulty("sandbox");
    // Find a shore spot for the harbour, then lay rail along its landward side.
    let ok = false, hx = 0, hz = 0;
    for (let z = 60; z < 220 && !ok; z++) for (let x = 40; x < 230 && !ok; x++) if (g.city.place("harbour", x, z, 0).ok) (ok = true), (hx = x), (hz = z);
    expect(ok).toBe(true);
    const h = [...g.city.buildings.values()].find((b) => b.kind === "harbour")!;
    let rail = false;
    for (const [ax, az, bx, bz] of [[h.x - 6, h.z - 1, h.x + h.w + 5, h.z - 1], [h.x - 1, h.z - 8, h.x - 1, h.z + h.d + 2], [h.x + h.w, h.z - 8, h.x + h.w, h.z + h.d + 2]]) if (!rail) rail = g.placeRail(ax, az, bx, bz).ok;
    expect(rail).toBe(true);
    let freight = false;
    for (let k = 0; k < 400 && !freight; k++) {
      g.update(0.05);
      freight = g.transit.cars.some((c) => c.freight);
    }
    expect(freight).toBe(true);
    void hx;
    void hz;
  }, 60_000);
});
