// Final batch: the oldest save format (v1: no day counter, no system blocks) loads, migrates to v3, gets every
// phase 4–6 system on its first morning, plays a month, and saves and reloads to the same text.
import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { SAVE_VERSION } from "../../src/game/config";
import { MemoryStore } from "../game/helpers";

const fsName = "node:fs";
const fs = (await import(/* @vite-ignore */ fsName)) as { readFileSync(p: string, enc: string): string };

describe("oldest save format (final batch)", () => {
  it("a v1 save migrates, plays 30 days with every phase 6 system, and saves and reloads exactly", () => {
    const v2 = JSON.parse(fs.readFileSync("tests/fixtures/phase2-save.json", "utf8"));
    // v1 had no day counter and no extension blocks.
    const v1: Record<string, unknown> = { ...v2, v: 1 };
    delete v1.day;
    delete v1.ext;
    const g = new Game();
    const r = g.importText(JSON.stringify(v1));
    expect(r.ok, r.message).toBe(true);
    expect(g.city.buildings.size).toBe((v2.buildings as unknown[]).length);
    expect(g.clock.day).toBe(0);
    g.setClockSpeed(3);
    while (g.clock.day < 30) g.update(3);
    expect(g.city.buildings.size).toBeGreaterThanOrEqual((v2.buildings as unknown[]).length);
    expect(Number.isFinite(g.sim.money)).toBe(true);
    expect(g.sim.population).toBeGreaterThan(0);
    // Phase 6 systems are running on the migrated city.
    expect(g.hoods.hoods.some((h) => h.identity !== "empty")).toBe(true);
    expect(g.commerce.report.shops).toBeGreaterThan(0);
    expect(g.mobility.report.commute.minutes).toBeGreaterThan(0);
    expect(g.ecology.report.heat).toBeGreaterThan(0);
    const out = JSON.parse(g.exportText());
    expect(out.v).toBe(SAVE_VERSION);
    for (const id of ["history", "hoods", "lifestyle", "mobility", "ecology", "commerce"]) expect(out.ext[id], id).toBeTruthy();
    const store = new MemoryStore();
    g.saveTo(store);
    const k = new Game();
    expect(k.loadFrom(store).ok).toBe(true);
    expect(k.exportText()).toBe(g.exportText());
  }, 120_000);
});
