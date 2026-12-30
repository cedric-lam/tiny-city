// Phase 6, AJ: neighbourhood identity. Districts take a character from their buildings, hold a local festival,
// get a report card, a monthly award and a rival; plans (preserve, regenerate, affordable) have visible trade-offs
// and are undone by changing back; everything survives a save, and an older save loads without the block.
import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { ZONE_HOME } from "../../src/game/city";
import { DISTRICTS } from "../../src/game/districts";
import { GRADE_KEYS, HOOD_CHOICES, IDENTITIES, NICKNAMES, SCHEME, grade, identityOf, type Counts } from "../../src/game/neighbourhoods";
import type { DifficultyId } from "../../src/game/difficulty";
import { MemoryStore } from "./helpers";
import { STRINGS } from "../../src/ui/i18n";

const counts = (o: Partial<Counts>): Counts => ({
  all: 20, homes: 0, houses: 0, oldHouses: 0, apartments: 0, shops: 0, offices: 0, parks: 0, culture: 0, waterside: 0, study: 0, university: 0, shrines: 0, ...o,
});

function town(difficulty: DifficultyId = "sandbox"): Game {
  const g = new Game(5);
  g.setDifficulty(difficulty);
  g.generateCity(3, { maxBuildings: 300, services: true });
  g.update(0.01);
  return g;
}

/** The most populated district (it has a report card worth reading). */
const busiest = (g: Game) => [...g.sim.districts].sort((a, b) => b.population - a.population)[0];
const report = (g: Game, id: number) => g.sim.districts.find((r) => r.id === id)!;

