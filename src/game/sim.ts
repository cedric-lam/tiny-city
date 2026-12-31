// City simulation (phase 2, C1–C3, C5, C6): coverage, land value, pollution, noise, happiness, population,
// jobs, demand, a daily budget with taxes and funding, policies, milestones, gentle incidents and a news feed.
// Pure logic, driven by in-game hours. Relaxed by design: money never blocks the player for long (a community
// grant tops the budget back up every day), nothing breaks down, no disasters.
import { BUILDING_KINDS, CATALOG, type BuildingKind, type ServiceType } from "./catalog";
import type { City } from "./city";
import { LINE_UPKEEP, type Networks } from "./networks";
import { DIFFICULTIES, isDifficulty, type Difficulty, type DifficultyId } from "./difficulty";
import { DISTRICTS } from "./districts";
import { Rng } from "./rng";

/** Simulation grid cell size in tiles. */
export const CELL = 8;
/** Money the budget never stays below on normal: the community grant tops up to this each day (see difficulty.ts). */
export const GRANT_FLOOR = 5000;
export const START_MONEY = 100000;
/** Recompute the grid at most this often (in-game hours), or when the city changes. */
const RECOMPUTE_HOURS = 1;

export const SERVICES: ServiceType[] = ["power", "water", "waste", "fire", "health", "education", "library", "safety", "transport", "parks", "internet"];
/** Utilities served by capacity across the whole city, not by distance. */
const UTILITIES: ServiceType[] = ["power", "water", "waste"];
/** Without any plant, the region's grid still supplies this share (so a new city is never dark or dry). */
const REGIONAL_SHARE = 0.65;

export type PolicyId = "greenRoofs" | "quietNights" | "shopLocal" | "cycling" | "freeBuilding" | "stormDrains" | "coolingCentres" | "touristTax" | "visitorCap" | "carFreeSundays";
export const POLICIES: PolicyId[] = ["greenRoofs", "quietNights", "shopLocal", "cycling", "freeBuilding", "stormDrains", "coolingCentres", "touristTax", "visitorCap", "carFreeSundays"];

export interface NewsItem {
  day: number;
  hour: number;
  /** i18n key (news.*) and its values: the UI writes the text in the player's language. */
  key: string;
  vars?: Record<string, string | number>;
}

export interface DaySnapshot {
  day: number;
  population: number;
  money: number;
  happiness: number;
  jobs: number;
}

export interface DistrictReport {
  id: number;
  name: string;
  population: number;
  happiness: number;
  landValue: number;
  buildings: number;
}

/** Gentle incidents: a day-long modifier and a news line. */
export type IncidentId = "roadworks" | "festival" | "rain" | "powerSaving" | "lostPet" | "cleanup";
const INCIDENTS: IncidentId[] = ["roadworks", "festival", "rain", "powerSaving", "lostPet", "cleanup"];

export const MILESTONES = [100, 500, 1000, 2500, 5000, 10000, 20000, 30000] as const;
/** Milestone reward: a little more for bigger milestones (phase 4, M; was a flat 5,000). */
export function milestoneReward(m: number): number {
  return Math.round(3000 + m * 0.6);
}

export class Simulation {
  readonly id = "sim";
  money = START_MONEY;
  /** Tax rate 0..0.2 (default 9 %). */
  taxRate = 0.09;
  /** Service funding 0.5..1.5 (1 = 100 %). Below 1 saves money, coverage shrinks a little. */
  funding = 1;
  policies: Record<PolicyId, boolean> = { greenRoofs: false, quietNights: false, shopLocal: false, cycling: false, freeBuilding: false, stormDrains: false, coolingCentres: false, touristTax: false, visitorCap: false, carFreeSundays: false };
  milestonesReached: number[] = [];
  news: NewsItem[] = [];
  history: DaySnapshot[] = [];
  incident: IncidentId | null = null;
  /** Shop income multiplier from today's events (set by the game each morning). */
  eventBoost = 1;
  /** Set by the civics system (phase 3, G): tourism, goods and education income less the cost of sickness. */
  extraIncome = 0;
  /** Set by the civics system: culture and reputation, less open troubles. */
  happinessBonus = 0;
  /** Utility networks (phase 4); set by the game. In detailed mode coverage comes from the lines and pipes. */
  networks: Networks | null = null;
  /** Called after every recompute (the civics system reads the fresh numbers). */
  onRecompute: () => void = () => {};
  /** Set by the region each morning (phase 4, R): income from commuters, tourists and exports; fees for bought
   *  utilities; capacity bought from neighbours; visitors from the region; happiness lost to gentrification. */
  regionIncome = 0;
  regionFees = 0;
  importedCapacity: Record<"power" | "water" | "waste", number> = { power: 0, water: 0, waste: 0 };
  regionTourists = 0;
  regionHappiness = 0;
  /** Set by the transit lines each morning (phase 4, S): fares and charge, running costs, riders a day, the
   *  share of trips still made by car (the traffic model reads it), and fire/police priority. */
  transitIncome = 0;
  transitCost = 0;
  transitRiders = 0;
  carShare = 1;
  emergencyPriority = false;
  /** Set by the economy each morning (phase 4, T): market and trade income, and happiness from jobs and rents. */
  economyIncome = 0;
  economyHappiness = 0;
  /** Set by the climate each morning (phase 4, V1): today's happiness from storms and heat, and repairs or heating. */
  climateHappiness = 0;
  climateCost = 0;
  /** Set by culture and tourism each morning (phase 4, W): tickets, crowds, visitors' spending, and happiness. */
  cultureIncome = 0;
  cultureHappiness = 0;
  /** Set by governance each morning (phase 4, X): crisis measures, strikes, flu and blackouts. */
  govHappiness = 0;
  govCost = 0;
  govIncome = 0;
  /** Services cut today (a strike, austerity): coverage is multiplied by this. */
  serviceCut: Partial<Record<ServiceType, number>> = {};
  /** Difficulty preset (phase 4, M); saves from before phase 4 load as normal. */
  difficulty: DifficultyId = "normal";

