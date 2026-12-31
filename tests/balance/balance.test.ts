// Balance regression tests (phase 4, M): short scripted runs that must keep the tuned economy's shape.
// The long runs and the before/after numbers are in the report (report.test.ts, docs/phase4.md "M Balance").
import { describe, expect, it } from "vitest";
import { runBalance, summarise } from "../../src/game/balance";
import { DIFFICULTIES, DIFFICULTY_IDS } from "../../src/game/difficulty";
import { Game } from "../../src/game/game";
import { MemoryStore } from "../game/helpers";

describe("balance regression (phase 4, M)", () => {
  it("a zoned town with services grows past 1,000 residents in 30 days and pays its way", () => {
    const r = runBalance({ seed: 20261220, style: "zoner", days: 30, difficulty: "normal", scale: "town" });
    const s = summarise(r);
    expect(s.popEnd as number).toBeGreaterThan(1000);
    expect(s.net as number).toBeGreaterThan(0);
    expect(s.softLock).toBe(false);
    expect(s.happy as number).toBeGreaterThan(0.5);
    // Jobs and workers stay in step: neither side above a quarter.
    expect(s.unemployment as number).toBeLessThan(0.25);
    expect(s.vacancies as number).toBeLessThan(0.25);
  }, 120_000);

  it("building by hand is slow but never an economic dead end", () => {
    const s = summarise(runBalance({ seed: 7, style: "builder", days: 30, difficulty: "normal", scale: "town" }));
    expect(s.softLock).toBe(false);
    expect(s.popEnd as number).toBeGreaterThan(200);
  }, 120_000);

  it("overspending on civic buildings leaves a positive budget, not a dead end", () => {
    const s = summarise(runBalance({ seed: 20261220, style: "spender", days: 30, difficulty: "normal", scale: "town" }));
    expect(s.softLock).toBe(false);
    expect(s.net as number).toBeGreaterThan(0);
  }, 120_000);

  it("difficulties are ordered by money, and all of them grow", () => {
    const run = (difficulty: "relaxed" | "normal" | "challenging") => summarise(runBalance({ seed: 20261220, style: "zoner", days: 25, difficulty, scale: "town" }));
    const [r, n, c] = [run("relaxed"), run("normal"), run("challenging")];
    // The scripted player zones at the same pace on every difficulty, so towns are about the same size...
    for (const x of [r, n, c]) expect(x.popEnd as number).toBeGreaterThan(700);
    // ...and the difference is the budget: more left on relaxed, less on challenging.
    expect(r.moneyEnd as number).toBeGreaterThan(n.moneyEnd as number);
    expect(n.moneyEnd as number).toBeGreaterThan(c.moneyEnd as number);
    expect(r.net as number).toBeGreaterThan(c.net as number);
    expect(DIFFICULTIES.challenging.grantCap).toBeLessThan(DIFFICULTIES.normal.grantCap);
  }, 240_000);

  it("the grant never pays more than a good city earns: broke cities get at most grantCap a day", () => {
    const g = new Game();
    g.sim.money = 0;
    g.sim.update(0, 1, 8);
    g.sim.update(0, 2, 8);
    expect(g.sim.money).toBeLessThanOrEqual(DIFFICULTIES.normal.grantCap * 2 + 1);
    expect(g.sim.money).toBeGreaterThan(0);
  });

  it("sandbox: everything free and unlocked; difficulty is saved and old saves load as normal", () => {
    const g = new Game();
    g.setDifficulty("sandbox");
    expect(g.sim.costOf("tvtower")).toBe(0);
    expect(g.sim.isUnlocked("tvtower")).toBe(true);
    expect(g.sim.money).toBeGreaterThanOrEqual(DIFFICULTIES.sandbox.startMoney);
    const store = new MemoryStore();
    g.saveTo(store);
    const g2 = new Game();
    expect(g2.loadFrom(store).ok).toBe(true);
    expect(g2.sim.difficulty).toBe("sandbox");
    // A phase-3 save has no difficulty field.
    const raw = JSON.parse(store.getItem("tiny-city.save")!);
    const strip = (o: unknown): void => {
      if (!o || typeof o !== "object") return;
      for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
        if (k === "difficulty") delete (o as Record<string, unknown>)[k];
        else strip(v);
      }
    };
    strip(raw);
    const g3 = new Game();
    expect(g3.importText(JSON.stringify(raw)).ok).toBe(true);
    expect(g3.sim.difficulty).toBe("normal");
    for (const id of DIFFICULTY_IDS) expect(DIFFICULTIES[id].id).toBe(id);
  });

  it("starting a new game on a difficulty sets its money; changing it later keeps the money", () => {
    const g = new Game();
    g.setDifficulty("challenging");
    expect(g.sim.money).toBe(DIFFICULTIES.challenging.startMoney);
    g.sim.money = 12345;
    g.city.place("house", 150, 100, 0);
    g.setDifficulty("relaxed");
    expect(g.sim.money).toBe(12345);
  });
});
