// Nature and climate 2 (phase 6, AM). Builds on the climate model of phase 4 (storms, heatwaves, cold snaps,
// emissions, biodiversity) without a punishment spiral: every effect is small, recovers by itself, and money
// troubles never come from the weather alone (flood repairs are capped and a town in debt gets regional aid).
// - River flooding and drainage: the river rises after a run of rainy days; a high river floods low buildings
//   near it (at most once a month). Sustainable drainage in a district (rain gardens, permeable paving) and
//   wetlands (a nature reserve within six tiles) keep buildings dry in river floods and storms alike.
// - Heat islands and trees: a heat map from buildings, roads, trees, parks and water; heatwaves are milder
//   with less heat; plant street trees in the hottest places, once or as a weekly programme.
// - Wildlife corridors: green tiles (trees, parks, reserves) joined into networks; the more of the green that
//   is one network, the higher biodiversity; plant a corridor of trees between the two largest patches.
// - Community gardens: one per district with a park, a little happiness and nature, a harvest in autumn.
// - Recycling and waste sorting: none, two bins or five bins; recycled material sells, landfill adds emissions.
// - Renewable energy choices: rooftop solar, community batteries, heat pumps.
// - A gentle climate report: what is going well and one thing to try, live and once a year.
// Pure logic, saved in ext.ecology.
import { CATALOG } from "./catalog";
import type { City } from "./city";
import type { Climate } from "./climate";
import { repairBill } from "./climate";
import { DISTRICTS } from "./districts";
import type { GameSystem } from "./game";
import { CELL, type Simulation } from "./sim";
import { Tile, isWater } from "./terrain";

export const SORTING = ["none", "basic", "full"] as const;
export type Sorting = (typeof SORTING)[number];
/** Share of waste sorted for recycling, and the daily cost (fixed and per 1,000 residents). */
export const SORT_SHARE: Record<Sorting, number> = { none: 0.15, basic: 0.4, full: 0.65 };
export const SORT_COST: Record<Sorting, [number, number]> = { none: [0, 0], basic: [40, 5], full: [120, 15] };
export const DRAINAGE_COST = 3000;
export const GARDEN_COST = 2000;
export const GARDEN_UPKEEP = 10;
export const TREE_COST = 30;
export const PROGRAMME_TREES = 5;
export const ROOFTOP_COST = 100;
export const BATTERY_COST = 8000;
export const HEATPUMP_COST = 60;
const RIVER_REACH = 2;
const WETLAND_REACH = 6;
const FLOOD_REPAIR = 120;
export type EnergyChoice = "rooftop" | "batteries" | "heatpumps";
export const ENERGY_CHOICES: readonly EnergyChoice[] = ["rooftop", "batteries", "heatpumps"];

export interface EcologyReport {
  riverLevel: number;
  heat: number;
  hottest: number | null;
  patches: number;
  corridor: number;
  greenTiles: number;
  waste: number;
  recycled: number;
  landfill: number;
  gardens: number;
  /** Climate report: keys of what is going well, and one suggestion. */
  good: string[];
  tip: string | null;
}

type News = { key: string; vars: Record<string, string | number> };
type Result = { ok: boolean; message: string };

export class Ecology implements GameSystem {
  readonly id = "ecology";
  drained = new Set<number>();
  gardens = new Set<number>();
  sorting: Sorting = "none";
  programme = false;
  energy: Record<EnergyChoice, boolean> = { rooftop: false, batteries: false, heatpumps: false };
  treesPlanted = 0;
  riverFlooded: number[] = [];
  /** Land tiles under river water today (for the view). */
  floodTiles: number[] = [];
  lastRiverFlood = -999;
  report: EcologyReport = blank();
  /** Heat per simulation cell, 0..1 (the heat overlay). */
  heatGrid: Float32Array;
  private lastDay = -1;
  private news: News[] = [];
  /** Reserve centres and flood walls, cached by the buildings revision. */
  private cache = { rev: -1, reserves: [] as [number, number][], walls: [] as [number, number][] };