  get diff(): Difficulty {
    return DIFFICULTIES[this.difficulty];
  }

  /** Building costs nothing (the free-building policy, or sandbox). */
  get free(): boolean {
    return this.policies.freeBuilding || this.diff.sandbox;
  }

  // Results (recomputed, not saved).
  readonly w: number;
  coverage: Record<ServiceType, Float32Array>;
  landValue: Float32Array;
  pollution: Float32Array;
  noise: Float32Array;
  happinessGrid: Float32Array;
  /**
   * Phase 6, AJ: per-district shifts the neighbourhoods set from their choices and events (regeneration raises
   * land value, a local festival lifts a district for the day), by district id. Carried in saves.
   */
  hoodLv: number[] = [];
  hoodHap: number[] = [];
  /** District of every cell (its centre tile), for the shifts and the neighbourhood report cards. */
  readonly cellDistrict: Int8Array;
  /** Income from local festivals today, and the daily cost of neighbourhood schemes. */
  hoodIncome = 0;
  hoodCost = 0;
  /** Phase 6, AL: cycling's lift in happiness, park-and-ride and ferry fares, and ferry, lane and works costs. */
  mobilityHappiness = 0;
  mobilityIncome = 0;
  mobilityCost = 0;
  /** Phase 6, AM: gardens, waste sorting and river floods (happiness), recycled material sold, scheme costs. */
  ecologyHappiness = 0;
  ecologyIncome = 0;
  ecologyCost = 0;
  /** Phase 6, AN: tourist spending, loan repayments and empty-unit losses; grants, pop-ups, written-off loans. */
  commerceIncome = 0;
  commerceCost = 0;
  commerceHappiness = 0;
  /** Phase 6 polish (set by the game): an empty shop has no jobs until it is re-let or revived. */
  closedShop: (id: number) => boolean = () => false;
  /** City-wide numbers. */
  population = 0;
  capacity = 0;
  jobs = 0;
  workers = 0;
  happiness = 0.5;
  avgLandValue = 0;
  avgPollution = 0;
  avgNoise = 0;
  demand = { r: 0, c: 0, o: 0 };
  /** Share of homes covered, per service. */
  serviceShare: Record<ServiceType, number>;
  income = 0;
  upkeep = 0;
  districts: DistrictReport[] = [];
  /** Occupancy of homes 0..1: people move in when the city is pleasant, out when it is not (slowly). */
  occupancy = 0.7;

  private hoursSince = Infinity;
  private realSince = Infinity;
  private seenRevision = -1;
  private lastDay = -1;
  private rng: Rng;
  /** Phase 5, AG: the inputs the last recompute used (so a load can rebuild its results exactly). */
  private lastInputs: Carry | null = null;
  /** Read from a save; applied by the game once every system has loaded (they reset some of these). */
  private pendingCarry: { now: Carry; last: Carry | null; hours: number; real: number; dirty: boolean } | null = null;

  /** Inputs other systems set, and the player's settings a recompute reads (phase 5, AG: carried in saves). */
  private carry(): Carry {
    const o = {} as Carry;
    for (const k of CARRY_KEYS) o[k] = this[k];
    o.serviceCut = { ...this.serviceCut };
    o.hoodLv = [...this.hoodLv];
    o.hoodHap = [...this.hoodHap];
    o.importedCapacity = { ...this.importedCapacity };
    o.incident = this.incident;
    return o;
  }

  private applyCarry(c: Carry): void {
    for (const k of CARRY_KEYS) if (Number.isFinite(c[k])) (this as Record<CarryKey, number>)[k] = c[k];
    this.serviceCut = { ...c.serviceCut };
    this.hoodLv = [...c.hoodLv];
    this.hoodHap = [...c.hoodHap];
    this.importedCapacity = { power: 0, water: 0, waste: 0, ...c.importedCapacity };
    this.incident = c.incident;
  }

