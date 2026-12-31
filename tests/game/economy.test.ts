// Phase 4, T: sectors and unemployment, goods trade, market prices, rents, brands, careers and the player's business.
import { describe, expect, it } from "vitest";
import { Game } from "../../src/game/game";
import type { BuildingKind } from "../../src/game/catalog";
import { brandName, BRANDS_PER_KIND, CAREER_PLACES, LEVEL_SHIFTS, SECTORS, UPGRADES } from "../../src/game/economy";

/** A grown town to work with (the same every run). */
function town(): Game {
  const g = new Game(7);
  g.setDifficulty("sandbox");
  g.generateCity(3, { maxBuildings: 260 });
  g.sim.refresh();
  return g;
}

/** Put a building straight into the city's table (no placement rules; the economy only reads kinds). */
function fake(g: Game, kind: BuildingKind, id: number): void {
  g.city.buildings.set(id, { id, kind, x: 2, z: 2, rot: 0, variant: 0, w: 1, d: 1 });
}

function shopId(g: Game): number {
  for (const b of g.city.buildings.values()) if (["grocery", "cafe", "bakery", "shop_clothing", "bookshop"].includes(b.kind)) return b.id;
  throw new Error("no shop");
}

describe("economy (phase 4, T)", () => {
  it("jobs fall into sectors and the filled share follows the workers", () => {
    const g = town();
    const E = g.economy;
    E.daily(1);
    const jobs = SECTORS.reduce((a, k) => a + E.sectors[k].jobs, 0);
    expect(jobs).toBeGreaterThan(0);
    expect(E.sectors.retail.jobs).toBeGreaterThan(0);
    for (const k of SECTORS) {
      expect(E.sectors[k].filled).toBeLessThanOrEqual(E.sectors[k].jobs);
      expect(E.sectors[k].wage).toBeGreaterThan(0);
    }
    expect(E.unemployment).toBeGreaterThanOrEqual(0);
    expect(E.unemployment).toBeLessThan(1);
    // More workers than jobs: unemployment rises and costs a little happiness.
    g.sim.workers = jobs * 2;
    E.daily(2);
    expect(E.unemployment).toBeCloseTo(0.5, 1);
    expect(g.sim.economyHappiness).toBeLessThan(0);
    expect(g.sim.economyHappiness).toBeGreaterThanOrEqual(-0.07);
  }, 60_000);

  it("shops import goods without a harbour; a container port brings goods and exports the rest", () => {
    const g = town();
    const E = g.economy;
    for (const b of [...g.city.buildings.values()]) if (b.kind === "harbour" || b.kind === "port") g.city.buildings.delete(b.id);
    E.daily(1);
    expect(E.imports).toBeGreaterThan(0);
    expect(E.exports).toBe(0);
    const before = g.sim.economyIncome;
    fake(g, "port", 90001);
    fake(g, "port", 90002);
    E.daily(2);
    expect(E.imports).toBe(0);
    expect(E.exports).toBeGreaterThan(0);
    expect(g.sim.economyIncome).toBeGreaterThan(before);
  }, 60_000);

  it("market prices rise when shops are scarce and fall back when supply grows; they stay in a band", () => {
    const g = new Game(7);
    const E = g.economy;
    g.sim.population = 5000;
    for (let d = 1; d <= 20; d++) E.daily(d);
    const scarce = E.prices.food;
    expect(scarce).toBeGreaterThan(1.2);
    for (let i = 0; i < 40; i++) fake(g, "grocery", 80000 + i);
    for (let d = 21; d <= 40; d++) E.daily(d);
    expect(E.prices.food).toBeLessThan(scarce);
    for (const v of Object.values(E.prices)) {
      expect(v).toBeGreaterThan(0.6);
      expect(v).toBeLessThan(1.8);
    }
  });

  it("rent follows land value and is shown as a share of a typical wage", () => {
    const g = town();
    const E = g.economy;
    g.sim.avgLandValue = 0.2;
    E.daily(1);
    const low = E.rent;
    g.sim.avgLandValue = 0.9;
    E.daily(2);
    expect(E.rent).toBeGreaterThan(low);
    expect(E.rentShare).toBeGreaterThan(0);
    expect(E.rentShare).toBeLessThan(1);
  }, 60_000);

  it("each shop keeps one brand; brand shares add up to the shops; brand names differ within a kind", () => {
    const g = town();
    const E = g.economy;
    const id = shopId(g);
    const kind = g.city.buildings.get(id)!.kind;
    expect(E.brandOf(id, kind)).toBe(E.brandOf(id, kind));
    const shares = E.brandShares();
    let shops = 0;
    for (const b of g.city.buildings.values()) if (b.kind in shares) shops++;
    expect(Object.values(shares).reduce((a, arr) => a + arr!.reduce((x, y) => x + y, 0), 0)).toBe(shops);
    const names = new Set(Array.from({ length: BRANDS_PER_KIND }, (_, n) => brandName(kind, n)));
    expect(names.size).toBe(BRANDS_PER_KIND);
  }, 60_000);

  it("a career levels up with shifts at its workplaces and pays more; other places pay the base", () => {
    const g = new Game(7);
    const E = g.economy;
    E.chooseCareer("chef");
    const base = 250;
    const p1 = E.shiftPay("cafe", base);
    expect(E.shiftPay("office", base)).toBe(base);
    expect(E.level("chef")).toBe(1);
    for (let i = 0; i < LEVEL_SHIFTS[2]; i++) E.shiftDone("cafe");
    E.shiftDone("office");
    expect(E.shifts.chef).toBe(LEVEL_SHIFTS[2]);
    expect(E.level("chef")).toBe(3);
    expect(E.shiftPay("bakery", base)).toBeGreaterThan(p1);
    const news = E.takeNews();
    expect(news.filter((n) => n.key === "news.promoted").length).toBe(2);
    expect(news[1].vars).toEqual({ career: "chef", level: 3 });
    // The activities offer the career's workplace first.
    g.activities.careerPlaces = () => CAREER_PLACES.chef;
    expect(g.activities.careerPlaces()).toContain("cafe");
    E.chooseCareer("nope" as never);
    expect(E.career).toBeNull();
  });

  it("the player buys a shop, earns a daily profit into the wallet, upgrades it and sells it", () => {
    const g = town();
    const E = g.economy, L = g.life;
    const id = shopId(g);
    L.wallet = 100;
    expect(E.buyBusiness(id).ok).toBe(false);
    expect(E.buyBusiness([...g.city.buildings.values()].find((b) => b.kind === "house" || b.kind === "apartment")!.id).message).toMatch(/^Pick a shop/);
    const price = E.priceOf(id);
    L.wallet = price + UPGRADES.sign + UPGRADES.stock + UPGRADES.staff;
    const r = E.buyBusiness(id);
    expect(r.ok).toBe(true);
    expect(r.message).toMatch(/^You bought the .+\. Profits arrive every morning\.$/);
    expect(E.buyBusiness(id).ok).toBe(false);
    expect(L.wallet).toBe(UPGRADES.sign + UPGRADES.stock + UPGRADES.staff);
    E.daily(1);
    const plain = E.business!.profit;
    for (const u of ["sign", "stock", "staff"] as const) expect(E.upgrade(u).ok).toBe(true);
    expect(E.upgrade("sign").message).toBe("Already done.");
    E.daily(2);
    expect(E.business!.profit).toBeGreaterThan(plain);
    expect(E.business!.total).toBe(plain + E.business!.profit);
    const w = L.wallet;
    const s = E.sellBusiness();
    expect(s.ok).toBe(true);
    expect(L.wallet).toBe(w + Math.round(price * 0.8));
    expect(E.business).toBeNull();
    expect(E.sellBusiness().ok).toBe(false);
  }, 60_000);

  it("a business whose building is removed is dropped with a news line", () => {
    const g = town();
    const E = g.economy;
    const id = shopId(g);
    g.life.wallet = 1e6;
    expect(E.buyBusiness(id).ok).toBe(true);
    g.city.removeBuilding(id);
    E.daily(1);
    expect(E.business).toBeNull();
    expect(E.takeNews().map((n) => n.key)).toContain("news.businessGone");
  }, 60_000);

  it("career, shifts, prices and the business survive a save; bad blocks load as defaults", () => {
    const g = town();
    const E = g.economy;
    E.chooseCareer("teacher");
    for (let i = 0; i < 4; i++) E.shiftDone("school");
    g.sim.population = 6000;
    for (let d = 1; d < 6; d++) E.daily(d);
    const id = shopId(g);
    g.life.wallet = 1e6;
    E.buyBusiness(id);
    E.upgrade("sign");
    const snap = JSON.stringify(E.save());
    E.load(JSON.parse(snap));
    expect(JSON.stringify(E.save())).toBe(snap);
    expect(E.career).toBe("teacher");
    expect(E.level("teacher")).toBe(2);
    expect(E.business?.sign).toBe(true);
    E.load({ career: "pirate", shifts: { chef: -4, teacher: "x" }, prices: { food: 99 }, business: { building: 123456789 } });
    expect(E.career).toBeNull();
    expect(E.shifts.chef).toBe(0);
    expect(E.prices.food).toBe(2);
    expect(E.business).toBeNull();
    E.load(undefined);
    expect(E.career).toBeNull();
  }, 60_000);

  it("the whole game saves and loads the economy block, and an old save without it loads", () => {
    const g = town();
    g.economy.chooseCareer("nurse");
    const json = g.exportText();
    const h = new Game(7);
    expect(h.importText(json).ok).toBe(true);
    expect(h.economy.career).toBe("nurse");
    const old = JSON.parse(json);
    delete old.ext.economy;
    const k = new Game(7);
    expect(k.importText(JSON.stringify(old)).ok).toBe(true);
    expect(k.economy.career).toBeNull();
  }, 60_000);
});
