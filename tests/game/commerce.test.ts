// Phase 6, AN: economy 2. Shop trade, closures into empty units, loans and grants, succession when owners
// retire, local brands into chains, tourism seasons, revival, the district report; saved, older saves load.
import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import { CHAIN_SIZE, GRANT_CAP, LOAN_AMOUNT, LOANS_MAX, REVIVAL_COST, tourismSeason } from "../../src/game/commerce";
import { CATALOG } from "../../src/game/catalog";
import { MemoryStore } from "./helpers";
import { STRINGS } from "../../src/ui/i18n";
import * as THREE from "three";
import { CHAIN_COLOURS, DecorLayer } from "../../src/render/decor-layer";

function town(): Game {
  const g = new Game(5);
  g.setDifficulty("normal");
  g.generateCity(3, { maxBuildings: 1200, services: true });
  g.update(0.01);
  g.sim.money = 500000;
  return g;
}
const shopIds = (g: Game) => [...g.city.buildings.values()].filter((b) => CATALOG[b.kind].category === "shops").map((b) => b.id);

describe("economy 2 (phase 6, AN)", () => {
  it("tourism seasons: blossom, summer festivals, autumn leaves and a quiet winter", () => {
    expect(tourismSeason(100)).toEqual({ season: "blossom", factor: 1.4 });
    expect(tourismSeason(200)).toEqual({ season: "summer", factor: 1.3 });
    expect(tourismSeason(300)).toEqual({ season: "leaves", factor: 1.2 });
    expect(tourismSeason(10)).toEqual({ season: "quiet", factor: 0.7 });
    expect(tourismSeason(150).factor).toBe(1);
  });

  it("every shop gets a trade health, the report grades districts, and seasons change tourist spending", () => {
    const g = town(), C = g.commerce;
    C.update(g.clock.day + 1);
    const R = C.report;
    expect(R.shops).toBe(shopIds(g).length);
    expect(R.health).toBeGreaterThan(0.2);
    expect(R.health).toBeLessThan(1);
    expect(R.districts.length).toBeGreaterThanOrEqual(3);
    for (const d of R.districts) expect(["A", "B", "C", "D", "E"]).toContain(d.grade);
    let day = g.clock.day + 2;
    while (g.dayOfYearOn(day) !== 100) day++;
    C.update(day);
    const spring = C.report.tourismSpend;
    while (g.dayOfYearOn(day) !== 10) day++;
    C.update(day);
    expect(C.report.season).toBe("quiet");
    expect(C.report.tourismSpend).toBeLessThan(spring);
  }, 60_000);

  it("a shop that struggles for a month closes into an empty unit, at most one a fortnight; a revival grant reopens it", () => {
    const g = town(), C = g.commerce;
    let day = g.clock.day + 1;
    C.update(day);
    const ids = shopIds(g);
    for (const id of ids.slice(0, 3)) (C as unknown as { state(id: number): { struggle: number } }).state(id).struggle = 40;
    (C as unknown as { tourists: () => number }).tourists = () => 0;
    for (const b of [...g.city.buildings.values()]) if (CATALOG[b.kind].residents) g.city.removeBuilding(b.id);
    C.update(++day);
    expect(C.report.vacant).toBe(1);
    expect(C.takeNews().some((n) => n.key === "news.shop.closed")).toBe(true);
    C.update(++day);
    expect(C.report.vacant).toBe(1);
    const id = C.vacantShops()[0];
    expect(g.sim.commerceHappiness).toBeLessThan(0);
    const m0 = g.sim.money;
    expect(C.revive(id).ok).toBe(true);
    expect(m0 - g.sim.money).toBe(REVIVAL_COST);
    expect(C.isVacant(id)).toBe(false);
    expect(C.revive(id).ok).toBe(false);
    expect(C.takeNews().some((n) => n.key === "news.shop.revived")).toBe(true);
  }, 60_000);

  it("an empty shop has no jobs in the simulation; a revived shop counts again", () => {
    const g = town(), C = g.commerce;
    C.update(g.clock.day + 1);
    g.sim.refresh();
    const jobs0 = g.sim.jobs;
    const b = [...g.city.buildings.values()].find((x) => CATALOG[x.kind].category === "shops" && CATALOG[x.kind].jobs > 0)!;
    (C as unknown as { close(id: number, day: number, key: string): void }).close(b.id, g.clock.day + 1, "news.shop.closed");
    g.sim.refresh();
    expect(g.sim.jobs).toBe(jobs0 - CATALOG[b.kind].jobs);
    expect(C.revive(b.id).ok).toBe(true);
    g.sim.refresh();
    expect(g.sim.jobs).toBe(jobs0);
  }, 60_000);

  it("loans and grants: struggling shops borrow (capped) and repay; grants have a daily cap", () => {
    const g = town(), C = g.commerce;
    for (const b of [...g.city.buildings.values()]) if (CATALOG[b.kind].residents) g.city.removeBuilding(b.id);
    (C as unknown as { tourists: () => number }).tourists = () => 0;
    C.setScheme("loanFund", true);
    C.setScheme("grants", true);
    let day = g.clock.day + 1;
    const m0 = g.sim.money;
    C.update(day);
    expect(C.report.loans).toBe(2);
    expect(m0 - g.sim.money).toBe(2 * LOAN_AMOUNT);
    expect(C.report.grantsToday).toBeLessThanOrEqual(GRANT_CAP);
    expect(C.report.grantsToday).toBeGreaterThan(0);
    for (let k = 0; k < 15; k++) C.update(++day);
    expect(C.loansOut()).toBe(LOANS_MAX);
    const book = C.report.loanBook;
    C.setScheme("loanFund", false);
    C.update(++day);
    expect(C.report.loanBook).toBeLessThan(book);
    expect(g.sim.commerceCost).toBeGreaterThan(0);
  }, 60_000);

  it("owners retire at 68: family, staff, a chain (not with shop local) or closure; chains are news", () => {
    const g = town(), C = g.commerce;
    C.update(g.clock.day + 1);
    C.takeNews();
    const later = g.clock.day + 40 * 28;
    C.update(later);
    const S = C.report.successions;
    const total = S.family + S.staff + S.chain + S.closed;
    expect(total).toBeGreaterThan(20);
    expect(S.family).toBeGreaterThan(0);
    expect(S.staff).toBeGreaterThan(0);
    for (const id of shopIds(g).filter((x) => !C.isVacant(x)).slice(0, 40)) expect(C.owner(id, later).age).toBeLessThan(68);
    const k = town();
    k.sim.setPolicy("shopLocal", true);
    k.commerce.update(k.clock.day + 1);
    k.commerce.update(k.clock.day + 40 * 28);
    expect(k.commerce.report.successions.chain).toBe(0);
    expect(C.report.chains.every((x) => x.shops >= CHAIN_SIZE)).toBe(true);
  }, 60_000);

  it("survives a save; an older save without the block loads; damaged blocks fall back", () => {
    const g = town(), C = g.commerce;
    C.setScheme("popups", true);
    C.update(g.clock.day + 1);
    C.update(g.clock.day + 40 * 28);
    const store = new MemoryStore();
    g.saveTo(store);
    const k = new Game(5);
    k.loadFrom(store);
    expect(k.commerce.save()).toEqual(C.save());
    const old = JSON.parse(g.exportText());
    delete old.ext.commerce;
    for (const c of [old.ext.sim?.run?.now, old.ext.sim?.run?.last]) if (c) for (const f of ["commerceIncome", "commerceCost", "commerceHappiness"]) delete c[f];
    const p = new Game(5);
    expect(p.importText(JSON.stringify(old)).ok).toBe(true);
    expect(p.commerce.popups).toBe(false);
    p.update(0.01);
    p.commerce.load({ s: [[1, 2, 3, 4, 5, 9, 0], "x", [2, 1, 0, -1, 0, -1, 10]], grants: 1, succ: [1, "x"], chains: ["bad key", "cafe:1"], lastDay: 1.5 });
    expect(p.commerce.shops.size).toBe(1);
    expect(p.commerce.grants).toBe(false);
    expect(p.commerce.successions.family).toBe(1);
    expect([...p.commerce.chainsSeen]).toEqual(["cafe:1"]);
    expect(JSON.stringify(C.save()).length).toBeLessThan(12000);
  }, 120_000);

  it("the view: an empty shop is shuttered (no noren or sign), a chain shop gets a brand-coloured sign", () => {
    const g = town(), C = g.commerce;
    C.update(g.clock.day + 1);
    const b = [...g.city.buildings.values()].find((x) => CATALOG[x.kind].category === "shops")!;
    const target = new THREE.Vector3(b.x + b.w / 2, 0, b.z + b.d / 2);
    const look = (rev: number, vacant: (id: number) => boolean, chain: (id: number) => number | null) => ({ season: "summer" as const, tsuyu: false, leafFall: false, shops: { rev, vacant, chain } });
    const d = new DecorLayer();
    d.update(g.city, target, 12, 1, 200, 0, look(1, () => false, () => null));
    const open = { ...d.shownBy };
    expect(open.shutter).toBe(0);
    expect(open.chainSign).toBe(0);
    d.update(g.city, target, 12, 1, 200, 0, look(2, (id) => id === b.id, () => null));
    expect(d.shownBy.shutter).toBe(1);
    expect(d.shownBy.noren).toBe(open.noren - 1);
    d.update(g.city, target, 12, 1, 200, 0, look(3, () => false, (id) => (id === b.id ? 1 : null)));
    expect(d.shownBy.chainSign).toBe(1);
    expect(CHAIN_COLOURS.length).toBe(3);
    // The commerce side: closing bumps the revision; chainOf names only brands with five shops of a kind.
    const r0 = C.revision;
    (C as unknown as { close(id: number, day: number, key: string): void }).close(b.id, g.clock.day + 1, "news.shop.closed");
    expect(C.revision).toBeGreaterThan(r0);
    for (const x of C.report.chains) expect(x.shops).toBeGreaterThanOrEqual(CHAIN_SIZE);
    const chainShop = [...g.city.buildings.values()].find((x) => CATALOG[x.kind].category === "shops" && C.chainOf(x.id, x.kind) !== null);
    if (C.report.chains.length) expect(chainShop).toBeTruthy();
  }, 60_000);

  it("every line of the High streets sheet has words in three languages", () => {
    const keys = [
      ...["open", "title", "note", "report", "summary", "season", "districtLine", "schemes", "grants", "loanFund", "popups", "loans", "vacant", "noVacant", "revive", "chains", "chainLine", "noChains", "shopLocal", "succession", "succLine"].map((k) => `commerce.${k}`),
      ...["blossom", "summer", "leaves", "quiet"].map((k) => `commerce.season.${k}`),
      ...["closed", "retiredClosed", "chain", "family", "staff", "bought", "revived"].map((k) => `news.shop.${k}`),
    ];
    for (const k of keys) {
      const e = STRINGS[k as keyof typeof STRINGS];
      expect(e?.en && e["zh-Hant"] && e.ja, k).toBeTruthy();
    }
  });
});
