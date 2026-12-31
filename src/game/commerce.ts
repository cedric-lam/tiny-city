// Economy 2 (phase 6, AN): the town's high streets, shop by shop, on top of the phase 4 economy.
// - Trade: each shop's health (0..1) from the people within reach, land value, tourists in season and the
//   shops of the same kind nearby. A shop that struggles for 30 days closes and stands vacant (at most one
//   closure a week, so a bad patch never empties a street).
// - Small-business loans and grants: a loan fund lends 5,000 to struggling shops (repaid over 100 days with
//   3 % interest; written off if the shop closes); start-up grants lift struggling shops for a daily budget.
// - Succession: every shop has an owner who retires at 68 (life years as in the folk, 28 days). The shop then
//   passes to the family, to the staff, to a growing chain, or it closes, more likely the weaker its trade.
// - Local brands into chains: a brand with five shops of its kind is a chain (news); chains buy shops at
//   succession and trade a little more efficiently; the phase 4 "shop local" policy stops chain buy-outs.
// - Tourism seasons: blossom in spring, festivals in summer, leaves in autumn, a quiet winter; tourist
//   spending follows.
// - Vacant-shop revival: pop-up shops in empty units (a small daily cost), or a revival grant that reopens a
//   unit with a new local owner.
// - A business district health report: shops, vacancies, trade, chains, loans and a grade, by district.
// Pure logic, saved in ext.commerce (only shops whose state is not the default are stored).
import { CATALOG, type BuildingKind } from "./catalog";
import type { City } from "./city";
import { DISTRICTS } from "./districts";
import type { Economy } from "./economy";
import { BRANDS_PER_KIND } from "./economy";
import { LIFE_YEAR_DAYS } from "./folk";
import type { GameSystem } from "./game";
import { firstName } from "./life";
import { grade } from "./neighbourhoods";
import { hash2 } from "./rng";
import type { Simulation } from "./sim";

export const LOAN_AMOUNT = 5000;
export const LOAN_DAYS = 100;
export const LOAN_RATE = 0.03;
export const GRANT_PER_SHOP = 30;
export const GRANT_CAP = 600;
export const POPUP_PER_SHOP = 15;
export const REVIVAL_COST = 1500;
export const CHAIN_SIZE = 5;
export const RETIRE_AGE = 68;
const STRUGGLE = 0.28;
/** Most new loans a day and out at once; days between closures; an empty unit in a good spot re-lets. */
export const LOANS_A_DAY = 2;
export const LOANS_MAX = 20;
const CLOSE_GAP = 14;
const RELET_AFTER = 28;
const CLOSE_AFTER = 30;
const CATCH = 10;
export type Season = "blossom" | "summer" | "leaves" | "quiet";
/** Tourist spending by season (day of year). */
export function tourismSeason(doy: number): { season: Season; factor: number } {
  if (doy >= 80 && doy < 130) return { season: "blossom", factor: 1.4 };
  if (doy >= 180 && doy < 245) return { season: "summer", factor: 1.3 };
  if (doy >= 290 && doy < 335) return { season: "leaves", factor: 1.2 };
  if (doy >= 335 || doy < 60) return { season: "quiet", factor: 0.7 };
  return { season: "quiet", factor: 1 };
}
export type Succession = "family" | "staff" | "chain" | "closed";

interface Shop {
  /** Owner generation (0 = the first), how many days it has struggled, closed since (or -1), loan left. */
  gen: number;
  struggle: number;
  vacant: number;
  loan: number;
  /** A chain's brand after a buy-out (else the seeded brand). */
  brand: number | null;
  health: number;
  popup: boolean;
}
export interface DistrictTrade { id: number; shops: number; vacant: number; health: number; chains: number; loans: number; grade: string }
export interface CommerceReport {
  shops: number; vacant: number; health: number; season: Season; factor: number; tourismSpend: number;
  loans: number; loanBook: number; grantsToday: number; chains: { kind: BuildingKind; brand: number; shops: number }[];
  districts: DistrictTrade[]; successions: Record<Succession, number>; closures: number; revivals: number; relets: number;
}

type News = { key: string; vars: Record<string, string | number> };
type Result = { ok: boolean; message: string };

export class Commerce implements GameSystem {
  readonly id = "commerce";
  grants = false;
  loanFund = false;
  popups = false;
  shops = new Map<number, Shop>();
  successions: Record<Succession, number> = { family: 0, staff: 0, chain: 0, closed: 0 };
  closures = 0;
  revivals = 0;
  relets = 0;
  lastClosure = -999;
  /** Chains already announced ("kind:brand"). */
  chainsSeen = new Set<string>();
  report: CommerceReport = blankReport();
  /** Bumped when a shop closes, reopens or changes brand (the view redraws shutters and chain signs). */
  revision = 0;
  private chainKeys = new Set<string>();
  private lastDay = -1;
  private news: News[] = [];
  /** Set by the game. */
  dayOfYear: (day: number) => number = (d) => d % 365;
  tourists: () => number = () => 0;

