// Phase 5, AG: a mature city. The auto-grown demo city is played for three in-game years at 20× (one in-game hour per
// step, as the replay contract), and measured each season: cost of a game day, save size and its biggest blocks,
// journal, records and news sizes, residents. It checks nothing grows without bound. Long: only with
// MATURE_REPORT=1 (writes docs/phase5/mature-city.json). `npx vitest run tests/balance/mature.test.ts`
import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";

const env = (globalThis as unknown as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const on = env.MATURE_REPORT === "1";
const YEARS = Number(env.MATURE_YEARS ?? 3);

describe.skipIf(!on)("mature city (phase 5, AG)", () => {
  it(`plays ${YEARS} years on the demo city and stays bounded`, async () => {
    const g = new Game();
    g.toggleAutoGrow();
    for (let i = 0; i < 6000 && g.autoGrowing; i++) g.update(0.05);
    g.setClockSpeed(3);
    const rows: Record<string, unknown>[] = [];
    const measure = (label: string, dayMs: number) => {
      const o = JSON.parse(g.exportText());
      const blocks = Object.entries(o.ext as Record<string, unknown>).map(([k, v]) => [k, JSON.stringify(v).length] as const).sort((a, b) => b[1] - a[1]);
      const row = {
        label, day: g.clock.day, buildings: g.city.buildings.size, population: g.sim.population, money: Math.round(g.sim.money),
        dayMs: +dayMs.toFixed(1), saveKB: +(g.exportText().length / 1024).toFixed(1), biggest: blocks.slice(0, 5).map(([k, n]) => `${k} ${(n / 1024).toFixed(1)} KB`),
        journal: g.journal.entries.length, news: g.sim.news.length, residents: g.life.residents.length,
        heapMB: Math.round(((globalThis as unknown as { process?: { memoryUsage(): { heapUsed: number } } }).process?.memoryUsage().heapUsed ?? 0) / 1e6),
      };
      rows.push(row);
      console.log(JSON.stringify(row));
      return row;
    };
    measure("grown", 0);
    const seasons = YEARS * 4;
    for (let s = 0; s < seasons; s++) {
      const t0 = performance.now();
      const until = g.clock.day + 91;
      while (g.clock.day < until) g.update(3);
      measure(`year ${Math.floor(s / 4) + 1} season ${(s % 4) + 1}`, (performance.now() - t0) / 91);
    }
    const first = rows[1] as { saveKB: number; dayMs: number }, last = rows.at(-1) as { saveKB: number; dayMs: number; journal: number };
    // Bounded: the save grows by less than half from the first season to the last, and stays under 250 KB (five
    // copies in a 5 MB store); a day costs no more than twice as much at the end.
    expect(last.saveKB).toBeLessThan(250);
    expect(last.saveKB).toBeLessThan(first.saveKB * 1.5);
    expect(last.dayMs).toBeLessThan(first.dayMs * 2 + 20);
    const fsName = "node:fs";
    const fs = (await import(/* @vite-ignore */ fsName)) as { writeFileSync(p: string, s: string): void };
    fs.writeFileSync("docs/phase5/mature-city.json", JSON.stringify(rows, null, 1));
  }, 3_600_000);
});
