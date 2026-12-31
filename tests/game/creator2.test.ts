// Phase 5, AE: creator tools 2. The file checker (packs, scenarios, blueprints and kits, campaigns: every problem
// with its line, place and value; code is never run), the district-kit editor model, the building customiser,
// and scenario format 2 in the editors.
import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { PACK_FORMAT, validatePack } from "../../src/game/content-pack";
import { BLUEPRINT_FORMAT, parseBlueprint } from "../../src/game/blueprint";
import { CUSTOM_MAX, checkCustom, defaultCustom } from "../../src/game/creator";
import { KitDraft, KIT_MAX } from "../../src/game/kit-editor";
import { KIT_IDS, kit } from "../../src/game/kits";
import { SCENARIO_FORMAT, needsFormat2, parseScenario } from "../../src/game/scenario";
import { checkText, explainError, reasonCode, scanJson } from "../../src/game/validator";
import { STRINGS } from "../../src/ui/i18n";
import { MemoryStore, findGrass } from "./helpers";

const pack = (extra: Record<string, unknown> = {}) => ({ format: PACK_FORMAT, version: 3, id: "studio", name: "Studio", items: [{ id: "chair", kind: "furniture", name: "Chair", price: 300, deco: 4 }], ...extra });
const json = (o: unknown) => JSON.stringify(o, null, 2);

