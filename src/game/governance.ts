// Gentle challenges and governance (phase 4, X1). Nothing here can end a normal game; each challenge comes with
// choices whose trade-offs are spelt out, and it passes:
// - Budget crisis: a week in the red with little money left. Choose an emergency loan (20,000 now, 500 a day
//   for 48 days), austerity (upkeep −15 %, services −15 %) or a crisis tax (+3 points of tax, less happiness).
//   It ends after three days in the black or with 10,000 in the bank.
// - Strikes: now and then (more often with funding under 90 % or an unhappy town) bin crews, bus drivers,
//   nurses or teachers stop for three days, halving that service. Negotiate (a bonus, ends tomorrow) or wait.
// - Referendums: every 40 days residents vote on a question (car-free Sundays, quiet hours, a town mascot, a
//   twin town, a bigger festival). Campaign for or against, or stay out; the result applies itself.
// - Petitions: residents of a district ask for a park, a bus stop, a library or a clinic. Accept (build it
//   within 21 days for reputation) or decline.
// - Gentle disasters: a small earthquake (repairs at a few buildings), a grass fire in a heatwave. Nobody is hurt.
// - Flu: a winter wave of sickness; a vaccination drive or stay-home advice shortens it.
// - Blackouts: when power is short on a heatwave or cold-snap day, the lights go out for the night.
// Pure logic, saved in `ext.gov`.
import type { BuildingKind, ServiceType } from "./catalog";
import type { City } from "./city";
import type { GameSystem } from "./game";
import { hash2 } from "./rng";
import type { Simulation } from "./sim";

export type CrisisChoice = "loan" | "austerity" | "tax";
export const CRISIS_CHOICES: readonly CrisisChoice[] = ["loan", "austerity", "tax"];
export const LOAN = 20000;
export const LOAN_DAYS = 48;
export const LOAN_PAY = 500;
export type Sector = "waste" | "transport" | "health" | "education";
export const SECTORS: readonly Sector[] = ["waste", "transport", "health", "education"];
const SECTOR_KINDS: Record<Sector, BuildingKind[]> = { waste: ["recycling"], transport: ["busstop", "station", "tramstop"], health: ["clinic"], education: ["school", "university"] };
export type Question = "carFree" | "quietHours" | "mascot" | "twinTown" | "festival";
export const QUESTIONS: readonly Question[] = ["carFree", "quietHours", "mascot", "twinTown", "festival"];
export const VOTE_EVERY = 40;
export const CAMPAIGN_COST = 2000;
export type Want = "park" | "busstop" | "library" | "clinic";
export const WANTS: readonly Want[] = ["park", "busstop", "library", "clinic"];
const WANT_SERVICE: Record<Want, ServiceType> = { park: "parks", busstop: "transport", library: "library", clinic: "health" };
export const PETITION_DAYS = 21;

export interface Crisis {
  since: number;
  choice: CrisisChoice | null;
  /** Days in the black in a row (three end it). */
  good: number;
}

export interface Strike {
  sector: Sector;
  start: number;
  end: number;
  negotiated: boolean;
}

export interface Vote {
  question: Question;
  /** Day the votes are counted. */
  day: number;
  /** The player's campaign: +1 for yes, −1 for no, 0 none. */
  campaign: number;
  /** Twin-town questions name a neighbour (region.town.<n>). */
  town: number;
}

export interface VoteResult {
  question: Question;
  day: number;
  yes: number;
  passed: boolean;
  town: number;
}

export interface Petition {
  id: number;
  want: Want;
  district: string;
  signatures: number;
  needed: number;
  day: number;
  state: "growing" | "presented" | "accepted" | "declined" | "done" | "failed";
  /** Accepted: the last day to build it. Presented: the last day to answer. */
  deadline: number;
}

export interface Flu {
  start: number;
  end: number;
  /** Share of residents ill at the peak. */
  peak: number;
  vaccinated: boolean;
  stayHome: boolean;
}

type News = { key: string; vars: Record<string, string | number> };
type Result = { ok: boolean; message: string };

