// Challenge mode, rankings, campaigns and New Game Plus (phase 4, X2).
// - Challenge mode is the only way to lose a free game, and only if you choose it: reach 5,000 residents
//   with at least 50 % happiness within 180 days, without a budget crisis lasting 30 days, happiness under
//   30 % for 14 days in a row, or reputation under 15. Losing (or giving up) ends the challenge, never the
//   city: you keep playing as normal.
// - Rankings put the town against its four neighbours (population, happiness, nature, culture). The
//   neighbours' scores come from their size and specialism and drift gently over time.
// - The campaign is five built-in scenarios in order; the UI keeps which are done in the browser.
// - New Game Plus carries your own life into a fresh city (see Game.carryOver / applyCarry).
// Pure logic, saved in `ext.challenge`.
import type { GameSystem } from "./game";
import { hash2 } from "./rng";
import type { Simulation } from "./sim";

export const CHALLENGE = { population: 5000, happiness: 0.5, days: 180, crisisDays: 30, sadDays: 14, sadBelow: 0.3, reputation: 15 } as const;
export type ChallengeEnd = "won" | "crisis" | "sad" | "reputation" | "time" | "gaveUp";

/** The campaign: built-in scenario keys, in order. */
export const CAMPAIGN = ["tightBudget", "greenTown", "commuters", "learning", "marketStreet"] as const;

/** The next campaign chapter (index) after `done` chapters; null when all are done. */
export function campaignNext(done: number): number | null {
  return done >= CAMPAIGN.length ? null : Math.max(0, done);
}

export type RankCategory = "population" | "happiness" | "nature" | "culture";
export const RANK_CATEGORIES: readonly RankCategory[] = ["population", "happiness", "nature", "culture"];

export interface RankRow {
  /** -1 is our town; otherwise the neighbour's name index (region.town.<n>). */
  town: number;
  value: number;
}

export interface ChallengeState {
  startDay: number;
  sad: number;
  end: ChallengeEnd | null;
  endDay: number;
}

type News = { key: string; vars: Record<string, string | number> };

export class Challenge implements GameSystem {
  readonly id = "challenge";
  state: ChallengeState | null = null;
  /** Challenges won and lost in this city, and the New Game Plus round (0 = a first city). */
  won = 0;
  lost = 0;
  ngPlus = 0;
  private lastDay = -1;
  private news: News[] = [];
  /** Set by the game. */
  read: () => { population: number; happiness: number; crisisDays: number; reputation: number; biodiversity: number; culture: number } = () => ({ population: 0, happiness: 0.5, crisisDays: 0, reputation: 50, biodiversity: 0.3, culture: 0 });
  neighbours: () => { name: number; population: number; spec: string }[] = () => [];

  constructor(private sim: Simulation) {}

  start(day: number): { ok: boolean; message: string } {
    if (this.state && !this.state.end) return { ok: false, message: "A challenge is already running." };
    this.state = { startDay: day, sad: 0, end: null, endDay: -1 };
    return { ok: true, message: `Challenge started: ${CHALLENGE.population} residents and ${Math.round(CHALLENGE.happiness * 100)}% happiness within ${CHALLENGE.days} days.` };
  }

  giveUp(day: number): { ok: boolean; message: string } {
    if (!this.state || this.state.end) return { ok: false, message: "No challenge is running." };
    this.finish("gaveUp", day);
    return { ok: true, message: "Challenge given up. The city carries on as normal." };
  }

  daysLeft(day: number): number {
    return this.state ? Math.max(0, this.state.startDay + CHALLENGE.days - day) : 0;
  }

  update(day: number): void {
    if (this.lastDay < 0) this.lastDay = day - 1;
    while (this.lastDay < day) {
      this.lastDay++;
      this.daily(this.lastDay);
    }
  }

  daily(day: number): void {
    const S = this.state;
    if (!S || S.end) return;
    const r = this.read();
    S.sad = r.happiness < CHALLENGE.sadBelow && r.population > 0 ? S.sad + 1 : 0;
    if (r.population >= CHALLENGE.population && r.happiness >= CHALLENGE.happiness) this.finish("won", day);
    else if (r.crisisDays >= CHALLENGE.crisisDays) this.finish("crisis", day);
    else if (S.sad >= CHALLENGE.sadDays) this.finish("sad", day);
    else if (r.reputation < CHALLENGE.reputation) this.finish("reputation", day);
    else if (day >= S.startDay + CHALLENGE.days) this.finish("time", day);
    else if (S.sad === Math.ceil(CHALLENGE.sadDays / 2) || r.crisisDays === Math.ceil(CHALLENGE.crisisDays * 0.6)) this.news.push({ key: "news.challengeWarn", vars: {} });
  }

  private finish(end: ChallengeEnd, day: number): void {
    const S = this.state!;
    S.end = end;
    S.endDay = day;
    if (end === "won") this.won++;
    else this.lost++;
    this.news.push({ key: end === "won" ? "news.challengeWon" : `news.challengeLost`, vars: { reason: end, days: day - S.startDay } });
  }

  /** The town and its neighbours, best first, in one category. */
  ranking(cat: RankCategory, day: number): RankRow[] {
    const r = this.read();
    const ours = cat === "population" ? r.population : cat === "happiness" ? Math.round(r.happiness * 100) : cat === "nature" ? Math.round(r.biodiversity * 100) : Math.round(r.culture * 100);
    const rows: RankRow[] = [{ town: -1, value: ours }];
    const drift = Math.min(15, day / 30);
    for (const n of this.neighbours()) {
      const h = (salt: number) => hash2(n.name, salt, 1901);
      const value =
        cat === "population" ? n.population
        : cat === "happiness" ? Math.round(45 + h(1) * 20 + (n.spec === "tourism" ? 5 : 0) + drift * 0.3)
        : cat === "nature" ? Math.round(20 + h(2) * 30 + (n.spec === "farming" || n.spec === "fishing" ? 12 : 0))
        : Math.round(10 + h(3) * 30 + (n.spec === "university" ? 15 : 0) + drift);
      rows.push({ town: n.name, value });
    }
    return rows.sort((a, b) => b.value - a.value || a.town - b.town);
  }

  takeNews(): News[] {
    const n = this.news;
    this.news = [];
    return n;
  }

  save(): unknown {
    return { state: this.state ? { ...this.state } : null, won: this.won, lost: this.lost, ngPlus: this.ngPlus, lastDay: this.lastDay };
  }

  load(data: unknown): void {
    this.reset();
    if (!data || typeof data !== "object") return;
    const d = data as Record<string, unknown>;
    const num = (v: unknown, lo: number, hi: number, def: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : def);
    const s = d.state as Record<string, unknown> | null;
    const ends: ChallengeEnd[] = ["won", "crisis", "sad", "reputation", "time", "gaveUp"];
    if (s && typeof s === "object") this.state = { startDay: num(s.startDay, 0, 1e7, 0), sad: num(s.sad, 0, 1e4, 0), end: ends.includes(s.end as ChallengeEnd) ? (s.end as ChallengeEnd) : null, endDay: num(s.endDay, -1, 1e7, -1) };
    this.won = num(d.won, 0, 1e6, 0);
    this.lost = num(d.lost, 0, 1e6, 0);
    this.ngPlus = num(d.ngPlus, 0, 99, 0);
    this.lastDay = num(d.lastDay, -1, 1e7, -1);
  }

  reset(): void {
    this.state = null;
    this.won = this.lost = 0;
    this.ngPlus = 0;
    this.lastDay = -1;
    this.news = [];
    void this.sim;
  }
}
