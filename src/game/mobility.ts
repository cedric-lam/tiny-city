// Transport 2 (phase 6, AL). One system that ties the transport pieces from phase 3–4 together each morning and
// adds what was missing:
// - cycling: painted cycle lanes (the streets layer) raise the share of people who ride, take cars off the
//   road and lift happiness a little; lanes cost a little upkeep;
// - park-and-ride: car parks beside rail, subway or monorail stops on a line become sites with daily users and
//   fees (the lines already count the extra riders);
// - harbour ferries with timetables: departures every 20, 30 or 60 minutes from 06:00 to 22:00 (or shuttling
//   as before), riders and fares, running costs;
// - deliveries: vans between the harbour, port or recycling depots and the shops (the traffic model drives
//   them), more vans for more shops;
// - incidents and roadworks: minor bumps and breakdowns on busy roads for a few hours (shorter with emergency
//   priority), and planned maintenance on the two busiest tiles each week (done at night if you pay for it);
// - a commute visualiser: each home cell's estimated door-to-door time by the quickest choices available
//   (car, bus or tram, rail, bike, walking, ferry), a mode split and average minutes, city-wide and per
//   district; drawn as a map overlay.
// Bus priority is per line (lines.ts). Pure logic, saved in ext.mobility.
import { CATALOG } from "./catalog";
import type { City } from "./city";
import { DISTRICTS } from "./districts";
import type { Ferries } from "./ferries";
import type { GameSystem } from "./game";
import type { Lines } from "./lines";
import { hash2 } from "./rng";
import { CELL, type Simulation } from "./sim";
import type { Streets } from "./streets";
import type { Traffic } from "./traffic";

export type CommuteMode = "car" | "bus" | "rail" | "bike" | "walk" | "ferry";
export const COMMUTE_MODES: readonly CommuteMode[] = ["car", "bus", "rail", "bike", "walk", "ferry"];
export const FERRY_HEADWAYS = [0, 20, 30, 60] as const;
export type FerryHeadway = (typeof FERRY_HEADWAYS)[number];
/** Per ferry route a day: riders at full demand, and running cost, by headway (0: shuttling). */
export const FERRY_RIDERS: Record<FerryHeadway, number> = { 0: 180, 20: 300, 30: 220, 60: 120 };
export const FERRY_COST: Record<FerryHeadway, number> = { 0: 60, 20: 120, 30: 80, 60: 45 };
export const FERRY_FARE = 3;
/** Upkeep a day of one cycle-lane tile; a park-and-ride fee; night roadworks a day. */
export const LANE_UPKEEP = 0.05;
export const PARK_RIDE_FEE = 2;
export const NIGHT_WORKS_COST = 150;
const BASE_CYCLING = 0.1;
const RAIL = new Set(["train", "subway", "monorail"]);
const CATCH = 8;
const DEPOTS = new Set(["harbour", "port", "recycling"]);
/** The commute map is full colour at this many minutes. */
export const COMMUTE_SCALE = 30;

export type Mishap = "bump" | "breakdown";
export interface Incident { tile: number; until: number; mishap: Mishap }
export interface MobilityReport {
  cycleCoverage: number;
  cycleShare: number;
  bikeTrips: number;
  laneTiles: number;
  parkRide: { sites: number; users: number };
  ferry: { routes: number; riders: number; income: number; cost: number };
  vans: { target: number; deliveries: number; depots: number };
  commute: { minutes: number; split: Record<CommuteMode, number>; byDistrict: (number | null)[] };
}

export class Mobility implements GameSystem {
  readonly id = "mobility";
  ferryHeadway: FerryHeadway = 0;
  nightWorks = false;
  incidents: Incident[] = [];
  maintenance: { tile: number; until: number }[] = [];
  report: MobilityReport = blankReport();
  /** Estimated commute time per simulation cell (0..1 of COMMUTE_SCALE minutes; 0 where nobody lives). */
  commuteGrid: Float32Array;
  private lastDay = -1;
  /** The cut this system made in the car share, and the share it left (to undo its own cut on a recount). */
  private carCut = 0;
  private applied = -1;
  private news: { key: string; vars: Record<string, string | number> }[] = [];
  /** Set by the game: emergency priority (shorter incidents). */
  emergencyPriority: () => boolean = () => false;