export class Governance implements GameSystem {
  readonly id = "gov";
  crisis: Crisis | null = null;
  private redDays = 0;
  loanLeft = 0;
  crisisDays = 0;
  strike: Strike | null = null;
  vote: Vote | null = null;
  results: VoteResult[] = [];
  /** Lasting results: a mascot, a twin town, a bigger festival (days of good mood left). */
  mascot = false;
  twinTowns: number[] = [];
  festivalBoost = 0;
  petitions: Petition[] = [];
  private nextPetitionId = 1;
  flu: Flu | null = null;
  private lastFlu = -999;
  blackout = -1;
  quakes = 0;
  private lastDay = -1;
  private news: News[] = [];
  /** Set by the game. */
  dayOfYear: (day: number) => number = (d) => d % 365;
  spellOn: (day: number) => string | null = () => null;
  addTrouble: (kind: "fire" | "pipe" | "powerCut", buildingId: number) => boolean = () => false;
  townNames: () => number[] = () => [0, 1, 2, 3];
  reputation: (delta: number) => void = () => {};
  /** Set by the game (phase 5, AB): neighbouring towns linked to ours (name indexes), and the reputation. */
  linkedTowns: () => number[] = () => [];
  reputationNow: () => number = () => 50;
  /** Money in and out of the city treasury (crisis loan, campaigns, negotiation). */
  money: { get(): number; add(n: number): void };

  constructor(private city: City, private sim: Simulation) {
    this.money = { get: () => sim.money, add: (n) => (sim.money += n) };
  }

  // ---- choices ------------------------------------------------------------------

  chooseCrisis(c: CrisisChoice): Result {
    if (!this.crisis) return { ok: false, message: "There is no budget crisis." };
    if (this.crisis.choice) return { ok: false, message: "You already chose how to handle the crisis." };
    if (!CRISIS_CHOICES.includes(c)) return { ok: false, message: "There is no budget crisis." };
    this.crisis.choice = c;
    if (c === "loan") {
      this.money.add(LOAN);
      this.loanLeft = LOAN_DAYS;
    }
    return { ok: true, message: "Decision made. It lasts until the crisis is over." };
  }

  negotiate(): Result {
    const S = this.strike;
    if (!S) return { ok: false, message: "Nobody is on strike." };
    if (S.negotiated) return { ok: false, message: "Talks are already done." };
    const cost = this.negotiationCost();
    this.money.add(-cost);
    S.negotiated = true;
    S.end = Math.min(S.end, this.lastDay + 1);
    this.reputation(1);
    return { ok: true, message: `Agreed: a ${cost} bonus. Work starts again tomorrow.` };
  }

  negotiationCost(): number {
    return 1500 + Math.round(this.sim.population * 0.1);
  }

  campaign(side: 1 | -1 | 0): Result {
    const V = this.vote;
    if (!V) return { ok: false, message: "There is no vote coming up." };
    if (side !== 0 && V.campaign === side) return { ok: false, message: "You are already campaigning for that." };
    if (side !== 0) this.money.add(-CAMPAIGN_COST);
    V.campaign = side;
    return { ok: true, message: side === 0 ? "You stay out of the campaign." : "Campaign started." };
  }

  answer(id: number, accept: boolean): Result {
    const p = this.petitions.find((x) => x.id === id);
    if (!p || p.state !== "presented") return { ok: false, message: "That petition is not waiting for an answer." };
    if (accept) {
      p.state = "accepted";
      p.deadline = this.lastDay + PETITION_DAYS;
      return { ok: true, message: `Promised. Build it in ${p.district} within ${PETITION_DAYS} days.` };
    }
    p.state = "declined";
    this.reputation(-2);
    return { ok: true, message: "Petition declined." };
  }

  /** Propose twinning with a linked neighbour (phase 5, AB): a referendum on it in 7 days. Needs reputation 50. */
  proposeTwin(town: number): Result {
    if (this.vote) return { ok: false, message: "Wait until the current vote is counted." };
    if (this.twinTowns.includes(town)) return { ok: false, message: "We are already twinned with that town." };
    if (!this.linkedTowns().includes(town)) return { ok: false, message: "Link our town to theirs by road, rail, sea or air first." };
    if (this.reputationNow() < 50) return { ok: false, message: "The council needs a reputation of 50 to propose twinning." };
    this.vote = { question: "twinTown", day: this.lastDay + 7, campaign: 0, town };
    return { ok: true, message: "Twinning proposed: the town votes in 7 days." };
  }

  vaccinate(): Result {
    const F = this.flu;
    if (!F) return { ok: false, message: "There is no flu going round." };
    if (F.vaccinated) return { ok: false, message: "Already done." };
    const cost = 3000 + Math.round(this.sim.population * 0.2);
    this.money.add(-cost);
    F.vaccinated = true;
    F.end = Math.min(F.end, this.lastDay + 4);
    return { ok: true, message: `Vaccination drive paid (${cost}). The flu will pass sooner.` };
  }