describe("file checker (phase 5, AE)", () => {
  it("finds a JSON syntax error's line and column", () => {
    const text = '{\n  "format": "tiny-city-pack",\n  "id": "a"\n  "name": "b"\n}';
    const r = checkText(text);
    expect(r.ok).toBe(false);
    expect(r.problems[0]).toMatchObject({ code: "syntax", line: 4 });
    expect(scanJson('{"a": [1, 2,, 3]}').error).toEqual({ line: 1, column: 13 });
    expect(scanJson("[1, 2]").error).toBeUndefined();
  });

  it("explains every pack problem with its path, line and the value found", () => {
    const text = json(pack({ items: [{ id: "chair", kind: "furniture", name: "Chair", price: 0 }, { id: "chair", kind: "sofa", name: "", price: 5 }] }));
    const r = checkText(text);
    expect(r.kind).toBe("pack");
    expect(r.ok).toBe(false);
    const price = r.problems.find((p) => p.path === "items[0].price")!;
    expect(price).toMatchObject({ code: "whole", vars: { a: "1", b: "100000" }, value: "0" });
    expect(text.split("\n")[price.line! - 1]).toContain('"price": 0');
    expect(r.problems.find((p) => p.path === "items[1].id")).toMatchObject({ code: "duplicate", vars: { a: "chair" } });
    expect(r.problems.find((p) => p.path === "items[1].kind")).toMatchObject({ code: "oneOf" });
    expect(r.problems.find((p) => p.path === "items[1].name")).toMatchObject({ code: "textLength" });
  });

  it("refuses code in packs and says so; HTML in text is only shown as text", () => {
    const withScript = checkText(json(pack({ script: "alert(1)" })));
    expect(withScript.ok).toBe(false);
    expect(withScript.problems[0]).toMatchObject({ path: "script", code: "codeField" });
    const inItem = checkText(json(pack({ items: [{ id: "x", kind: "furniture", name: "X", price: 1, onload: "steal()" }] })));
    expect(inItem.problems.find((p) => p.path === "items[0].onload")?.code).toBe("codeField");
    const html = checkText(json(pack({ name: "<img src=x onerror=alert(1)>" })));
    expect(html.ok).toBe(true);
    expect(html.problems).toEqual([expect.objectContaining({ path: "name", code: "codeText", warning: true })]);
    // Scenarios skip unknown fields: said as a note, still fine.
    const sc = checkText(json({ format: SCENARIO_FORMAT, v: 1, name: "S", objectives: [{ type: "population", target: 10 }], eval: "x" }));
    expect(sc.ok).toBe(true);
    expect(sc.problems[0]).toMatchObject({ path: "eval", code: "codeIgnored", warning: true });
  });

  it("checks scenarios, blueprints and campaigns to the exact field", () => {
    const v1transit = checkText(json({ format: SCENARIO_FORMAT, v: 1, name: "S", objectives: [{ type: "transit", target: 10 }] }));
    expect(v1transit.problems[0]).toMatchObject({ path: "objectives[0].type", code: "needsVersion", vars: { a: "2" } });
    const badMap = checkText(json({ format: SCENARIO_FORMAT, v: 2, name: "S", objectives: [{ type: "population", target: 10 }], map: { style: "moon", size: 256, seed: 1 } }));
    expect(badMap.problems[0]).toMatchObject({ path: "map", code: "map" });
    const okSc = checkText(json({ format: SCENARIO_FORMAT, v: 2, name: "S", days: 30, objectives: [{ type: "transit", target: 10 }], constraints: { maxTax: 9 } }));
    expect(okSc).toMatchObject({ ok: true, kind: "scenario", summary: { name: "S", format: 2, objectives: 1, days: 30 } });
    const bp = { format: BLUEPRINT_FORMAT, v: 1, name: "K", w: 4, d: 4, roads: [], ways: [], zones: [], trees: [], buildings: [["castle", 0, 0, 0, 0]] };
    expect(checkText(json(bp)).problems[0]).toMatchObject({ path: "buildings[0][0]", code: "kind", value: '"castle"' });
    expect(checkText(json({ ...bp, buildings: [["school", 3, 3, 0, 0]] })).problems[0]).toMatchObject({ path: "buildings[0]", code: "fit", vars: { a: "4", b: "4" } });
    expect(checkText(json({ ...bp, roads: [[9, 0, 1]] })).problems[0]).toMatchObject({ path: "roads[0]", code: "cell" });
    const camp = { format: "tiny-city-campaign", name: "C", chapters: [{ format: SCENARIO_FORMAT, v: 1, name: "A", objectives: [{ type: "money", target: 5 }] }, { format: SCENARIO_FORMAT, v: 1, name: "B", days: -3, objectives: [{ type: "money", target: 5 }] }] };
    const cr = checkText(json(camp));
    expect(cr.problems[0]).toMatchObject({ path: "chapters[1].days", code: "whole", value: "-3" });
    expect(cr.problems[0].line).toBeGreaterThan(10);
    expect(checkText(json({ format: "something-else" })).problems[0]).toMatchObject({ code: "format", value: '"something-else"' });
    expect(checkText("").problems[0].code).toBe("empty");
  });

  it("every reason the validators give has a code, and every code has words in three languages", () => {
    const bad = [
      pack({ version: 9 }), pack({ version: "x" }), pack({ id: "Bad Id" }), pack({ packVersion: "one" }), pack({ minGame: 0 }), pack({ requires: [{ id: "BAD" }] }), pack({ requires: "x" }),
      pack({ items: "x" }), pack({ items: [5] }), pack({ items: [{ id: "a", kind: "furniture", name: "A", price: 1, deco: 50 }] }), pack({ items: [{ id: "a", kind: "food", name: "A", price: 1, deco: 2 }] }),
      pack({ items: [{ id: "a", kind: "food", name: "A", price: 1, seasons: ["monsoon"] }] }), pack({ items: [{ id: "a", kind: "food", name: "A", price: 1, night: "yes" }] }),
      pack({ items: [{ id: "a", kind: "food", name: "A", price: 1, colour: "#123456" }] }), pack({ items: [{ id: "a", kind: "furniture", name: "A", price: 1, glyph: "x" }] }),
      pack({ version: 2, items: [{ id: "a", kind: "clothing", name: "A", price: 1, colour: "#123456" }] }), pack({ name: "a\u0001b" }), pack({ dialogue: "x" }), pack({ dialogue: [5] }),
      pack({ looks: [{ id: "l", name: "L", base: "castle", floors: 9, walls: "red", roof: "#000000", trim: "#000000", roofStyle: "dome", awning: 3, sign: null }] }), pack({ looks: "x" }),
      pack({ radio: "x" }), pack({ version: 1, looks: [] }), pack({ format: "x" }), pack({ requires: [{ id: "studio" }] }),
    ];
    const reasons = new Set<string>();
    for (const p of bad) for (const pr of checkText(json(p)).problems) reasons.add(pr.code);
    expect(reasons.has("other")).toBe(false);
    expect(reasons.size).toBeGreaterThan(18);
    for (const err of ["pack: not valid JSON", "pack: larger than 200000 bytes", "storage full"]) expect(explainError(err).code).not.toBe("other");
    expect(reasonCode("something new").code).toBe("other");
    const codes = new Set([...reasons, "empty", "syntax", "format", "newerFile", "codeField", "codeIgnored", "ignored", "codeText", "other", "map", "kind", "fit", "cell", "bpBuilding", "bonus", "cityText", "kinds", "listRange", "number", "json", "tooBig", "storage"]);
    for (const c of codes) {
      const e = STRINGS[`check.r.${c}` as keyof typeof STRINGS];
      expect(e, c).toBeDefined();
      expect(e.en && e["zh-Hant"] && e.ja, c).toBeTruthy();
    }
  });
});

