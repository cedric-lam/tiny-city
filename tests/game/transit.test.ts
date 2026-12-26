import { describe, expect, it } from "vitest";
import { BUS, CAR, CYCLIST } from "../../src/game/traffic";
import { Game } from "../../src/game/game";
import { findGrass } from "./helpers";

describe("trains", () => {
  it("one train per line shuttles end to end and waits at a station", () => {
    const g = new Game();
    g.sim.money = 1e6;
    const s = findGrass(g.city, 30, 4);
    expect(g.placeRail(s.x, s.z + 1, s.x + 25, s.z + 1).ok).toBe(true);
    // A station next to the line, in the middle.
    expect(g.city.place("station", s.x + 12, s.z + 2, 0).ok).toBe(true);
    g.update(0.016);
    expect(g.transit.trainCount).toBe(1);
    expect(g.transit.cars.length).toBe(3);
    const xs: number[] = [];
    let stoppedNearStation = 0;
    for (let i = 0; i < 1500; i++) {
      g.update(0.05);
      const front = g.transit.cars[0];
      xs.push(front.x);
      const t = g.transit.trains[0];
      if (t.wait > 0 && Math.abs(front.x - (s.x + 12.5)) < 3) stoppedNearStation++;
    }
    // Reached both ends.
    expect(Math.max(...xs)).toBeGreaterThan(s.x + 24);
    expect(Math.min(...xs)).toBeLessThan(s.x + 3);
    expect(stoppedNearStation).toBeGreaterThan(20);
    // Cars stay on the rail line.
    for (const c of g.transit.cars) expect(Math.abs(c.z - (s.z + 1.5))).toBeLessThan(0.01);
  });

  it("closes a level crossing while the train is near, and cars wait there", () => {
    const g = new Game();
    g.sim.money = 1e6;
    const s = findGrass(g.city, 30, 30);
    g.placeRail(s.x, s.z + 10, s.x + 24, s.z + 10);
    g.placeRoad(s.x + 12, s.z, s.x + 12, s.z + 24);
    const crossing = g.city.index(s.x + 12, s.z + 10);
    let closed = 0;
    for (let i = 0; i < 800; i++) {
      g.update(0.05);
      if (g.transit.closed.has(crossing)) {
        closed++;
        // Nobody drives onto the closed crossing from outside it.
        for (const a of g.traffic.agents) if (a.kind === CAR && a.tx === s.x + 12 && a.tz === s.z + 10) expect(a.t).toBeGreaterThanOrEqual(0);
      }
    }
    expect(closed).toBeGreaterThan(0);
    expect(closed).toBeLessThan(800);
  });
});

describe("buses, cyclists and congestion", () => {
  it("buses run between stops and wait at them", () => {
    const g = new Game();
    g.sim.money = 1e6;
    const s = findGrass(g.city, 30, 4);
    g.placeRoad(s.x, s.z + 1, s.x + 25, s.z + 1);
    expect(g.city.place("busstop", s.x + 2, s.z, 0).ok).toBe(true);
    expect(g.city.place("busstop", s.x + 22, s.z, 0).ok).toBe(true);
    g.update(0.05);
    const buses = () => g.traffic.agents.filter((a) => a.kind === BUS);
    expect(g.traffic.busStops).toBe(2);
    expect(buses().length).toBe(2);
    let waitsFar = 0;
    let waitsNear = 0;
    for (let i = 0; i < 2000; i++) {
      g.update(0.05);
      for (const b of buses()) {
        if (!(b.wait && b.wait > 0)) continue;
        if (b.tx === s.x + 22) waitsFar++;
        if (b.tx === s.x + 2) waitsNear++;
      }
    }
    expect(waitsFar).toBeGreaterThan(0);
    expect(waitsNear).toBeGreaterThan(0);
  });

  it("some walkers ride bikes; crowded roads report congestion", () => {
    const g = new Game();
    g.sim.money = 1e6;
    const s = findGrass(g.city, 12, 4);
    g.placeRoad(s.x, s.z + 1, s.x + 10, s.z + 1);
    for (let i = 0; i < 5; i++) g.city.place("apartment", s.x + i * 2, s.z + 2, 0);
    for (let i = 0; i < 200; i++) g.update(0.05);
    expect(g.traffic.agents.some((a) => a.kind === CYCLIST)).toBe(true);
    expect(Math.max(...g.traffic.density)).toBeGreaterThan(0);
    expect(g.traffic.congestion()).toBeLessThanOrEqual(1);
  });
});
