// Phase 5, AG: save-corruption recovery drills. Each drill damages the browser save in a way that happens in real
// life (a crash while writing, a full disk, a hand edit, a cleaner tool, a newer game version) and checks three
// things: nothing throws, the player gets the best city that can still be had (the latest, the previous, the
// generator backup, or a fresh map) with a message saying so, and the game plays on for a day afterwards.
import { describe, expect, it } from "vitest";
import { BACKUP_KEY, DAMAGED_KEY, PREV_KEY, SAVE_KEY } from "../../src/game/config";
import { Game } from "../../src/game/game";
import { MemoryStore, TinyStore, findGrass } from "./helpers";

/** A town with two saves: previous (a road) and latest (the road and three houses). */
function town(store: MemoryStore): { previous: string; latest: string; spot: { x: number; z: number } } {
  const g = new Game();
  g.setDifficulty("sandbox");
  const s = findGrass(g.city, 8, 3);
  g.placeRoad(s.x, s.z, s.x + 6, s.z);
  g.saveTo(store);
  for (let i = 0; i < 3; i++) g.city.place("house", s.x + i * 2, s.z + 1, 2);
  g.update(1);
  g.saveTo(store);
  return { previous: store.getItem(PREV_KEY)!, latest: store.getItem(SAVE_KEY)!, spot: s };
}

/** Load as the page does at start, then play a day; report what came back. */
function boot(store: MemoryStore): { r: ReturnType<Game["loadWithRecovery"]>; g: Game; houses: number; road: boolean; playedOn: boolean } {
  const g = new Game();
  let r!: ReturnType<Game["loadWithRecovery"]>;
  expect(() => (r = g.loadWithRecovery(store))).not.toThrow();
  const day = g.clock.day;
  g.setClockSpeed(3);
  expect(() => { for (let i = 0; i < 24; i++) g.update(3); }).not.toThrow();
  const houses = [...g.city.buildings.values()].filter((b) => b.kind === "house").length;
  return { r, g, houses, road: g.city.stats().roads > 0, playedOn: g.clock.day > day && Number.isFinite(g.sim.money) };
}

const flip = (s: string, at: number) => s.slice(0, at) + String.fromCharCode(s.charCodeAt(at) ^ 0x15) + s.slice(at + 1);