  /**
   * After a load (every system loaded): put back the simulation's inputs and timers, and rebuild the last results
   * with the inputs they were made from (occupancy does not move), so the game goes on exactly as if it had not
   * been saved. Saves from before phase 5 AG have no carry: the next recompute rebuilds everything, as before.
   */
  resume(): void {
    const p = this.pendingCarry;
    this.pendingCarry = null;
    if (!p) return;
    if (p.last) {
      this.applyCarry(p.last);
      this.recompute(0);
      this.lastInputs = p.last;
    }
    this.applyCarry(p.now);
    this.hoursSince = p.hours;
    this.realSince = p.real;
    this.seenRevision = p.dirty ? -1 : this.city.buildingsRevision;
  }

  constructor(private city: City) {
    this.w = Math.ceil(city.size / CELL);
    const n = this.w * this.w;
    this.cellDistrict = new Int8Array(n);
    for (let gz = 0; gz < this.w; gz++)
      for (let gx = 0; gx < this.w; gx++) {
        const x = Math.min(city.size - 1, gx * CELL + CELL / 2), z = Math.min(city.size - 1, gz * CELL + CELL / 2);
        this.cellDistrict[gz * this.w + gx] = city.terrain.district[city.index(x, z)];
      }
    this.coverage = Object.fromEntries(SERVICES.map((s) => [s, new Float32Array(n)])) as Record<ServiceType, Float32Array>;
    this.serviceShare = Object.fromEntries(SERVICES.map((s) => [s, 0])) as Record<ServiceType, number>;
    this.landValue = new Float32Array(n);
    this.pollution = new Float32Array(n);
    this.noise = new Float32Array(n);
    this.happinessGrid = new Float32Array(n);
    this.rng = new Rng(city.seed ^ 0x5e1);
  }

  // ---- player actions ------------------------------------------------------------

  setTax(rate: number): void {
    this.taxRate = Math.min(0.2, Math.max(0, Number.isFinite(rate) ? rate : 0.09));
  }

  setFunding(f: number): void {
    this.funding = Math.min(1.5, Math.max(0.5, Number.isFinite(f) ? f : 1));
    this.hoursSince = Infinity;
  }

  setPolicy(id: PolicyId, on: boolean): void {
    if (!(id in this.policies)) return;
    this.policies[id] = on;
    this.hoursSince = Infinity;
  }

  /** Population needed for a kind (milestone unlock). */
  unlockedAt(kind: BuildingKind): number {
    return CATALOG[kind].unlock ?? 0;
  }

  isUnlocked(kind: BuildingKind): boolean {
    if (this.diff.sandbox) return true;
    return this.population >= this.unlockedAt(kind) || this.milestonesReached.some((m) => m >= this.unlockedAt(kind));
  }

  /** Price of a kind right now (0 with the free-building policy). */
  costOf(kind: BuildingKind): number {
    return this.free ? 0 : CATALOG[kind].cost;
  }

  /** Can the player afford it? Never true-forever false: the daily grant refills to GRANT_FLOOR. */
  canAfford(kind: BuildingKind): boolean {
    return this.money >= this.costOf(kind);
  }

  spend(amount: number): void {
    this.money -= amount;
  }

  refund(amount: number): void {
    this.money += amount;
  }

  // ---- simulation ----------------------------------------------------------------

  /** `realDt` (seconds) throttles recomputes while the city changes quickly (auto-grow, about 15 ms each). */
  update(hours: number, day: number, hour: number, realDt = 1): void {
    this.hoursSince += hours;
    this.realSince += realDt;
    const changed = this.city.buildingsRevision !== this.seenRevision && this.realSince >= 0.5;
    if (changed || this.hoursSince >= RECOMPUTE_HOURS) {
      this.realSince = 0;
      this.seenRevision = this.city.buildingsRevision;
      this.recompute(Math.min(this.hoursSince, 24));
      this.lastInputs = this.carry();
      this.hoursSince = 0;
    }
    if (this.lastDay < 0) this.lastDay = day;
    while (this.lastDay < day) {
      this.lastDay++;
      this.newDay(this.lastDay, hour);
    }
  }

  /** Force a recompute now (tests, dashboard open). */
  refresh(): void {
    this.recompute(0);
    this.lastInputs = this.carry();
    this.seenRevision = this.city.buildingsRevision;
    this.hoursSince = 0;
  }

  /** Grid cell of a tile (for other systems reading the grids). */
  cellIndex(x: number, z: number): number {
    return this.cellOf(x, z);
  }

  private cellOf(x: number, z: number): number {
    const cx = Math.min(this.w - 1, Math.max(0, Math.floor(x / CELL)));
    const cz = Math.min(this.w - 1, Math.max(0, Math.floor(z / CELL)));
    return cz * this.w + cx;
  }

