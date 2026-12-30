// Economy and work (phase 4, T). Jobs are grouped into sectors (retail, offices, industry and trade, tourism
// and leisure, public services). Workers fill jobs in proportion; a sector's output depends on its inputs:
// shops need goods (from the harbour, the port and imports), offices need educated workers and the internet,
// tourism needs visitors. Goods the shops need beyond what the harbour and port bring are imported (a cost);
// the port's spare goods are exported. Four markets (food, clothes, furniture, electronics) have a daily price
// that moves with supply, demand and a little seeded weather. Shops belong to local brands that grow with the
// number of their shops. Each district has a rent from its land value and each sector a wage; the share of
// rent in a wage decides how affordable the city is. Unemployment and affordability feed happiness gently.
// The player can follow a career (shifts at the matching workplace raise its level and pay) and own one
// business: a shop of the city bought into the player's wallet, which earns a daily profit and can be
// upgraded. Pure logic, saved in `ext.economy`.
import { CATALOG, type BuildingKind } from "./catalog";
import type { City } from "./city";
import type { GameSystem } from "./game";
import { hash2 } from "./rng";
import type { Simulation } from "./sim";

export type Sector = "retail" | "office" | "industry" | "tourism" | "public";
export const SECTORS: readonly Sector[] = ["retail", "office", "industry", "tourism", "public"];
export type Market = "food" | "clothes" | "furniture" | "electronics";
export const MARKETS: readonly Market[] = ["food", "clothes", "furniture", "electronics"];
export type Career = "shop" | "office" | "harbour" | "teacher" | "nurse" | "chef";
export const CAREERS: readonly Career[] = ["shop", "office", "harbour", "teacher", "nurse", "chef"];
/** Where each career's shifts count. */
export const CAREER_PLACES: Record<Career, BuildingKind[]> = {
  shop: ["shop_clothing", "shop_furniture", "shop_appliance", "grocery", "bookshop", "nightmarket"],
  office: ["office", "bank"],
  harbour: ["harbour", "port"],
  teacher: ["school", "library"],
  nurse: ["clinic"],
  chef: ["cafe", "bakery"],
};
/** Shifts needed for each career level (level 1 at the start). */
export const LEVEL_SHIFTS = [0, 3, 8, 15, 25];
/** Business upgrades and their price. */
export const UPGRADES = { stock: 3000, sign: 2000, staff: 5000 } as const;
export type Upgrade = keyof typeof UPGRADES;

const SECTOR_OF: Partial<Record<BuildingKind, Sector>> = {
  office: "office", bank: "office", telecom: "office",
  harbour: "industry", port: "industry", power: "industry", water: "industry", recycling: "industry",
  museum: "tourism", tvtower: "tourism", temple: "tourism", shrine: "tourism", nightmarket: "tourism", airport: "tourism", pier: "tourism", park: "tourism", plaza: "tourism",
};
const MARKET_OF: Partial<Record<BuildingKind, Market>> = {
  grocery: "food", bakery: "food", cafe: "food", nightmarket: "food", shop_clothing: "clothes", shop_furniture: "furniture", shop_appliance: "electronics", bookshop: "clothes",
};
/** Base wage per day by sector. */
const WAGE: Record<Sector, number> = { retail: 90, office: 150, industry: 120, tourism: 100, public: 130 };
/** Each shop kind has three local brands, named from a shared list of nine (i18n keys brand.0-8). */
export const BRANDS_PER_KIND = 3;
export const BRAND_NAMES = 9;
/** The name index (brand.<n>) of brand `n` of a shop kind; the three brands of a kind never share a name. */
export function brandName(kind: BuildingKind, n: number): number {
  let k = 0;
  for (const ch of kind) k += ch.charCodeAt(0);
  return (k + n * 3) % BRAND_NAMES;
}

export interface SectorStats {
  jobs: number;
  filled: number;
  output: number;
  wage: number;
}

export interface Business {
  building: number;
  stock: boolean;
  sign: boolean;
  staff: boolean;
  /** Profit yesterday. */
  profit: number;
  total: number;
}