describe("save-corruption recovery drills (phase 5, AG)", () => {
  const drills: [string, (s: MemoryStore, t: ReturnType<typeof town>) => void, "latest" | "previous" | "backup" | "fresh", string?][] = [
    ["latest save cut short (crash while writing)", (s, t) => s.setItem(SAVE_KEY, t.latest.slice(0, Math.floor(t.latest.length * 0.6))), "previous"],
    ["latest save emptied (a cleaner tool, an unfinished write)", (s) => s.setItem(SAVE_KEY, ""), "previous"],
    ["latest save is not JSON (a byte flipped in a brace)", (s, t) => s.setItem(SAVE_KEY, flip(t.latest, 0)), "previous"],
    ["latest save is JSON but the building block is damaged", (s, t) => { const o = JSON.parse(t.latest); o.packed.data = "!!!"; s.setItem(SAVE_KEY, JSON.stringify(o)); }, "previous"],
    ["latest save has a damaged system block (it falls back to defaults, the city stays)", (s, t) => { const o = JSON.parse(t.latest); o.ext.folk = "garbage"; o.ext.sim = { money: "lots" }; s.setItem(SAVE_KEY, JSON.stringify(o)); }, "latest"],
    ["latest save has a bad day number", (s, t) => { const o = JSON.parse(t.latest); o.day = -5; s.setItem(SAVE_KEY, JSON.stringify(o)); }, "previous"],
    ["latest save from a newer Tiny City (not overwritten by an older copy)", (s, t) => { const o = JSON.parse(t.latest); o.v = 99; s.setItem(SAVE_KEY, JSON.stringify(o)); }, "fresh", "newer Tiny City"],
    ["latest and previous both cut short; the generator backup is good", (s, t) => { s.setItem(BACKUP_KEY, t.previous); s.setItem(SAVE_KEY, t.latest.slice(0, 100)); s.setItem(PREV_KEY, t.previous.slice(0, 100)); }, "backup"],
    ["every copy damaged", (s, t) => { s.setItem(SAVE_KEY, t.latest.slice(0, 50)); s.setItem(PREV_KEY, "{"); s.setItem(BACKUP_KEY, "null"); }, "fresh"],
    ["latest save is a city on another map", (s) => { const other = new Game(99); s.setItem(SAVE_KEY, other.exportText()); }, "fresh", "different map"],
    ["a stray damaged copy from last time is left alone", (s, t) => { s.setItem(DAMAGED_KEY, "old junk"); s.setItem(SAVE_KEY, t.latest); }, "latest"],
    ["save ids damaged (buildings come back numbered from 1)", (s, t) => { const o = JSON.parse(t.latest); o.ids = "@@@@"; s.setItem(SAVE_KEY, JSON.stringify(o)); }, "latest"],
  ];
  for (const [name, damage, expectWhat, messageHas] of drills) {
    it(name, () => {
      const store = new MemoryStore();
      const t = town(store);
      damage(store, t);
      const before = store.getItem(SAVE_KEY);
      const { r, houses, road, playedOn } = boot(store);
      expect(playedOn).toBe(true);
      if (expectWhat === "latest") {
        expect(r.ok, r.message).toBe(true);
        expect(houses).toBe(3);
      } else if (expectWhat === "previous") {
        expect(r.recovered).toBe(PREV_KEY);
        expect(houses).toBe(0);
        expect(road).toBe(true);
        expect(r.message).toMatch(/damaged, so the previous save was loaded/);
        // The damaged copy is kept for a bug report, and the good one becomes the save.
        expect(store.getItem(DAMAGED_KEY)).toBe(before);
        expect(store.getItem(SAVE_KEY)).toBe(t.previous);
      } else if (expectWhat === "backup") {
        expect(r.recovered).toBe(BACKUP_KEY);
        expect(road).toBe(true);
        expect(r.message).toMatch(/backup save was loaded/);
      } else {
        expect(r.ok).toBe(false);
        expect(houses).toBe(0);
        if (messageHas) expect(r.message).toContain(messageHas);
        // A newer game's save, or another map's, is never overwritten by recovery.
        if (messageHas) expect(store.getItem(SAVE_KEY)).toBe(before);
      }
    });
  }

  it("a full disk: the city still saves by dropping spare copies, and a refused save leaves the last good one", () => {
    const g = new Game();
    g.toggleAutoGrow();
    for (let i = 0; i < 6000 && g.autoGrowing; i++) g.update(0.05);
    const size = g.exportText().length;
    // Room for the save and a little: the previous copy and the backup have to go.
    const store = new TinyStore(Math.floor(size * 2.2));
    store.setItem(BACKUP_KEY, "x".repeat(Math.floor(size * 0.5)));
    expect(g.saveTo(store).ok).toBe(true);
    g.update(3);
    const r = g.saveTo(store);
    expect(r.ok, r.message).toBe(true);
    const h = new Game();
    expect(h.loadWithRecovery(store).ok).toBe(true);
    expect(h.city.buildings.size).toBe(g.city.buildings.size);
    // No room at all: refused with a clear message, the last good save untouched.
    const full = new TinyStore(10);
    expect(g.saveTo(full).ok).toBe(false);
    expect(g.message.message).toMatch(/storage full or blocked/);
    // A store that throws on every read (blocked storage) never crashes the start.
    const blocked = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    expect(() => new Game().loadWithRecovery(blocked)).not.toThrow();
    expect(new Game().loadWithRecovery(blocked).ok).toBe(false);
  }, 120_000);

  it("random damage to a grown city's save (120 drills; 800 with FUZZ_ROUNDS=800): never a crash, always a playable city", () => {
    const g = new Game();
    g.toggleAutoGrow();
    for (let i = 0; i < 6000 && g.autoGrowing; i++) g.update(0.05);
    const good = g.exportText();
    const prev = (() => { g.update(3); return g.exportText(); })();
    let seed = 2024, recovered = 0, kept = 0, fresh = 0;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const rounds = Number((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.FUZZ_ROUNDS ?? 120);
    for (let i = 0; i < rounds; i++) {
      let s = good;
      const kind = i % 4;
      if (kind === 0) s = s.slice(0, Math.floor(rnd() * s.length));
      else if (kind === 1) for (let k = 0; k < 1 + Math.floor(rnd() * 5); k++) s = flip(s, Math.floor(rnd() * s.length));
      else if (kind === 2) { const a = Math.floor(rnd() * s.length), b = Math.min(s.length, a + Math.floor(rnd() * 400)); s = s.slice(0, a) + s.slice(b); }
      else { const a = Math.floor(rnd() * s.length); s = s.slice(0, a) + s.slice(a, a + 200) + s.slice(a); }
      const store = new MemoryStore();
      store.setItem(PREV_KEY, prev);
      store.setItem(SAVE_KEY, s);
      const h = new Game();
      let r!: ReturnType<Game["loadWithRecovery"]>;
      expect(() => (r = h.loadWithRecovery(store))).not.toThrow();
      if (r.recovered) recovered++;
      else if (r.ok) kept++;
      else fresh++;
      if (i % 10 === 0) expect(() => { for (let k = 0; k < 8; k++) h.update(3); }).not.toThrow();
      expect(Number.isFinite(h.sim.money)).toBe(true);
    }
    // Most damage is caught and the previous save comes back; damage inside a text field is harmless.
    expect(recovered).toBeGreaterThan(rounds * 0.4);
    console.log(`recovery drills: ${rounds} damaged saves → ${recovered} recovered from the previous save, ${kept} loaded as they were, ${fresh} fresh`);
  }, 300_000);
});