describe("file checker against the real parsers (phase 5, AE)", () => {
  it("never throws on damaged files, and accepts exactly what the game accepts", () => {
    const files = [
      json(pack({ looks: [{ id: "l", name: "L", base: "shop", floors: 2, walls: "#ffffff", roof: "#000000", trim: "#888888", roofStyle: "flat", awning: null, sign: null }] })),
      json({ format: SCENARIO_FORMAT, v: 2, name: "S", days: 30, objectives: [{ type: "transit", target: 10 }, { type: "kind", kind: "cafe", target: 3 }], constraints: { maxTax: 9 } }),
      json(kit("shoppingStreet")),
    ];
    let seed = 99;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const rounds = Number((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.FUZZ_ROUNDS ?? 150);
    let refused = 0;
    for (let i = 0; i < rounds; i++) {
      let s = files[i % files.length];
      for (let k = 0; k < 1 + Math.floor(rnd() * 3); k++) {
        const at = Math.floor(rnd() * s.length);
        const op = rnd();
        s = op < 0.4 ? s.slice(0, at) + s.slice(at + 1) : op < 0.7 ? s.slice(0, at) + '0":,[]{}'[Math.floor(rnd() * 8)] + s.slice(at) : s.slice(0, at) + String(Math.floor(rnd() * 999)) + s.slice(at + 1);
      }
      const r = checkText(s);
      let parsed: unknown;
      try { parsed = JSON.parse(s); } catch { parsed = undefined; }
      const fmt = (parsed as { format?: unknown } | undefined)?.format;
      const real = parsed === undefined ? false
        : fmt === PACK_FORMAT ? validatePack(parsed).ok && s.length <= 200_000
          : fmt === SCENARIO_FORMAT ? parseScenario(parsed).ok
            : fmt === BLUEPRINT_FORMAT ? parseBlueprint(parsed).ok : false;
      expect(r.ok, s.slice(0, 200)).toBe(real);
      if (!r.ok) { refused++; expect(r.problems.some((p) => !p.warning)).toBe(true); }
    }
    expect(refused).toBeGreaterThan(rounds / 4);
  });
});

describe("district-kit editor (phase 5, AE)", () => {
  it("paints roads, paths, zones and trees, sets buildings where they fit, and erases", () => {
    const k = new KitDraft(10, 8, "Lane");
    expect(k.paintRect("road", 0, 3, 9, 3)).toBe(10);
    expect(k.paint("home", 2, 3)).toEqual({ ok: false, reason: "road" });
    expect(k.paint("tree", 2, 3)).toEqual({ ok: false, reason: "road" });
    expect(k.paint("path", 5, 3).ok).toBe(true);
    expect(k.roads[3 * 10 + 5]).toBe(0);
    expect(k.paintRect("shop", 0, 4, 9, 4)).toBe(10);
    expect(k.paint("tree", 0, 0).ok).toBe(true);
    expect(k.place("cafe", 0, 4, 0).ok).toBe(true);
    expect(k.zones[4 * 10]).toBe(0);
    expect(k.place("cafe", 0, 4, 0)).toEqual({ ok: false, reason: "taken" });
    expect(k.place("cafe", 0, 3, 0)).toEqual({ ok: false, reason: "road" });
    expect(k.place("school", 8, 6, 0)).toEqual({ ok: false, reason: "outside" });
    expect(k.place("myhouse", 2, 0, 0)).toEqual({ ok: false, reason: "unknown" });
    expect(k.paint("road", 0, 4)).toEqual({ ok: false, reason: "taken" });
    expect(k.paint("erase", 0, 4).ok).toBe(true);
    expect(k.buildings).toHaveLength(0);
    expect(k.paint("erase", 9, 0)).toEqual({ ok: false, reason: "unknown" });
    expect(k.counts()).toEqual({ roads: 9, paths: 1, zones: 9, trees: 1, buildings: 0 });
  });

  it("makes a valid blueprint that opens again the same, crops on resize, and opens every built-in kit", () => {
    const k = new KitDraft(12, 12, "Corner");
    k.paintRect("road", 0, 0, 11, 0);
    k.place("bakery", 1, 1, 0);
    k.place("park", 4, 1, 0);
    k.paint("tree", 10, 10);
    const bp = k.toBlueprint();
    expect(parseBlueprint(bp).ok).toBe(true);
    const again = KitDraft.fromBlueprint(bp);
    expect(again.counts()).toEqual(k.counts());
    expect(again.toBlueprint()).toEqual(bp);
    k.resize(6, 6);
    expect(k.counts().trees).toBe(0);
    expect(k.buildings.map((b) => b.kind)).toContain("bakery");
    new KitDraft(100, 1).toBlueprint();
    expect(new KitDraft(100, 1).w).toBe(KIT_MAX);
    for (const id of KIT_IDS) {
      const src = kit(id);
      const d = KitDraft.fromBlueprint(src);
      const out = d.toBlueprint();
      expect(out.buildings.length, id).toBe(src.buildings.length);
      expect(out.roads.length, id).toBe(src.roads.length);
    }
  });

  it("a kit made in the editor stamps into the city like any blueprint, in one undo step", () => {
    const g = new Game(7);
    g.setDifficulty("sandbox");
    const k = new KitDraft(6, 6, "Tiny lane");
    k.paintRect("road", 0, 0, 5, 0);
    k.place("cafe", 0, 1, 0);
    k.place("house", 2, 1, 0);
    k.paintRect("home", 4, 1, 5, 2);
    k.paint("tree", 5, 5);
    const at = findGrass(g.city, 6, 6);
    const before = g.city.buildings.size;
    const r = g.pasteBlueprint(k.toBlueprint(), at.x, at.z);
    expect(r.ok, r.message).toBe(true);
    expect(g.city.buildings.size).toBe(before + 2);
    expect(g.city.isRoad(at.x + 3, at.z)).toBe(true);
    g.undo();
    expect(g.city.buildings.size).toBe(before);
  });
});

describe("building customiser (phase 5, AE)", () => {
  it("checks every custom: colours, floors, roof style; sign words are plain and at most 12 characters", () => {
    const ok = { ...defaultCustom("cafe"), text: "Café\u0007 さくら珈琲店のおいしいパン屋さん" };
    const c = checkCustom(ok)!;
    expect(c.text).toBe("Café さくら珈琲店の");
    expect([...c.text]).toHaveLength(12);
    expect(checkCustom({ ...ok, walls: "red" })).toBeNull();
    expect(checkCustom({ ...ok, floors: 9 })).toBeNull();
    expect(checkCustom({ ...ok, roofStyle: "dome" })).toBeNull();
    expect(checkCustom({ ...ok, awning: "#12" })).toBeNull();
    expect(checkCustom({ ...ok, sign: null })?.sign).toBeNull();
    expect(checkCustom("x")).toBeNull();
    expect(defaultCustom("office").floors).toBe(6);
    expect(defaultCustom("house").roofStyle).toBe("gable");
  });

  it("one building gets its own look, wins over a painted look, survives a save and goes with the building", () => {
    const g = new Game(7);
    g.setDifficulty("sandbox");
    g.generateCity(3, { maxBuildings: 300 });
    const C = g.creator;
    const shop = [...g.city.buildings.values()].find((b) => ["cafe", "bakery", "grocery", "shop_clothing"].includes(b.kind))!;
    const school = [...g.city.buildings.values()].find((b) => b.kind === "school" || b.kind === "park")!;
    expect(C.customise(school.x, school.z, defaultCustom("cafe")).ok).toBe(false);
    expect(C.customise(shop.x, shop.z, { walls: "nope" }).ok).toBe(false);
    C.setPacks([{ id: "p.l", name: "L", base: "shop", floors: 2, walls: "#ffffff", roof: "#000000", trim: "#888888", roofStyle: "flat", awning: null, sign: null }], []);
    C.apply(shop.x, shop.z, "p.l");
    const rev = C.revision;
    expect(C.customise(shop.x, shop.z, { ...defaultCustom(shop.kind), walls: "#AA2233", text: "Mio's" }).ok).toBe(true);
    expect(C.revision).toBeGreaterThan(rev);
    expect(C.applied.size).toBe(0);
    const worn = C.lookFor(shop)!;
    expect(worn.index).toBe(1);
    expect(worn.look).toMatchObject({ walls: "#aa2233", text: "Mio's" });
    expect(C.allLooks()).toHaveLength(2);
    // Through a save.
    const store = new MemoryStore();
    g.saveTo(store);
    const h = new Game(7);
    h.loadFrom(store);
    const shop2 = [...h.city.buildings.values()].find((b) => b.x === shop.x && b.z === shop.z)!;
    expect(h.creator.lookFor(shop2)?.look.text).toBe("Mio's");
    // Old saves have no customs; damaged entries are skipped.
    h.creator.load({ applied: [] });
    expect(h.creator.custom.size).toBe(0);
    h.creator.load({ applied: [], custom: [["1,2", { ...defaultCustom("cafe"), walls: "#123456" }], ["1,3", { walls: "bad" }], ["x", {}], 7] });
    expect([...h.creator.custom.keys()]).toEqual(["1,2"]);
    // Back to the usual look; gone with the building.
    expect(C.uncustomise(shop.x, shop.z)).toBe(true);
    expect(C.lookFor(shop)).toBeNull();
    C.customise(shop.x, shop.z, defaultCustom(shop.kind));
    g.city.removeBuilding(shop.id);
    C.update(99);
    expect(C.custom.size).toBe(0);
    expect(CUSTOM_MAX).toBe(500);
  }, 60_000);
});

describe("scenario format 2 in the editors (phase 5, AE)", () => {
  it("the editors pick format 2 exactly when a scenario needs it, and parse errors name the field", () => {
    expect(needsFormat2({ objectives: [{ type: "population", target: 5 }] })).toBe(false);
    expect(needsFormat2({ objectives: [{ type: "trails", target: 5 }] })).toBe(true);
    expect(needsFormat2({ objectives: [{ type: "money", target: 5 }], constraints: { maxTax: 5 } })).toBe(true);
    expect(needsFormat2({ objectives: [{ type: "money", target: 5 }], setup: "grown" })).toBe(true);
    const r = parseScenario({ format: SCENARIO_FORMAT, v: 2, name: "S", objectives: [{ type: "money", target: 5 }], constraints: { maxRoads: 3 } });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problem).toEqual({ path: "scenario.constraints.maxRoads", reason: "whole number 10 to 100000" });
    const s = parseScenario({ format: SCENARIO_FORMAT, v: 2, name: "S", objectives: [{ type: "visitors", target: 50 }], setup: "ageing", setupSize: 800, constraints: { banned: ["office"], maxTax: 8 }, bonus: { type: "happiness", weight: 200 }, map: { style: "lakes", size: 192, seed: 42 } });
    expect(s.ok).toBe(true);
  });
});