export class Economy implements GameSystem {
  readonly id = "economy";
  sectors = {} as Record<Sector, SectorStats>;
  prices: Record<Market, number> = { food: 1, clothes: 1, furniture: 1, electronics: 1 };
  imports = 0;
  exports = 0;
  /** Unemployed share of workers. */
  unemployment = 0;
  /** Average rent a day per home, and the share of a typical wage it takes. */
  rent = 0;
  rentShare = 0;
  /** Brand of each shop building (id -> brand index), and shops per brand per kind. */
  brands = new Map<string, number>();
  career: Career | null = null;
  /** Phase 6, AK (set by the game): multiplier on shift pay from home comfort. */
  payBonus: () => number = () => 1;
  shifts: Record<Career, number> = { shop: 0, office: 0, harbour: 0, teacher: 0, nurse: 0, chef: 0 };
  business: Business | null = null;
  private lastDay = -1;
  private news: { key: string; vars: Record<string, string | number> }[] = [];

  constructor(private city: City, private sim: Simulation, private wallet: { get(): number; add(n: number): void }, private extras: () => { goodsSupply: number; educated: number; tourists: number; internet: number }) {
    this.reset();
  }

  sectorOf(kind: BuildingKind): Sector | null {
    if (SECTOR_OF[kind]) return SECTOR_OF[kind]!;
    const cat = CATALOG[kind].category;
    if (cat === "shops") return "retail";
    if (cat === "services") return "public";
    return null;
  }

  level(c: Career): number {
    let l = 1;
    for (let i = 1; i < LEVEL_SHIFTS.length; i++) if (this.shifts[c] >= LEVEL_SHIFTS[i]) l = i + 1;
    return l;
  }

  /** Pay for a shift: the base pay, more at a career's own workplace (its sector's wage against retail, and
   *  +25 % a level). A career never pays less than an ordinary shift. */
  shiftPay(kind: BuildingKind, base: number): number {
    // Phase 6, AK: a comfortable home (renovations) adds a little to every shift.
    const bonus = this.payBonus();
    if (!this.career || !CAREER_PLACES[this.career].includes(kind)) return Math.round(base * bonus);
    return Math.round(base * (1 + 0.25 * (this.level(this.career) - 1)) * (WAGE[this.sectorOf(kind) ?? "public"] / WAGE.retail) * bonus);
  }

  /** A shift finished at a building: it counts towards the career if it is one of its workplaces. */
  shiftDone(kind: BuildingKind): void {
    if (!this.career || !CAREER_PLACES[this.career].includes(kind)) return;
    const before = this.level(this.career);
    this.shifts[this.career]++;
    const after = this.level(this.career);
    if (after > before) this.news.push({ key: "news.promoted", vars: { career: this.career, level: after } });
  }

  chooseCareer(c: Career | null): void {
    this.career = c && CAREERS.includes(c) ? c : null;
  }

  /** Price to buy a shop as the player's business. */
  priceOf(buildingId: number): number {
    const b = this.city.buildings.get(buildingId);
    return b ? Math.round(CATALOG[b.kind].cost * 2.5 + 2000) : 0;
  }

  buyBusiness(buildingId: number): { ok: boolean; message: string } {
    const b = this.city.buildings.get(buildingId);
    if (!b || CATALOG[b.kind].category !== "shops") return { ok: false, message: "Pick a shop to buy as your business." };
    if (this.business) return { ok: false, message: "You already own a business; sell it first." };
    const price = this.priceOf(buildingId);
    if (this.wallet.get() < price) return { ok: false, message: `Not enough in your wallet: the business costs ${price}.` };
    this.wallet.add(-price);
    this.business = { building: buildingId, stock: false, sign: false, staff: false, profit: 0, total: 0 };
    return { ok: true, message: `You bought the ${CATALOG[b.kind].label}. Profits arrive every morning.` };
  }

  sellBusiness(): { ok: boolean; message: string } {
    if (!this.business) return { ok: false, message: "You do not own a business." };
    const b = this.city.buildings.get(this.business.building);
    const value = b ? Math.round(this.priceOf(b.id) * 0.8) : 0;
    this.wallet.add(value);
    this.business = null;
    return { ok: true, message: `Business sold for ${value}.` };
  }

  upgrade(u: Upgrade): { ok: boolean; message: string } {
    const B = this.business;
    if (!B) return { ok: false, message: "You do not own a business." };
    if (B[u]) return { ok: false, message: "Already done." };
    if (this.wallet.get() < UPGRADES[u]) return { ok: false, message: `Not enough in your wallet: that costs ${UPGRADES[u]}.` };
    this.wallet.add(-UPGRADES[u]);
    B[u] = true;
    return { ok: true, message: "Upgrade done." };
  }

