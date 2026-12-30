// Deeper simulation (phase 3, G): education, health, utility networks, a goods chain from the harbour to the
// shops, tourism, culture, gentle troubles (small fires, burst pipes, power cuts, flooded streets), the mayor's
// reputation and council elections every 28 days. It reads the main simulation and feeds back a few gentle
// numbers (extra income, a happiness bonus); in a city without landmarks, a harbour or good schools they are small.
// Saved in `ext.civics`.
import { CATALOG, type BuildingKind } from "./catalog";
import type { City, Result } from "./city";
import type { GameSystem } from "./game";
import { hash2 } from "./rng";
import type { Simulation } from "./sim";
import { isWater, NEIGHBOURS } from "./terrain";

export type TroubleKind = "fire" | "pipe" | "powerCut" | "flood";
export const TROUBLE_KINDS: TroubleKind[] = ["fire", "pipe", "powerCut", "flood"];

export interface Trouble {
  kind: TroubleKind;
  building: number;
  x: number;
  z: number;
  day: number;
}

/** Tourists a day each attraction draws at full appeal. */
const ATTRACTION: Partial<Record<BuildingKind, number>> = {
  tvtower: 400, temple: 160, museum: 120, plaza: 25, shrine: 30, nightmarket: 60, airport: 300, port: 10, park: 8, pier: 40, harbour: 20, station: 30, library: 10,
  // Phase 4, V and W: nature places, culture and sport.
  onsen: 120, reserve: 40, campsite: 20, theatre: 60, cinema: 40, stadium: 150, university: 20, ryokan: 30,
};
const CULTURE: Partial<Record<BuildingKind, number>> = { museum: 3, library: 2, temple: 3, tvtower: 1, plaza: 0.5, shrine: 1, nightmarket: 1, theatre: 2, cinema: 1, university: 2 };
export const ELECTION_EVERY = 28;
const TOURIST_SPEND = 2;
const FIX_COST: Record<TroubleKind, number> = { fire: 600, pipe: 400, powerCut: 500, flood: 300 };
const HELP_REWARD = 200;

export class Civics implements GameSystem {
  readonly id = "civics";
  /** Share of adults with a good education, 0..1 (moves slowly towards what schools and libraries allow). */
  educated = 0.3;
  /** 0..100. */
  reputation = 50;
  nextElection = ELECTION_EVERY;
  terms = 0;
  lastVote: number | null = null;
  troubles: Trouble[] = [];
  troublesFixed = 0;
  private lastDay = -1;
  /** Revision for views (markers). */
  revision = 0;

  // Derived each recompute (not saved).
  health = 0;
  sick = 0;
  networkStrain = 0;
  goodsSupply = 0;
  tourists = 0;
  culture = 0;
  tourismIncome = 0;
  goodsIncome = 0;

  constructor(private city: City, private sim: Simulation) {}

  /** Read the main simulation and push the gentle bonuses back into it. */
  derive(): void {
    const s = this.sim;
    const sh = s.serviceShare;
    this.health = sh.health;
    this.sick = Math.round(s.population * Math.max(0, 0.06 * (1 - sh.health) + s.avgPollution * 0.08));
    this.networkStrain = 1 - Math.min(sh.power, sh.water, sh.waste);
    let harbourJobs = 0, shopJobs = 0, attraction = 0, culture = 0;
    for (const b of this.city.buildings.values()) {
      const spec = CATALOG[b.kind];
      if (b.kind === "harbour") harbourJobs += spec.jobs;
      if (spec.category === "shops") shopJobs += spec.jobs;
      attraction += ATTRACTION[b.kind] ?? 0;
      culture += CULTURE[b.kind] ?? 0;
    }
    // Goods: each harbour job supplies about four shop jobs; shops sell more when well supplied (up to +20 %).
    this.goodsSupply = shopJobs ? Math.min(1, (harbourJobs * 4) / shopJobs) : 0;
    this.culture = Math.min(1, culture / Math.max(6, s.population / 1500));
    const appeal = (0.4 + s.happiness * 0.6) * (0.5 + sh.transport * 0.5) * (0.7 + this.culture * 0.3) * (0.7 + this.reputation / 300);
    // Visitors from the neighbouring towns (phase 4, R) come on top of the city's own draw.
    this.tourists = Math.round(attraction * appeal * s.eventBoost + s.regionTourists);
    this.tourismIncome = Math.round(this.tourists * TOURIST_SPEND * (0.5 + s.taxRate * 5));
    this.goodsIncome = Math.round(shopJobs * 6 * s.taxRate * 1.6 * 0.2 * this.goodsSupply);
    // Education raises office productivity (part of the extra income); sickness costs a little.
    const officeJobs = [...this.city.buildings.values()].reduce((n, b) => n + (b.kind === "office" ? CATALOG.office.jobs : 0), 0);
    const eduIncome = Math.round(officeJobs * 5 * s.taxRate * 1.6 * 0.25 * Math.max(0, this.educated - 0.3));
    // Phase 4, M: 1.5 -> 0.5 (in a town without a clinic sickness cost more than its homes paid in tax).
    const sickCost = Math.round(this.sick * 0.5 * s.taxRate * 10);
    s.extraIncome = this.tourismIncome + this.goodsIncome + eduIncome - sickCost;
    // Culture and a good reputation make people a little happier; troubles a little less.
    s.happinessBonus = this.culture * 0.04 + (this.reputation - 50) / 2000 - Math.min(0.05, this.troubles.length * 0.01);
  }

