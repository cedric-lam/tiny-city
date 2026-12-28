// Phase 4, Y2: the build log and replay, the long history and CSV, hot-seat co-op.
import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { SERIES } from "../../src/game/records";
import { findGrass } from "./helpers";

describe("records (phase 4, Y2)", () => {
  it("logs buildings as they come and go; the replay rebuilds the town at any time", () => {
    const g = new Game();
    g.sim.money = 1e6;
    g.update(0.01);
    const s = findGrass(g.city, 20, 6);
    g.placeRoad(s.x, s.z + 3, s.x + 18, s.z + 3);
    g.clock.setHour(10);
    expect(g.placeBuilding("house", s.x + 2, s.z + 2, 0).ok).toBe(true);
    g.update(0.01);
    g.clock.setHour(12);
    expect(g.placeBuilding("cafe", s.x + 6, s.z + 2, 0).ok).toBe(true);
    g.update(0.01);
    const R = g.records;
    expect(R.log.filter((e) => e[1] === 1).length).toBe(2);
    const house = [...g.city.buildings.values()].find((b) => b.kind === "house")!;
    g.clock.setHour(14);
    g.city.removeBuilding(house.id);
    g.update(0.01);
    expect(R.log.at(-1)![1]).toBe(-1);
    expect(R.standingAt(110).map((b) => b.kind)).toEqual(["house"]);
    expect(R.standingAt(125).map((b) => b.kind).sort()).toEqual(["cafe", "house"]);
    expect(R.standingAt(1e9).map((b) => b.kind)).toEqual(["cafe"]);
    const rep = R.replay();
    expect(rep.format).toBe("tiny-city-replay");
    expect((rep.log as unknown[]).length).toBe(3);
    // A save does not log the town twice.
    const h = new Game();
    expect(h.importText(g.exportText()).ok).toBe(true);
    h.update(0.01);
    expect(h.records.log.length).toBe(3);
  });

  it("keeps a daily history for charts and CSV", () => {
    const g = new Game(7);
    g.generateCity(3, { maxBuildings: 200 });
    const R = g.records;
    for (let d = 0; d < 10; d++) {
      g.sim.population = 100 * d;
      R.daily(d);
    }
    expect(R.history.length).toBe(10);
    expect(R.series("population").at(-1)).toEqual([9, 900]);
    const csv = R.csv().split("\n");
    expect(csv[0]).toBe(["day", ...SERIES].join(","));
    expect(csv.length).toBe(11);
    R.load({ history: [[1, 2]], packed: "!!not base64" });
    expect(R.history).toEqual([]);
    expect(R.log).toEqual([]);
  }, 60_000);

  it("a generated town is taken as it stands, not logged building by building", () => {
    const g = new Game(7);
    g.update(0.01);
    g.generateCity(3, { maxBuildings: 300 });
    g.update(0.01);
    expect(g.records.log.length).toBe(0);
    expect(g.records.standingAt(0).length).toBe(g.city.buildings.size);
  }, 60_000);

  it("hot-seat co-op: turns pass after their days, and each building is credited to whose turn it was", () => {
    const g = new Game();
    g.sim.money = 1e6;
    g.update(0.01);
    const R = g.records;
    expect(R.startCoop("Aki", "Ben", 3, 0).message).toBe("Co-op started: Aki goes first.");
    const s = findGrass(g.city, 20, 6);
    g.placeRoad(s.x, s.z + 3, s.x + 18, s.z + 3);
    g.placeBuilding("house", s.x + 2, s.z + 2, 0);
    g.update(0.01);
    expect(R.endTurn(0).message).toBe("Over to Ben.");
    g.placeBuilding("house", s.x + 6, s.z + 2, 0);
    g.update(0.01);
    expect(R.coop!.built).toEqual([1, 1]);
    expect(R.log.filter((e) => e[1] === 1).map((e) => e[7]).slice(-2)).toEqual([1, 2]);
    for (let d = 1; d <= 3; d++) R.daily(d);
    expect(R.coop!.turn).toBe(0);
    expect(R.takeNews()[0]).toEqual({ key: "news.coopTurn", vars: { name: "Aki" } });
    const snap = JSON.stringify(R.save());
    R.load(JSON.parse(snap));
    expect(R.coop!.names).toEqual(["Aki", "Ben"]);
    expect(R.stopCoop().ok).toBe(true);
    expect(R.endTurn(5).ok).toBe(false);
  });
});
