// Neighbourhood identity (phase 6, AJ). Each district grows a character from what stands there and who lives
// there: a shopping street, a student quarter, an old town, a harbour side, a garden suburb, a business district,
// or a mix. From the character come a nickname, a local festival once a year (lanterns over its shops, a lift in
// happiness and trade for the day), a report card (graded A–E), a monthly "best neighbourhood" award and the
// rival that ran it close. The player chooses, per district, how it may change:
// - let it change (as before);
// - preserve: old houses stay, no apartments grow, visitors come; land value grows more slowly;
// - regenerate: the town invests (a daily cost); land value and taxes rise, but rents rise fast and long-time
//   residents feel squeezed (gentrification comes sooner);
// - affordable homes: rent controls (a smaller daily cost); residents are a little happier and nobody is priced
//   out, but land value and the taxes from it stay lower.
// Every effect is small and reversible: changing the choice undoes it the next morning. Pure; saved in ext.hoods.
import { CATALOG, type BuildingKind } from "./catalog";
import type { City } from "./city";
import { DISTRICTS } from "./districts";
import type { GameSystem } from "./game";
import { hash2 } from "./rng";
import type { Simulation } from "./sim";

export type Identity = "shopping" | "student" | "oldtown" | "harbour" | "garden" | "business" | "mixed" | "empty";
export const IDENTITIES: readonly Identity[] = ["shopping", "student", "oldtown", "harbour", "garden", "business", "mixed", "empty"];
export type HoodChoice = "change" | "preserve" | "regenerate" | "affordable";
export const HOOD_CHOICES: readonly HoodChoice[] = ["change", "preserve", "regenerate", "affordable"];
export const GRADE_KEYS = ["happiness", "landValue", "green", "transport", "services", "shops", "quiet"] as const;
export type GradeKey = (typeof GRADE_KEYS)[number];
export const NICKNAMES = 3;
/** Daily cost of the schemes, and their per-cell shifts (land value, happiness). */
export const SCHEME = {
  preserve: { cost: 0, lv: -0.03, happy: 0.01 },
  regenerate: { cost: 150, lv: 0.06, happy: -0.015 },
  affordable: { cost: 80, lv: -0.03, happy: 0.02 },
} as const;
const FESTIVAL_HAPPY = 0.06;
const AWARD_HAPPY = 0.02;
const AWARD_EVERY = 28;
/** Most mornings replayed at once after a gap (one award period). */
const CATCH_UP = 28;
const OLD_LOOKS = new Set([0, 1, 2, 3]);
const CULTURE = new Set<BuildingKind>(["museum", "temple", "shrine", "library", "theatre", "cinema", "tvtower"]);
const WATERSIDE = new Set<BuildingKind>(["harbour", "pier", "port"]);
const STUDY = new Set<BuildingKind>(["university", "school", "library"]);

export interface HoodState {
  id: number;
  identity: Identity;
  /** The identity the numbers point to, and since when (a district changes character after a week). */
  leaning: Identity;
  since: number;
  choice: HoodChoice;
  /** Report card, each 0..1 (computed every morning). */
  grades: Record<GradeKey, number>;
  population: number;
  buildings: number;
  /** The district that ran it closest at the last award. */
  rival: number | null;
}

export interface Counts {
  all: number;
  homes: number;
  houses: number;
  oldHouses: number;
  apartments: number;
  shops: number;
  offices: number;
  parks: number;
  culture: number;
  waterside: number;
  study: number;
  university: number;
  shrines: number;
}

/** The character the numbers point to. */
export function identityOf(k: Counts, style: string): Identity {
  if (k.all < 8) return "empty";
  const share = (n: number) => n / Math.max(1, k.all);
  const scores: [Identity, number][] = [
    ["harbour", k.waterside ? 0.4 + share(k.shops) + (style === "harbour" || style === "seaside" ? 0.2 : 0) : 0],
    ["student", k.university ? 0.6 + share(k.apartments) : k.study >= 2 && k.apartments >= k.houses ? 0.35 + share(k.apartments) : 0],
    ["oldtown", k.houses >= 6 && k.oldHouses / Math.max(1, k.houses) >= 0.6 ? 0.3 + share(k.houses) * 0.4 + (k.shrines ? 0.25 : 0) + (style === "oldtown" ? 0.15 : 0) : 0],
    ["shopping", share(k.shops) >= 0.25 ? share(k.shops) + 0.2 : 0],
    ["business", share(k.offices) >= 0.3 ? share(k.offices) + 0.15 : 0],
    ["garden", share(k.houses) >= 0.45 && k.parks >= 2 ? share(k.houses) * 0.8 + Math.min(0.3, k.parks * 0.05) : 0],
  ];
  const best = scores.sort((a, b) => b[1] - a[1])[0];
  return best[1] >= 0.45 ? best[0] : "mixed";
}