  stayHome(): Result {
    const F = this.flu;
    if (!F) return { ok: false, message: "There is no flu going round." };
    if (F.stayHome) return { ok: false, message: "Already done." };
    F.stayHome = true;
    return { ok: true, message: "Stay-home advice given: fewer people ill, quieter shops." };
  }

  // ---- reading --------------------------------------------------------------------

  /** Base share voting yes, before campaigns and the day's mood. */
  yesShare(q: Question): number {
    const s = this.sim;
    switch (q) {
      case "carFree": return 0.38 + Math.min(0.25, s.avgNoise * 0.6) + (s.policies.cycling ? 0.08 : 0);
      case "quietHours": return 0.42 + Math.min(0.2, s.avgNoise * 0.5);
      case "mascot": return 0.55 + (s.happiness - 0.5) * 0.3;
      case "twinTown": return 0.5 + (s.happiness - 0.5) * 0.2;
      case "festival": return 0.45 + (s.money > 20000 ? 0.1 : -0.05) + (s.happiness - 0.5) * 0.2;
    }
  }

  sickShare(day: number): number {
    const F = this.flu;
    if (!F || day < F.start || day > F.end) return 0;
    const len = Math.max(1, F.end - F.start), t = (day - F.start) / len;
    return F.peak * Math.sin(Math.PI * Math.min(1, t)) * (F.stayHome ? 0.7 : 1) * (F.vaccinated ? 0.5 : 1);
  }

  blackoutTonight(day: number): boolean {
    return this.blackout === day;
  }

  /** The hour the view's per-building lights should show: 4:00 (all out) on a blackout night. */
  lightHour(hour: number, day: number): number {
    const dark = hour >= 17 || hour < 6;
    return dark && this.blackoutTonight(hour < 6 ? day - 1 : day) ? 4 : hour;
  }

  // ---- the morning ----------------------------------------------------------------

  update(day: number): void {
    if (this.lastDay < 0) this.lastDay = day - 1;
    while (this.lastDay < day) {
      this.lastDay++;
      this.daily(this.lastDay);
    }
  }

