import { describe, expect, it } from "vitest";
import { compareVersions, parsePack, resolvePacks, validatePack, type ContentPack } from "../../src/game/content-pack";
import { decodeShare, encodeShare, parseSharedView } from "../../src/game/share";
import { Game } from "../../src/game/game";
import { parseBlueprint } from "../../src/game/blueprint";
import { findGrass } from "./helpers";

const pack = (id: string, v = "1.0.0", requires: { id: string; min: string }[] = [], minGame = 1): ContentPack => {
  const r = validatePack({ format: "tiny-city-pack", version: 2, id, name: id, packVersion: v, requires, minGame, items: [{ id: "x", kind: "food", name: "X", price: 10 }] });
  if (!r.ok) throw new Error(r.errors.join());
  return r.pack;
};

describe("pack versions and dependencies", () => {
  it("format 1 packs still load; format 2 fields are checked", () => {
    expect(parsePack(JSON.stringify({ format: "tiny-city-pack", version: 1, id: "old", name: "Old" })).ok).toBe(true);
    expect(validatePack({ format: "tiny-city-pack", version: 1, id: "a", name: "A", packVersion: "1.0.0" }).ok).toBe(false);
    expect(validatePack({ format: "tiny-city-pack", version: 2, id: "a", name: "A", packVersion: "one" }).ok).toBe(false);
    // Format 3 is current since phase 4 (Y1); 4 is from the future.
    const future = validatePack({ format: "tiny-city-pack", version: 4, id: "a", name: "A" });
    expect(!future.ok && future.errors[0]).toMatch(/newer Tiny City/);
    expect(validatePack({ format: "tiny-city-pack", version: 2, id: "a", name: "A", requires: [{ id: "a" }] }).ok).toBe(false);
    expect(compareVersions("1.10.0", "1.9.9")).toBe(1);
    expect(compareVersions("2.0.0", "2.0.0")).toBe(0);
  });

  it("missing, too-old, game-level and looped dependencies keep a pack out; chains resolve in order", () => {
    const base = pack("base", "1.2.0");
    const addon = pack("addon", "1.0.0", [{ id: "base", min: "1.1.0" }]);
    const strict = pack("strict", "1.0.0", [{ id: "base", min: "2.0.0" }]);
    const orphan = pack("orphan", "1.0.0", [{ id: "nothere", min: "1.0.0" }]);
    const onTop = pack("ontop", "1.0.0", [{ id: "orphan", min: "1.0.0" }]);
    const future = pack("future", "1.0.0", [], 9);
    const a = pack("loopa", "1.0.0", [{ id: "loopb", min: "1.0.0" }]);
    const b = pack("loopb", "1.0.0", [{ id: "loopa", min: "1.0.0" }]);
    const r = resolvePacks([addon, base, strict, orphan, onTop, future, a, b]);
    expect(r.active.map((p) => p.id)).toEqual(["base", "addon"]);
    const why = Object.fromEntries(r.problems.map((p) => [p.id, p.reason]));
    expect(why).toMatchObject({ strict: "old", orphan: "missing", ontop: "missing", future: "game", loopa: "cycle", loopb: "cycle" });
  });
});

describe("share codes", () => {
  it("a blueprint survives a share code round trip and the code is shorter than its JSON", async () => {
    const g = new Game();
    g.sim.money = 1e6;
    const s = findGrass(g.city, 10, 5);
    g.placeRoad(s.x, s.z + 3, s.x + 9, s.z + 3);
    for (let i = 0; i < 6; i++) g.city.place("house", s.x + i, s.z + 2, 0);
    const bp = g.copyArea(s.x, s.z, s.x + 9, s.z + 3, "Row")!;
    const code = await encodeShare("blueprint", bp);
    expect(code.startsWith("TCB1.")).toBe(true);
    expect(code.length).toBeLessThan(JSON.stringify(bp).length);
    const back = await decodeShare(code);
    expect(back.ok && back.kind).toBe("blueprint");
    if (back.ok) expect(parseBlueprint(back.data)).toEqual({ ok: true, bp });
  });

  it("damaged and foreign codes are refused; view codes are checked", async () => {
    expect((await decodeShare("hello")).ok).toBe(false);
    expect((await decodeShare("TCB1.!!!!")).ok).toBe(false);
    expect((await decodeShare("TCB1.AAAA")).ok).toBe(false);
    const code = await encodeShare("view", { map: 1, target: [1, 0, 2], position: [5, 5, 5], hour: 26, message: "Hi\nthere" });
    const d = await decodeShare(code);
    expect(d.ok && d.kind).toBe("view");
    const v = d.ok ? parseSharedView(d.data) : null;
    expect(v).toMatchObject({ map: 1, hour: 2, message: "Hi there" });
    expect(parseSharedView({ map: 1, target: [1, 2], position: [0, 0, 0] })).toBeNull();
  });
});
