// Phase 4, Y1: pack format 3 (building looks, radio lines, outfit colours, furniture glyphs), painting looks
// onto buildings, and pack radio lines on the town radio.
import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { GLYPHS, PACK_FORMAT, parsePack } from "../../src/game/content-pack";
import { radioLines } from "../../src/game/radio";

const look = { id: "teahouse", name: "Tea house", base: "shop", floors: 2, walls: "#E8DCC8", roof: "#4a5262", trim: "#f4f0e8", roofStyle: "gable", awning: "#d84a3a", sign: null };
const pack = (extra: Record<string, unknown> = {}) => JSON.stringify({ format: PACK_FORMAT, version: 3, id: "studio", name: "Studio", looks: [look], radio: ["Good morning from the studio!"], items: [{ id: "jacket", kind: "clothing", name: "Jacket", price: 400, colour: "#3a6ad8" }, { id: "chair", kind: "furniture", name: "Chair", price: 300, deco: 4, glyph: GLYPHS[0] }], ...extra });

describe("creator tools (phase 4, Y1)", () => {
  it("format 3 packs carry looks, radio lines, outfit colours and furniture glyphs, all checked", () => {
    const r = parsePack(pack());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.pack.looks[0]).toMatchObject({ id: "studio.teahouse", walls: "#e8dcc8", base: "shop", sign: null });
    expect(r.pack.radio).toEqual(["Good morning from the studio!"]);
    expect(r.pack.items.find((i) => i.kind === "clothing")!.colour).toBe("#3a6ad8");
    expect(r.pack.items.find((i) => i.kind === "furniture")!.glyph).toBe(GLYPHS[0]);
    const bad = (x: Record<string, unknown>) => parsePack(pack(x));
    expect(bad({ looks: [{ ...look, walls: "red" }] }).ok).toBe(false);
    expect(bad({ looks: [{ ...look, floors: 30 }] }).ok).toBe(false);
    expect(bad({ looks: [{ ...look, base: "castle" }] }).ok).toBe(false);
    expect(bad({ looks: [{ ...look, script: "alert(1)" }] }).ok).toBe(false);
    expect(bad({ items: [{ id: "x", kind: "furniture", name: "X", price: 1, glyph: "<img>" }] }).ok).toBe(false);
    expect(bad({ items: [{ id: "x", kind: "furniture", name: "X", price: 1, colour: "#123456" }] }).ok).toBe(false);
    expect(bad({ radio: Array(101).fill("hi") }).ok).toBe(false);
    expect(bad({ version: 2 }).ok).toBe(false);
    // Older packs still load (no looks).
    const v2 = parsePack(JSON.stringify({ format: PACK_FORMAT, version: 2, id: "old", name: "Old", items: [] }));
    expect(v2.ok && v2.pack.looks).toEqual([]);
  });

  it("a look paints onto a building of its base, survives a save, and is dropped when the building goes", () => {
    const g = new Game(7);
    g.setDifficulty("sandbox");
    g.generateCity(3, { maxBuildings: 300 });
    const r = parsePack(pack());
    if (!r.ok) throw new Error("pack");
    const C = g.creator;
    const rev = C.revision;
    C.setPacks(r.pack.looks, r.pack.radio);
    expect(C.revision).toBeGreaterThan(rev);
    const shop = [...g.city.buildings.values()].find((b) => g.city.buildings.get(b.id) && ["cafe", "bakery", "grocery", "shop_clothing"].includes(b.kind))!;
    const home = [...g.city.buildings.values()].find((b) => b.kind === "house" || b.kind === "apartment")!;
    expect(C.apply(home.x, home.z, "studio.teahouse").message).toMatch(/for shops/);
    expect(C.apply(shop.x, shop.z, "studio.nope").ok).toBe(false);
    expect(C.apply(shop.x, shop.z, "studio.teahouse").ok).toBe(true);
    expect(C.lookFor(shop)?.look.name).toBe("Tea house");
    const json = g.exportText();
    const h = new Game(7);
    h.creator.setPacks(r.pack.looks, r.pack.radio);
    expect(h.importText(json).ok).toBe(true);
    const shop2 = [...h.city.buildings.values()].find((b) => b.x === shop.x && b.z === shop.z)!;
    expect(h.creator.lookFor(shop2)?.index).toBe(0);
    // Without the pack the building keeps its usual look (and the saved choice waits for the pack).
    h.creator.setPacks([], []);
    expect(h.creator.lookFor(shop2)).toBeNull();
    expect(C.apply(shop.x, shop.z, null).ok).toBe(true);
    expect(C.apply(shop.x, shop.z, null).ok).toBe(false);
    C.apply(shop.x, shop.z, "studio.teahouse");
    g.city.removeBuilding(shop.id);
    C.update(99);
    expect(C.applied.size).toBe(0);
    C.load({ applied: [["1,2", "x.y"], ["bad", "x.y"], [5, 6], ["3,4", "<b>"]] });
    expect([...C.applied.keys()]).toEqual(["1,2"]);
  }, 60_000);

  it("pack radio lines go on the air", () => {
    const g = new Game(7);
    expect(radioLines(g).some((l) => l.key === "radio.custom")).toBe(false);
    g.creator.setPacks([], ["Hello, Tiny City!"]);
    expect(radioLines(g).find((l) => l.key === "radio.custom")?.vars).toEqual({ text: "Hello, Tiny City!" });
  });
});