  private places(): { reserves: [number, number][]; walls: [number, number][] } {
    const c = this.city;
    if (this.cache.rev !== c.buildingsRevision) {
      const reserves: [number, number][] = [], walls: [number, number][] = [];
      for (const b of c.buildings.values()) {
        if (b.kind === "reserve") reserves.push([b.x + b.w / 2, b.z + b.d / 2]);
        if (b.kind === "floodwall") walls.push([b.x, b.z]);
      }
      this.cache = { rev: c.buildingsRevision, reserves, walls };
    }
    return this.cache;
  }

  constructor(private city: City, private sim: Simulation, private climate: Climate) {
    this.heatGrid = new Float32Array(sim.w * sim.w);
  }

  // ---- hooks the climate reads --------------------------------------------------------------------------
  keptDry(b: { x: number; z: number; w: number; d: number }): boolean {
    const c = this.city, cx = Math.min(c.size - 1, Math.floor(b.x + b.w / 2)), cz = Math.min(c.size - 1, Math.floor(b.z + b.d / 2));
    if (this.drained.has(c.terrain.district[c.index(cx, cz)])) return true;
    return this.places().reserves.some(([rx, rz]) => Math.abs(rx - cx) + Math.abs(rz - cz) <= WETLAND_REACH + 2);
  }
  extraClean(): number {
    if (!this.energy.rooftop) return 0;
    let houses = 0;
    for (const b of this.city.buildings.values()) if (b.kind === "house" || b.kind === "myhouse") houses++;
    return houses * 1.5;
  }
  cleanBoost(): number {
    return this.energy.batteries ? 1.2 : 1;
  }
  emissionsDelta(): number {
    return (this.report.landfill / 1000) * 0.15 - (this.energy.heatpumps ? (this.sim.population / 1000) * 0.1 : 0);
  }
  heatingFactor(): number {
    return this.energy.heatpumps ? 0.4 : 1;
  }
  coolingBonus(): number {
    return Math.max(0, (0.5 - this.report.heat) * 0.4);
  }
  natureBonus(): number {
    return Math.min(0.1, this.report.corridor * 0.08 + this.gardens.size * 0.005);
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
    const s = this.sim;
    this.measure();
    // River level: the share of rainy days in the last ten (storms count double), high in the rainy season.
    let wet = 0;
    for (let d = day - 9; d <= day; d++) {
      const w = this.climate.baseWeather(d);
      wet += w === "rain" ? 1 : 0;
      if (this.climate.extremeOn(d) === "storm") wet += 1;
    }
    this.report.riverLevel = Math.min(1, wet / 10);
    this.riverFlooded = [];
    this.floodTiles = [];
    let floodHappy = 0, repairs = 0;
    if (!first && this.report.riverLevel >= 0.6 && day - this.lastRiverFlood >= 30 && this.climate.extremeOn(day) !== "storm") {
      this.riverFlood();
      if (this.riverFlooded.length) {
        this.lastRiverFlood = day;
        repairs = repairBill(this.riverFlooded.length * FLOOD_REPAIR, s.income, s.money);
        floodHappy = -0.01;
        const b = this.city.buildings.get(this.riverFlooded[0])!;
        this.news.push({ key: s.money < 0 ? "news.riverFloodAid" : "news.riverFlood", vars: { n: this.riverFlooded.length, place: this.city.districtName(b.x, b.z), cost: repairs } });
      }
    }
    // Weekly tree programme in the hottest place.
    let programmeCost = 0;
    if (this.programme && day % 7 === 1) {
      const n = this.plantTrees(PROGRAMME_TREES, true);
      programmeCost = n * TREE_COST;
    }
    // Waste.
    const sortCost = SORT_COST[this.sorting][0] + (SORT_COST[this.sorting][1] * s.population) / 1000;
    const gardensCost = this.gardens.size * GARDEN_UPKEEP;
    const energyCost = (this.energy.rooftop ? ROOFTOP_COST : 0) + (this.energy.heatpumps ? HEATPUMP_COST : 0);
    s.ecologyCost = Math.round(sortCost + gardensCost + energyCost + programmeCost + repairs);
    s.ecologyIncome = Math.round(this.report.recycled * 0.02);
    s.ecologyHappiness = Math.min(0.015, this.gardens.size * 0.003) + (this.sorting === "basic" ? 0.002 : 0) + floodHappy;
    // Community gardens harvest in early autumn.
    if (this.gardens.size && this.climate.dayOfYear(day) === 260) this.news.push({ key: "news.garden.harvest", vars: { n: this.gardens.size } });
    // The yearly climate report.
    if (!first && day > 0 && day % 365 === 0) this.news.push({ key: "news.climate.report", vars: { clean: Math.round(this.climate.cleanShare * 100), bio: Math.round(this.climate.biodiversity * 100), good: this.report.good.length } });
  }

