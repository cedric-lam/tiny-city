// Phase 6, AI: living history. Years close into rows; eras, mayors, events, museum exhibits and "on this day"
// come from the city's own data; the history outlives the daily history and the journal; old cities get theirs.
import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { ERA_IDS, History, classify, erasOf, issueOf, type YearRow } from "../../src/game/history";
import { YEAR_DAYS, type JournalEntry } from "../../src/game/journal";
import { MemoryStore } from "./helpers";
import { STRINGS } from "../../src/ui/i18n";

/** A daily history row: [day, pop, money, happiness, jobs, income, upkeep, buildings, tourists, bio, emissions]. */
const day = (d: number, pop: number, o: Partial<{ money: number; happy: number; tourists: number; bio: number; buildings: number }> = {}) =>
  [d, pop, o.money ?? 50000, o.happy ?? 0.55, 100, 100, 80, o.buildings ?? Math.round(pop / 5), o.tourists ?? 0, o.bio ?? 0.3, 10];

function town(popByYear: number[], extra: (y: number) => Partial<{ money: number; happy: number; tourists: number; bio: number }> = () => ({}), entries: JournalEntry[] = []): History {
  const h = new History();
  const rows: number[][] = [];
  popByYear.forEach((p, i) => {
    const prev = i ? popByYear[i - 1] : p;
    for (let d = 0; d < YEAR_DAYS; d += 5) rows.push(day(i * YEAR_DAYS + d, Math.round(prev + ((p - prev) * d) / YEAR_DAYS), extra(i + 1)));
    rows.push(day(i * YEAR_DAYS + YEAR_DAYS - 1, p, extra(i + 1)));
  });
  h.daily = () => rows;
  h.journal = () => entries;
  return h;
}