  constructor(private city: City, private sim: Simulation, private streets: Streets, private traffic: Traffic, private lines: Lines, private ferries: Ferries) {
    this.commuteGrid = new Float32Array(sim.w * sim.w);
  }

  update(day: number, minute: number): void {
    // Incidents clear by the clock.
    const before = this.incidents.length;
    this.incidents = this.incidents.filter((i) => i.until > minute && this.city.roads[i.tile]);
    if (this.incidents.length !== before) this.sync();
    if (this.lastDay > day) this.lastDay = day - 1;
    if (this.lastDay === day) return;
    // Only today's morning matters after a gap (incidents and works are short-lived).
    this.lastDay = day;
    this.morning(day, minute);
  }

  takeNews(): { key: string; vars: Record<string, string | number> }[] {
    const n = this.news;
    this.news = [];
    return n;
  }

  setFerryHeadway(h: number): { ok: boolean; message: string } {
    if (!(FERRY_HEADWAYS as readonly number[]).includes(h)) return { ok: false, message: "No such timetable." };
    this.ferryHeadway = h as FerryHeadway;
    this.ferries.headway = h;
    this.daily();
    return { ok: true, message: h ? `Ferries now leave every ${h} minutes, 06:00 to 22:00.` : "Ferries shuttle again as soon as they have loaded." };
  }

  setNightWorks(on: boolean): { ok: boolean; message: string } {
    this.nightWorks = on;
    this.sync();
    this.daily();
    return { ok: true, message: on ? "Roadworks are done at night from now on." : "Roadworks are done by day again." };
  }

  private morning(day: number, minute: number): void {
    const c = this.city, roads = c.roads;
    this.maintenance = this.maintenance.filter((m) => m.until >= day && roads[m.tile]);
    // Planned maintenance on the two busiest road tiles each week.
    if (day % 7 === 3) {
      const busy = this.busiest(2, new Set(this.maintenance.map((m) => m.tile)));
      for (const tile of busy) this.maintenance.push({ tile, until: day + 1 });
      if (busy.length) this.news.push({ key: this.nightWorks ? "news.roadworks.night" : "news.roadworks.planned", vars: { place: this.placeOf(busy[0]) } });
    }
    // Now and then a minor incident on a busy road: more likely the more cars there are for the roads. (From
    // saved numbers, not the live traffic, so a loaded city has the same incidents.)
    if (this.incidents.length < 2 && hash2(day, c.seed & 0xffff, 931) < 0.08 + this.roadLoad() * 0.6) {
      const [tile] = this.busiest(1, new Set(this.incidents.map((i) => i.tile)), hash2(day, 7, 932));
      if (tile !== undefined) {
        const mishap: Mishap = hash2(day, 3, 933) < 0.6 ? "bump" : "breakdown";
        this.incidents.push({ tile, until: minute + (this.emergencyPriority() ? 120 : 240), mishap });
        this.news.push({ key: "news.traffic.incident", vars: { place: this.placeOf(tile), mishap } });
      }
    }
    this.sync();
    this.daily();
  }