  /** The brand a shop belongs to (stable per building). */
  brandOf(id: number, kind: BuildingKind): number {
    const key = `${id}`;
    let v = this.brands.get(key);
    if (v === undefined) {
      // Seeded by the building id and kind, so a shop keeps its brand across saves without storing it.
      v = Math.floor(hash2(id, kind.length, 333) * BRANDS_PER_KIND);
      this.brands.set(key, v);
    }
    return v;
  }

  /** Shops per brand for each shop kind (for the market-share view). */
  brandShares(): Partial<Record<BuildingKind, number[]>> {
    const out: Partial<Record<BuildingKind, number[]>> = {};
    for (const b of this.city.buildings.values()) {
      if (CATALOG[b.kind].category !== "shops") continue;
      const arr = (out[b.kind] ??= new Array(BRANDS_PER_KIND).fill(0));
      arr[this.brandOf(b.id, b.kind)]++;
    }
    return out;
  }

  update(day: number): void {
    if (this.lastDay < 0) this.lastDay = day;
    while (this.lastDay < day) {
      this.lastDay++;
      this.daily(this.lastDay);
    }
  }

  daily(day: number): void {
    const s = this.sim, c = this.city, x = this.extras();
    const jobs: Record<Sector, number> = { retail: 0, office: 0, industry: 0, tourism: 0, public: 0 };
    const demand: Record<Market, number> = { food: 0, clothes: 0, furniture: 0, electronics: 0 };
    const supply: Record<Market, number> = { food: 0, clothes: 0, furniture: 0, electronics: 0 };
    for (const b of c.buildings.values()) {
      const sec = this.sectorOf(b.kind);
      if (sec) jobs[sec] += CATALOG[b.kind].jobs;
      const m = MARKET_OF[b.kind];
      if (m) supply[m] += CATALOG[b.kind].jobs;
    }
    const pop = s.population;
    // Demand in shop jobs a town of this size keeps busy (a grown town has about 0.45 shop jobs a resident).
    demand.food = pop * 0.2;
    demand.clothes = pop * 0.12;
    demand.furniture = pop * 0.06;
    demand.electronics = pop * 0.06;
    const totalJobs = SECTORS.reduce((a, k) => a + jobs[k], 0);
    const fill = totalJobs ? Math.min(1, s.workers / totalJobs) : 0;
    this.unemployment = s.workers ? Math.max(0, (s.workers - totalJobs) / s.workers) : 0;
    const out = {} as Record<Sector, SectorStats>;
    for (const k of SECTORS) {
      const filled = Math.round(jobs[k] * fill);
      const factor = k === "retail" ? 0.7 + 0.3 * x.goodsSupply : k === "office" ? 0.6 + 0.3 * x.educated + 0.1 * x.internet : k === "tourism" ? 0.5 + Math.min(0.5, x.tourists / 2000) : 1;
      const wage = Math.round(WAGE[k] * (0.85 + s.avgLandValue * 0.4));
      out[k] = { jobs: jobs[k], filled, output: Math.round(filled * factor * 10), wage };
    }
    this.sectors = out;
    // Goods: shops need goods for their jobs; the harbour and port bring some, the rest is imported.
    const harbour = [...c.buildings.values()].reduce((a, b) => a + (b.kind === "harbour" ? 60 : b.kind === "port" ? 90 : 0), 0);
    const need = jobs.retail * 0.5;
    this.imports = Math.round(Math.max(0, need - harbour * 2) * 2);
    this.exports = Math.round(Math.max(0, harbour * 2 - need) * 1.5);
    // Market prices: up when demand beats supply, a seeded wobble, pulled back towards 1.
    for (const m of MARKETS) {
      const ratio = (demand[m] + 1) / (supply[m] + 1);
      const target = Math.min(1.6, Math.max(0.7, 0.6 + 0.4 * ratio)) * (0.95 + hash2(day, MARKETS.indexOf(m), 551) * 0.1);
      this.prices[m] = +(this.prices[m] + (target - this.prices[m]) * 0.3).toFixed(3);
    }
    // Rent and affordability.
    this.rent = Math.round(14 + s.avgLandValue * 50);
    const avgWage = totalJobs ? SECTORS.reduce((a, k) => a + out[k].wage * jobs[k], 0) / totalJobs : 100;
    this.rentShare = +(this.rent / avgWage).toFixed(3);
    // Feedback into the city, kept small: shops earn a little more when prices are high; money spent on
    // imports leaves the town's tax base, exports add to it; busy offices pay; high unemployment and
    // unaffordable rents cost a little happiness.
    const retailBoost = MARKETS.reduce((a, m) => a + this.prices[m], 0) / MARKETS.length;
    // Tuned with the balance harness (T): about +5 % net income on Normal against checkpoint S, no new soft-locks.
    s.economyIncome = Math.round((out.retail.output * (retailBoost - 1) * 0.25 + this.exports * 0.5 - this.imports * 0.25) * s.taxRate + out.office.output * 0.0015);
    s.economyHappiness = -Math.min(0.04, Math.max(0, this.unemployment - 0.08) * 0.2) - Math.min(0.03, Math.max(0, this.rentShare - 0.35) * 0.2);
    // The player's business.
    const B = this.business;
    if (B) {
      const b = c.buildings.get(B.building);
      if (!b) {
        this.business = null;
        this.news.push({ key: "news.businessGone", vars: {} });
      } else {
        const m = MARKET_OF[b.kind] ?? "clothes";
        const lv = s.landValue[s.cellIndex(b.x, b.z)] ?? 0.3;
        // Customers come with the shop's size, land value, the town's size and tourists; the margin with the
        // market price, the goods supply and the shop's kind. Tuned so a plain shop pays back in about a month.
        const customers = CATALOG[b.kind].visitors * 20 * (0.6 + lv) * Math.min(1.5, 0.5 + s.population / 3000) * (B.sign ? 1.3 : 1) * (1 + Math.min(0.5, x.tourists / 4000));
        const margin = 3 * this.prices[m] * (1 + CATALOG[b.kind].cost / 5000) * (B.stock ? 1.25 : 1) * (0.75 + 0.25 * x.goodsSupply);
        const costs = 40 + (B.staff ? 120 : 0) + this.rent * 2;
        const profit = Math.round(customers * margin * (B.staff ? 1.4 : 1) - costs);
        B.profit = profit;
        B.total += profit;
        this.wallet.add(Math.max(-this.wallet.get(), profit));
      }
    }
  }