  /** Heat map, wildlife corridors, waste and the report (no money moves here). */
  measure(): void {
    const c = this.city, s = this.sim, size = c.size, w = s.w;
    // Heat islands, per simulation cell.
    const built = new Float32Array(w * w), green = new Float32Array(w * w), water = new Float32Array(w * w), roads = new Float32Array(w * w);
    const green1 = new Uint8Array(size * size);
    for (let i = 0; i < size * size; i++) {
      const x = i % size, z = (i - x) / size, k = s.cellIndex(x, z);
      if (isWater(c.terrain.tiles[i])) water[k]++;
      if (c.roads[i]) roads[k]++;
      if (c.trees[i]) {
        green[k]++;
        green1[i] = 1;
      }
    }
    let homesHeat = 0, homes = 0;
    const homesAt = new Float32Array(w * w);
    for (const b of c.buildings.values()) {
      const k = s.cellIndex(b.x, b.z), kind = b.kind, area = b.w * b.d;
      const g = kind === "park" || kind === "reserve" || kind === "plaza";
      if (g) green[k] += area;
      else built[k] += area;
      if (g) for (let dz = 0; dz < b.d; dz++) for (let dx = 0; dx < b.w; dx++) if (c.inBounds(b.x + dx, b.z + dz)) green1[c.index(b.x + dx, b.z + dz)] = 1;
      if (CATALOG[kind].residents) homesAt[k] += CATALOG[kind].residents;
    }
    const area = CELL * CELL;
    const byD = DISTRICTS.map(() => ({ h: 0, n: 0 }));
    for (let k = 0; k < w * w; k++) {
      const h = Math.min(1, Math.max(0, 0.25 + (built[k] / area) * 0.9 + (roads[k] / area) * 0.35 - (green[k] / area) * 0.8 - (water[k] / area) * 0.5));
      this.heatGrid[k] = h;
      if (homesAt[k]) {
        homesHeat += h * homesAt[k];
        homes += homesAt[k];
        const d = s.cellDistrict[k];
        if (byD[d]) {
          byD[d].h += h * homesAt[k];
          byD[d].n += homesAt[k];
        }
      }
    }
    const heat = homes ? homesHeat / homes : 0;
    let hottest: number | null = null, hv = -1;
    byD.forEach((v, i) => {
      if (v.n >= 50 && v.h / v.n > hv) {
        hv = v.h / v.n;
        hottest = i;
      }
    });
    // Wildlife corridors: connected green (4-neighbour).
    const { patches, largest, total } = greenNetworks(green1, size);
    const corridor = total ? largest / total : 0;
    // Waste.
    const waste = s.population * 1.2;
    let capacity = 0;
    for (const b of c.buildings.values()) if (b.kind === "recycling") capacity += 4000;
    const recycled = Math.min(capacity, waste * SORT_SHARE[this.sorting]);
    const landfill = Math.max(0, waste - recycled);
    this.report = { ...this.report, heat: +heat.toFixed(3), hottest, patches, corridor: +corridor.toFixed(3), greenTiles: total, waste: Math.round(waste), recycled: Math.round(recycled), landfill: Math.round(landfill), gardens: this.gardens.size, good: [], tip: null };
    this.writeReport();
  }

  /** What is going well and one thing to try: gentle, never a scolding. */
  private writeReport(): void {
    const C = this.climate, R = this.report, good: string[] = [];
    if (C.cleanShare >= 0.8) good.push("clean");
    if (C.biodiversity >= 0.5) good.push("nature");
    if (R.corridor >= 0.5 && R.greenTiles > 200) good.push("corridor");
    if (R.waste && R.recycled / R.waste >= 0.35) good.push("recycling");
    if (R.heat < 0.4) good.push("cool");
    if (this.gardens.size) good.push("gardens");
    if (C.stress < 0.2) good.push("calm");
    let tip: string | null = null;
    if (C.cleanShare < 0.6) tip = "energy";
    else if (R.heat >= 0.5) tip = "trees";
    else if (R.waste && R.recycled / R.waste < 0.2) tip = "sorting";
    else if (R.greenTiles > 100 && R.corridor < 0.4) tip = "corridor";
    else if (!this.gardens.size && [...this.city.buildings.values()].some((b) => b.kind === "park")) tip = "garden";
    else if (this.floodProne().length && !this.drained.size) tip = "drainage";
    R.good = good;
    R.tip = tip;
  }

