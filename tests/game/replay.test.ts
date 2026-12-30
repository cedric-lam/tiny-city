// Phase 5, AG: deterministic replay from a seed. A scripted session (roads, zones, buildings, taxes, policies,
// bulldozing, a scenario, the clock at 20×) is played twice from the same seed and gives the same city every
// day, byte for byte. Saving half-way, loading into a new game and playing on gives the same city as playing
// straight through. Steps are one in-game hour (the game's fixed-step contract for replays).
import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { SCENARIO_FORMAT } from "../../src/game/scenario";

const SEED = 7331;
const DAYS = Number((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.REPLAY_DAYS ?? 60);

/** FNV-1a, 32 bit. */
function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, "0");
}

/** The scripted inputs, by in-game day (applied at 08:00 that day). */
const SCRIPT: [number, (g: Game) => void][] = [
  [0, (g) => { g.placeRoad(120, 100, 160, 100); g.placeRoad(140, 90, 140, 120); g.zone(1, 121, 101, 139, 104); g.zone(2, 141, 96, 150, 99); g.zone(3, 141, 101, 152, 104); }],
  [2, (g) => { g.placeBuilding("park", 130, 97, 0); g.placeBuilding("clinic", 145, 106, 0); }],
  [5, (g) => g.sim.setTax(0.11)],
  [8, (g) => g.sim.setPolicy("greenRoofs", true)],
  [12, (g) => { g.placeRoad(120, 110, 160, 110); g.zone(1, 121, 111, 139, 114); }],
  [15, (g) => g.startScenario({ format: SCENARIO_FORMAT, v: 2, name: "Replay", description: "", days: 40, objectives: [{ type: "population", target: 800 }, { type: "happiness", target: 50 }], constraints: { maxTax: 12 } })],
  [20, (g) => g.bulldoze(150, 101, 152, 104)],
  [25, (g) => { g.sim.setPolicy("shopLocal", true); g.placeBuilding("school", 125, 116, 0); }],
  [33, (g) => g.sim.setTax(0.09)],
  [40, (g) => g.placeRoad(160, 90, 160, 120)],
];

interface Run {
  game: Game;
  daily: string[];
}

/** Play from day `from` (exclusive of actions already done) to day `to`, one in-game hour per step. */
function play(run: Run, to: number): Run {
  const g = run.game;
  while (g.clock.day < to) {
    const day = g.clock.day;
    const before = g.clock.hour;
    g.update(3); // 3 s at 20× = one in-game hour (60 s an hour)
    if (before < 8 && g.clock.hour >= 8) for (const [d, act] of SCRIPT) if (d === day) act(g);
    if (g.clock.day !== day) run.daily.push(`${day}:${g.sim.population}:${Math.round(g.sim.money)}:${g.city.buildings.size}:${hash(g.exportText())}`);
  }
  return run;
}

function fresh(): Run {
  const g = new Game(SEED);
  g.setDifficulty("normal");
  g.generateCity(11, { maxBuildings: 500, services: true });
  g.clock.setHour(0);
  g.setClockSpeed(3);
  return { game: g, daily: [] };
}

describe("deterministic replay from a seed (phase 5, AG)", () => {
  it(`the same seed and inputs give the same city every day for ${DAYS} days; save half-way or at 13:00, load and play on gives the same city`, () => {
    const t0 = performance.now();
    const a = play(fresh(), DAYS);
    const t1 = performance.now();
    const b = play(fresh(), DAYS);
    expect(b.daily).toEqual(a.daily);
    expect(b.game.exportText()).toBe(a.game.exportText());
    // The town did change along the way (the script did something).
    const first = a.daily[0].split(":"), last = a.daily.at(-1)!.split(":");
    expect(Number(last[1])).not.toBe(Number(first[1]));
    expect(new Set(a.daily.map((d) => d.split(":")[4])).size).toBe(a.daily.length);
    // Save half-way, load into a new game, play on.
    const half = Math.floor(DAYS / 2);
    const c = play(fresh(), half);
    const text = c.game.exportText();
    const d: Run = { game: new Game(SEED), daily: [...c.daily] };
    expect(d.game.importText(text).ok).toBe(true);
    d.game.setClockSpeed(3);
    play(d, DAYS);
    const mismatch = d.daily.findIndex((x, i) => x !== a.daily[i]);
    expect(mismatch, `first different day after loading: ${d.daily[mismatch]} vs ${a.daily[mismatch]}`).toBe(-1);
    expect(d.game.exportText()).toBe(a.game.exportText());
    // And a save in the middle of the day (13:00), with the day's actions done and the morning modifiers set.
    const e = play(fresh(), Math.floor(DAYS / 3));
    for (let k = 0; k < 13; k++) e.game.update(3);
    const mid: Run = { game: new Game(SEED), daily: [...e.daily] };
    expect(mid.game.importText(e.game.exportText()).ok).toBe(true);
    mid.game.setClockSpeed(3);
    const back = play(e, DAYS), resumed = play(mid, DAYS);
    expect(resumed.daily).toEqual(back.daily);
    expect(resumed.game.exportText()).toBe(back.game.exportText());
    console.log(`replay: ${DAYS} days, ${a.game.city.buildings.size} buildings, population ${first[1]} → ${last[1]}, final hash ${last[4]}, ${((t1 - t0) / DAYS).toFixed(1)} ms per day`);
  }, 300_000);
});

