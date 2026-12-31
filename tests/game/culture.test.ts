// Phase 4, W: shows, the league, the marathon, town festivals, tourism with beds, reviews and overtourism,
// and the media (front page, TV guide, feed, forecast).
import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { FESTIVALS, MARATHON_DAY, MARATHON_WALK, ROUNDS, TEAMS, TITLE_WORDS } from "../../src/game/culture";
import type { BuildingKind } from "../../src/game/catalog";

function town(): Game {
  const g = new Game(7);
  g.setDifficulty("sandbox");
  g.generateCity(3, { maxBuildings: 600, services: true });
  g.sim.refresh();
  g.update(0.01);
  return g;
}

let fakeId = 95000;
function fake(g: Game, kind: BuildingKind): void {
  const id = fakeId++;
  g.city.buildings.set(id, { id, kind, x: 1, z: 1, rot: 0, variant: 0, w: 1, d: 1 });
}

/** A day number with this day of the year (after `from`). */
function dayWith(g: Game, doy: number, from = 0): number {
  let d = from;
  while (g.dayOfYearOn(d) !== doy) d++;
  return d;
}

describe("culture, sport and tourism (phase 4, W)", () => {
  it("a play and a film a week, with invented titles; an audience only with venues", () => {
    const g = town();
    const C = g.culture;
    expect(C.show("cinema", 7)).toEqual(C.show("cinema", 13));
    const shows = Array.from({ length: 20 }, (_, w) => C.show("theatre", w * 7));
    expect(new Set(shows.map((s) => `${s.adj}.${s.noun}.${s.genre}`)).size).toBeGreaterThan(10);
    for (const s of shows) expect(s.adj).toBeLessThan(TITLE_WORDS);
    for (const b of [...g.city.buildings.values()]) if (b.kind === "theatre" || b.kind === "cinema") g.city.buildings.delete(b.id);
    C.daily(1);
    expect(C.audience).toBe(0);
    fake(g, "theatre");
    C.daily(2);
    expect(C.audience).toBeGreaterThan(0);
  }, 60_000);

  it("the league: every team plays once a round and every pair meets home and away in a season", () => {
    const C = new Game(7).culture;
    const meets = new Map<string, number>();
    for (let r = 0; r < ROUNDS; r++) {
      const fx = C.fixtures(r);
      expect(fx.length).toBe(TEAMS / 2);
      expect(new Set(fx.flat()).size).toBe(TEAMS);
      for (const [h, a] of fx) meets.set(`${h}-${a}`, (meets.get(`${h}-${a}`) ?? 0) + 1);
    }
    for (let a = 0; a < TEAMS; a++) for (let b = 0; b < TEAMS; b++) if (a !== b) expect(meets.get(`${a}-${b}`)).toBe(1);
  });

  it("a season of Sundays fills the table, crowns a champion and starts again; a stadium helps the town's team", () => {
    const g = town();
    const C = g.culture;
    const weak = C.strength(0);
    fake(g, "stadium");
    expect(C.strength(0)).toBeGreaterThan(weak);
    let d = 6;
    for (let k = 0; k < ROUNDS - 1; k++, d += 7) C.daily(d);
    expect(C.table.every((r) => r.played === ROUNDS - 1)).toBe(true);
    const pts = C.table.reduce((a, r) => a + r.points, 0), draws = C.table.reduce((a, r) => a + r.drawn, 0);
    expect(pts).toBe(3 * (TEAMS / 2) * (ROUNDS - 1) - draws / 2);
    C.takeNews();
    C.daily(d);
    expect(C.season).toBe(2);
    expect(C.table.every((r) => r.played === 0)).toBe(true);
    const news = C.takeNews().map((n) => n.key);
    expect(news.some((k) => k === "news.champions" || k === "news.seasonEnd")).toBe(true);
    // A home game at the stadium brings a crowd.
    let crowd = 0;
    for (let k = 0; k < 4; k++, d += 7) {
      C.daily(d + 7);
      crowd = Math.max(crowd, C.crowd);
    }
    expect(crowd).toBeGreaterThan(0);
  }, 60_000);

  it("the marathon: needs roads, sign-up two weeks before, and walking 100 tiles on the day finishes it", () => {
    const g = town();
    const C = g.culture;
    const race = dayWith(g, MARATHON_DAY);
    expect(C.signUp(race - 30).ok).toBe(false);
    expect(C.signUp(race - 10).ok).toBe(true);
    expect(C.signUp(race - 9).message).toMatch(/already/);
    C.update(race);
    expect(C.runners).toBeGreaterThan(200);
    expect(C.takeNews().map((n) => n.key)).toContain("news.marathon");
    g.activities.stats.walked += MARATHON_WALK;
    C.update(race);
    expect(C.finished).toBe(1);
    expect(g.activities.stats.marathons).toBe(1);
    const empty = new Game(7);
    expect(empty.culture.signUp(race - 5).message).toMatch(/road tiles/);
  }, 60_000);

  it("town festivals happen when there is a venue for them", () => {
    const g = new Game(7);
    const C = g.culture;
    const arts = dayWith(g, FESTIVALS.arts.from);
    C.daily(arts);
    expect(C.festival).toBeNull();
    fake(g, "museum");
    C.daily(arts + 365);
    expect(C.festival).toBe("arts");
    expect(C.takeNews().map((n) => n.key)).toContain("news.fest.arts");
  });

  it("tourism: beds let visitors stay; too many visitors is overtourism; a cap and a tax change the numbers", () => {
    const g = town();
    const C = g.culture, s = g.sim;
    g.culture.tourists = () => s.population * 0.8;
    for (const b of [...g.city.buildings.values()]) if (b.kind === "hotel" || b.kind === "ryokan") g.city.buildings.delete(b.id);
    C.daily(1);
    expect(C.beds).toBe(0);
    expect(C.stayers).toBe(0);
    const noBeds = C.income;
    fake(g, "hotel");
    fake(g, "ryokan");
    C.daily(2);
    expect(C.beds).toBe(160);
    expect(C.stayers).toBeLessThanOrEqual(160);
    expect(C.stayers).toBeGreaterThan(0);
    expect(C.income).toBeGreaterThan(noBeds);
    expect(C.crowding).toBeGreaterThan(0.4);
    expect(s.cultureHappiness).toBeLessThan(0.03);
    const crowded = C.visitors;
    s.setPolicy("visitorCap", true);
    C.daily(3);
    expect(C.visitors).toBeLessThan(crowded);
    expect(C.crowding).toBeLessThanOrEqual(0.41);
    s.setPolicy("visitorCap", false);
    s.setPolicy("touristTax", true);
    C.daily(4);
    expect(C.visitors).toBeLessThan(crowded);
    for (const r of C.reviews) {
      expect(r.stars).toBeGreaterThanOrEqual(1);
      expect(r.stars).toBeLessThanOrEqual(5);
    }
    expect(C.reviews.length).toBeGreaterThan(0);
  }, 60_000);

  it("media: the front page leads with the biggest news; TV and the forecast follow the town; the feed posts every morning", () => {
    const g = town();
    const M = g.media, day = g.clock.day;
    g.sim.post("news.matchWon", { us: 2, them: 1, team: "x0" });
    g.sim.post("news.flood", { n: 3, place: "Riverside", cost: 120 });
    const fp = M.frontPage(day);
    expect(fp.headline?.key).toBe("news.flood");
    expect(fp.forecast.length).toBe(3);
    for (const f of M.forecast(day, 5)) expect(f.weather).toBe(g.calendar.weather(f.day, g.dayOfYearOn(f.day)));
    const tv = M.tvGuide(day);
    expect(tv.map((s) => s.time)).toEqual(["18:00", "18:30", "19:00", "20:00", "21:30"]);
    for (let d = 1; d <= 20; d++) M.daily(d);
    expect(M.feed.length).toBeGreaterThanOrEqual(20);
    expect(M.feed.length).toBeLessThanOrEqual(24);
    const names = new Set(g.life.residents.map((r) => r.name));
    for (const p of M.feed) expect(names.has(p.author)).toBe(true);
    const json = g.exportText();
    const h = new Game(7);
    expect(h.importText(json).ok).toBe(true);
    expect(h.media.feed).toEqual(M.feed);
    expect(JSON.stringify(h.culture.save())).toBe(JSON.stringify(g.culture.save()));
    h.culture.load({ table: [[9]], reviews: [[1, 9, "nope"]], rating: 99, round: 77 });
    expect(h.culture.rating).toBe(5);
    expect(h.culture.round).toBe(ROUNDS - 1);
    expect(h.culture.reviews).toEqual([]);
    h.media.load({ feed: [[1, "x", "<b>", {}, 1]] });
    expect(h.media.feed).toEqual([]);
  }, 60_000);
});