  constructor(private city: City, private sim: Simulation, private economy: Economy) {}

  /** The owner of a shop: a first name, and the day they were born (seeded per shop and generation). */
  owner(id: number, day = this.lastDay): { name: string; age: number; gen: number } {
    const gen = this.shops.get(id)?.gen ?? 0;
    return { name: firstName(id * 7 + gen, 77), age: Math.floor((day - this.born(id, gen)) / LIFE_YEAR_DAYS), gen };
  }

  /** Birth day of generation `gen`'s owner: the first owners are 30–67 when the game starts; successors 28–45. */
  private born(id: number, gen: number): number {
    if (gen === 0) return -Math.floor((30 + hash2(id, 1, 961) * 37) * LIFE_YEAR_DAYS);
    return this.takeover(id) - Math.floor((28 + hash2(id, gen, 962) * 17) * LIFE_YEAR_DAYS);
  }

  /** Day the current (non-first) owner took over, kept on the shop record. */
  private takeover(id: number): number {
    return this.takeovers.get(id) ?? 0;
  }
  private takeovers = new Map<number, number>();

  /** The chain brand of a shop, or null for a local shop (from the last morning's count). */
  chainOf(id: number, kind: BuildingKind): number | null {
    const brand = this.brandOf(id, kind);
    return this.chainKeys.has(`${kind}:${brand}`) ? brand : null;
  }

  brandOf(id: number, kind: BuildingKind): number {
    return this.shops.get(id)?.brand ?? this.economy.brandOf(id, kind);
  }

  private state(id: number): Shop {
    let s = this.shops.get(id);
    if (!s) {
      s = { gen: 0, struggle: 0, vacant: -1, loan: 0, brand: null, health: 0.5, popup: false };
      this.shops.set(id, s);
    }
    return s;
  }

  isVacant(id: number): boolean {
    return (this.shops.get(id)?.vacant ?? -1) >= 0;
  }

  update(day: number): void {
    if (this.lastDay > day) this.lastDay = day - 1;
    if (this.lastDay === day) return;
    const first = this.lastDay < 0;
    this.lastDay = day;
    this.morning(day, first);
  }

  takeNews(): News[] {
    const n = this.news;
    this.news = [];
    return n;
  }