describe("links by building id survive saves and undo (phase 5, AG)", () => {
  it("a transit line keeps its stops after a save and load, and after an undo, in a city with gaps in its ids", async () => {
    const { findGrass } = await import("./helpers");
    const { unpackIds, packIds } = await import("../../src/game/save");
    const g = new Game(7);
    g.setDifficulty("sandbox");
    const s = findGrass(g.city, 14, 4);
    g.placeRoad(s.x, s.z + 1, s.x + 13, s.z + 1);
    const gap = g.city.place("house", s.x, s.z, 0).id!;
    g.city.place("busstop", s.x + 3, s.z + 2, 0);
    g.city.place("busstop", s.x + 10, s.z + 2, 0);
    g.city.removeBuilding(gap);
    const line = g.lines.create("bus")!;
    for (const b of [...g.city.buildings.values()].filter((x) => x.kind === "busstop")) g.lines.toggleStop(line.id, b.id);
    expect(g.lines.validStops(g.lines.lines[0])).toHaveLength(2);
    const h = new Game(7);
    expect(h.importText(g.exportText()).ok).toBe(true);
    expect(h.lines.validStops(h.lines.lines[0])).toHaveLength(2);
    expect([...h.city.buildings.keys()]).toEqual([...g.city.buildings.keys()]);
    // A new building after loading gets a fresh id, never one in use or the demolished one's.
    const fresh = h.city.place("house", s.x, s.z, 0).id!;
    expect(fresh).toBe(g.city.nextBuildingId);
    // Undo puts buildings back with the same ids.
    g.placeBuilding("house", s.x + 6, s.z, 0);
    g.undo();
    expect(g.lines.validStops(g.lines.lines[0])).toHaveLength(2);
    // The id list packs small and refuses damage (then buildings are numbered from 1, as old saves are).
    expect(unpackIds(packIds([2, 3, 9, 4]), 4)).toEqual([2, 3, 9, 4]);
    expect(unpackIds(packIds([2, 3]), 3)).toBeNull();
    expect(unpackIds(packIds([2, 2]), 2)).toBeNull();
    expect(unpackIds("%%%", 1)).toBeNull();
    const old = JSON.parse(g.exportText());
    delete old.ids;
    const k = new Game(7);
    expect(k.importText(JSON.stringify(old)).ok).toBe(true);
    expect(k.city.buildings.size).toBe(g.city.buildings.size);
    old.ids = "AAAA";
    expect(new Game(7).importText(JSON.stringify(old)).ok).toBe(true);
  });
});

describe("packed long history (phase 5, AG)", () => {
  it("round-trips exactly, is under a third of the JSON size, and old saves' plain lists still load", async () => {
    const { packHistory, unpackHistory, HISTORY_MAX } = await import("../../src/game/records");
    let money = 100000;
    const rows = Array.from({ length: 400 }, (_, d) => {
      money += Math.round(Math.sin(d) * 5000);
      return [d, 2000 + d * 13, money, Math.round((0.5 + Math.sin(d / 9) * 0.2) * 1000) / 1000, 900 + d, 4000 + d * 3, 3500, 300 + d, d % 50, Math.round(0.4 * 1000) / 1000, Math.round(12.34 * 10) / 10];
    });
    const p = packHistory(rows);
    expect(unpackHistory(p)).toEqual(rows);
    expect(p.length * 3).toBeLessThan(JSON.stringify(rows).length);
    expect(unpackHistory("!!")).toBeNull();
    expect(unpackHistory(p.slice(0, 40))).toBeNull();
    expect(unpackHistory(packHistory([]))).toEqual([]);
    expect(HISTORY_MAX).toBe(3650);
    const g = new Game(7);
    g.records.load({ history: rows.slice(0, 3) });
    expect(g.records.history).toEqual(rows.slice(0, 3));
    const saved = g.records.save() as { historyPacked: string };
    const h = new Game(7);
    h.records.load(saved);
    expect(h.records.history).toEqual(rows.slice(0, 3));
  });
});