/** A letter grade for a 0..1 score. */
export function grade(v: number): "A" | "B" | "C" | "D" | "E" {
  return v >= 0.8 ? "A" : v >= 0.65 ? "B" : v >= 0.5 ? "C" : v >= 0.35 ? "D" : "E";
}

export class Neighbourhoods implements GameSystem {
  readonly id = "hoods";
  hoods: HoodState[] = [];
  /** The last "best neighbourhood": district and the day its week of pride ends. */
  award: { id: number; until: number } | null = null;
  private lastDay = -1;
  private news: { key: string; vars: Record<string, string | number> }[] = [];
  /** Districts holding their festival today (the view hangs lanterns there). */
  festivalsToday: number[] = [];
  /** Set by the game: a plan changed (preserve keeps the region's heritage flag in step). */
  onChoice: (id: number, choice: HoodChoice) => void = () => {};

  constructor(private city: City, private sim: Simulation) {
    this.reset();
  }

  /** Day of the year (0..364) of a district's festival: fixed for the map. */
  festivalDay(id: number): number {
    return 15 + Math.floor(hash2(this.city.seed & 0xffff, id, 911) * 330);
  }

  /** Nickname index (hood.nick.<identity>.<n>): fixed for the map, and two districts of a kind differ (up to three). */
  nickname(id: number): number {
    const pick = (d: number) => Math.floor(hash2(d, this.city.seed & 0xffff, 912) * NICKNAMES);
    const me = this.hoods[id];
    if (!me) return pick(id);
    const used = new Set<number>();
    for (const h of this.hoods) {
      if (h.identity !== me.identity) continue;
      let n = pick(h.id);
      for (let i = 0; i < NICKNAMES && used.has(n); i++) n = (n + 1) % NICKNAMES;
      if (h.id === id) return n;
      used.add(n);
    }
    return pick(id);
  }

  /** Overall report-card score, 0..1. */
  score(h: HoodState): number {
    return GRADE_KEYS.reduce((a, k) => a + h.grades[k], 0) / GRADE_KEYS.length;
  }

  /** Preserved districts grow houses only (the land system asks). */
  preserved(id: number): boolean {
    return this.hoods[id]?.choice === "preserve";
  }

  /** Rent controls stop gentrification; regeneration brings it sooner (the region asks). */
  rentControl(id: number): boolean {
    return this.hoods[id]?.choice === "affordable";
  }

  regenerating(id: number): boolean {
    return this.hoods[id]?.choice === "regenerate";
  }

  setChoice(id: number, choice: HoodChoice): { ok: boolean; message: string } {
    const h = this.hoods[id];
    if (!h || !HOOD_CHOICES.includes(choice)) return { ok: false, message: "No such district." };
    h.choice = choice;
    this.onChoice(id, choice);
    this.applyShifts(this.lastDay);
    this.sim.refresh();
    return { ok: true, message: "Neighbourhood plan changed." };
  }

  update(day: number, dayOfYear: (d: number) => number): void {
    // A long gap (a clock jump, a hand-edited file) is not replayed morning by morning: the last few are. A clock
    // behind the last morning (a hand-edited file) starts again from today.
    if (this.lastDay > day) this.lastDay = day - 1;
    else if (this.lastDay >= 0 && day - this.lastDay > CATCH_UP) this.lastDay = day - CATCH_UP;
    if (this.lastDay < 0) {
      this.lastDay = day;
      this.assess(day, true);
      this.applyShifts(day, dayOfYear);
    }
    while (this.lastDay < day) {
      this.lastDay++;
      this.morning(this.lastDay, dayOfYear);
    }
  }