  /** Recompute the day's numbers (also after a policy change). */
  daily(): void {
    const c = this.city, s = this.sim, pop = Math.max(1, s.population);
    // Cycling.
    let laneTiles = 0;
    for (let i = 0; i < c.roads.length; i++) if (c.roads[i] && this.streets.cycle[i]) laneTiles++;
    const coverage = this.streets.cycleCoverage();
    const share = BASE_CYCLING + Math.min(0.25, coverage);
    this.traffic.cycleShare = share;
    const bikeTrips = Math.round(s.workers * share * 0.6);
    // Park and ride: car parks within 3 tiles of a rail stop on a line.
    const railStops: { x: number; z: number }[] = [], busStops: { x: number; z: number; good: boolean }[] = [];
    for (const l of this.lines.lines)
      for (const id of l.stops) {
        const b = c.buildings.get(id);
        if (!b) continue;
        if (RAIL.has(l.mode)) railStops.push({ x: b.x, z: b.z });
        else if (l.mode === "bus" || l.mode === "tram") busStops.push({ x: b.x, z: b.z, good: !!l.priority || this.lines.busLanes });
      }
    let sites = 0, shops = 0, depots = 0;
    const piers: { x: number; z: number }[] = [];
    for (const b of c.buildings.values()) {
      if (b.kind === "carpark" && railStops.some((r) => Math.abs(r.x - b.x) <= 3 && Math.abs(r.z - b.z) <= 3)) sites++;
      if (CATALOG[b.kind].category === "shops") shops++;
      if (DEPOTS.has(b.kind)) depots++;
      if (b.kind === "pier") piers.push({ x: b.x, z: b.z });
    }
    const users = sites * Math.min(150, Math.round(pop * 0.004));
    // Ferries.
    const h = this.ferryHeadway;
    this.ferries.headway = h;
    const routes = this.ferries.ferries.length;
    const riders = Math.round(routes * FERRY_RIDERS[h] * Math.min(1, pop / 4000));
    const ferryIncome = riders * FERRY_FARE, ferryCost = routes * FERRY_COST[h];
    // Deliveries.
    const target = shops ? Math.min(24, Math.ceil(shops / 10)) : 0;
    this.traffic.vanTarget = target;
    // Money, happiness and fewer cars.
    s.mobilityIncome = users * PARK_RIDE_FEE + ferryIncome;
    s.mobilityCost = Math.round(laneTiles * LANE_UPKEEP + ferryCost + (this.nightWorks && this.maintenance.length ? NIGHT_WORKS_COST : 0));
    s.mobilityHappiness = Math.min(0.02, (share - BASE_CYCLING) * 0.08);
    // Undo this system's own earlier cut today (unless the lines have recounted since), then cut again.
    const base = Math.abs(s.carShare - this.applied) < 1e-5 ? Math.min(1, s.carShare + this.carCut) : s.carShare;
    s.carShare = Math.max(0.3, Math.min(base, base - (share - BASE_CYCLING) * 0.6 - (users / pop) * 0.5 - (riders / (pop * 2)) * 0.3));
    this.carCut = base - s.carShare;
    this.applied = s.carShare;
    const commute = this.commute(railStops, busStops, piers, coverage);
    this.report = { cycleCoverage: coverage, cycleShare: share, bikeTrips, laneTiles, parkRide: { sites, users }, ferry: { routes, riders, income: ferryIncome, cost: ferryCost }, vans: { target, deliveries: shops * 2, depots }, commute };
  }