  private riverFlood(): void {
    const c = this.city, size = c.size;
    for (const b of c.buildings.values()) {
      if (b.kind === "floodwall" || b.kind === "pier" || b.kind === "harbour" || b.kind === "port" || b.kind === "reserve") continue;
      if (c.relief.level(b.x, b.z) > 0) continue;
      let near = false;
      for (let z = b.z - RIVER_REACH; z < b.z + b.d + RIVER_REACH && !near; z++)
        for (let x = b.x - RIVER_REACH; x < b.x + b.w + RIVER_REACH && !near; x++) if (c.inBounds(x, z) && c.terrain.tiles[z * size + x] === Tile.River) near = true;
      if (!near || this.keptDry(b)) continue;
      if (this.places().walls.some(([wx, wz]) => Math.abs(wx - b.x) + Math.abs(wz - b.z) <= 6)) continue;
      this.riverFlooded.push(b.id);
      for (let z = b.z - 1; z <= b.z + b.d; z++) for (let x = b.x - 1; x <= b.x + b.w; x++) if (c.inBounds(x, z) && !isWater(c.tile(x, z)) && this.floodTiles.length < 400) this.floodTiles.push(z * size + x);
    }
  }

  /** Districts with low buildings by the water that drainage would protect. */
  floodProne(): number[] {
    const c = this.city, out = new Set<number>();
    for (const b of c.buildings.values()) {
      if (CATALOG[b.kind].residents === 0 && CATALOG[b.kind].jobs === 0) continue;
      if (c.relief.level(b.x, b.z) > 0) continue;
      let near = false;
      for (let z = b.z - 2; z < b.z + b.d + 2 && !near; z++) for (let x = b.x - 2; x < b.x + b.w + 2 && !near; x++) if (c.inBounds(x, z) && isWater(c.tile(x, z))) near = true;
      if (near) out.add(c.terrain.district[c.index(Math.min(c.size - 1, b.x), Math.min(c.size - 1, b.z))]);
    }
    return [...out].filter((d) => !this.drained.has(d)).sort((a, b) => a - b);
  }

  // ---- player choices --------------------------------------------------------------------------------------

  private spend(amount: number): boolean {
    if (this.sim.free) return true;
    if (this.sim.money < amount) return false;
    this.sim.money -= amount;
    return true;
  }

  buildDrainage(district: number): Result {
    if (!DISTRICTS[district]) return { ok: false, message: "No such district." };
    if (this.drained.has(district)) return { ok: false, message: "That district already has drainage." };
    if (!this.spend(DRAINAGE_COST)) return { ok: false, message: "Not enough money for drainage." };
    this.drained.add(district);
    return { ok: true, message: "Rain gardens and permeable paving built: floods stay out of this district." };
  }

  startGarden(district: number): Result {
    if (!DISTRICTS[district]) return { ok: false, message: "No such district." };
    if (this.gardens.has(district)) return { ok: false, message: "That district already has a community garden." };
    const c = this.city;
    const park = [...c.buildings.values()].some((b) => (b.kind === "park" || b.kind === "plaza") && c.terrain.district[c.index(b.x, b.z)] === district);
    if (!park) return { ok: false, message: "A community garden needs a park in the district." };
    if (!this.spend(GARDEN_COST)) return { ok: false, message: "Not enough money for a community garden." };
    this.gardens.add(district);
    this.measure();
    return { ok: true, message: "Community garden started: neighbours grow vegetables together." };
  }

  setSorting(v: Sorting): Result {
    if (!SORTING.includes(v)) return { ok: false, message: "No such waste plan." };
    this.sorting = v;
    this.measure();
    return { ok: true, message: "Waste plan changed." };
  }

  setEnergy(choice: EnergyChoice, on: boolean): Result {
    if (!ENERGY_CHOICES.includes(choice)) return { ok: false, message: "No such energy choice." };
    if (choice === "batteries" && on && !this.energy.batteries && !this.spend(BATTERY_COST)) return { ok: false, message: "Not enough money for community batteries." };
    this.energy[choice] = on;
    return { ok: true, message: on ? "Energy choice switched on." : "Energy choice switched off." };
  }