  update(day: number, weatherRain: boolean): void {
    if (this.lastDay < 0) this.lastDay = day;
    while (this.lastDay < day) {
      this.lastDay++;
      this.newDay(this.lastDay, weatherRain);
    }
  }

  private newDay(day: number, rain: boolean): void {
    const s = this.sim;
    const sh = s.serviceShare;
    // Education settles over about three weeks.
    const target = Math.min(0.95, 0.2 + sh.education * 0.6 + sh.library * 0.15);
    this.educated += (target - this.educated) * 0.05;
    // Old troubles left alone are sorted out by the city after three days (at the full cost).
    for (const t of this.troubles.filter((t) => day - t.day >= 3)) this.fix(t, true);
    this.maybeTrouble(day, rain);
    // Reputation drifts towards how the city feels: happiness, services, few troubles.
    const services = (sh.health + sh.education + sh.safety + sh.fire + sh.transport) / 5;
    const want = Math.max(0, Math.min(100, 20 + s.happiness * 50 + services * 25 + this.culture * 10 - this.troubles.length * 4));
    this.reputation += (want - this.reputation) * 0.15;
    if (day >= this.nextElection && this.city.buildings.size >= 20) this.election(day);
    else if (day >= this.nextElection) this.nextElection = day + ELECTION_EVERY;
    this.derive();
  }

  /** At most one new trouble a day, more likely where services are thin; never in an empty town. */
  private maybeTrouble(day: number, rain: boolean): void {
    if (this.city.buildings.size < 30 || this.troubles.length >= 3) return;
    const r = hash2(day, this.city.seed, 951);
    if (r > 0.3) return;
    const list = [...this.city.buildings.values()].filter((b) => b.kind !== "myhouse");
    const b = list[Math.floor(hash2(day, 7, 952) * list.length)];
    if (!b || this.troubles.some((t) => t.building === b.id)) return;
    const k = this.sim.cellIndex(b.x, b.z);
    const fireCover = this.sim.coverage.fire[k] ?? 0;
    const nearWater = NEIGHBOURS.some(([dx, dz]) => this.city.inBounds(b.x + dx, b.z + dz) && isWater(this.city.tile(b.x + dx, b.z + dz)));
    const sh = this.sim.serviceShare;
    let kind: TroubleKind;
    if (rain && nearWater) kind = "flood";
    else if (sh.power < 0.75 && r < 0.12) kind = "powerCut";
    else if (fireCover < 0.4 && r < 0.18) kind = "fire";
    else kind = "pipe";
    this.troubles.push({ kind, building: b.id, x: b.x + b.w / 2, z: b.z + b.d / 2, day });
    this.revision++;
    this.sim.post(`news.trouble.${kind}`, { place: this.city.districtName(b.x, b.z) });
  }

  /** A trouble at a building (phase 4, X: after an earthquake or a grass fire). False if it already has one. */
  addTrouble(kind: TroubleKind, buildingId: number, day: number): boolean {
    const b = this.city.buildings.get(buildingId);
    if (!b || b.kind === "myhouse" || this.troubles.length >= 6 || this.troubles.some((t) => t.building === b.id)) return false;
    this.troubles.push({ kind, building: b.id, x: b.x + b.w / 2, z: b.z + b.d / 2, day });
    this.revision++;
    return true;
  }

  private fix(t: Trouble, byCity: boolean): void {
    this.troubles = this.troubles.filter((x) => x !== t);
    this.revision++;
    if (byCity) this.sim.money -= FIX_COST[t.kind];
    else this.troublesFixed++;
  }