  daily(day: number): void {
    const s = this.sim;
    let happy = 0, cost = 0, income = 0;
    const cut: Partial<Record<ServiceType, number>> = {};
    // Budget crisis.
    const net = s.income - s.upkeep;
    this.redDays = net < 0 && s.money < 3000 ? this.redDays + 1 : 0;
    if (!this.crisis && this.redDays >= 7 && s.population > 100) {
      this.crisis = { since: day, choice: null, good: 0 };
      this.news.push({ key: "news.crisis", vars: {} });
    }
    if (this.crisis) {
      this.crisisDays = day - this.crisis.since;
      const C = this.crisis;
      if (C.choice === "austerity") {
        cost -= s.upkeep * 0.15;
        for (const k of ["fire", "health", "education", "safety", "library", "parks", "transport"] as ServiceType[]) cut[k] = 0.85;
      } else if (C.choice === "tax") {
        income += s.population * 0.084;
        happy -= 0.036;
      }
      C.good = net > 0 ? C.good + 1 : 0;
      if (C.good >= 3 || s.money >= 10000) {
        this.news.push({ key: "news.crisisOver", vars: { days: day - C.since } });
        this.crisis = null;
        this.crisisDays = 0;
      }
    }
    if (this.loanLeft > 0) {
      cost += LOAN_PAY;
      this.loanLeft--;
    }
    // Strikes.
    if (this.strike && day > this.strike.end) {
      this.news.push({ key: "news.strikeOver", vars: { sector: this.strike.sector } });
      this.reputation(this.strike.negotiated ? 0 : -1);
      this.strike = null;
    }
    if (!this.strike && s.population > 500) {
      const chance = 0.008 + (s.funding < 0.9 ? 0.04 : 0) + (s.happiness < 0.45 ? 0.02 : 0);
      if (hash2(day, 1, 1801) < chance) {
        const have = SECTORS.filter((k) => SECTOR_KINDS[k].some((x) => this.has(x)));
        if (have.length) {
          const sector = have[Math.floor(hash2(day, 2, 1802) * have.length)];
          this.strike = { sector, start: day, end: day + 2, negotiated: false };
          this.news.push({ key: "news.strike", vars: { sector } });
        }
      }
    }
    if (this.strike && day >= this.strike.start && day <= this.strike.end) {
      cut[this.strike.sector === "waste" ? "waste" : this.strike.sector === "transport" ? "transport" : this.strike.sector] = 0.5;
      happy -= 0.01;
    }
    // Referendums.
    if (this.vote && day >= this.vote.day) this.count(day);
    if (!this.vote && s.population >= 300 && day % VOTE_EVERY === 20) {
      const last = this.results[this.results.length - 1]?.question;
      const pool = QUESTIONS.filter((q) => q !== last && !(q === "mascot" && this.mascot) && !(q === "quietHours" && s.policies.quietNights) && !(q === "carFree" && s.policies.carFreeSundays));
      const q = pool[Math.floor(hash2(day, 3, 1803) * pool.length)] ?? "festival";
      const towns = this.townNames().filter((n) => !this.twinTowns.includes(n));
      this.vote = { question: q === "twinTown" && !towns.length ? "festival" : q, day: day + 7, campaign: 0, town: towns[Math.floor(hash2(day, 4, 1804) * towns.length)] ?? 0 };
      this.news.push({ key: `news.vote.${this.vote.question}`, vars: { days: 7, town: this.vote.town } });
    }
    if (this.mascot) {
      happy += 0.005;
      income += 30;
    }
    if (this.festivalBoost > 0) {
      happy += 0.01;
      this.festivalBoost--;
    }
    if (s.policies.carFreeSundays && ((day % 7) + 7) % 7 === 6) {
      s.carShare *= 0.7;
      happy += 0.01;
      // Drivers stay away from the centre's shops.
      income -= s.income * 0.02;
    }
    // Petitions.
    this.petitionsDaily(day);
    // Gentle disasters.
    const doy = this.dayOfYear(day);
    if (this.city.buildings.size >= 50 && hash2(day, 5, 1805) < 0.004) this.quake(day);
    if (this.spellOn(day) === "heatwave" && hash2(day, 6, 1806) < 0.2) this.grassFire(day);
    // Flu in winter.
    const winter = doy >= 335 || doy < 60;
    if (!this.flu && winter && day - this.lastFlu > 60 && s.population > 300 && hash2(day, 7, 1807) < 0.02) {
      this.flu = { start: day, end: day + 10, peak: 0.08 * (1 - s.serviceShare.health * 0.6), vaccinated: false, stayHome: false };
      this.lastFlu = day;
      this.news.push({ key: "news.flu", vars: {} });
    }
    if (this.flu) {
      const sick = this.sickShare(day);
      happy -= Math.min(0.03, sick * 0.4);
      income -= s.income * sick * 0.5 + (this.flu.stayHome ? s.income * 0.03 : 0);
      if (day > this.flu.end) {
        this.news.push({ key: "news.fluOver", vars: {} });
        this.flu = null;
      }
    }
    // Blackouts.
    const spell = this.spellOn(day);
    if (s.population > 200 && s.serviceShare.power < 0.85 && (spell === "heatwave" || spell === "coldsnap" || hash2(day, 8, 1808) < 0.03)) {
      this.blackout = day;
      happy -= 0.03;
      cost += Math.round(s.population * 0.02);
      this.news.push({ key: "news.blackout", vars: {} });
    }
    s.govHappiness = Math.round(happy * 1000) / 1000;
    s.govCost = Math.round(cost);
    s.govIncome = Math.round(income);
    s.serviceCut = cut;
  }

  private has(kind: BuildingKind): boolean {
    for (const b of this.city.buildings.values()) if (b.kind === kind) return true;
    return false;
  }

  private count(day: number): void {
    const V = this.vote!;
    const yes = Math.min(0.95, Math.max(0.05, this.yesShare(V.question) + V.campaign * 0.08 + (hash2(day, 9, 1809) - 0.5) * 0.1));
    const passed = yes > 0.5;
    this.results.push({ question: V.question, day, yes: Math.round(yes * 100), passed, town: V.town });
    if (this.results.length > 10) this.results.shift();
    if (passed) {
      const s = this.sim;
      if (V.question === "carFree") s.policies.carFreeSundays = true;
      if (V.question === "quietHours") s.policies.quietNights = true;
      if (V.question === "mascot") this.mascot = true;
      if (V.question === "twinTown") {
        this.twinTowns.push(V.town);
        this.reputation(3);
      }
      if (V.question === "festival") {
        this.money.add(-5000);
        this.festivalBoost = 30;
      }
    }
    this.news.push({ key: passed ? `news.voteYes.${V.question}` : `news.voteNo.${V.question}`, vars: { pct: Math.round(yes * 100), town: V.town } });
    this.vote = null;
  }