  private recompute(hoursPassed: number): void {
    const w = this.w, n = w * w, city = this.city;
    for (const s of SERVICES) this.coverage[s].fill(0);
    this.pollution.fill(0);
    this.noise.fill(0);
    const homes = new Float32Array(n);
    let capacity = 0, jobs = 0, shopJobs = 0, officeJobs = 0;
    const utilityCapacity: Record<string, number> = { power: 0, water: 0, waste: 0 };
    const fund = Math.sqrt(this.funding);
    const shopLocal = this.policies.shopLocal;
    const nets = this.networks?.mode === "detailed" ? this.networks : null;
    nets?.solve();

    for (const b of city.buildings.values()) {
      const spec = CATALOG[b.kind];
      const cx = b.x + b.w / 2, cz = b.z + b.d / 2;
      const cell = this.cellOf(cx, cz);
      capacity += spec.residents;
      homes[cell] += spec.residents;
      const open = spec.category !== "shops" || !this.closedShop(b.id);
      if (open) jobs += spec.jobs;
      if (spec.category === "shops" && open) shopJobs += spec.jobs;
      if (b.kind === "office") officeJobs += spec.jobs;
      // Offices and big shops make a little pollution and noise; green roofs halve the pollution.
      if (b.kind === "office") this.pollution[cell] += this.policies.greenRoofs ? 0.06 : 0.12;
      if (spec.category === "shops") this.noise[cell] += 0.05;
      if (b.kind === "station") this.noise[cell] += 0.2;
      if (b.kind === "airport") this.noise[cell] += 0.6;
      if (b.kind === "port") this.pollution[cell] += 0.15;
      // Phase 4, V1: a gas power station pollutes; wind turbines hum a little.
      if (b.kind === "gasplant") {
        this.pollution[cell] += 0.5;
        this.noise[cell] += 0.15;
      }
      if (b.kind === "wind") this.noise[cell] += 0.05;
      if (b.kind === "stadium") this.noise[cell] += 0.4;
      const sv = spec.service;
      if (!sv) continue;
      if (UTILITIES.includes(sv.type)) {
        utilityCapacity[sv.type] += (sv.capacity ?? 0) * fund;
        continue;
      }
      // A station only works fully when rail touches it (phase 3); unconnected it still serves as a bus terminus.
      let reach = 1;
      // In detailed utility mode an Internet hub needs power (phase 4).
      if (nets && sv.type === "internet") reach = nets.share("power", b.id) > 0.9 ? 1 : 0.25;
      if (b.kind === "station") {
        let rail = false;
        for (let dz = -1; dz <= b.d && !rail; dz++) for (let dx = -1; dx <= b.w && !rail; dx++) rail = city.isRail(b.x + dx, b.z + dz);
        reach = rail ? 1 : 0.35;
      }
      // Emergency priority on the roads (phase 4, S2) lets fire engines and police reach further.
      const priority = this.emergencyPriority && (sv.type === "fire" || sv.type === "safety") ? 1.15 : 1;
      const r = sv.radius * fund * reach * priority;
      const r2 = r * r;
      const c0x = Math.floor((cx - r) / CELL), c1x = Math.floor((cx + r) / CELL);
      const c0z = Math.floor((cz - r) / CELL), c1z = Math.floor((cz + r) / CELL);
      for (let gz = Math.max(0, c0z); gz <= Math.min(w - 1, c1z); gz++) {
        for (let gx = Math.max(0, c0x); gx <= Math.min(w - 1, c1x); gx++) {
          const dx = (gx + 0.5) * CELL - cx, dz = (gz + 0.5) * CELL - cz;
          const d2 = dx * dx + dz * dz;
          if (d2 > r2) continue;
          const k = gz * w + gx;
          const v = 1 - Math.sqrt(d2) / (r + 1e-6) * 0.5;
          this.coverage[sv.type][k] = Math.min(1, this.coverage[sv.type][k] + v);
        }
      }
    }
    // Roads: noise and a little pollution from traffic (quiet nights and cycling calm both).
    const calm = (this.policies.quietNights ? 0.75 : 1) * (this.policies.cycling ? 0.8 : 1);
    for (let z = 0; z < city.size; z++) {
      for (let x = 0; x < city.size; x++) {
        if (!city.roads[z * city.size + x]) continue;
        const k = this.cellOf(x, z);
        this.noise[k] += 0.012 * calm;
        this.pollution[k] += 0.004 * calm;
      }
    }
    // Paths connected to a park or plaza carry its calm along them (phase 3): each such path cell gets some parks
    // coverage. Found with one flood fill from every path tile next to a park or plaza.
    {
      const size = city.size;
      const seen = new Uint8Array(size * size);
      const stack: number[] = [];
      for (const b of city.buildings.values()) {
        if (b.kind !== "park" && b.kind !== "plaza") continue;
        for (let dz = -1; dz <= b.d; dz++) for (let dx = -1; dx <= b.w; dx++) {
          const x = b.x + dx, z = b.z + dz;
          if (city.isPath(x, z) && !seen[z * size + x]) { seen[z * size + x] = 1; stack.push(z * size + x); }
        }
      }
      while (stack.length) {
        const i = stack.pop()!;
        const x = i % size, z = (i - x) / size;
        const k = this.cellOf(x, z);
        this.coverage.parks[k] = Math.min(1, this.coverage.parks[k] + 0.05);
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, nz = z + dz;
          if (!city.isPath(nx, nz)) continue;
          const j = nz * size + nx;
          if (!seen[j]) { seen[j] = 1; stack.push(j); }
        }
      }
    }
    // Trees clean the air a little.
    for (let i = 0; i < city.trees.length; i++) {
      if (!city.trees[i]) continue;
      const k = this.cellOf(i % city.size, Math.floor(i / city.size));
      this.pollution[k] = Math.max(0, this.pollution[k] - 0.01);
    }
    // Spread pollution and noise to neighbours (one blur pass), then clamp.
    for (const g of [this.pollution, this.noise]) {
      const copy = g.slice();
      for (let gz = 0; gz < w; gz++) for (let gx = 0; gx < w; gx++) {
        let s = copy[gz * w + gx] * 0.6, c = 0.6;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const x = gx + dx, z = gz + dz;
          if (x < 0 || z < 0 || x >= w || z >= w) continue;
          s += copy[z * w + x] * 0.1;
          c += 0.1;
        }
        g[gz * w + gx] = Math.min(1, s / c);
      }
    }

    // Utilities: capacity against demand (population), with the regional grid as a floor.
    for (const u of UTILITIES) utilityCapacity[u] += this.importedCapacity[u as "power" | "water" | "waste"] ?? 0;
    const pop = Math.max(1, capacity * this.occupancy);
    const utilShare: Record<string, number> = {};
    for (const u of UTILITIES) {
      const saving = this.incident === "powerSaving" && u === "power" ? 0.9 : 1;
      utilShare[u] = Math.min(1, REGIONAL_SHARE + (utilityCapacity[u] / pop) * (1 - REGIONAL_SHARE)) * saving;
      this.coverage[u].fill(utilShare[u]);
    }
    if (nets) {
      // Detailed mode: each cell gets the load-weighted share its buildings receive from their networks.
      for (const u of UTILITIES) {
        const sum = new Float32Array(n), wt = new Float32Array(n);
        for (const b of city.buildings.values()) {
          const spec = CATALOG[b.kind];
          const load = spec.residents + spec.jobs;
          if (!load) continue;
          const k = this.cellOf(b.x + b.w / 2, b.z + b.d / 2);
          sum[k] += nets.share(u as "power" | "water" | "waste", b.id) * load;
          wt[k] += load;
        }
        const saving = this.incident === "powerSaving" && u === "power" ? 0.9 : 1;
        for (let k = 0; k < n; k++) this.coverage[u][k] = (wt[k] ? sum[k] / wt[k] : REGIONAL_SHARE) * saving;
      }
    }

    // Land value and happiness per cell.
    let lvSum = 0, hSum = 0, homesSum = 0, pSum = 0, nSum = 0;
    const share: Record<string, number> = Object.fromEntries(SERVICES.map((s) => [s, 0]));
    for (let k = 0; k < n; k++) {
      const cov = (s: ServiceType) => this.coverage[s][k] * (this.serviceCut[s] ?? 1);
      const services = (cov("health") + cov("education") + cov("safety") + cov("fire") + cov("library") * 0.5) / 4.5;
      const hood = this.cellDistrict[k];
      const lv = Math.min(1, Math.max(0, (this.hoodLv[hood] ?? 0) + 0.3 + cov("parks") * 0.2 + services * 0.25 + cov("transport") * 0.15 + cov("internet") * 0.05 - this.pollution[k] * 0.35 - this.noise[k] * 0.15));
      this.landValue[k] = lv;
      const util = (cov("power") + cov("water") + cov("waste")) / 3;
      const h = Math.min(1, Math.max(0, (this.hoodHap[hood] ?? 0) + 0.25 + util * 0.2 + services * 0.25 + cov("parks") * 0.15 + cov("transport") * 0.1 + cov("internet") * 0.03 + lv * 0.1 - this.pollution[k] * 0.25 - this.noise[k] * 0.15 - (this.taxRate - 0.09) * 1.2 + (this.incident === "festival" ? 0.05 : 0) + this.happinessBonus + this.regionHappiness + this.economyHappiness + this.climateHappiness + this.cultureHappiness + this.govHappiness + this.mobilityHappiness + this.ecologyHappiness + this.commerceHappiness + Math.min(0.04, this.transitRiders / Math.max(1, this.population) * 0.08)));
      this.happinessGrid[k] = h;
      if (homes[k] > 0) {
        homesSum += homes[k];
        hSum += h * homes[k];
        lvSum += lv * homes[k];
        pSum += this.pollution[k] * homes[k];
        nSum += this.noise[k] * homes[k];
        // Utilities count the share actually supplied; other services count homes within reach.
        for (const s of SERVICES) share[s] += (UTILITIES.includes(s) ? cov(s) : cov(s) > 0.3 ? 1 : 0) * homes[k];
      }
    }
    this.happiness = homesSum ? hSum / homesSum : 0.5;
    this.avgLandValue = homesSum ? lvSum / homesSum : 0.3;
    this.avgPollution = homesSum ? pSum / homesSum : 0;
    this.avgNoise = homesSum ? nSum / homesSum : 0;
    for (const s of SERVICES) this.serviceShare[s] = homesSum ? share[s] / homesSum : 0;

    // People move in when it is pleasant (slowly: about a day to settle).
    const target = 0.55 + 0.45 * this.happiness;
    const k = Math.min(1, hoursPassed / 24);
    this.occupancy += (target - this.occupancy) * k;
    this.capacity = capacity;
    this.population = Math.round(capacity * this.occupancy);
    this.jobs = jobs;
    this.workers = Math.round(this.population * 0.55);
    // Demand -1..1: homes are wanted when there are spare jobs; shops and offices when there are spare people.
    const clamp = (v: number) => Math.max(-1, Math.min(1, v));
    // Phase 4, M: shops and offices now aim at about one job per worker between them (0.14 + 0.36 of the
    // population, plus service jobs, against 0.55 workers), so homes are wanted when jobs are free; a young town
    // draws newcomers on its own; and the happiness line moved from 0.5 to 0.42, the level of a plain town with
    // a park, so services lift growth instead of being needed before anything grows.
    const fresh = 0.25 * Math.max(0, 1 - this.population / 1500);
    this.demand = {
      r: clamp((jobs - this.workers) / Math.max(50, jobs)) * 0.5 + (this.happiness - 0.42) + fresh,
      c: clamp((this.population * 0.14 - shopJobs * (shopLocal ? 0.8 : 1)) / Math.max(50, this.population * 0.14)),
      o: clamp((this.population * 0.36 - officeJobs) / Math.max(50, this.population * 0.36)),
    };
    this.demand.r = clamp(this.demand.r);
    this.computeBudget(shopJobs, officeJobs);
    this.computeDistricts(homes);
    this.checkMilestones();
    this.onRecompute();
  }

  private computeBudget(shopJobs: number, officeJobs: number): void {
    // Quiet nights cost a little evening trade (phase 4, X: every policy has a visible trade-off).
    const shopK = (this.policies.shopLocal ? 1.25 : 1) * (this.policies.quietNights ? 0.95 : 1), officeK = this.policies.shopLocal ? 0.9 : 1;
    const festival = this.incident === "festival" ? 1.2 : 1;
    // Residents pay most of the tax; shops and offices add theirs (phase 4, M: residents 2 -> 1.75, shop jobs
    // 6 -> 1.8, office jobs 5 -> 0.8, as private buildings no longer cost the city upkeep). Tuned with the
    // balance harness so a zoned town with services runs a small surplus from about 1,500 residents.
    const base = this.population * 1.75 + shopJobs * 1.8 * shopK * festival * this.eventBoost + officeJobs * 0.8 * officeK;
    this.income = Math.max(0, Math.round((base * this.taxRate * 1.6 * (0.8 + this.avgLandValue * 0.4) + this.extraIncome + this.regionIncome + this.transitIncome + this.economyIncome + this.cultureIncome + this.govIncome + this.hoodIncome + this.mobilityIncome + this.ecologyIncome + this.commerceIncome) * this.diff.income));
    let upkeep = 0;
    for (const b of this.city.buildings.values()) upkeep += CATALOG[b.kind].upkeep;
    for (const v of this.city.ways) upkeep += v === 1 ? 0.1 : v === 2 ? 0.5 : v === 3 ? 1.5 : 0;
    if (this.networks) upkeep += this.networks.lineTiles * LINE_UPKEEP;
    upkeep += this.regionFees + this.transitCost + this.climateCost + this.govCost + this.hoodCost + this.mobilityCost + this.ecologyCost + this.commerceCost;
    if (this.policies.greenRoofs) upkeep *= 1.05;
    // Phase 4, V1: storm drains and cooling centres cost a little, every day.
    if (this.policies.stormDrains) upkeep *= 1.03;
    if (this.policies.coolingCentres) upkeep *= 1.02;
    this.upkeep = Math.round(upkeep * this.funding * this.diff.upkeep);
  }

  private computeDistricts(homes: Float32Array): void {
    const rep: DistrictReport[] = DISTRICTS.map((d) => ({ id: d.id, name: d.name, population: 0, happiness: 0, landValue: 0, buildings: 0 }));
    const w = this.w;
    for (const b of this.city.buildings.values()) rep[this.city.terrain.district[this.city.index(b.x, b.z)]].buildings++;
    for (let gz = 0; gz < w; gz++) for (let gx = 0; gx < w; gx++) {
      const k = gz * w + gx;
      if (!homes[k]) continue;
      const x = Math.min(this.city.size - 1, gx * CELL + CELL / 2), z = Math.min(this.city.size - 1, gz * CELL + CELL / 2);
      const r = rep[this.city.terrain.district[this.city.index(x, z)]];
      const p = homes[k] * this.occupancy;
      r.population += p;
      r.happiness += this.happinessGrid[k] * p;
      r.landValue += this.landValue[k] * p;
    }
    for (const r of rep) {
      if (r.population) {
        r.happiness /= r.population;
        r.landValue /= r.population;
      }
      r.population = Math.round(r.population);
    }
    this.districts = rep;
  }

  private checkMilestones(): void {
    for (const m of MILESTONES) {
      if (this.population < m || this.milestonesReached.includes(m)) continue;
      this.milestonesReached.push(m);
      const reward = milestoneReward(m);
      this.money += reward;
      const unlocks = BUILDING_KINDS.filter((k) => (CATALOG[k].unlock ?? 0) === m);
      this.say("news.milestone", { pop: m, reward, unlocks: unlocks.join(",") });
    }
  }

  private newDay(day: number, hour: number): void {
    this.money += this.income - this.upkeep;
    // The community grant (phase 4, M): tops the budget back up towards the floor, but by at most `grantCap` a
    // day, so running the budget to zero no longer pays more than a good city earns.
    const floor = this.diff.grantFloor;
    if (this.money < floor) {
      const grant = Math.min(floor - this.money, this.diff.grantCap);
      this.money += grant;
      this.say("news.grant", { amount: Math.round(grant) }, day, hour);
    }
    this.history.push({ day, population: this.population, money: Math.round(this.money), happiness: Math.round(this.happiness * 100) / 100, jobs: this.jobs });
    if (this.history.length > 30) this.history.splice(0, this.history.length - 30);
    // A gentle incident about one day in three, never two in a row.
    const had = this.incident;
    this.incident = null;
    if (!had && this.city.buildings.size > 20 && this.rng.next() < 0.33) {
      this.incident = INCIDENTS[this.rng.int(INCIDENTS.length)];
      this.say(`news.incident.${this.incident}`, {}, day, hour);
      if (this.incident === "cleanup") this.money += 500;
    }
    this.hoursSince = Infinity;
    // Daily paper: one summary line.
    this.say("news.daily", { pop: this.population, happy: Math.round(this.happiness * 100), money: Math.round(this.money) }, day, hour);
  }

  /** A news line from elsewhere in the game (events). */
  post(key: string, vars?: Record<string, string | number>): void {
    this.say(key, vars, this.lastDay);
  }

  /** Set by the game (phase 5, AA): every news line also goes to the journal. */
  onNews: (n: NewsItem) => void = () => {};

  private say(key: string, vars?: Record<string, string | number>, day = this.lastDay, hour = 0): void {
    const item = { day: Math.max(0, day), hour, key, vars };
    this.news.push(item);
    this.onNews(item);
    if (this.news.length > 40) this.news.splice(0, this.news.length - 40);
  }

  // ---- save ----------------------------------------------------------------------

  save(): unknown {
    return {
      money: Math.round(this.money),
      taxRate: this.taxRate,
      funding: this.funding,
      policies: { ...this.policies },
      milestones: [...this.milestonesReached],
      news: this.news.slice(-40),
      history: this.history.slice(-30),
      incident: this.incident,
      occupancy: this.occupancy,
      lastDay: this.lastDay,
      difficulty: this.difficulty,
      // Phase 5, AG: runtime state, so a loaded city plays on exactly as before the save.
      rng: this.rng.state,
      run: {
        now: this.carry(),
        // Only what differs from `now` (usually a few of the morning's numbers).
        last: this.lastInputs ? diffCarry(this.lastInputs, this.carry()) : null,
        hours: Number.isFinite(this.hoursSince) ? this.hoursSince : -1,
        real: Number.isFinite(this.realSince) ? Math.min(this.realSince, 60) : -1,
        dirty: this.city.buildingsRevision !== this.seenRevision,
      },
    };
  }

  load(data: unknown): void {
    this.reset();
    if (!data || typeof data !== "object") return;
    const d = data as Record<string, unknown>;
    const num = (v: unknown, def: number, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def);
    this.money = num(d.money, START_MONEY, -1e9, 1e12);
    this.setTax(num(d.taxRate, 0.09, 0, 0.2));
    this.setFunding(num(d.funding, 1, 0.5, 1.5));
    this.occupancy = num(d.occupancy, 0.7, 0, 1);
    this.lastDay = Math.floor(num(d.lastDay, -1, -1, 1e7));
    if (d.policies && typeof d.policies === "object") for (const p of POLICIES) this.policies[p] = (d.policies as Record<string, unknown>)[p] === true;
    if (Array.isArray(d.milestones)) this.milestonesReached = d.milestones.filter((m): m is number => typeof m === "number" && (MILESTONES as readonly number[]).includes(m));
    if (Array.isArray(d.news)) this.news = d.news.filter((x): x is NewsItem => !!x && typeof x === "object" && typeof (x as NewsItem).key === "string" && /^news\.[\w.]+$/.test((x as NewsItem).key)).slice(-40);
    if (Array.isArray(d.history)) this.history = d.history.filter((x): x is DaySnapshot => !!x && typeof x === "object" && Number.isFinite((x as DaySnapshot).population)).slice(-30);
    this.incident = INCIDENTS.includes(d.incident as IncidentId) ? (d.incident as IncidentId) : null;
    this.difficulty = isDifficulty(d.difficulty) ? d.difficulty : "normal";
    this.hoursSince = Infinity;
    this.seenRevision = -1;
    if (Number.isInteger(d.rng)) this.rng.state = (d.rng as number) >>> 0;
    this.pendingCarry = null;
    const run = d.run as Record<string, unknown> | undefined;
    const now = run && readCarry(run.now);
    if (run && now) {
      const h = run.hours, r = run.real;
      this.pendingCarry = {
        now,
        last: readCarry(run.last && typeof run.last === "object" ? { ...(run.now as object), ...(run.last as object) } : null),
        hours: typeof h === "number" && h >= 0 && h <= 1e6 ? h : Infinity,
        real: typeof r === "number" && r >= 0 && r <= 1e6 ? r : Infinity,
        dirty: run.dirty !== false,
      };
    }
  }

  reset(): void {
    this.money = START_MONEY;
    this.taxRate = 0.09;
    this.funding = 1;
    for (const p of POLICIES) this.policies[p] = false;
    this.milestonesReached = [];
    this.news = [];
    this.history = [];
    this.incident = null;
    this.occupancy = 0.7;
    this.difficulty = "normal";
    this.lastDay = -1;
    this.hoursSince = Infinity;
    this.seenRevision = -1;
  }
}

