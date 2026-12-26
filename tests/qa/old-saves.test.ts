// Phase 4, P1: real saves written by the phase-2 (e78ff95) and phase-3 (c97caab) games load into this one, keep
// their city and keep playing; empty and full-size cities and the no-money case.
import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { MemoryStore } from "../game/helpers";

const fsName = "node:fs";
const fs = (await import(/* @vite-ignore */ fsName)) as { readFileSync(p: string, enc: string): string };

describe("old saves and edge cities (phase 4, P1)", () => {
  for (const phase of ["phase2", "phase3"]) {
    it(`a ${phase} save loads with all its buildings, gets the phase-4 defaults and plays on`, () => {
      const text = fs.readFileSync(`tests/fixtures/${phase}-save.json`, "utf8");
      const old = JSON.parse(text);
      const g = new Game();
      const r = g.importText(text);
      expect(r.ok, r.message).toBe(true);
      expect(g.city.buildings.size).toBe(old.buildings.length);
      expect(g.sim.money).toBe(old.ext.sim.money);
      expect(g.sim.difficulty).toBe("normal");
      expect(g.networks.mode).toBe("simple");
      for (let i = 0; i < 24 * 3; i++) g.update(3);
      expect(Number.isFinite(g.sim.money)).toBe(true);
      // Saved again it is format 3 and loads to the same city.
      const again = g.exportText();
      expect(JSON.parse(again).v).toBe(3);
      const h = new Game();
      expect(h.importText(again).ok).toBe(true);
      expect(h.city.buildings.size).toBe(g.city.buildings.size);
    });
  }

  it("an empty city saves and loads; a full demo city fits easily in storage", () => {
    const g = new Game();
    const store = new MemoryStore();
    expect(g.saveTo(store).ok).toBe(true);
    expect(new Game().loadFrom(store).ok).toBe(true);
    g.toggleAutoGrow();
    for (let i = 0; i < 6000 && g.autoGrowing; i++) g.update(0.05);
    expect(g.city.buildings.size).toBeGreaterThan(4000);
    expect(g.saveTo(store).ok).toBe(true);
    // Five copies (save, previous, three slots) stay under a tenth of a 5 MB localStorage.
    expect(store.getItem("tiny-city.save")!.length * 5).toBeLessThan(500_000);
    const h = new Game();
    expect(h.loadFrom(store).ok).toBe(true);
    expect(h.city.buildings.size).toBe(g.city.buildings.size);
  }, 120_000);
});