  private petitionsDaily(day: number): void {
    const s = this.sim;
    const open = this.petitions.filter((p) => p.state === "growing" || p.state === "presented" || p.state === "accepted");
    if (open.length < 2 && day % 10 === 5 && s.districts.length) {
      // The biggest district missing one of the wanted kinds.
      const order = [...s.districts].filter((d) => d.population >= 100).sort((a, b) => b.population - a.population);
      for (const d of order) {
        const missing = WANTS.filter((w) => !this.inDistrict(w, d.name) && !open.some((p) => p.district === d.name));
        if (!missing.length) continue;
        const want = missing[Math.floor(hash2(day, d.id, 1810) * missing.length)];
        this.petitions.push({ id: this.nextPetitionId++, want, district: d.name, signatures: 0, needed: Math.max(30, Math.round(d.population * 0.3)), day, state: "growing", deadline: 0 });
        this.news.push({ key: "news.petition", vars: { want, place: d.name } });
        break;
      }
    }
    for (const p of this.petitions) {
      if (p.state === "growing") {
        const d = s.districts.find((x) => x.name === p.district);
        p.signatures = Math.min(p.needed, p.signatures + Math.max(3, Math.round((d?.population ?? 100) * 0.05 * (1.2 - s.serviceShare[WANT_SERVICE[p.want]]))));
        if (p.signatures >= p.needed) {
          p.state = "presented";
          p.deadline = day + 7;
          this.news.push({ key: "news.petitionReady", vars: { want: p.want, place: p.district, n: p.signatures } });
        }
      } else if (p.state === "presented" && day > p.deadline) {
        p.state = "declined";
        this.reputation(-2);
      } else if (p.state === "accepted") {
        if (this.inDistrict(p.want, p.district)) {
          p.state = "done";
          this.reputation(4);
          this.news.push({ key: "news.petitionDone", vars: { want: p.want, place: p.district } });
        } else if (day > p.deadline) {
          p.state = "failed";
          this.reputation(-4);
          this.news.push({ key: "news.petitionFailed", vars: { want: p.want, place: p.district } });
        }
      }
    }
    if (this.petitions.length > 8) this.petitions = this.petitions.filter((p, i) => i >= this.petitions.length - 8 || ["growing", "presented", "accepted"].includes(p.state));
  }

  private inDistrict(want: Want, district: string): boolean {
    for (const b of this.city.buildings.values()) if (b.kind === want && this.city.districtName(b.x, b.z) === district) return true;
    return false;
  }

  private quake(day: number): void {
    const list = [...this.city.buildings.values()].filter((b) => b.kind !== "myhouse");
    const n = 2 + Math.floor(hash2(day, 11, 1811) * 4);
    let done = 0;
    for (let i = 0; i < n * 3 && done < n; i++) {
      const b = list[Math.floor(hash2(day, 20 + i, 1812) * list.length)];
      if (b && this.addTrouble(i % 3 === 0 ? "powerCut" : i % 3 === 1 ? "pipe" : "fire", b.id)) done++;
    }
    this.quakes++;
    this.news.push({ key: "news.quake", vars: { n: done } });
  }

  private grassFire(day: number): void {
    const c = this.city, size = c.size;
    // A building next to forest.
    const near = [...c.buildings.values()].filter((b) => b.kind !== "myhouse" && [[-1, 0], [b.w, 0], [0, -1], [0, b.d]].some(([dx, dz]) => c.inBounds(b.x + dx, b.z + dz) && c.trees[(b.z + dz) * size + b.x + dx] > 0));
    if (!near.length) return;
    const b = near[Math.floor(hash2(day, 12, 1813) * near.length)];
    if (this.addTrouble("fire", b.id)) this.news.push({ key: "news.grassFire", vars: { place: c.districtName(b.x, b.z) } });
  }

  takeNews(): News[] {
    const n = this.news;
    this.news = [];
    return n;
  }

  // ---- save ------------------------------------------------------------------------

  save(): unknown {
    return {
      crisis: this.crisis ? { ...this.crisis } : null, redDays: this.redDays, loanLeft: this.loanLeft,
      strike: this.strike ? { ...this.strike } : null, vote: this.vote ? { ...this.vote } : null, results: this.results.map((r) => ({ ...r })),
      mascot: this.mascot, twins: this.twinTowns.slice(), festivalBoost: this.festivalBoost,
      petitions: this.petitions.map((p) => ({ ...p })), nextPetition: this.nextPetitionId,
      flu: this.flu ? { ...this.flu } : null, lastFlu: this.lastFlu, quakes: this.quakes, lastDay: this.lastDay,
    };
  }