describe("neighbourhood identity (phase 6, AJ)", () => {
  it("a district's character comes from what stands there", () => {
    expect(identityOf(counts({ all: 7, shops: 7 }), "market")).toBe("empty");
    expect(identityOf(counts({ shops: 8, homes: 6, houses: 6 }), "market")).toBe("shopping");
    expect(identityOf(counts({ university: 1, study: 2, apartments: 6, homes: 6 }), "downtown")).toBe("student");
    expect(identityOf(counts({ study: 2, apartments: 6, houses: 4, homes: 10 }), "downtown")).toBe("student");
    expect(identityOf(counts({ houses: 10, oldHouses: 8, homes: 10, shrines: 1 }), "suburb")).toBe("oldtown");
    expect(identityOf(counts({ houses: 10, oldHouses: 4, homes: 10, shrines: 1, parks: 1 }), "suburb")).not.toBe("oldtown");
    expect(identityOf(counts({ waterside: 1, shops: 4, homes: 8 }), "harbour")).toBe("harbour");
    expect(identityOf(counts({ houses: 12, homes: 12, parks: 3 }), "suburb")).toBe("garden");
    expect(identityOf(counts({ offices: 8, apartments: 4, homes: 4 }), "downtown")).toBe("business");
    expect(identityOf(counts({ homes: 10, houses: 4, apartments: 6, shops: 3, offices: 3 }), "downtown")).toBe("mixed");
    expect([grade(0.8), grade(0.65), grade(0.5), grade(0.35), grade(0.34), grade(0)]).toEqual(["A", "B", "C", "D", "E", "E"]);
  });

  it("in a game: districts get characters, nicknames, report cards; a new character settles after a week", () => {
    const g = town(), H = g.hoods;
    const built = H.hoods.filter((h) => h.identity !== "empty");
    expect(built.length).toBeGreaterThanOrEqual(3);
    for (const h of built) {
      for (const k of GRADE_KEYS) expect(h.grades[k], `${h.id} ${k}`).toBeGreaterThanOrEqual(0), expect(h.grades[k]).toBeLessThanOrEqual(1);
      expect(H.nickname(h.id)).toBeGreaterThanOrEqual(0);
      expect(H.nickname(h.id)).toBeLessThan(NICKNAMES);
      expect(H.festivalDay(h.id)).toBeGreaterThanOrEqual(15);
      expect(H.festivalDay(h.id)).toBeLessThan(345);
    }
    // Two districts of the same character have different nicknames.
    for (const a of built) for (const b of built) if (a.id < b.id && a.identity === b.identity) expect(H.nickname(a.id), `${a.id} ${b.id}`).not.toBe(H.nickname(b.id));
    // The festival date and nickname are fixed for the map.
    const again = new Game(5);
    again.generateCity(3, { maxBuildings: 300, services: true });
    expect(again.hoods.festivalDay(2)).toBe(H.festivalDay(2));
    // A character the numbers no longer point to gives way after seven settled days, with a news item.
    const h = built[0], was = h.identity;
    const day0 = g.clock.day;
    h.identity = was === "mixed" ? "garden" : "mixed";
    h.since = day0;
    const doy = (d: number) => g.dayOfYearOn(d);
    H.update(day0 + 3, doy);
    expect(h.identity).not.toBe(was);
    H.update(day0 + 7, doy);
    expect(h.identity).toBe(was);
    expect(H.takeNews().some((n) => n.key === "news.hood.identity" && n.vars.place === DISTRICTS[h.id].name && n.vars.identity === was)).toBe(true);
  }, 60_000);

  it("plans have visible trade-offs, cost what they say, and changing back undoes them", () => {
    const g = town("normal"), H = g.hoods, id = busiest(g).id;
    g.sim.refresh();
    const before = { ...report(g, id) }, money = g.sim.upkeep;
    H.setChoice(id, "regenerate");
    const regen = { ...report(g, id) };
    expect(regen.landValue).toBeGreaterThan(before.landValue + 0.03);
    expect(regen.happiness).toBeLessThan(before.happiness);
    expect(g.sim.hoodCost).toBe(SCHEME.regenerate.cost);
    expect(g.sim.upkeep).toBeGreaterThan(money);
    H.setChoice(id, "affordable");
    const aff = { ...report(g, id) };
    expect(aff.landValue).toBeLessThan(before.landValue);
    expect(aff.happiness).toBeGreaterThan(before.happiness);
    expect(g.sim.hoodCost).toBe(SCHEME.affordable.cost);
    H.setChoice(id, "preserve");
    const pres = { ...report(g, id) };
    expect(pres.landValue).toBeLessThan(before.landValue);
    expect(pres.happiness).toBeGreaterThan(before.happiness);
    expect(g.sim.hoodCost).toBe(0);
    H.setChoice(id, "change");
    expect(report(g, id).landValue).toBeCloseTo(before.landValue, 6);
    expect(report(g, id).happiness).toBeCloseTo(before.happiness, 6);
    expect(g.sim.upkeep).toBe(money);
    // Other districts do not feel a neighbour's plan.
    const other = g.sim.districts.find((r) => r.id !== id && r.population > 0)!;
    const otherLv = other.landValue;
    H.setChoice(id, "regenerate");
    expect(report(g, other.id).landValue).toBeCloseTo(otherLv, 6);
    expect(H.setChoice(99, "preserve").ok).toBe(false);
    expect(H.setChoice(id, "bulldoze" as never).ok).toBe(false);
  }, 60_000);

  it("preserved districts grow no flats; rent controls stop gentrification; regeneration brings it sooner", () => {
    const g = town(), H = g.hoods;
    const id = 1, { x, z } = DISTRICTS[id];
    expect(g.city.terrain.district[g.city.index(x, z)]).toBe(id);
    g.sim.landValue[g.sim.cellIndex(x, z)] = 0.7;
    const kinds = () => (g.land as unknown as { kindsFor(zone: number, x: number, z: number): string[] }).kindsFor(ZONE_HOME, x, z);
    expect(kinds()).toContain("apartment");
    H.setChoice(id, "preserve");
    g.sim.landValue[g.sim.cellIndex(x, z)] = 0.7;
    expect(kinds()).toEqual(["house"]);
    H.setChoice(id, "change");

    // Gentrification is judged on the seventh day from the week's rise in land value.
    const rep = busiest(g), st = g.region.districts[rep.id];
    expect(rep.population).toBeGreaterThan(200);
    const week = (rise: number, choice: (typeof HOOD_CHOICES)[number]) => {
      H.setChoice(rep.id, choice);
      const lv = report(g, rep.id).landValue;
      const next = Math.ceil((g.clock.day + 1) / 7) * 7;
      g.region.update(next - 1);
      st.lvWeek = lv - rise;
      g.region.update(next);
      g.clock.day = next;
      return st.gentrifying;
    };
    expect(week(0.03, "change")).toBe(false);
    expect(week(0.03, "regenerate")).toBe(true);
    expect(week(0.06, "change")).toBe(true);
    expect(week(0.06, "affordable")).toBe(false);
  }, 60_000);

  it("a local festival lifts its district and brings trade; the month's best neighbourhood gets a week of pride and a rival", () => {
    const g = town(), H = g.hoods;
    const h = H.hoods.find((x) => x.identity !== "empty" && x.population > 0)!;
    const fd = H.festivalDay(h.id);
    const day = g.clock.day + 1;
    H.update(day, () => fd);
    expect(H.festivalsToday).toContain(h.id);
    expect(g.sim.hoodHap[h.id]).toBeCloseTo(0.06, 6);
    const extra = H.festivalsToday.reduce((a, id) => a + 40 + Math.min(1500, H.hoods[id].population * 0.15), 0);
    expect(g.sim.hoodIncome).toBeCloseTo(extra, 6);
    expect(g.sim.hoodIncome).toBeGreaterThan(40);
    const news = H.takeNews().find((n) => n.key === "news.hood.festival" && n.vars.place === DISTRICTS[h.id].name);
    expect(news?.vars.fest).toBe(h.identity);
    // The day after, the lanterns come down.
    H.update(day + 1, () => (fd + 1) % 365 === H.festivalDay(h.id) ? -1 : fd + 1);
    expect(H.festivalsToday).not.toContain(h.id);
    expect(g.sim.hoodIncome).toBe(0);

    // Award on every 28th day.
    const awardDay = Math.ceil((day + 2) / 28) * 28;
    H.update(awardDay, () => -1);
    expect(H.award).not.toBeNull();
    const win = H.hoods[H.award!.id];
    expect(H.award!.until).toBe(awardDay + 7);
    expect(win.rival).not.toBeNull();
    expect(H.hoods[win.rival!].rival).toBe(win.id);
    const ranked = H.hoods.filter((x) => x.identity !== "empty" && x.population >= 100).sort((a, b) => H.score(b) - H.score(a));
    expect(ranked[0].id).toBe(win.id);
    expect(g.sim.hoodHap[win.id]).toBeCloseTo(0.02, 6);
    const award = H.takeNews().find((n) => n.key === "news.hood.award")!;
    expect(award.vars).toMatchObject({ place: DISTRICTS[win.id].name, other: DISTRICTS[win.rival!].name });
    H.update(awardDay + 7, () => -1);
    expect(g.sim.hoodHap[win.id]).toBe(0);
  }, 60_000);

  it("heritage in the Region sheet and the preserve plan stay in step", () => {
    const g = town(), H = g.hoods;
    g.region.setHeritage(2, true);
    g.update(0.01);
    expect(H.hoods[2].choice).toBe("preserve");
    expect(g.sim.hoodLv[2]).toBeCloseTo(SCHEME.preserve.lv, 6);
    g.region.setHeritage(2, false);
    g.update(0.01);
    expect(H.hoods[2].choice).toBe("change");
    H.setChoice(3, "preserve");
    expect(g.region.districts[3].heritage).toBe(true);
    H.setChoice(3, "affordable");
    expect(g.region.districts[3].heritage).toBe(false);
    g.update(0.01);
    expect(H.hoods[3].choice).toBe("affordable");
  }, 60_000);

  it("plans, characters, the award and the shifts survive a save; an older save without the block loads and catches up", () => {
    const g = town(), H = g.hoods;
    const id = busiest(g).id;
    H.setChoice(id, "regenerate");
    H.setChoice((id + 1) % DISTRICTS.length, "affordable");
    H.award = { id, until: g.clock.day + 5 };
    H.hoods[id].rival = (id + 2) % DISTRICTS.length;
    H.applyShifts(g.clock.day);
    g.sim.refresh();
    const store = new MemoryStore();
    g.saveTo(store);
    const k = new Game(5);
    k.loadFrom(store);
    expect(k.hoods.hoods.map((h) => [h.identity, h.choice, h.rival])).toEqual(H.hoods.map((h) => [h.identity, h.choice, h.rival]));
    expect(k.hoods.award).toEqual(H.award);
    expect(k.sim.hoodLv).toEqual(g.sim.hoodLv);
    expect(k.sim.hoodHap).toEqual(g.sim.hoodHap);
    expect(k.sim.hoodCost).toBe(g.sim.hoodCost);
    k.update(0.01);
    expect(report(k, id).landValue).toBeCloseTo(report(g, id).landValue, 4);
    expect(k.sim.upkeep).toBe(g.sim.upkeep);
    // A phase 5 save: no hoods block and no hood fields in the simulation's carry.
    const old = JSON.parse(g.exportText());
    delete old.ext.hoods;
    for (const c of [old.ext.sim?.run?.now, old.ext.sim?.run?.last]) if (c) for (const f of ["hoodLv", "hoodHap", "hoodIncome", "hoodCost"]) delete c[f];
    const p = new Game(5);
    expect(p.importText(JSON.stringify(old)).ok).toBe(true);
    expect(p.sim.hoodCost).toBe(0);
    p.update(0.01);
    expect(p.hoods.hoods.every((h) => h.choice === "change" || (h.choice === "preserve" && p.region.districts[h.id].heritage))).toBe(true);
    expect(p.hoods.hoods.filter((h) => h.identity !== "empty").length).toBeGreaterThanOrEqual(3);
    // Damaged blocks fall back to defaults.
    p.hoods.load({ h: [[99, -3, "x", 7, 42], "nope", [1, 1, 3, 2, 0]], award: [55, 1], lastDay: "x" });
    expect(p.hoods.hoods[0]).toMatchObject({ identity: "empty", choice: "change", rival: null });
    expect(p.hoods.hoods[2]).toMatchObject({ identity: IDENTITIES[1], choice: "regenerate", rival: 0 });
    expect(p.hoods.award).toBeNull();
    // The block is small.
    expect(JSON.stringify(H.save()).length).toBeLessThan(400);
    // A file whose day is absurdly far ahead is refused (every daily system would replay each morning).
    const far = JSON.parse(g.exportText());
    far.day = Number.MAX_SAFE_INTEGER;
    expect(p.importText(JSON.stringify(far))).toMatchObject({ ok: false, message: "The save is damaged (day)." });
    // A long clock jump replays at most four weeks of mornings; a clock behind the last morning starts again.
    const t0 = Date.now(), d0 = p.clock.day;
    p.hoods.update(d0 + 900_000, (d) => d % 365);
    expect(Date.now() - t0).toBeLessThan(2000);
    p.hoods.update(d0 + 5, (d) => d % 365);
    p.hoods.update(d0 + 6, (d) => d % 365);
    expect((p.hoods.save() as { lastDay: number }).lastDay).toBe(d0 + 6);
  }, 120_000);

  it("every character, nickname, festival, plan and grade has words in three languages", () => {
    const keys = [
      ...IDENTITIES.flatMap((i) => [`hood.id.${i}`, `hood.idDesc.${i}`, `hood.fest.${i}`]),
      ...IDENTITIES.filter((i) => i !== "empty").flatMap((i) => Array.from({ length: NICKNAMES }, (_, n) => `hood.nick.${i}.${n}`)),
      ...HOOD_CHOICES.flatMap((c) => [`hood.choice.${c}`, `hood.choiceDesc.${c}`]),
      ...GRADE_KEYS.map((k) => `hood.grade.${k}`),
      "hood.open", "hood.title", "hood.note", "hood.card", "hood.people", "hood.festival", "hood.today", "hood.rival", "hood.awardNow", "hood.plan", "hood.gentrifying", "hood.costs",
      "news.hood.festival", "news.hood.identity", "news.hood.award",
    ];
    for (const k of keys) {
      const e = STRINGS[k as keyof typeof STRINGS];
      expect(e?.en && e["zh-Hant"] && e.ja, k).toBeTruthy();
    }
  });
});
