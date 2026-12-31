import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { STRINGS } from "../../src/ui/i18n";
import { MemoryStore } from "./helpers";

// Node's fs, loaded at run time (the project's type settings are for the browser).
interface Fs {
  readdirSync(p: string): string[];
  readFileSync(p: string, enc: string): string;
  statSync(p: string): { isDirectory(): boolean };
}
const fsName = "node:fs";
const fs = (await import(/* @vite-ignore */ fsName)) as Fs;
const { readFileSync } = fs;

function files(dir: string): string[] {
  return fs.readdirSync(dir).flatMap((f: string) => {
    const p = `${dir}/${f}`;
    return fs.statSync(p).isDirectory() ? files(p) : p.endsWith(".ts") ? [p] : [];
  });
}

describe("hardening (phase 3 K)", () => {
  it("every literal i18n key used in the interface exists", () => {
    const keys = new Set(Object.keys(STRINGS));
    const missing: string[] = [];
    for (const f of files("src")) {
      const src = readFileSync(f, "utf8");
      for (const m of src.matchAll(/\b(?:t|tr)\("([a-zA-Z][\w.]*)"/g)) if (!keys.has(m[1])) missing.push(`${f}: ${m[1]}`);
      for (const m of src.matchAll(/addSideButton\("([\w.]+)"/g)) if (!keys.has(m[1])) missing.push(`${f}: ${m[1]}`);
    }
    expect(missing).toEqual([]);
  });

  it("the game layer never touches the browser, three.js or Math.random", () => {
    for (const f of files("src/game")) {
      const src = readFileSync(f, "utf8");
      expect(/from "three"|\bdocument\.|\bwindow\.|Math\.random\(/.test(src), f).toBe(false);
    }
  });

  it("a phase-2 save (no phase-3 blocks) loads and plays on", () => {
    const g = new Game();
    g.generateCity(11, { maxBuildings: 600 });
    const store = new MemoryStore();
    g.saveTo(store);
    const raw = JSON.parse([...store.data.values()].find((v) => v.startsWith("{"))!);
    for (const k of ["land", "player", "activities", "scenario", "terrain", "civics", "story"]) delete raw.ext[k];
    const g2 = new Game();
    const r = g2.importText(JSON.stringify(raw));
    expect(r.ok, r.message).toBe(true);
    expect(g2.city.buildings.size).toBe(g.city.buildings.size);
    for (let i = 0; i < 200; i++) g2.update(0.1);
    expect(g2.sim.population).toBeGreaterThan(0);
  });

  it("a full city's save fits comfortably in browser storage with its spare copy and three slots", () => {
    const g = new Game();
    g.toggleAutoGrow();
    for (let i = 0; i < 4000 && g.autoGrowing; i++) g.update(0.05);
    const size = g.exportText().length;
    // localStorage is about 5 million characters per site; autosave + previous + 3 slots must fit.
    expect(size * 5).toBeLessThan(4_000_000);
    console.log(`save size of a ${g.city.buildings.size}-building city: ${size} characters`);
  });
});