  /** Pay to fix a trouble now (Report). */
  fixNow(index: number): Result {
    const t = this.troubles[index];
    if (!t) return { ok: false, message: "That has already been sorted out." };
    const cost = Math.round(FIX_COST[t.kind] * 0.6);
    if (this.sim.money < cost) return { ok: false, message: `Not enough money: this costs ${cost}. Income arrives every morning.` };
    this.sim.money -= cost;
    this.fix(t, false);
    this.reputation = Math.min(100, this.reputation + 2);
    return { ok: true, message: `Sorted out quickly for ${cost}. People noticed.` };
  }

  /** Walking past a trouble and helping (Space) fixes it for free and pays a small thank-you. */
  helpAt(px: number, pz: number): (Result & { reward: number }) | null {
    const t = this.troubles.find((x) => Math.hypot(x.x - px, x.z - pz) < 1.6);
    if (!t) return null;
    this.fix(t, false);
    this.reputation = Math.min(100, this.reputation + 3);
    return { ok: true, message: "You helped sort it out. The neighbours thank you.", reward: HELP_REWARD };
  }

  troubleNear(px: number, pz: number): Trouble | undefined {
    return this.troubles.find((x) => Math.hypot(x.x - px, x.z - pz) < 1.6);
  }

  /** Votes for the mayor: mostly reputation, a little happiness, never certain. */
  voteShare(day: number): number {
    const swing = (hash2(day, this.city.seed, 961) - 0.5) * 0.12;
    return Math.max(0.05, Math.min(0.95, 0.15 + this.reputation / 125 + (this.sim.happiness - 0.5) * 0.2 + swing));
  }

  private election(day: number): void {
    const v = this.voteShare(day);
    this.lastVote = Math.round(v * 100);
    this.nextElection = day + ELECTION_EVERY;
    if (v >= 0.5) {
      this.terms++;
      const bonus = 2000 + this.terms * 500;
      this.sim.money += bonus;
      this.sim.post("news.election.won", { pct: this.lastVote, bonus });
    } else {
      // Gentle: no game over, the council simply asks for better services; reputation gets a fresh start.
      this.reputation = Math.max(this.reputation, 45);
      this.sim.post("news.election.lost", { pct: this.lastVote });
    }
  }

  save(): unknown {
    return {
      // Full precision (phase 5, AG: rounding here made a loaded city drift from the one saved).
      educated: this.educated, reputation: this.reputation, nextElection: this.nextElection, terms: this.terms,
      lastVote: this.lastVote, troubles: this.troubles, fixed: this.troublesFixed, lastDay: this.lastDay,
    };
  }

  load(data: unknown): void {
    this.reset();
    const d = data as Record<string, unknown> | null;
    if (!d || typeof d !== "object") return;
    const n = (v: unknown, def: number, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def);
    this.educated = n(d.educated, 0.3, 0, 1);
    this.reputation = n(d.reputation, 50, 0, 100);
    this.nextElection = Math.floor(n(d.nextElection, ELECTION_EVERY, 0, 1e7));
    this.terms = Math.floor(n(d.terms, 0, 0, 1e4));
    this.lastVote = typeof d.lastVote === "number" ? Math.floor(n(d.lastVote, 0, 0, 100)) : null;
    this.troublesFixed = Math.floor(n(d.fixed, 0, 0, 1e9));
    this.lastDay = Math.floor(n(d.lastDay, -1, -1, 1e7));
    if (Array.isArray(d.troubles)) {
      for (const t of d.troubles.slice(0, 3) as Record<string, unknown>[]) {
        if (!t || !TROUBLE_KINDS.includes(t.kind as TroubleKind) || typeof t.building !== "number") continue;
        this.troubles.push({ kind: t.kind as TroubleKind, building: t.building, x: n(t.x, 0, 0, 4096), z: n(t.z, 0, 0, 4096), day: Math.floor(n(t.day, 0, 0, 1e7)) });
      }
    }
  }

  /** Drop troubles whose building has gone (after load, the building ids are new: match by position). */
  settle(): void {
    this.troubles = this.troubles
      .map((t) => {
        const b = this.city.buildingAt(Math.floor(t.x), Math.floor(t.z));
        return b && b.kind !== "myhouse" ? { ...t, building: b.id } : null;
      })
      .filter((t): t is Trouble => t !== null);
    this.revision++;
  }

  reset(): void {
    this.educated = 0.3;
    this.reputation = 50;
    this.nextElection = ELECTION_EVERY;
    this.terms = 0;
    this.lastVote = null;
    this.troubles = [];
    this.troublesFixed = 0;
    this.lastDay = -1;
    this.revision++;
    this.sim.extraIncome = 0;
    this.sim.happinessBonus = 0;
  }
}