  load(data: unknown): void {
    this.reset();
    if (!data || typeof data !== "object") return;
    const d = data as Record<string, unknown>;
    const num = (v: unknown, lo: number, hi: number, def: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : def);
    const o = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : null);
    const cr = o(d.crisis);
    if (cr) this.crisis = { since: num(cr.since, 0, 1e7, 0), choice: CRISIS_CHOICES.includes(cr.choice as CrisisChoice) ? (cr.choice as CrisisChoice) : null, good: num(cr.good, 0, 99, 0) };
    this.redDays = num(d.redDays, 0, 1e4, 0);
    this.loanLeft = num(d.loanLeft, 0, LOAN_DAYS, 0);
    const st = o(d.strike);
    if (st && SECTORS.includes(st.sector as Sector)) {
      const start = num(st.start, 0, 1e7, 0);
      this.strike = { sector: st.sector as Sector, start, end: num(st.end, start, start + 5, start + 2), negotiated: st.negotiated === true };
    }
    const vo = o(d.vote);
    if (vo && QUESTIONS.includes(vo.question as Question)) this.vote = { question: vo.question as Question, day: num(vo.day, 0, 1e7, 0), campaign: num(vo.campaign, -1, 1, 0), town: num(vo.town, 0, 99, 0) };
    if (Array.isArray(d.results)) this.results = (d.results as Record<string, unknown>[]).filter((r) => r && QUESTIONS.includes(r.question as Question)).slice(-10).map((r) => ({ question: r.question as Question, day: num(r.day, 0, 1e7, 0), yes: num(r.yes, 0, 100, 50), passed: r.passed === true, town: num(r.town, 0, 99, 0) }));
    this.mascot = d.mascot === true;
    if (Array.isArray(d.twins)) this.twinTowns = [...new Set((d.twins as unknown[]).filter((x): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) < 99))];
    this.festivalBoost = num(d.festivalBoost, 0, 60, 0);
    const states: Petition["state"][] = ["growing", "presented", "accepted", "declined", "done", "failed"];
    if (Array.isArray(d.petitions))
      this.petitions = (d.petitions as Record<string, unknown>[]).filter((p) => p && WANTS.includes(p.want as Want) && states.includes(p.state as Petition["state"]) && typeof p.district === "string").slice(-8).map((p) => ({
        id: num(p.id, 1, 1e7, 1), want: p.want as Want, district: (p.district as string).slice(0, 40), signatures: num(p.signatures, 0, 1e6, 0), needed: num(p.needed, 1, 1e6, 30), day: num(p.day, 0, 1e7, 0), state: p.state as Petition["state"], deadline: num(p.deadline, 0, 1e7, 0),
      }));
    this.nextPetitionId = Math.max(num(d.nextPetition, 1, 1e7, 1), ...this.petitions.map((p) => p.id + 1));
    const fl = o(d.flu);
    if (fl) {
      const start = num(fl.start, 0, 1e7, 0);
      this.flu = { start, end: num(fl.end, start, start + 20, start + 10), peak: typeof fl.peak === "number" && Number.isFinite(fl.peak) ? Math.min(0.2, Math.max(0, fl.peak)) : 0.05, vaccinated: fl.vaccinated === true, stayHome: fl.stayHome === true };
    }
    this.lastFlu = num(d.lastFlu, -999, 1e7, -999);
    this.quakes = num(d.quakes, 0, 1e6, 0);
    this.lastDay = num(d.lastDay, -1, 1e7, -1);
  }

  reset(): void {
    this.crisis = null;
    this.redDays = 0;
    this.loanLeft = 0;
    this.crisisDays = 0;
    this.strike = null;
    this.vote = null;
    this.results = [];
    this.mascot = false;
    this.twinTowns = [];
    this.festivalBoost = 0;
    this.petitions = [];
    this.nextPetitionId = 1;
    this.flu = null;
    this.lastFlu = -999;
    this.blackout = -1;
    this.quakes = 0;
    this.lastDay = -1;
    this.news = [];
    const s = this.sim;
    if (s) {
      s.govHappiness = s.govCost = s.govIncome = 0;
      s.serviceCut = {};
    }
  }
}