// ---- phase 5, AG: the carried simulation inputs -----------------------------------------------------------

const CARRY_KEYS = [
  "taxRate", "funding", "eventBoost", "happinessBonus", "extraIncome", "regionHappiness", "regionIncome", "regionFees", "regionTourists",
  "transitIncome", "transitCost", "transitRiders", "carShare", "economyIncome", "economyHappiness", "climateHappiness", "climateCost",
  "cultureIncome", "cultureHappiness", "govHappiness", "govCost", "govIncome", "hoodIncome", "hoodCost", "mobilityHappiness", "mobilityIncome", "mobilityCost", "ecologyHappiness", "ecologyIncome", "ecologyCost", "commerceIncome", "commerceCost", "commerceHappiness",
] as const;
type CarryKey = (typeof CARRY_KEYS)[number];
const LATER_KEYS = new Set<CarryKey>(["hoodIncome", "hoodCost", "mobilityHappiness", "mobilityIncome", "mobilityCost", "ecologyHappiness", "ecologyIncome", "ecologyCost", "commerceIncome", "commerceCost", "commerceHappiness"]);
const CARRY_RANGE: Partial<Record<CarryKey, [number, number]>> = { taxRate: [0, 0.2], funding: [0.5, 1.5], eventBoost: [0, 10], carShare: [0, 1], transitRiders: [0, 1e9] };
type Carry = Record<CarryKey, number> & { serviceCut: Partial<Record<ServiceType, number>>; importedCapacity: Record<string, number>; incident: IncidentId | null; hoodLv: number[]; hoodHap: number[] };