  /**
   * Commute estimate: each cell where people live goes to the town's centre of jobs (plus a short local leg) by
   * the choices it has, shared out by a logit on time (so a slightly slower bus still gets some riders).
   */
  private commute(rail: { x: number; z: number }[], bus: { x: number; z: number; good: boolean }[], piers: { x: number; z: number }[], coverage: number): MobilityReport["commute"] {
    const c = this.city, s = this.sim, w = s.w, grid = this.commuteGrid;
    grid.fill(0);
    const homes = new Float32Array(w * w);
    let jx = 0, jz = 0, jobs = 0;
    for (const b of c.buildings.values()) {
      const k = CATALOG[b.kind];
      if (k.residents) homes[s.cellIndex(b.x, b.z)] += k.residents;
      if (k.jobs) {
        jx += (b.x + b.w / 2) * k.jobs;
        jz += (b.z + b.d / 2) * k.jobs;
        jobs += k.jobs;
      }
    }
    const split = Object.fromEntries(COMMUTE_MODES.map((m) => [m, 0])) as Record<CommuteMode, number>;
    const byD = DISTRICTS.map(() => ({ t: 0, n: 0 }));
    if (!jobs) return { minutes: 0, split, byDistrict: byD.map(() => null) };
    jx /= jobs;
    jz /= jobs;
    const jam = this.traffic.congestion();
    const near = (list: { x: number; z: number }[], x: number, z: number) => list.some((p) => Math.abs(p.x - x) <= CATCH && Math.abs(p.z - z) <= CATCH);
    const ferryWait = this.ferryHeadway ? this.ferryHeadway / 2 : 3;
    let total = 0, people = 0;
    for (let k = 0; k < homes.length; k++) {
      if (!homes[k]) continue;
      const x = (k % w) * CELL + CELL / 2, z = Math.floor(k / w) * CELL + CELL / 2;
      const d = Math.hypot(x - jx, z - jz) + 6;
      const opts: [CommuteMode, number][] = [["car", 3 + d / (6 * (1 - 0.6 * jam))], ["bike", 2 + d / (3.5 * (1 + coverage)) + 4 - 6 * coverage]];
      if (d < 24) opts.push(["walk", d / 1.2]);
      const b = bus.find((p) => Math.abs(p.x - x) <= CATCH && Math.abs(p.z - z) <= CATCH);
      if (b) opts.push(["bus", 5 + 3 + d / (4 * (b.good ? 1 : 1 - 0.5 * jam))]);
      if (near(rail, x, z)) opts.push(["rail", 4 + 3 + d / 8]);
      if (this.ferries.ferries.length && near(piers, x, z)) opts.push(["ferry", 4 + ferryWait + d / 5]);
      let sum = 0;
      const wts = opts.map(([, t]) => Math.exp(-t / 8));
      for (const v of wts) sum += v;
      let mins = 0;
      opts.forEach(([m, t], i) => {
        const share = wts[i] / sum;
        split[m] += share * homes[k];
        mins += share * t;
      });
      grid[k] = Math.min(1, mins / COMMUTE_SCALE);
      total += mins * homes[k];
      people += homes[k];
      const di = c.terrain.district[c.index(Math.min(c.size - 1, Math.floor(x)), Math.min(c.size - 1, Math.floor(z)))];
      if (byD[di]) {
        byD[di].t += mins * homes[k];
        byD[di].n += homes[k];
      }
    }
    for (const m of COMMUTE_MODES) split[m] = people ? +(split[m] / people).toFixed(3) : 0;
    return { minutes: people ? Math.round(total / people) : 0, split, byDistrict: byD.map((v) => (v.n ? Math.round(v.t / v.n) : null)) };
  }

  /** Cars for the roads, 0..1: people times the car share against the road tiles. */
  roadLoad(): number {
    let roads = 0;
    for (const r of this.city.roads) if (r) roads++;
    return roads ? Math.min(1, (this.sim.population * this.sim.carShare) / (roads * 25)) : 0;
  }

  /**
   * The n busiest road tiles, not in `skip`. "Busy" is read from the city itself (buildings fronting the tile,
   * junctions count double), so it is the same after a load; `roll` picks among equally busy tiles.
   */
  private busiest(n: number, skip: Set<number>, roll = 0.5): number[] {
    const c = this.city, size = c.size;
    const score = new Map<number, number>();
    for (let i = 0; i < c.roads.length; i++) {
      if (!c.roads[i] || skip.has(i)) continue;
      const x = i % size, z = (i - x) / size;
      let f = 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if ((dx || dz) && c.inBounds(x + dx, z + dz) && c.occupancy[c.index(x + dx, z + dz)] >= 0) f++;
      const m = c.roadMask(x, z);
      const ways = (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1);
      score.set(i, f + (ways >= 3 ? f : 0));
    }
    if (!score.size) return [];
    const roads = [...score.keys()].sort((a, b) => score.get(b)! - score.get(a)! || hash2(a, Math.floor(roll * 997), 934) - hash2(b, Math.floor(roll * 997), 934));
    return roads.slice(0, Math.min(n, roads.length));
  }

