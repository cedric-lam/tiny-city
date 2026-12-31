import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";

const fingerprint = (g: Game) => {
  let h = 0;
  for (const b of g.city.buildings.values()) h = (h * 31 + b.x * 7 + b.z * 13 + b.kind.length) >>> 0;
  return `${g.city.buildings.size}:${h}`;
};

describe("city generator", () => {
  it("the same seed and options give the same city; another seed a different one", () => {
    const a = new Game();
    a.generateCity(42, { maxBuildings: 600 });
    const b = new Game();
    b.generateCity(42, { maxBuildings: 600 });
    expect(fingerprint(a)).toBe(fingerprint(b));
    const c = new Game();
    c.generateCity(43, { maxBuildings: 600 });
    expect(fingerprint(c)).not.toBe(fingerprint(a));
    expect(a.city.buildings.size).toBeLessThanOrEqual(600 + 20);
  });

  it("options shape the city: services, green and homes mixes, block size", () => {
    const count = (g: Game, kinds: string[]) => [...g.city.buildings.values()].filter((b) => kinds.includes(b.kind)).length;
    const plain = new Game();
    plain.generateCity(7, { maxBuildings: 800 });
    const svc = new Game();
    svc.generateCity(7, { maxBuildings: 800, services: true });
    expect(count(svc, ["school", "clinic", "busstop", "library"])).toBeGreaterThan(count(plain, ["school", "clinic", "busstop", "library"]));
    const green = new Game();
    green.generateCity(7, { maxBuildings: 800, mix: "green" });
    expect(count(green, ["park", "plaza"])).toBeGreaterThan(count(plain, ["park", "plaza"]));
    const homes = new Game();
    homes.generateCity(7, { maxBuildings: 800, mix: "homes" });
    expect(count(homes, ["house", "apartment"])).toBeGreaterThan(count(plain, ["house", "apartment"]));
    const big = new Game();
    big.generateCity(7, { maxBuildings: 800, spacing: 10 });
    expect(fingerprint(big)).not.toBe(fingerprint(plain));
  });

  it("plain auto-grow is unchanged by the generator options (same city as before phase 3 E2)", () => {
    const g = new Game();
    g.toggleAutoGrow();
    for (let i = 0; i < 4000 && g.autoGrowing; i++) g.update(0.05);
    expect(g.city.buildings.size).toBe(4201);
  });
});