describe("living history (phase 6, AI)", () => {
  it("years close into eras: founding, boom, growth, decline, recovery, golden age", () => {
    const h = town([200, 1200, 2400, 2800, 3000, 2400, 2600, 6000, 6500], (y) => ({ happy: y >= 9 ? 0.75 : 0.5 }));
    for (let y = 1; y <= 9; y++) h.closeYear(y, false);
    expect(h.rows.map((r) => r.era)).toEqual(["founding", "boom", "boom", "growth", "steady", "decline", "recovery", "boom", "golden"]);
    expect(h.eras().map((e) => `${e.id}:${e.from}-${e.to}`)).toEqual(["founding:1-1", "boom:2-3", "growth:4-4", "steady:5-5", "decline:6-6", "recovery:7-7", "boom:8-8", "golden:9-9"]);
    expect(h.rows[1].growth).toBe(500);
    // Era changes and mayoral results are news (and so journal cards).
    const news = h.takeNews().map((n) => n.key);
    expect(news.filter((k) => k === "news.history.era")).toHaveLength(8);
    expect(news.filter((k) => k.startsWith("news.mayor."))).toHaveLength(9);
    expect(classify({ year: 2, pop: 900, peak: 900, growth: 3, happy: 50, money: 0, buildings: 0, tourists: 0, bio: 70 }, { era: "village" } as YearRow)).toBe("village");
    expect(erasOf([])).toEqual([]);
  });

  it("the mayor is elected on the year's council votes and the issue it left undone; a loss changes nothing else", () => {
    const h = town([1000, 2000, 3000]);
    h.issue = () => "parks";
    h.observe("news.election.won", { pct: 62 });
    h.observe("news.election.lost", { pct: 40 });
    const y1 = h.closeYear(1, false)!;
    expect(y1.mayor).toMatchObject({ name: "you", share: 51, won: true, issue: "parks" });
    h.observe("news.election.lost", { pct: 31 });
    const y2 = h.closeYear(2, false)!;
    expect(y2.mayor.won).toBe(false);
    expect(y2.mayor.name).toBe(y2.mayor.rival);
    expect(y2.mayor.rival).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
    h.voteShare = () => 0.57;
    expect(h.closeYear(3, false)!.mayor).toMatchObject({ won: true, share: 57 });
    expect(h.terms().map((t) => [t.name === "you" ? "you" : "rival", t.from, t.to])).toEqual([["you", 2, 2], ["rival", 3, 3], ["you", 4, 4]]);
    expect(issueOf({ parks: 0.9, transport: 0.9, demandHomes: 0, unemployment: 0.25, taxRate: 0.09, pollution: 0, services: 0.9 })).toBe("jobs");
    expect(issueOf({ parks: 0.9, transport: 0.9, demandHomes: 0, unemployment: 0, taxRate: 0.09, pollution: 0, services: 0.9 })).toBe("steady");
  });

  it("events are written from the city's data: crossings, booms, storms, openings, hard times, the happiest year", () => {
    const entries: JournalEntry[] = [
      { day: 400, kind: "first", key: "journal.first", vars: { kind: "station" } },
      { day: 410, kind: "nature", key: "news.extreme.storm", vars: {} },
      { day: 420, kind: "nature", key: "news.flood", vars: {} },
      { day: 430, kind: "nature", key: "news.extreme.storm", vars: {} },
      { day: 800, kind: "first", key: "journal.first", vars: { kind: "house" } },
    ];
    const h = town([800, 4000, 12000, 12500], (y) => ({ money: y === 3 ? -100 : 5000, happy: y === 4 ? 0.8 : 0.5 }), entries);
    for (let y = 1; y <= 4; y++) h.closeYear(y, true);
    const keys = h.rows.map((r) => r.events.map((e) => e.key));
    expect(keys[0]).toEqual(["history.ev.founded"]);
    expect(keys[1]).toContain("history.ev.passed");
    expect(keys[1]).toContain("history.ev.boom");
    expect(h.rows[1].events.find((e) => e.key === "history.ev.passed")!.vars.n).toBe(1000);
    expect(keys.flat()).toContain("history.ev.opened");
    expect(keys.flat()).not.toContain("history.ev.stormy"); // three storms is an ordinary year
    expect(keys[2]).toContain("history.ev.hardTimes");
    expect(keys[3]).toContain("history.ev.happiest");
    for (const r of h.rows) expect(r.events.length).toBeGreaterThan(0);
    for (const r of h.rows) expect(r.events.length).toBeLessThanOrEqual(3);
  });

  it("a museum puts each year's best moments on show; you add your own; your picks are kept when it is full", () => {
    const entries: JournalEntry[] = Array.from({ length: 80 }, (_, i) => ({ day: i * 10, kind: i % 3 ? "festival" : "milestone", key: i % 3 ? "news.event.hanami" : "news.milestone", vars: { pop: i } }));
    const h = town([1000, 2000], () => ({}), entries);
    expect(h.exhibit(entries[5]).ok).toBe(false);
    h.hasMuseum = () => true;
    h.closeYear(1, false);
    expect(h.exhibits).toHaveLength(2);
    expect(h.exhibits.every((x) => x.by === "museum" && x.kind === "milestone")).toBe(true);
    expect(h.exhibit(entries[5]).ok).toBe(true);
    expect(h.exhibit(entries[5]).ok).toBe(false);
    for (let i = 0; i < 70; i++) h.exhibit(entries[i % 80 === 5 ? 6 : i], i % 2 ? "museum" : "you");
    expect(h.exhibits.length).toBe(60);
    expect(h.exhibits.some((x) => x.vars.pop === 5 && x.by === "you")).toBe(true);
  });

  it("on this day: moments from today's date in earlier years, newest first", () => {
    const entries: JournalEntry[] = [
      { day: 100, kind: "festival", key: "news.event.hanami", vars: {} },
      { day: 100 + YEAR_DAYS, kind: "first", key: "journal.first", vars: { kind: "museum" } },
      { day: 101, kind: "story", key: "news.baby", vars: {} },
      { day: 100 + 2 * YEAR_DAYS, kind: "story", key: "news.baby", vars: {} },
    ];
    const h = town([1000], () => ({}), entries);
    const m = h.onThisDay(100 + 2 * YEAR_DAYS);
    expect(m.map((e) => [e.key, e.years])).toEqual([["journal.first", 1], ["news.event.hanami", 2]]);
    expect(h.onThisDay(200)).toEqual([]);
  });

  it("in a game: a played year closes, survives a save, and outlives the daily history; an old city gets its years", () => {
    const g = new Game(5);
    g.setDifficulty("sandbox");
    g.generateCity(3, { maxBuildings: 300, services: true });
    g.setClockSpeed(3);
    const until = YEAR_DAYS + 3 - g.clock.day;
    for (let i = 0; i < until * 24; i++) g.update(3);
    expect(g.history.rows.length).toBe(1);
    expect(ERA_IDS).toContain(g.history.rows[0].era);
    expect(g.journal.entries.some((e) => e.key === "news.history.era")).toBe(true);
    expect(g.journal.entries.some((e) => e.key.startsWith("news.mayor."))).toBe(true);
    const store = new MemoryStore();
    g.saveTo(store);
    const h = new Game(5);
    h.loadFrom(store);
    expect(h.history.rows).toEqual(g.history.rows);
    // A city saved before phase 6 (no history block) writes the years it has lived on the first update.
    const old = JSON.parse(g.exportText());
    delete old.ext.history;
    const k = new Game(5);
    k.importText(JSON.stringify(old));
    k.update(0.01);
    expect(k.history.rows.length).toBe(1);
    expect(k.history.rows[0].mayor.won).toBe(true);
    // Decades: rows are kept for 300 years; damaged rows are skipped.
    k.history.load({ rows: [[1, 10, 10, 0, 50, 0, 1, 0, 0, 0, 1, 60, "A B", 0, [], [2, 9, 0]], ["x"], [2, 1, 1, 1, 1, 1, 1, 1, 1, 99, 1, 1, "A B", 0, []]] });
    expect(k.history.rows).toHaveLength(1);
    expect(k.history.rows[0].counts).toEqual([2, 9, 0]);
  }, 120_000);

  it("storms, festivals and earthquakes are history only beyond the town's own record", () => {
    const storm = (d: number): JournalEntry => ({ day: d, kind: "nature", key: "news.extreme.storm", vars: {} });
    const quake = (d: number): JournalEntry => ({ day: d, kind: "nature", key: "news.quake", vars: {} });
    const es = [...Array.from({ length: 12 }, (_, i) => storm(10 + i)), quake(50), ...Array.from({ length: 12 }, (_, i) => storm(400 + i)), quake(450), ...Array.from({ length: 16 }, (_, i) => storm(800 + i))];
    const h = town([3000, 3000, 3000], () => ({}), es);
    for (let y = 1; y <= 3; y++) h.closeYear(y, true);
    const ev = h.rows.map((r) => r.events.map((e) => e.key));
    expect(ev[0]).toContain("history.ev.quake");
    expect(ev[0]).not.toContain("history.ev.stormy");
    expect(ev[1]).not.toContain("history.ev.quake");
    expect(ev[1]).not.toContain("history.ev.stormy");
    expect(ev[2]).toContain("history.ev.stormy");
  });

  it("decades: 40 years make a handful of eras, every year keeps its row, the save stays small", () => {
    const pops = Array.from({ length: 40 }, (_, i) => Math.round(500 + 9000 / (1 + Math.exp(-(i - 12) / 3)) - (i > 30 ? (i - 30) * 400 : 0)));
    const h = town(pops, (y) => ({ happy: y > 20 && y < 30 ? 0.74 : 0.55 }));
    for (let y = 1; y <= 40; y++) h.closeYear(y, true);
    expect(h.rows).toHaveLength(40);
    const eras = h.eras();
    expect(eras.length).toBeGreaterThanOrEqual(4);
    expect(eras.length).toBeLessThan(20);
    expect(eras.map((e) => e.id)).toContain("golden");
    expect(JSON.stringify(h.save()).length).toBeLessThan(40 * 260);
  });

  it("every era, issue and event has words in three languages", () => {
    const keys = [...ERA_IDS.map((e) => `history.era.${e}`), ...["parks", "transport", "housing", "jobs", "taxes", "air", "services", "steady"].map((i) => `history.issue.${i}`),
      ...["boom", "grew", "shrank", "passed", "stormy", "festivals", "happiest", "visitors", "nature", "hardTimes", "quake", "quakes", "families", "opened", "quiet", "founded"].map((e) => `history.ev.${e}`),
      "news.history.era", "news.mayor.won", "news.mayor.lost"];
    for (const k of keys) {
      const e = STRINGS[k as keyof typeof STRINGS];
      expect(e?.en && e["zh-Hant"] && e.ja, k).toBeTruthy();
    }
  });
});