  setProgramme(on: boolean): Result {
    this.programme = on;
    return { ok: true, message: on ? "Tree programme on: five street trees a week in the hottest place." : "Tree programme off." };
  }

  /**
   * Plant up to `n` trees on free grass in the hottest cells where people live. Returns how many were planted.
   * Paid by the programme's daily cost when `programme` is set, else straight away.
   */
  plantTrees(n: number, programme = false): number {
    const c = this.city, s = this.sim, w = s.w;
    const order = [...this.heatGrid.keys()].filter((k) => this.heatGrid[k] > 0.35).sort((a, b) => this.heatGrid[b] - this.heatGrid[a] || a - b);
    let planted = 0;
    for (const k of order) {
      const gx = (k % w) * CELL, gz = Math.floor(k / w) * CELL;
      for (let dz = 0; dz < CELL && planted < n; dz++)
        for (let dx = 0; dx < CELL && planted < n; dx++) {
          const x = gx + dx, z = gz + dz;
          if (!c.inBounds(x, z) || c.tile(x, z) !== Tile.Grass || c.isRoad(x, z) || c.trees[c.index(x, z)] || c.occupancy[c.index(x, z)] >= 0) continue;
          if (!programme && !s.free && s.money < TREE_COST) return planted;
          if (c.placeTree(x, z).ok) {
            planted++;
            if (!programme && !s.free) s.money -= TREE_COST;
          }
        }
      if (planted >= n) break;
    }
    this.treesPlanted += planted;
    if (planted) this.measure();
    return planted;
  }

