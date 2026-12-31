import examplePack from "../../docs/example-pack.json";
import { describe, expect, it } from "vitest";
import { parsePack } from "../../src/game/content-pack";
import { Game } from "../../src/game/game";

const example = JSON.stringify(examplePack);
const bad = (patch: (o: Record<string, unknown>) => void) => {
  const o = JSON.parse(example);
  patch(o);
  return parsePack(JSON.stringify(o));
};

describe("content packs", () => {
  it("the documented example pack is valid and namespaces its ids", () => {
    const r = parsePack(example);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.pack.items.map((i) => i.id)).toContain("seaside.parasol");
      expect(r.pack.dialogue.length).toBe(2);
    }
  });

  it("rejects malformed and unsafe packs with paths in the errors", () => {
    expect(parsePack("{nope").ok).toBe(false);
    expect(parsePack("[]").ok).toBe(false);
    expect(parsePack("x".repeat(300_000)).ok).toBe(false);
    const cases: [string, (o: Record<string, unknown>) => void][] = [
      ["pack.format", (o) => (o.format = "other")],
      ["pack.script", (o) => (o.script = "alert(1)")],
      ["pack.items[0].price", (o) => ((o.items as Record<string, unknown>[])[0].price = -5)],
      ["pack.items[1].kind", (o) => ((o.items as Record<string, unknown>[])[1].kind = "spaceship")],
      ["pack.items[0].onload", (o) => ((o.items as Record<string, unknown>[])[0].onload = "x")],
      ["pack.items[2].id", (o) => ((o.items as Record<string, unknown>[])[2].id = "parasol")],
      ["pack.dialogue[0]", (o) => ((o.dialogue as string[])[0] = "line\u0000break")],
      ["pack.id", (o) => (o.id = "../../etc")],
      ["pack.items[1].deco", (o) => ((o.items as Record<string, unknown>[])[1].deco = 3)],
    ];
    for (const [path, patch] of cases) {
      const r = bad(patch);
      expect(r.ok, path).toBe(false);
      if (!r.ok) expect(r.errors.join("\n"), path).toContain(path);
    }
  });

  it("pack items can be bought, caught and saved", () => {
    const r = parsePack(example);
    if (!r.ok) throw new Error("example invalid");
    const g = new Game();
    g.life.extraItems = r.pack.items;
    const day = [...Array(60).keys()].find((d) => g.life.stock(d).some((i) => i.id === "seaside.parasol"))!;
    g.life.wallet = 1e5;
    expect(g.life.buy("seaside.parasol", day).ok).toBe(true);
    expect(g.life.placeAtHome("seaside.parasol").ok).toBe(true);
    expect(g.life.decoration).toBeGreaterThan(0);
    const g2 = new Game();
    g2.life.load(g.life.save());
    expect(g2.life.home).toEqual(["seaside.parasol"]);
  });
});