  takeNews(): { key: string; vars: Record<string, string | number> }[] {
    const n = this.news;
    this.news = [];
    return n;
  }

  private morning(day: number, dayOfYear: (d: number) => number): void {
    this.assess(day, false);
    const doy = dayOfYear(day);
    this.festivalsToday = this.hoods.filter((h) => h.identity !== "empty" && this.festivalDay(h.id) === doy).map((h) => h.id);
    for (const id of this.festivalsToday) this.news.push({ key: "news.hood.festival", vars: { place: DISTRICTS[id].name, fest: this.hoods[id].identity } });
    if (day > 0 && day % AWARD_EVERY === 0) this.giveAward(day);
    this.applyShifts(day, dayOfYear);
  }

  /** Character, counts and report card of every district. */
  private assess(day: number, first: boolean): void {
    const c = this.city, s = this.sim;
    const k: Counts[] = this.hoods.map(() => ({ all: 0, homes: 0, houses: 0, oldHouses: 0, apartments: 0, shops: 0, offices: 0, parks: 0, culture: 0, waterside: 0, study: 0, university: 0, shrines: 0 }));
    for (const b of c.buildings.values()) {
      const d = k[c.terrain.district[c.index(Math.floor(b.x + b.w / 2), Math.floor(b.z + b.d / 2))]];
      if (!d) continue;
      const cat = CATALOG[b.kind].category;
      d.all++;
      if (cat === "homes") d.homes++;
      if (b.kind === "house") {
        d.houses++;
        if (OLD_LOOKS.has(b.variant)) d.oldHouses++;
      }
      if (b.kind === "apartment") d.apartments++;
      if (cat === "shops") d.shops++;
      if (b.kind === "office" || b.kind === "bank") d.offices++;
      if (b.kind === "park" || b.kind === "plaza" || b.kind === "reserve") d.parks++;
      if (CULTURE.has(b.kind)) d.culture++;
      if (WATERSIDE.has(b.kind)) d.waterside++;
      if (STUDY.has(b.kind)) d.study++;
      if (b.kind === "university") d.university++;
      if (b.kind === "shrine" || b.kind === "temple") d.shrines++;
    }
    // Per-district averages of the simulation's grids, weighted by homes where there are any.
    const cells = this.sim.cellDistrict, n = cells.length;
    const acc = this.hoods.map(() => ({ w: 0, green: 0, transport: 0, services: 0, quiet: 0 }));
    for (let i = 0; i < n; i++) {
      const a = acc[cells[i]];
      if (!a) continue;
      const cov = (sv: "parks" | "transport" | "health" | "education" | "safety") => s.coverage[sv][i];
      a.w++;
      a.green += cov("parks");
      a.transport += cov("transport");
      a.services += (cov("health") + cov("education") + cov("safety")) / 3;
      a.quiet += 1 - Math.min(1, (s.pollution[i] + s.noise[i]) / 1.2);
    }
    for (const h of this.hoods) {
      const kk = k[h.id], a = acc[h.id], rep = s.districts.find((r) => r.id === h.id);
      h.population = rep?.population ?? 0;
      h.buildings = kk.all;
      const avg = (v: number) => (a.w ? v / a.w : 0);
      h.grades = {
        happiness: rep && rep.population ? rep.happiness : 0,
        landValue: rep && rep.population ? Math.min(1, rep.landValue / 0.7) : 0,
        green: Math.min(1, avg(a.green) * 1.1),
        transport: Math.min(1, avg(a.transport) * 1.1),
        services: Math.min(1, avg(a.services) * 1.1),
        shops: h.population ? Math.min(1, (kk.shops * 300) / h.population) : kk.shops ? 1 : 0,
        quiet: avg(a.quiet),
      };
      const lean = identityOf(kk, DISTRICTS[h.id].style);
      if (lean !== h.leaning) {
        h.leaning = lean;
        h.since = day;
      }
      // A district takes its new character after a settled week (straight away on the first look).
      if (h.identity !== h.leaning && (first || day - h.since >= 7)) {
        h.identity = h.leaning;
        if (!first && h.identity !== "empty") this.news.push({ key: "news.hood.identity", vars: { place: DISTRICTS[h.id].name, identity: h.identity } });
      }
    }
  }

