import { describe, expect, it } from "vitest";
import { advise } from "../../src/game/advice";
import { runBalance } from "../../src/game/balance";
import { Game } from "../../src/game/game";
import { CITY_GOALS, STAGE_REWARD } from "../../src/game/goals";
import { MemoryStore, findGrass } from "./helpers";

const keys = (g: Game) => advise(g, 10).map((a) => a.key);

describe("advisor tips (phase 4, M)", () => {
  it("an empty map asks for a road first, then for homes", () => {
    const g = new Game();
    expect(keys(g)).toEqual(["advice.firstRoad"]);
    const s = findGrass(g.city, 12, 3);
    g.placeRoad(s.x, s.z, s.x + 10, s.z);
    expect(keys(g)[0]).toBe("advice.zoneHomes");
  });

  it("a town of homes and shops without offices is told it needs jobs", () => {
    const r = runBalance({ seed: 20261220, style: "idle", days: 8, difficulty: "normal", scale: "town" });
    expect(keys(r.game)).toContain("advice.jobs");
  }, 60_000);

  it("a broke town built by hand is told that zones are free", () => {
    const r = runBalance({ seed: 20261220, style: "builder", days: 25, difficulty: "normal", scale: "town" });
    expect(r.game.sim.money).toBeLessThan(5000);
    expect(keys(r.game)).toContain("advice.zonesFree");
  }, 60_000);

  it("no money tips in sandbox", () => {
    const r = runBalance({ seed: 20261220, style: "builder", days: 6, difficulty: "sandbox", scale: "town" });
    expect(keys(r.game).some((k) => k === "advice.grant" || k === "advice.budget" || k === "advice.zonesFree")).toBe(false);
  }, 60_000);

  it("tips come most urgent first and are capped", () => {
    const r = runBalance({ seed: 7, style: "idle", days: 5, difficulty: "normal", scale: "town" });
    const a = advise(r.game, 2);
    expect(a.length).toBeLessThanOrEqual(2);
    for (let i = 1; i < a.length; i++) expect(a[i].priority).toBeGreaterThanOrEqual(a[i - 1].priority);
  }, 60_000);
});

describe("city goals (phase 4, M)", () => {
  it("a zoned town finishes the early stage and is paid once; the goals are saved", () => {
    const r = runBalance({ seed: 20261220, style: "zoner", days: 20, difficulty: "normal", scale: "town" });
    const g = r.game;
    expect(g.goals.stageDone("early")).toBe(true);
    expect(g.goals.paid.has("early")).toBe(true);
    expect(g.sim.news.some((n) => n.key === "news.goalStage.early" && n.vars?.reward === STAGE_REWARD.early)).toBe(true);
    const store = new MemoryStore();
    g.saveTo(store);
    const g2 = new Game();
    g2.loadFrom(store);
    expect([...g2.goals.done].sort()).toEqual([...g.goals.done].sort());
    expect(g2.goals.paid.has("early")).toBe(true);
    expect(CITY_GOALS.filter((x) => x.stage === "late").length).toBe(4);
  }, 60_000);

  it("an older save without goals ticks off what it has without paying rewards", () => {
    const r = runBalance({ seed: 20261220, style: "zoner", days: 20, difficulty: "normal", scale: "town" });
    const raw = JSON.parse(r.game.exportText());
    delete raw.ext.goals;
    const g = new Game();
    expect(g.importText(JSON.stringify(raw)).ok).toBe(true);
    // In the game the simulation recomputes in the same frame, before the goals are checked.
    g.sim.refresh();
    const money = g.sim.money;
    g.goals.update(g, 2);
    expect(g.goals.stageDone("early")).toBe(true);
    expect(g.sim.money).toBe(money);
  }, 60_000);

  it("sandbox goals pay nothing", () => {
    const g = new Game();
    g.setDifficulty("sandbox");
    const m = g.sim.money;
    for (const x of CITY_GOALS.filter((x) => x.stage === "early")) g.goals.done.add(x.id);
    g.goals.update(g, 2);
    expect(g.goals.paid.has("early")).toBe(true);
    expect(g.sim.money).toBe(m);
  });
});

describe("messages (phase 4, M)", () => {
  it("the not-enough-money message points to free zoning, in every language", async () => {
    const { setLang, translateMessage } = await import("../../src/ui/i18n");
    const g = new Game();
    g.sim.money = 0;
    const s = findGrass(g.city, 4, 4);
    const r = g.placeBuilding("office", s.x, s.z, 0);
    expect(r.message).toMatch(/zoned land grows for free/);
    setLang("ja");
    expect(translateMessage(r.message)).toMatch(/無料で育ちます/);
    setLang("zh-Hant");
    expect(translateMessage(r.message)).toMatch(/免費發展/);
    setLang("en");
  });
});