  private placeOf(tile: number): string {
    const x = tile % this.city.size, z = (tile - x) / this.city.size;
    return DISTRICTS[this.city.terrain.district[tile]]?.name ?? this.city.districtName(x, z);
  }

  /** Mark incidents and works on the street layer (traffic slows there; cones and signs are drawn). */
  private sync(): void {
    const st = this.streets;
    const inc = this.incidents.map((i) => i.tile), mt = this.maintenance.map((m) => m.tile);
    if (inc.join() !== st.incidents.join() || mt.join() !== st.maintenance.join() || st.nightWorks !== this.nightWorks) {
      st.incidents = inc;
      st.maintenance = mt;
      st.nightWorks = this.nightWorks;
      st.revision++;
    }
  }

  save(): unknown {
    return {
      ferry: this.ferryHeadway, night: this.nightWorks,
      inc: this.incidents.map((i) => [i.tile, i.until, i.mishap === "bump" ? 0 : 1]),
      works: this.maintenance.map((m) => [m.tile, m.until]), lastDay: this.lastDay, cut: [+this.carCut.toFixed(6), +this.applied.toFixed(6)],
    };
  }

  load(data: unknown): void {
    this.reset();
    const d = data as Record<string, unknown> | null;
    if (!d || typeof d !== "object") return;
    const n = this.city.size * this.city.size;
    const int = (v: unknown, lo: number, hi: number) => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;
    if ((FERRY_HEADWAYS as readonly unknown[]).includes(d.ferry)) this.ferryHeadway = d.ferry as FerryHeadway;
    this.nightWorks = d.night === true;
    if (Array.isArray(d.inc)) for (const r of (d.inc as unknown[]).slice(0, 4)) if (Array.isArray(r) && int(r[0], 0, n - 1) && int(r[1], 0, 2e9)) this.incidents.push({ tile: r[0] as number, until: r[1] as number, mishap: r[2] === 1 ? "breakdown" : "bump" });
    if (Array.isArray(d.works)) for (const r of (d.works as unknown[]).slice(0, 8)) if (Array.isArray(r) && int(r[0], 0, n - 1) && int(r[1], 0, 1e7)) this.maintenance.push({ tile: r[0] as number, until: r[1] as number });
    this.lastDay = int(d.lastDay, -1, 1e7) ? (d.lastDay as number) : -1;
    if (Array.isArray(d.cut) && typeof d.cut[0] === "number" && typeof d.cut[1] === "number" && d.cut[0] >= 0 && d.cut[0] <= 1 && d.cut[1] >= -1 && d.cut[1] <= 1) {
      this.carCut = d.cut[0];
      this.applied = d.cut[1];
    }
    this.ferries.headway = this.ferryHeadway;
    this.sync();
  }

  reset(): void {
    this.ferryHeadway = 0;
    this.nightWorks = false;
    this.incidents = [];
    this.maintenance = [];
    this.report = blankReport();
    this.commuteGrid.fill(0);
    this.lastDay = -1;
    this.carCut = 0;
    this.applied = -1;
    this.news = [];
    if (this.ferries) this.ferries.headway = 0;
    if (this.sim) this.sim.mobilityHappiness = this.sim.mobilityIncome = this.sim.mobilityCost = 0;
    if (this.traffic) {
      this.traffic.cycleShare = BASE_CYCLING;
      this.traffic.vanTarget = 0;
    }
    if (this.streets) this.sync();
  }
}

function blankReport(): MobilityReport {
  return {
    cycleCoverage: 0, cycleShare: BASE_CYCLING, bikeTrips: 0, laneTiles: 0, parkRide: { sites: 0, users: 0 }, ferry: { routes: 0, riders: 0, income: 0, cost: 0 },
    vans: { target: 0, deliveries: 0, depots: 0 }, commute: { minutes: 0, split: Object.fromEntries(COMMUTE_MODES.map((m) => [m, 0])) as Record<CommuteMode, number>, byDistrict: DISTRICTS.map(() => null) },
  };
}