  private morning(day: number, first: boolean): void {
    const c = this.city, s = this.sim;
    const shops = [...c.buildings.values()].filter((b) => CATALOG[b.kind].category === "shops");
    const ids = new Set(shops.map((b) => b.id));
    for (const id of [...this.shops.keys()]) if (!ids.has(id)) this.shops.delete(id);
    for (const id of [...this.takeovers.keys()]) if (!ids.has(id)) this.takeovers.delete(id);
    const { season, factor } = tourismSeason(this.dayOfYear(day));
    const tourists = this.tourists() * factor;
    // People in reach of each shop, and rivals of the same kind nearby (a coarse grid keeps it fast).
    const homes: { x: number; z: number; n: number }[] = [];
    for (const b of c.buildings.values()) if (CATALOG[b.kind].residents) homes.push({ x: b.x, z: b.z, n: CATALOG[b.kind].residents });
    const reach = (x: number, z: number) => homes.reduce((a, h) => (Math.abs(h.x - x) <= CATCH && Math.abs(h.z - z) <= CATCH ? a + h.n : a), 0) * s.occupancy;
    const brandCount = new Map<string, number>();
    for (const b of shops) if (!this.isVacant(b.id)) {
      const k = `${b.kind}:${this.brandOf(b.id, b.kind)}`;
      brandCount.set(k, (brandCount.get(k) ?? 0) + 1);
    }
    const open = shops.filter((b) => !this.isVacant(b.id));
    let newLoans = 0, grantsToday = 0, loanIncome = 0, loanLoss = 0, closedToday = false, healthSum = 0;
    for (const b of shops) {
      const st = this.state(b.id);
      const people = reach(b.x, b.z);
      const rivals = open.filter((o) => o.id !== b.id && o.kind === b.kind && Math.abs(o.x - b.x) <= CATCH && Math.abs(o.z - b.z) <= CATCH).length;
      const lv = s.landValue[s.cellIndex(b.x, b.z)] ?? 0.3;
      const chain = (brandCount.get(`${b.kind}:${this.brandOf(b.id, b.kind)}`) ?? 0) >= CHAIN_SIZE;
      let h = Math.min(1, people / 600) * 0.55 + lv * 0.35 + Math.min(0.25, (tourists / 3000) * (CATALOG[b.kind].visitors / 10)) - Math.min(0.25, rivals * 0.04) + (chain ? 0.05 : 0) + 0.05;
      if (st.loan > 0) h += 0.1;
      if (this.grants && h < STRUGGLE && grantsToday + GRANT_PER_SHOP <= GRANT_CAP) {
        h += 0.15;
        grantsToday += GRANT_PER_SHOP;
      }
      h = Math.min(1, Math.max(0, h));
      st.health = +h.toFixed(3);
      if (st.vacant >= 0) {
        // A unit in a good spot finds a new tenant by itself after a while.
        if (!first && day - st.vacant >= RELET_AFTER && h >= 0.4 && hash2(b.id, day, 964) < 0.1) {
          this.reopen(b.id, day);
          this.relets++;
        }
        continue;
      }
      healthSum += h;
      // Loans: offered to struggling shops when the fund is on; repaid daily.
      if (this.loanFund && h < STRUGGLE + 0.1 && st.loan <= 0 && newLoans < LOANS_A_DAY && this.loansOut() < LOANS_MAX && (s.free || s.money >= LOAN_AMOUNT)) {
        newLoans++;
        st.loan = Math.round(LOAN_AMOUNT * (1 + LOAN_RATE));
        if (!s.free) s.money -= LOAN_AMOUNT;
      }
      if (st.loan > 0) {
        const pay = Math.min(st.loan, Math.round((LOAN_AMOUNT * (1 + LOAN_RATE)) / LOAN_DAYS));
        st.loan -= pay;
        loanIncome += pay;
      }
      // Struggling for a month closes the shop (one closure a week at most).
      st.struggle = h < STRUGGLE ? st.struggle + 1 : Math.max(0, st.struggle - 2);
      if (!first && st.struggle >= CLOSE_AFTER && !closedToday && day - this.lastClosure >= CLOSE_GAP) {
        this.close(b.id, day, "news.shop.closed");
        loanLoss += st.loan;
        st.loan = 0;
        closedToday = true;
        continue;
      }
      // Succession when the owner reaches 68.
      if (!first && this.owner(b.id, day).age >= RETIRE_AGE) this.succeed(b.id, b.kind, day, h, brandCount, closedToday);
    }
    // Chains: announce a brand reaching five shops of its kind.
    const chains: CommerceReport["chains"] = [];
    const keysBefore = [...this.chainKeys].sort().join();
    this.chainKeys = new Set([...brandCount].filter(([, n]) => n >= CHAIN_SIZE).map(([k]) => k));
    if ([...this.chainKeys].sort().join() !== keysBefore) this.revision++;
    for (const [k, n] of brandCount) {
      if (n < CHAIN_SIZE) continue;
      const [kind, brand] = k.split(":");
      chains.push({ kind: kind as BuildingKind, brand: Number(brand), shops: n });
      if (!this.chainsSeen.has(k)) {
        this.chainsSeen.add(k);
        if (!first) this.news.push({ key: "news.shop.chain", vars: { shopKind: kind, brand: Number(brand), n } });
      }
    }
    // Money and mood: tourist spending in shops, loan repayments; grants and pop-ups cost; empty shops lose a
    // little business tax and look sad, pop-ups cheer a street up.
    const vacant = shops.filter((b) => this.isVacant(b.id));
    const popupCost = this.popups ? vacant.length * POPUP_PER_SHOP : 0;
    const spend = Math.round(tourists * 0.4 * (open.length ? Math.min(1, open.length / 40) : 0));
    s.commerceIncome = Math.round(spend * s.taxRate * 4 + loanIncome - vacant.length * 12 * (this.popups ? 0.5 : 1));
    s.commerceCost = Math.round(grantsToday + popupCost + loanLoss);
    const share = shops.length ? vacant.length / shops.length : 0;
    s.commerceHappiness = -Math.min(0.02, share * 0.1) + (this.popups && vacant.length ? 0.004 : 0);
    this.report = this.makeReport(shops, season, factor, spend, grantsToday, chains, open.length ? healthSum / open.length : 0);
  }

  private close(id: number, day: number, key: string): void {
    const st = this.state(id), b = this.city.buildings.get(id)!;
    st.vacant = day;
    st.struggle = 0;
    st.popup = false;
    this.revision++;
    this.closures++;
    this.lastClosure = day;
    this.news.push({ key, vars: { shopKind: b.kind, place: this.city.districtName(b.x, b.z) } });
  }