  /** The month's best neighbourhood, and the rival that ran it closest. */
  private giveAward(day: number): void {
    const ranked = this.hoods.filter((h) => h.identity !== "empty" && h.population >= 100).sort((a, b) => this.score(b) - this.score(a));
    if (ranked.length < 2) return;
    const [win, second] = ranked;
    this.award = { id: win.id, until: day + 7 };
    win.rival = second.id;
    second.rival = win.id;
    this.news.push({ key: "news.hood.award", vars: { place: DISTRICTS[win.id].name, other: DISTRICTS[second.id].name, grade: grade(this.score(win)) } });
  }

  /** Shifts from the choices, today's festivals and the award week, set on the simulation each morning. */
  applyShifts(day: number, dayOfYear?: (d: number) => number): void {
    const s = this.sim;
    if (dayOfYear) {
      const doy = dayOfYear(day);
      this.festivalsToday = this.hoods.filter((h) => h.identity !== "empty" && this.festivalDay(h.id) === doy).map((h) => h.id);
    }
    const lv = this.hoods.map((h) => (h.choice === "change" ? 0 : SCHEME[h.choice].lv));
    const hap = this.hoods.map((h) => (h.choice === "change" ? 0 : SCHEME[h.choice].happy));
    for (const id of this.festivalsToday) hap[id] += FESTIVAL_HAPPY;
    if (this.award && day < this.award.until) hap[this.award.id] += AWARD_HAPPY;
    s.hoodLv = lv;
    s.hoodHap = hap;
    s.hoodCost = this.hoods.reduce((a, h) => a + (h.choice === "change" ? 0 : SCHEME[h.choice].cost), 0);
    // A local festival brings trade: its district's shops, and visitors from across town.
    s.hoodIncome = this.festivalsToday.reduce((a, id) => a + 40 + Math.min(1500, this.hoods[id].population * 0.15), 0);
  }

  save(): unknown {
    return {
      h: this.hoods.map((h) => [IDENTITIES.indexOf(h.identity), IDENTITIES.indexOf(h.leaning), h.since, HOOD_CHOICES.indexOf(h.choice), h.rival ?? -1]),
      award: this.award ? [this.award.id, this.award.until] : null,
      lastDay: this.lastDay,
    };
  }

  load(data: unknown): void {
    this.reset();
    const d = data as Record<string, unknown> | null;
    if (!d || typeof d !== "object") return;
    const fin = (v: unknown, lo: number, hi: number) => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;
    if (Array.isArray(d.h))
      (d.h as unknown[]).forEach((r, i) => {
        const h = this.hoods[i];
        if (!h || !Array.isArray(r)) return;
        if (fin(r[0], 0, IDENTITIES.length - 1)) h.identity = IDENTITIES[r[0] as number];
        if (fin(r[1], 0, IDENTITIES.length - 1)) h.leaning = IDENTITIES[r[1] as number];
        if (fin(r[2], -1, 1e8)) h.since = r[2] as number;
        if (fin(r[3], 0, HOOD_CHOICES.length - 1)) h.choice = HOOD_CHOICES[r[3] as number];
        h.rival = fin(r[4], 0, DISTRICTS.length - 1) && r[4] !== i ? (r[4] as number) : null;
      });
    if (Array.isArray(d.award) && fin(d.award[0], 0, DISTRICTS.length - 1) && fin(d.award[1], 0, 1e8)) this.award = { id: d.award[0] as number, until: d.award[1] as number };
    this.lastDay = fin(d.lastDay, -1, 1e8) ? (d.lastDay as number) : -1;
  }

  reset(): void {
    const blank = () => Object.fromEntries(GRADE_KEYS.map((k) => [k, 0])) as Record<GradeKey, number>;
    this.hoods = DISTRICTS.map((d) => ({ id: d.id, identity: "empty" as Identity, leaning: "empty" as Identity, since: -1, choice: "change" as HoodChoice, grades: blank(), population: 0, buildings: 0, rival: null }));
    this.award = null;
    this.lastDay = -1;
    this.news = [];
    this.festivalsToday = [];
    if (this.sim) {
      this.sim.hoodLv = [];
      this.sim.hoodHap = [];
      this.sim.hoodIncome = this.sim.hoodCost = 0;
    }
  }
}
