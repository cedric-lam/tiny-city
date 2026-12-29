// Phase 5, AA: the city journal (news, firsts, achievements, story endings), the year in review, the save.
import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { JOURNAL_KINDS, JOURNAL_MAX, YEAR_DAYS } from "../../src/game/journal";
import { findGrass } from "./helpers";

describe("city journal (phase 5, AA)", () => {
  it("starts quietly on a grown town, then records firsts, chosen news and achievements with their day", () => {
    const g = new Game(7);
    g.setDifficulty("sandbox");
    g.generateCity(3, { maxBuildings: 300 });
    g.update(0.01);
    const J = g.journal;
    // Milestones reached while it grew are real; no "firsts" for what was already there.
    expect(J.entries[0].key).toBe("journal.began");
    expect(J.entries.filter((e) => e.kind !== "milestone").map((e) => e.key)).toEqual(["journal.began"]);
    // A first: a stadium (if the town has none).
    for (const b of [...g.city.buildings.values()]) if (b.kind === "stadium") g.city.removeBuilding(b.id);
    const s = findGrass(g.city, 8, 8, 20, 20);
    expect(g.placeBuilding("stadium", s.x + 3, s.z + 2, 0).ok).toBe(true);
    g.update(0.01);
    expect(J.entries.at(-1)).toMatchObject({ kind: "first", key: "journal.first", vars: { kind: "stadium" } });
    // News: a wedding goes in, an ordinary grant does not.
    g.sim.post("news.wedding", { a: "A", b: "B", venue: "park" });
    g.sim.post("news.grant", { amount: 100 });
    expect(J.entries.at(-1)!.key).toBe("news.wedding");
    expect(J.entries.some((e) => e.key === "news.grant")).toBe(false);
    g.sim.post("news.event.nightMarket");
    expect(J.entries.at(-1)!.key).toBe("news.wedding");
    // An achievement.
    g.activities.unlocked.firstSteps = g.clock.day;
    g.update(0.01);
    expect(J.entries.at(-1)).toMatchObject({ kind: "achievement", vars: { ach: "firstSteps" } });
    // A story ending.
    g.folk.onArcEnd(3, "Mio Sato", "lostcat", "a");
    expect(J.entries.at(-1)).toMatchObject({ kind: "story", key: "journal.arc", vars: { name: "Mio Sato", arc: "lostcat" } });
  }, 60_000);

  it("a whole town auto-grown at once is one card, not dozens", () => {
    const g = new Game(7);
    g.update(0.01);
    g.toggleAutoGrow();
    for (let i = 0; i < 6000 && g.autoGrowing; i++) g.update(0.05);
    g.update(0.01);
    const keys = g.journal.entries.map((e) => e.key);
    expect(keys.filter((k) => k === "journal.first").length).toBeLessThanOrEqual(6);
    expect(keys).toContain("journal.grew");
  }, 60_000);

  it("the year ends with a review built from the history and the journal", () => {
    const g = new Game(7);
    const J = g.journal, R = g.records;
    g.update(0.01);
    for (let d = 0; d < YEAR_DAYS + 2; d++) {
      g.sim.population = 100 + d * 10;
      g.sim.happiness = 0.6;
      R.daily(d);
      if (d === 50) g.sim.post("news.baby", { a: "A", b: "B", kid: "C" });
      if (d === 100) g.sim.post("news.event.tanabata");
      J.update(d);
    }
    const r = J.review(1);
    expect(r.popStart).toBe(100);
    expect(r.popEnd).toBe(100 + (YEAR_DAYS - 1) * 10);
    expect(r.babies).toBe(1);
    expect(r.festivals).toBe(1);
    expect(r.happyAvg).toBeCloseTo(0.6, 2);
    expect(r.highlight).not.toBeNull();
    expect(J.entries.some((e) => e.kind === "year" && e.vars.year === 1)).toBe(true);
    expect(J.takeNews().map((n) => n.key)).toContain("news.yearReview");
    expect(J.years(YEAR_DAYS + 1)).toEqual([2, 1]);
  });

  it("saves and loads, keeps at most 600 entries, and drops damaged rows", () => {
    const g = new Game(7);
    const J = g.journal;
    g.update(0.01);
    for (let i = 0; i < JOURNAL_MAX + 50; i++) J.add(i, JOURNAL_KINDS[i % JOURNAL_KINDS.length], "journal.first", { kind: "park" });
    expect(J.entries.length).toBe(JOURNAL_MAX);
    const json = g.exportText();
    const h = new Game(7);
    expect(h.importText(json).ok).toBe(true);
    expect(h.journal.entries).toEqual(J.entries);
    J.load({ e: [[1, 0, "<script>", {}], [2, 99, "journal.first", {}], [3, 1, "journal.first", { kind: "park", "bad key": 1 }]], kinds: ["park", "castle"] });
    expect(J.entries).toEqual([{ day: 3, kind: "first", key: "journal.first", vars: { kind: "park" } }]);
    const old = JSON.parse(json);
    delete old.ext.journal;
    const k = new Game(7);
    expect(k.importText(JSON.stringify(old)).ok).toBe(true);
    k.update(0.01);
    expect(k.journal.entries.map((e) => e.key)).toEqual(["journal.began"]);
  });
});