  private succeed(id: number, kind: BuildingKind, day: number, h: number, brands: Map<string, number>, closedToday: boolean): void {
    const st = this.state(id), r = hash2(id, st.gen, 963);
    // A leading chain of this kind may buy the shop (not with "shop local").
    let lead = -1, leadN = 0;
    for (let k = 0; k < BRANDS_PER_KIND; k++) {
      const n = brands.get(`${kind}:${k}`) ?? 0;
      if (n > leadN) [lead, leadN] = [k, n];
    }
    const chainCan = leadN >= CHAIN_SIZE - 1 && !this.sim.policies.shopLocal && lead !== this.brandOf(id, kind);
    let way: Succession;
    if (r < 0.45) way = "family";
    else if (r < 0.45 + 0.35 * h) way = "staff";
    else if (chainCan && r < 0.9) way = "chain";
    else if (h < 0.45 && !closedToday && day - this.lastClosure >= CLOSE_GAP) way = "closed";
    else way = "staff";
    const before = this.owner(id, day).name;
    this.successions[way]++;
    if (way === "closed") {
      this.close(id, day, "news.shop.retiredClosed");
      return;
    }
    st.gen++;
    this.takeovers.set(id, day);
    if (way === "chain") {
      st.brand = lead;
      this.revision++;
      brands.set(`${kind}:${lead}`, leadN + 1);
    }
    // One succession story a week is news (the report counts them all).
    if (day % 7 === 0) this.news.push({ key: way === "chain" ? "news.shop.bought" : `news.shop.${way}`, vars: { name: before, next: this.owner(id, day).name, shopKind: kind, place: this.city.districtName(this.city.buildings.get(id)!.x, this.city.buildings.get(id)!.z) } });
  }

  // ---- player choices --------------------------------------------------------------------------------------

  setScheme(which: "grants" | "loanFund" | "popups", on: boolean): Result {
    if (which !== "grants" && which !== "loanFund" && which !== "popups") return { ok: false, message: "No such scheme." };
    this[which] = on;
    return { ok: true, message: on ? "Scheme started." : "Scheme stopped." };
  }

  loansOut(): number {
    let n = 0;
    for (const s of this.shops.values()) if (s.loan > 0) n++;
    return n;
  }

  private reopen(id: number, day: number): void {
    const st = this.state(id);
    st.vacant = -1;
    st.struggle = 0;
    st.gen++;
    st.brand = null;
    this.takeovers.set(id, day);
    this.revision++;
  }

  /** Reopen a vacant shop with a new local owner (a revival grant). */
  revive(id: number): Result {
    const st = this.shops.get(id);
    if (!st || st.vacant < 0) return { ok: false, message: "That shop is not empty." };
    if (!this.sim.free && this.sim.money < REVIVAL_COST) return { ok: false, message: "Not enough money for a revival grant." };
    if (!this.sim.free) this.sim.money -= REVIVAL_COST;
    this.reopen(id, this.lastDay);
    this.revivals++;
    const b = this.city.buildings.get(id)!;
    this.news.push({ key: "news.shop.revived", vars: { name: this.owner(id).name, shopKind: b.kind, place: this.city.districtName(b.x, b.z) } });
    return { ok: true, message: "Shop reopened with a new local owner." };
  }

  vacantShops(): number[] {
    return [...this.shops.entries()].filter(([id, s]) => s.vacant >= 0 && this.city.buildings.has(id)).map(([id]) => id).sort((a, b) => a - b);
  }

  private makeReport(shops: { id: number; kind: BuildingKind; x: number; z: number }[], season: Season, factor: number, spend: number, grantsToday: number, chains: CommerceReport["chains"], health: number): CommerceReport {
    const c = this.city;
    const byD = DISTRICTS.map((d) => ({ id: d.id, shops: 0, vacant: 0, health: 0, chains: 0, loans: 0, grade: "E" }));
    const chainKeys = new Set(chains.map((x) => `${x.kind}:${x.brand}`));
    let loans = 0, book = 0;
    for (const b of shops) {
      const d = byD[c.terrain.district[c.index(b.x, b.z)]];
      const st = this.state(b.id);
      if (!d) continue;
      d.shops++;
      if (st.vacant >= 0) d.vacant++;
      else d.health += st.health;
      if (chainKeys.has(`${b.kind}:${this.brandOf(b.id, b.kind)}`)) d.chains++;
      if (st.loan > 0) {
        d.loans++;
        loans++;
        book += st.loan;
      }
    }
    for (const d of byD) {
      const open = d.shops - d.vacant;
      d.health = open ? +(d.health / open).toFixed(3) : 0;
      d.grade = d.shops ? grade(d.health * (1 - (d.vacant / d.shops) * 1.5)) : "E";
    }
    return {
      shops: shops.length, vacant: shops.filter((b) => this.isVacant(b.id)).length, health: +health.toFixed(3), season, factor, tourismSpend: spend,
      loans, loanBook: book, grantsToday, chains: chains.sort((a, b) => b.shops - a.shops), districts: byD.filter((d) => d.shops > 0),
      successions: { ...this.successions }, closures: this.closures, revivals: this.revivals, relets: this.relets,
    };
  }

