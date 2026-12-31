import { describe, expect, it } from "vitest";
import { DAMAGED_KEY, PREV_KEY, SAVE_KEY } from "../../src/game/config";
import { Game } from "../../src/game/game";
import { MemoryStore, findGrass } from "./helpers";

describe("damaged-save recovery", () => {
  it("keeps the previous save and loads it when the latest is damaged", () => {
    const g = new Game();
    g.sim.money = 1e6;
    const s = findGrass(g.city, 6, 3);
    const store = new MemoryStore();
    g.placeRoad(s.x, s.z, s.x + 4, s.z);
    g.saveTo(store);
    g.city.place("house", s.x, s.z + 1, 0);
    g.saveTo(store);
    expect(store.getItem(PREV_KEY)).not.toBeNull();
    // Damage the latest save (cut short, as after a crash while writing).
    const latest = store.getItem(SAVE_KEY)!;
    store.setItem(SAVE_KEY, latest.slice(0, latest.length / 2));
    const g2 = new Game();
    const r = g2.loadWithRecovery(store);
    expect(r.ok).toBe(true);
    expect(r.recovered).toBe(PREV_KEY);
    expect(g2.city.isRoad(s.x + 2, s.z)).toBe(true);
    expect(store.getItem(DAMAGED_KEY)).toBe(latest.slice(0, latest.length / 2));
    // A save from another map is not "recovered" over.
    const g3 = new Game(123);
    expect(g3.loadWithRecovery(store).ok).toBe(false);
  });
});