  /** Plant trees in a line between the two largest green patches (skipping roads and buildings). */
  plantCorridor(max = 40): { planted: number; gap: number } {
    const c = this.city, size = c.size;
    const green = new Uint8Array(size * size);
    for (let i = 0; i < size * size; i++) if (c.trees[i]) green[i] = 1;
    for (const b of c.buildings.values()) if (b.kind === "park" || b.kind === "reserve" || b.kind === "plaza") for (let dz = 0; dz < b.d; dz++) for (let dx = 0; dx < b.w; dx++) if (c.inBounds(b.x + dx, b.z + dz)) green[c.index(b.x + dx, b.z + dz)] = 1;
    const label = new Int32Array(size * size).fill(-1), sizes: number[] = [];
    for (let i = 0; i < green.length; i++) {
      if (!green[i] || label[i] >= 0) continue;
      const id = sizes.length, q = [i];
      label[i] = id;
      for (let h = 0; h < q.length; h++) {
        const j = q[h], x = j % size, z = (j - x) / size;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, nz = z + dz;
          if (nx < 0 || nz < 0 || nx >= size || nz >= size) continue;
          const k = nz * size + nx;
          if (green[k] && label[k] < 0) {
            label[k] = id;
            q.push(k);
          }
        }
      }
      sizes.push(q.length);
    }
    if (sizes.length < 2) return { planted: 0, gap: 0 };
    const rank = sizes.map((n, i) => [n, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    const [A, B] = [rank[0][1], rank[1][1]];
    // Closest pair, sampled (every few tiles of each patch).
    const pts = (id: number) => {
      const out: number[] = [];
      let k = 0;
      for (let i = 0; i < label.length; i++) if (label[i] === id && k++ % 3 === 0) out.push(i);
      return out.slice(0, 1500);
    };
    const pa = pts(A), pb = pts(B);
    let best = Infinity, a0 = 0, b0 = 0;
    for (const i of pa) for (const j of pb) {
      const d = Math.abs((i % size) - (j % size)) + Math.abs(Math.floor(i / size) - Math.floor(j / size));
      if (d < best) [best, a0, b0] = [d, i, j];
    }
    let planted = 0;
    const ax = a0 % size, az = Math.floor(a0 / size), bx = b0 % size, bz = Math.floor(b0 / size), steps = Math.max(Math.abs(bx - ax), Math.abs(bz - az));
    for (let t = 1; t < steps && planted < max; t++) {
      const x = Math.round(ax + ((bx - ax) * t) / steps), z = Math.round(az + ((bz - az) * t) / steps);
      const i = c.index(x, z);
      if (c.tile(x, z) !== Tile.Grass || c.isRoad(x, z) || c.trees[i] || c.occupancy[i] >= 0) continue;
      if (!this.sim.free && this.sim.money < TREE_COST) break;
      if (c.placeTree(x, z).ok) {
        planted++;
        if (!this.sim.free) this.sim.money -= TREE_COST;
      }
    }
    this.treesPlanted += planted;
    if (planted) this.measure();
    return { planted, gap: best };
  }

  save(): unknown {
    return {
      drained: [...this.drained], gardens: [...this.gardens], sorting: SORTING.indexOf(this.sorting), programme: this.programme,
      energy: ENERGY_CHOICES.filter((e) => this.energy[e]), trees: this.treesPlanted, lastRiver: this.lastRiverFlood, lastDay: this.lastDay,
    };
  }

  load(data: unknown): void {
    this.reset();
    const d = data as Record<string, unknown> | null;
    if (!d || typeof d !== "object") return;
    const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is number => Number.isInteger(x) && x >= 0 && x < DISTRICTS.length) : []);
    for (const x of ids(d.drained)) this.drained.add(x);
    for (const x of ids(d.gardens)) this.gardens.add(x);
    if (Number.isInteger(d.sorting) && (d.sorting as number) >= 0 && (d.sorting as number) < SORTING.length) this.sorting = SORTING[d.sorting as number];
    this.programme = d.programme === true;
    if (Array.isArray(d.energy)) for (const e of d.energy) if (ENERGY_CHOICES.includes(e as EnergyChoice)) this.energy[e as EnergyChoice] = true;
    this.treesPlanted = Number.isInteger(d.trees) && (d.trees as number) >= 0 ? Math.min(1e7, d.trees as number) : 0;
    this.lastRiverFlood = Number.isInteger(d.lastRiver) && Math.abs(d.lastRiver as number) <= 1e7 ? (d.lastRiver as number) : -999;
    this.lastDay = Number.isInteger(d.lastDay) && (d.lastDay as number) >= -1 && (d.lastDay as number) <= 1e7 ? (d.lastDay as number) : -1;
  }

  reset(): void {
    this.drained = new Set();
    this.gardens = new Set();
    this.sorting = "none";
    this.programme = false;
    this.energy = { rooftop: false, batteries: false, heatpumps: false };
    this.treesPlanted = 0;
    this.riverFlooded = [];
    this.floodTiles = [];
    this.lastRiverFlood = -999;
    this.report = blank();
    this.heatGrid.fill(0);
    this.lastDay = -1;
    this.news = [];
    if (this.sim) this.sim.ecologyHappiness = this.sim.ecologyIncome = this.sim.ecologyCost = 0;
  }
}

/** Connected green networks (4-neighbour) of at least 4 tiles: how many, the largest, and all green. */
export function greenNetworks(green: Uint8Array, size: number): { patches: number; largest: number; total: number } {
  const seen = new Uint8Array(green.length);
  let patches = 0, largest = 0, total = 0;
  const q = new Int32Array(green.length);
  for (let i = 0; i < green.length; i++) {
    if (!green[i] || seen[i]) continue;
    let head = 0, tail = 0;
    q[tail++] = i;
    seen[i] = 1;
    while (head < tail) {
      const j = q[head++], x = j % size;
      if (x > 0 && green[j - 1] && !seen[j - 1]) (seen[j - 1] = 1), (q[tail++] = j - 1);
      if (x < size - 1 && green[j + 1] && !seen[j + 1]) (seen[j + 1] = 1), (q[tail++] = j + 1);
      if (j >= size && green[j - size] && !seen[j - size]) (seen[j - size] = 1), (q[tail++] = j - size);
      if (j + size < green.length && green[j + size] && !seen[j + size]) (seen[j + size] = 1), (q[tail++] = j + size);
    }
    total += tail;
    if (tail >= 4) patches++;
    largest = Math.max(largest, tail);
  }
  return { patches, largest, total };
}

function blank(): EcologyReport {
  return { riverLevel: 0, heat: 0, hottest: null, patches: 0, corridor: 0, greenTiles: 0, waste: 0, recycled: 0, landfill: 0, gardens: 0, good: [], tip: null };
}