  save(): unknown {
    const shops: unknown[] = [];
    // By building id, so the same town saves to the same text however its shops were first met.
    for (const [id, s] of [...this.shops].sort((a, b) => a[0] - b[0])) {
      if (!this.city.buildings.has(id)) continue;
      if (!s.gen && !s.struggle && s.vacant < 0 && !s.loan && s.brand === null) continue;
      shops.push([id, s.gen, s.struggle, s.vacant, s.loan, s.brand ?? -1, this.takeovers.get(id) ?? 0]);
    }
    return {
      s: shops, grants: this.grants, loans: this.loanFund, popups: this.popups, succ: [this.successions.family, this.successions.staff, this.successions.chain, this.successions.closed],
      closures: this.closures, revivals: this.revivals, relets: this.relets, lastClosure: this.lastClosure, chains: [...this.chainsSeen].slice(0, 60), lastDay: this.lastDay,
    };
  }

  load(data: unknown): void {
    this.reset();
    const d = data as Record<string, unknown> | null;
    if (!d || typeof d !== "object") return;
    const int = (v: unknown, lo: number, hi: number) => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;
    if (Array.isArray(d.s))
      for (const r of d.s as unknown[]) {
        if (!Array.isArray(r) || !int(r[0], 0, 1e9) || !int(r[1], 0, 1e4) || !int(r[2], 0, 1e4) || !int(r[3], -1, 1e7) || !int(r[4], 0, 1e7) || !int(r[5], -1, BRANDS_PER_KIND - 1) || !int(r[6], -1e7, 1e7)) continue;
        this.shops.set(r[0] as number, { gen: r[1] as number, struggle: r[2] as number, vacant: r[3] as number, loan: r[4] as number, brand: r[5] === -1 ? null : (r[5] as number), health: 0.5, popup: false });
        if (r[6]) this.takeovers.set(r[0] as number, r[6] as number);
      }
    this.grants = d.grants === true;
    this.loanFund = d.loans === true;
    this.popups = d.popups === true;
    if (Array.isArray(d.succ)) (["family", "staff", "chain", "closed"] as Succession[]).forEach((k, i) => (this.successions[k] = int((d.succ as unknown[])[i], 0, 1e7) ? ((d.succ as unknown[])[i] as number) : 0));
    this.closures = int(d.closures, 0, 1e7) ? (d.closures as number) : 0;
    this.revivals = int(d.revivals, 0, 1e7) ? (d.revivals as number) : 0;
    this.relets = int(d.relets, 0, 1e7) ? (d.relets as number) : 0;
    this.lastClosure = int(d.lastClosure, -999, 1e7) ? (d.lastClosure as number) : -999;
    if (Array.isArray(d.chains)) for (const k of d.chains as unknown[]) if (typeof k === "string" && /^[a-z_]+:\d$/.test(k)) this.chainsSeen.add(k);
    this.lastDay = int(d.lastDay, -1, 1e7) ? (d.lastDay as number) : -1;
    this.revision++;
  }

  reset(): void {
    this.grants = this.loanFund = this.popups = false;
    this.shops = new Map();
    this.takeovers = new Map();
    this.successions = { family: 0, staff: 0, chain: 0, closed: 0 };
    this.closures = this.revivals = this.relets = 0;
    this.lastClosure = -999;
    this.chainsSeen = new Set();
    this.chainKeys = new Set();
    this.revision++;
    this.report = blankReport();
    this.lastDay = -1;
    this.news = [];
    if (this.sim) this.sim.commerceIncome = this.sim.commerceCost = this.sim.commerceHappiness = 0;
  }
}

function blankReport(): CommerceReport {
  return { shops: 0, vacant: 0, health: 0, season: "quiet", factor: 1, tourismSpend: 0, loans: 0, loanBook: 0, grantsToday: 0, chains: [], districts: [], successions: { family: 0, staff: 0, chain: 0, closed: 0 }, closures: 0, revivals: 0, relets: 0 };
}