  takeNews(): { key: string; vars: Record<string, string | number> }[] {
    const n = this.news;
    this.news = [];
    return n;
  }

  save(): unknown {
    return { prices: { ...this.prices }, career: this.career, shifts: { ...this.shifts }, business: this.business ? { ...this.business } : null, lastDay: this.lastDay };
  }

  load(data: unknown): void {
    this.reset();
    if (!data || typeof data !== "object") return;
    const d = data as Record<string, unknown>;
    const num = (v: unknown, lo: number, hi: number, def: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def);
    if (d.prices && typeof d.prices === "object") for (const m of MARKETS) this.prices[m] = num((d.prices as Record<string, unknown>)[m], 0.5, 2, 1);
    this.career = CAREERS.includes(d.career as Career) ? (d.career as Career) : null;
    if (d.shifts && typeof d.shifts === "object") for (const c of CAREERS) this.shifts[c] = Math.round(num((d.shifts as Record<string, unknown>)[c], 0, 1e6, 0));
    const b = d.business as Record<string, unknown> | null;
    if (b && typeof b === "object" && Number.isInteger(b.building) && this.city.buildings.has(b.building as number))
      this.business = { building: b.building as number, stock: b.stock === true, sign: b.sign === true, staff: b.staff === true, profit: Math.round(num(b.profit, -1e6, 1e6, 0)), total: Math.round(num(b.total, -1e9, 1e9, 0)) };
    this.lastDay = Math.floor(num(d.lastDay, -1, 1e7, -1));
  }

  reset(): void {
    this.sectors = Object.fromEntries(SECTORS.map((k) => [k, { jobs: 0, filled: 0, output: 0, wage: WAGE[k] }])) as Record<Sector, SectorStats>;
    this.prices = { food: 1, clothes: 1, furniture: 1, electronics: 1 };
    this.imports = this.exports = 0;
    this.unemployment = 0;
    this.rent = 0;
    this.rentShare = 0;
    this.brands.clear();
    this.career = null;
    this.shifts = { shop: 0, office: 0, harbour: 0, teacher: 0, nurse: 0, chef: 0 };
    this.business = null;
    this.lastDay = -1;
    this.news = [];
    const s = this.sim;
    if (s) s.economyIncome = s.economyHappiness = 0;
  }
}