/** A carried block from a save, checked: finite numbers in a sane range, known services, a known incident. */
function readCarry(v: unknown): Carry | null {
  const o = v as Record<string, unknown> | null;
  if (!o || typeof o !== "object") return null;
  const out = {} as Carry;
  for (const k of CARRY_KEYS) {
    // A field added later (phase 6: hood and mobility numbers) is missing from older saves: it was 0 then.
    const x = o[k] === undefined && LATER_KEYS.has(k) ? 0 : o[k];
    if (typeof x !== "number" || !Number.isFinite(x) || Math.abs(x) > 1e12) return null;
    const range = CARRY_RANGE[k];
    out[k] = range ? Math.min(range[1], Math.max(range[0], x)) : x;
  }
  const cut: Partial<Record<ServiceType, number>> = {};
  if (o.serviceCut && typeof o.serviceCut === "object") for (const [k, x] of Object.entries(o.serviceCut as Record<string, unknown>)) if (SERVICES.includes(k as ServiceType) && typeof x === "number" && x >= 0 && x <= 1) cut[k as ServiceType] = x;
  const cap: Record<string, number> = {};
  if (o.importedCapacity && typeof o.importedCapacity === "object") for (const [k, x] of Object.entries(o.importedCapacity as Record<string, unknown>)) if (["power", "water", "waste"].includes(k) && typeof x === "number" && x >= 0 && x <= 1e9) cap[k] = x;
  out.serviceCut = cut;
  out.importedCapacity = cap;
  const shifts = (v: unknown) => (Array.isArray(v) ? v.slice(0, 64).map((x) => (typeof x === "number" && Number.isFinite(x) ? Math.max(-0.5, Math.min(0.5, x)) : 0)) : []);
  out.hoodLv = shifts(o.hoodLv);
  out.hoodHap = shifts(o.hoodHap);
  out.incident = INCIDENTS.includes(o.incident as IncidentId) ? (o.incident as IncidentId) : null;
  return out;
}

/** The fields of `a` that differ from `b` (numbers, incident, and the two maps as wholes). */
function diffCarry(a: Carry, b: Carry): Partial<Carry> {
  const out: Record<string, unknown> = {};
  for (const k of CARRY_KEYS) if (a[k] !== b[k]) out[k] = a[k];
  if (a.incident !== b.incident) out.incident = a.incident;
  if (JSON.stringify(a.serviceCut) !== JSON.stringify(b.serviceCut)) out.serviceCut = a.serviceCut;
  if (JSON.stringify(a.importedCapacity) !== JSON.stringify(b.importedCapacity)) out.importedCapacity = a.importedCapacity;
  if (JSON.stringify(a.hoodLv) !== JSON.stringify(b.hoodLv)) out.hoodLv = a.hoodLv;
  if (JSON.stringify(a.hoodHap) !== JSON.stringify(b.hoodHap)) out.hoodHap = a.hoodHap;
  return out as Partial<Carry>;
}
