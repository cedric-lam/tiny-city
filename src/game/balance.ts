// Balance harness (phase 4, M): scripted players run a city for many in-game days, through the public Game
// actions a player uses, and every day the numbers that matter are recorded. Used by the balance regression
// tests and the balance report. Pure logic (no DOM): it runs in Node.
import { CATALOG, WATERFRONT, type BuildingKind } from "./catalog";
import { ZONE_HOME, ZONE_OFFICE, ZONE_SHOP } from "./city";
import { DISTRICTS } from "./districts";
import type { DifficultyId } from "./difficulty";
import { Game } from "./game";
import { Rng } from "./rng";
import { Tile } from "./terrain";
import type { Scenario } from "./scenario";

/**
 * How the scripted player plays:
 * - zoner: lays a road grid, zones homes, shops and offices, adds services as the town grows (the usual way);
 * - builder: lays roads and places every building by hand, paying for each;
 * - idle: one street and a few zones on day 0, then nothing (can a town grow by itself?);
 * - spender: buys big civic buildings first, whatever they cost, then zones (can it go broke and stay broke?);
 * - autogrow: the auto-grow demo city, then left running (a full city's steady state).
 */
export type PlayStyle = "zoner" | "builder" | "idle" | "spender" | "autogrow";
export const PLAY_STYLES: readonly PlayStyle[] = ["zoner", "builder", "idle", "spender", "autogrow"];

/** Village, town or city: how far the scripted player expands (blocks per side at most). */
export type Scale = "village" | "town" | "city";
const MAX_RINGS: Record<Scale, number> = { village: 2, town: 4, city: 7 };

export interface RunSpec {
  seed: number;
  style: PlayStyle;
  days: number;
  difficulty: DifficultyId;
  scale: Scale;
}

export interface DayRow {
  day: number;
  population: number;
  money: number;
  income: number;
  upkeep: number;
  happiness: number;
  demandR: number;
  demandC: number;
  demandO: number;
  /** Share of homes in reach of health, education, safety and fire (mean of the four). */
  coverage: number;
  /** Supplied share of power, water and waste (lowest of the three). */
  utilities: number;
  congestion: number;
  pollution: number;
  /** Workers without a job, as a share of workers. */
  unemployment: number;
  /** Jobs without a worker, as a share of jobs. */
  vacancies: number;
  /** Rent index: land value 0..1 scaled to a monthly rent per home (shown in the report). */
  rent: number;
  buildings: number;
  /** Community grants paid today. */
  grant: number;
}

export interface RunResult {
  spec: RunSpec;
  rows: DayRow[];
  /** Days the scripted player wanted to build but could not afford it. */
  blockedDays: number;
  /** Economic dead end: 20 days or more in a row at the grant floor with upkeep above income. */
  softLock: boolean;
  /** 20 days or more in a row wanting to build, unable to afford it, and not growing (a play-style limit). */
  stalled: boolean;
  /** Days spent at the grant floor. */
  grantDays: number;
  ms: number;
  /** The city at the end (for tests). */
  game: Game;
}

/** Rent index per home and month from land value (for the report; the game has no rent of its own yet). */
export function rentIndex(landValue: number): number {
  return Math.round(400 + landValue * 1600);
}

const SPACING = 6;

/** A flat square of grass near a district centre for the scripted player's grid. */
function findSite(g: Game, size: number, prefer: number): { x: number; z: number } {
  const c = g.city;
  const order = [prefer, ...DISTRICTS.map((d) => d.id).filter((i) => i !== prefer)];
  for (const id of order) {
    const d = DISTRICTS[id];
    for (let r = 0; r < 40; r += 2)
      for (let dz = -r; dz <= r; dz += 2)
        for (let dx = -r; dx <= r; dx += 2) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const x0 = d.x + dx - (size >> 1), z0 = d.z + dz - (size >> 1);
          let grass = 0, bad = 0;
          for (let z = z0; z < z0 + size && bad < size; z++)
            for (let x = x0; x < x0 + size; x++) {
              if (!c.inBounds(x, z)) bad++;
              else if (c.tile(x, z) === Tile.Grass && !c.buildingAt(x, z)) grass++;
              else bad++;
            }
          if (grass >= size * size * 0.97) return { x: x0, z: z0 };
        }
  }
  return { x: 120, z: 90 };
}

/** The scripted player's city plan: a road grid of SPACING tiles that grows ring by ring. */
class Grid {
  rings = 0;
  constructor(private g: Game, readonly x0: number, readonly z0: number, readonly maxRings: number) {}

  /** Lines of the grid for a number of rings around the centre block. */
  private span(rings: number): [number, number] {
    const half = (rings + 1) * SPACING;
    return [-half, half];
  }

  /** Road cost of the next ring: the new road tiles its lines need, at today's price. */
  nextCost(): number {
    if (this.rings >= this.maxRings) return 0;
    const [lo, hi] = this.span(this.rings + 1);
    const c = this.g.city, seen = new Set<number>();
    for (let k = lo; k <= hi; k += SPACING)
      for (const [ax, az, bx, bz] of [[lo, k, hi, k], [k, lo, k, hi]])
        for (const [x, z] of c.planRoad(this.x0 + ax, this.z0 + az, this.x0 + bx, this.z0 + bz)) if (!c.isRoad(x, z)) seen.add(c.index(x, z));
    return this.g.pathCost(seen.size, false);
  }

  /** Lay the next ring of roads. Returns false when it could not be afforded or the grid is complete. */
  grow(): boolean {
    if (this.rings >= this.maxRings) return false;
    if (this.g.sim.money < this.nextCost() + 500) return false;
    const [lo, hi] = this.span(this.rings + 1);
    const cx = this.x0, cz = this.z0;
    for (let k = lo; k <= hi; k += SPACING) {
      this.g.placeRoad(cx + lo, cz + k, cx + hi, cz + k);
      this.g.placeRoad(cx + k, cz + lo, cx + k, cz + hi);
    }
    this.rings++;
    return true;
  }

  /** Blocks (inner squares) of the current grid: [x0, z0, x1, z1] inclusive, with a ring index. */
  blocks(): { x0: number; z0: number; x1: number; z1: number; ring: number; i: number }[] {
    const out = [];
    const [lo, hi] = this.span(this.rings);
    let i = 0;
    for (let bz = lo; bz < hi; bz += SPACING)
      for (let bx = lo; bx < hi; bx += SPACING) {
        const ring = Math.max(Math.abs(bx + SPACING / 2), Math.abs(bz + SPACING / 2)) / SPACING - 0.5;
        out.push({ x0: this.x0 + bx + 1, z0: this.z0 + bz + 1, x1: this.x0 + bx + SPACING - 1, z1: this.z0 + bz + SPACING - 1, ring: Math.round(ring), i: i++ });
      }
    return out;
  }
}

/** Places on zoned land where the zone's usual building could grow now. */
function freeTiles(g: Game, zone: number): number {
  return g.land.room(zone, 20);
}

/** Services the scripted players add as the town grows: [kind, population at which one more is wanted]. */
const SERVICE_PLAN: [BuildingKind, number][] = [
  ["park", 300], ["police", 600], ["clinic", 800], ["school", 1000], ["fire", 1200], ["busstop", 500], ["library", 2500],
  ["power", 5000], ["water", 6000], ["recycling", 7000], ["telecom", 3000], ["plaza", 2000],
];

class Player {
  grid: Grid;
  blocked = 0;
  private rng: Rng;
  private zoned = new Set<string>();
  wantsMore = false;

  constructor(private g: Game, private spec: RunSpec) {
    const size = (MAX_RINGS[spec.scale] + 1) * SPACING * 2 + 2;
    const site = findSite(g, Math.min(size, 60), spec.seed % 3);
    this.grid = new Grid(g, site.x + (Math.min(size, 60) >> 1), site.z + (Math.min(size, 60) >> 1), MAX_RINGS[spec.scale]);
    this.rng = new Rng(spec.seed ^ 0xba1);
  }

  start(): void {
    const s = this.spec.style;
    if (s === "autogrow") {
      this.g.toggleAutoGrow();
      let n = 0;
      while (this.g.autoGrowing && n++ < 6000) this.g.update(0.05);
      return;
    }
    this.grid.grow();
    // A starter neighbourhood: three blocks of homes and one of shops (all the idle player ever does).
    if (s === "zoner" || s === "idle" || s === "spender") for (const z of [ZONE_HOME, ZONE_HOME, ZONE_HOME, ZONE_SHOP]) this.zoneBlock(z);
  }

  /** Paint the next unzoned block (inner rings first) with a zone. False when every block is zoned or built. */
  private zoneBlock(zone: number): boolean {
    const c = this.g.city;
    const blocks = this.grid.blocks().sort((a, b) => a.ring - b.ring || a.i - b.i);
    for (const b of blocks) {
      const key = `${b.x0},${b.z0}`;
      if (this.zoned.has(key)) continue;
      this.zoned.add(key);
      // Skip blocks a service or landmark already took.
      let free = 0;
      for (let z = b.z0; z <= b.z1; z++) for (let x = b.x0; x <= b.x1; x++) if (!c.buildingAt(x, z) && !c.zones[c.index(x, z)]) free++;
      if (free < 10) continue;
      this.g.zone(zone, b.x0, b.z0, b.x1, b.z1);
      return true;
    }
    return false;
  }

  /** Once a day, in the morning. */
  day(): void {
    const s = this.spec.style;
    if (s === "idle" || s === "autogrow") return;
    const g = this.g;
    const want = (blocked: boolean) => {
      if (blocked) this.blocked++;
    };
    if (s === "spender") {
      // Big civic buildings first, whenever there is any money at all.
      for (const k of ["museum", "school", "clinic", "fire", "library", "bank", "temple", "station", "tvtower"] as BuildingKind[]) {
        if (!g.sim.isUnlocked(k) || this.count(k) >= 2) continue;
        if (g.sim.money < g.sim.costOf(k)) {
          want(true);
          break;
        }
        this.placeNear(k);
      }
    }
    if (s === "zoner" || s === "spender") {
      // Like a player watching the demand bars: when the wanted zone has little room left, paint another block;
      // when every block is painted, lay the next ring of roads (if it can be afforded).
      this.wantsMore = false;
      const d = g.sim.demand;
      const zones = ([[ZONE_HOME, d.r], [ZONE_SHOP, d.c], [ZONE_OFFICE, d.o]] as [number, number][]).sort((a, b) => b[1] - a[1]);
      let actions = 0;
      for (const [z, dz] of zones) {
        if (actions >= 2 || dz <= 0.02 || freeTiles(g, z) >= (z === ZONE_OFFICE ? 4 : 12)) continue;
        this.wantsMore = true;
        actions++;
        if (this.zoneBlock(z)) continue;
        if (this.grid.rings >= this.grid.maxRings) {
          this.wantsMore = false;
          continue;
        }
        if (!this.grid.grow()) {
          want(true);
          break;
        }
        this.zoneBlock(z);
      }
      this.services(want);
    }
    if (s === "builder") {
      this.wantsMore = true;
      // Build by hand what the demand bars ask for, keeping a small reserve.
      let placed = 0;
      for (let tries = 0; tries < 12 && placed < 8; tries++) {
        const d = g.sim.demand;
        const pick: BuildingKind = d.r >= d.c && d.r >= d.o ? (g.sim.avgLandValue > 0.42 && this.rng.next() < 0.4 ? "apartment" : "house") : d.c >= d.o ? (["cafe", "bakery", "bookshop", "shop_clothing", "grocery"] as BuildingKind[])[this.rng.int(5)] : "office";
        if (g.sim.money < g.sim.costOf(pick) + 1000) {
          want(true);
          break;
        }
        if (this.placeInGrid(pick)) placed++;
        else if (!this.grid.grow()) break;
      }
      this.services(want);
    }
  }

  private services(want: (b: boolean) => void): void {
    const g = this.g;
    // Saving for the next ring of streets comes first while the zones are full.
    const reserve = this.wantsMore ? this.grid.nextCost() + 500 : 0;
    for (const [k, per] of SERVICE_PLAN) {
      if (!g.sim.isUnlocked(k)) continue;
      const wanted = Math.floor(g.sim.population / per);
      if (this.count(k) >= wanted) continue;
      if (g.sim.money < g.sim.costOf(k) + 2000 + reserve) {
        want(true);
        continue;
      }
      this.placeNear(k);
    }
  }

  private count(k: BuildingKind): number {
    let n = 0;
    for (const b of this.g.city.buildings.values()) if (b.kind === k) n++;
    return n;
  }

  /** Place a building on free land beside the grid's roads. */
  private placeInGrid(kind: BuildingKind): boolean {
    const blocks = this.grid.blocks();
    for (let t = 0; t < 30; t++) {
      const b = blocks[this.rng.int(blocks.length)];
      const x = b.x0 + this.rng.int(b.x1 - b.x0 + 1), z = b.z0 + this.rng.int(b.z1 - b.z0 + 1);
      const c = this.g.city;
      if (c.buildingAt(x, z)) continue;
      const rot = c.bestFacing(kind, x, z, 0);
      const a = c.anchorFor(kind, x, z, rot);
      if (!c.canPlace(kind, a.x, a.z, rot).ok) continue;
      if (this.g.placeBuilding(kind, x, z, rot).ok) return true;
    }
    return false;
  }

  /** Services and landmarks go in the grid too, or just outside it. */
  placeNear(kind: BuildingKind): boolean {
    if (this.placeInGrid(kind)) return true;
    const c = this.g.city;
    const r = (this.grid.rings + 1) * SPACING + 2;
    for (let t = 0; t < 60; t++) {
      const a = this.rng.next() * Math.PI * 2;
      const x = Math.round(this.grid.x0 + Math.cos(a) * (r + this.rng.int(8))), z = Math.round(this.grid.z0 + Math.sin(a) * (r + this.rng.int(8)));
      if (!c.inBounds(x, z)) continue;
      const rot = c.bestFacing(kind, x, z, 0);
      const an = c.anchorFor(kind, x, z, rot);
      if (c.canPlace(kind, an.x, an.z, rot).ok && this.g.placeBuilding(kind, x, z, rot).ok) return true;
    }
    return false;
  }
}

/** Run one scripted city. Takes roughly 0.05–0.3 s per in-game day in Node, depending on the city's size. */
export function runBalance(spec: RunSpec): RunResult {
  const t0 = typeof performance !== "undefined" ? performance.now() : 0;
  const g = new Game(spec.seed);
  g.setDifficulty(spec.difficulty);
  const p = new Player(g, spec);
  p.start();
  g.setClockSpeed(3);
  const rows: DayRow[] = [];
  let lastDay = g.clock.day, grantDays = 0, blockedRun = 0, longestBlocked = 0, lastPop = 0, brokeRun = 0, longestBroke = 0;
  // Three real seconds per in-game hour at the fastest speed: one update per hour.
  const step = 3;
  for (let h = 0; rows.length < spec.days && h < spec.days * 30; h++) {
    const before = g.sim.money;
    g.update(step);
    if (g.clock.day === lastDay) continue;
    lastDay = g.clock.day;
    const grant = g.sim.money > before + g.sim.income - g.sim.upkeep + 1 ? 1 : 0;
    const s = g.sim;
    const blockedBefore = p.blocked;
    p.day();
    const blockedToday = p.blocked > blockedBefore;
    const grew = s.population > lastPop * 1.01 + 5;
    lastPop = Math.max(lastPop, s.population);
    blockedRun = blockedToday && !grew && p.wantsMore ? blockedRun + 1 : 0;
    longestBlocked = Math.max(longestBlocked, blockedRun);
    // (Optional so the harness also runs on the phase-3 economy for the "before" numbers.)
    const floor = g.sim.diff?.grantFloor ?? 5000;
    if (s.money <= floor + 1) grantDays++;
    brokeRun = s.money <= floor + 1 && s.income <= s.upkeep ? brokeRun + 1 : 0;
    longestBroke = Math.max(longestBroke, brokeRun);
    const sh = s.serviceShare;
    rows.push({
      day: g.clock.day,
      population: s.population,
      money: Math.round(s.money),
      income: s.income,
      upkeep: s.upkeep,
      happiness: +s.happiness.toFixed(3),
      demandR: +s.demand.r.toFixed(3),
      demandC: +s.demand.c.toFixed(3),
      demandO: +s.demand.o.toFixed(3),
      coverage: +((sh.health + sh.education + sh.safety + sh.fire) / 4).toFixed(3),
      utilities: +Math.min(sh.power, sh.water, sh.waste).toFixed(3),
      congestion: +g.traffic.congestion().toFixed(3),
      pollution: +s.avgPollution.toFixed(3),
      unemployment: s.workers ? +Math.max(0, (s.workers - s.jobs) / s.workers).toFixed(3) : 0,
      vacancies: s.jobs ? +Math.max(0, (s.jobs - s.workers) / s.jobs).toFixed(3) : 0,
      rent: rentIndex(s.avgLandValue),
      buildings: g.city.buildings.size,
      grant,
    });
  }
  return { spec, rows, blockedDays: p.blocked, softLock: longestBroke >= 20, stalled: longestBlocked >= 20, grantDays, game: g, ms: Math.round((typeof performance !== "undefined" ? performance.now() : 0) - t0) };
}

/** Summary numbers of a run for tables: values at a few days and over the whole run. */
export function summarise(r: RunResult): Record<string, number | string | boolean> {
  const at = (d: number) => r.rows[Math.min(r.rows.length - 1, d - 1)];
  const last = r.rows[r.rows.length - 1];
  const mid = at(Math.ceil(r.rows.length / 2));
  const early = at(Math.min(10, r.rows.length));
  return {
    seed: r.spec.seed,
    style: r.spec.style,
    difficulty: r.spec.difficulty,
    scale: r.spec.scale,
    days: r.rows.length,
    pop10: early?.population ?? 0,
    popMid: mid?.population ?? 0,
    popEnd: last?.population ?? 0,
    moneyEnd: last?.money ?? 0,
    minMoney: Math.min(...r.rows.map((x) => x.money)),
    net: last ? last.income - last.upkeep : 0,
    happy: last?.happiness ?? 0,
    coverage: last?.coverage ?? 0,
    utilities: last?.utilities ?? 0,
    unemployment: last?.unemployment ?? 0,
    vacancies: last?.vacancies ?? 0,
    pollution: last?.pollution ?? 0,
    congestion: last?.congestion ?? 0,
    rent: last?.rent ?? 0,
    grantDays: r.grantDays,
    blockedDays: r.blockedDays,
    softLock: r.softLock,
    stalled: r.stalled,
    ms: r.ms,
  };
}

/** Rough cost of everything a scripted player can buy (for checks that costs stay in proportion). */
export function priceList(): Record<string, number> {
  return Object.fromEntries(Object.entries(CATALOG).map(([k, v]) => [k, v.cost]));
}

// ---- scenarios (phase 5, AB) -----------------------------------------------------------------------------

export type ScenarioStyle = "zoner" | "spender" | "helper";
export interface ScenarioRun {
  key: string;
  style: ScenarioStyle;
  status: "won" | "lost";
  days: number;
  score: number;
  stars: number;
  /** Each goal's final value and target. */
  goals: { type: string; value: number; target: number }[];
  ms: number;
}

/** A free spot on the given tile kind within `r` tiles of (x, z) for a building, as a hover tile. */
function spotNear(g: Game, kind: BuildingKind, x0: number, z0: number, r: number): [number, number] | null {
  const c = g.city;
  for (let d = 0; d <= r; d += 2)
    for (let z = z0 - d; z <= z0 + d; z += 2)
      for (let x = x0 - d; x <= x0 + d; x += 2) {
        if (!c.inBounds(x, z)) continue;
        const rot = c.bestFacing(kind, x, z, 0);
        const a = c.anchorFor(kind, x, z, rot);
        if (c.canPlace(kind, a.x, a.z, rot).ok) return [x, z];
      }
  return null;
}

/**
 * Play a scenario with a scripted player: "zoner" and "spender" are the balance styles and know nothing of the
 * goals; "helper" is the zoner plus a few goal-minded moves (it builds the kinds a goal names, wind power for
 * clean energy, a trail into the hills, bus lines once the town is big enough, harbours by the water, and it
 * proposes twinning). A human can do better than all three; the report says how far each got.
 */
export function runScenario(sc: Scenario, style: ScenarioStyle, difficulty: DifficultyId = "normal"): ScenarioRun {
  const t0 = typeof performance !== "undefined" ? performance.now() : 0;
  const g = sc.map ? new Game(sc.map.seed, sc.map.size, sc.map.style) : new Game(20261220);
  g.setDifficulty(difficulty);
  const r = g.startScenario(sc);
  if (!r.ok) throw new Error(r.message);
  const spec: RunSpec = { seed: 7, style: style === "spender" ? "spender" : "zoner", days: sc.days || 120, difficulty, scale: "town" };
  const p = new Player(g, spec);
  p.start();
  g.setClockSpeed(3);
  let lastDay = g.clock.day;
  const help = style === "helper";
  for (let h = 0; h < (sc.days || 120) * 30 && g.scenario.active?.status === "playing"; h++) {
    g.update(3);
    if (g.clock.day === lastDay) continue;
    lastDay = g.clock.day;
    p.day();
    if (help && g.clock.day % 3 === 0) helperDay(g, p, sc);
  }
  const a = g.scenario.active!;
  const res = a.result ?? g.scenario.score(g.clock.day, false);
  return {
    key: sc.key ?? sc.name, style, status: a.status === "won" ? "won" : "lost", days: res.days, score: res.score, stars: res.stars,
    goals: sc.objectives.map((o) => ({ type: o.type === "kind" ? `kind:${o.kind}` : o.type === "coverage" ? `coverage:${o.service}` : o.type, value: g.scenario.value(o), target: o.target })),
    ms: Math.round((typeof performance !== "undefined" ? performance.now() : 0) - t0),
  };
}

/** Place a shore kind on the nearest free spot by the water (every second tile beside water, nearest first). */
function placeOnShore(g: Game, kind: BuildingKind, cx: number, cz: number): boolean {
  const c = g.city, spots: [number, number, number][] = [];
  for (let z = 1; z < c.size - 1; z += 2)
    for (let x = 1; x < c.size - 1; x += 2) {
      if (c.tile(x, z) !== Tile.Grass && c.tile(x, z) !== Tile.Beach) continue;
      if (![[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]].some(([dx, dz]) => c.inBounds(x + dx, z + dz) && (c.tile(x + dx, z + dz) === Tile.Sea || c.tile(x + dx, z + dz) === Tile.River))) continue;
      spots.push([x, z, Math.abs(x - cx) + Math.abs(z - cz)]);
    }
  spots.sort((a, b) => a[2] - b[2]);
  for (const [x, z] of spots.slice(0, 400)) {
    const rot = c.bestFacing(kind, x, z, 0);
    const an = c.anchorFor(kind, x, z, rot);
    if (c.canPlace(kind, an.x, an.z, rot).ok && g.placeBuilding(kind, x, z, rot).ok) return true;
  }
  return false;
}

function helperDay(g: Game, p: Player, sc: Scenario): void {
  const s = g.sim, c = g.city;
  const cx = p.grid.x0, cz = p.grid.z0;
  const count = (k: BuildingKind) => [...c.buildings.values()].filter((b) => b.kind === k).length;
  for (const o of sc.objectives) {
    if (g.scenario.value(o) >= o.target) continue;
    if (o.type === "kind" && o.kind && g.sim.isUnlocked(o.kind) && s.money > CATALOG[o.kind].cost * 1.2) {
      if (WATERFRONT.has(o.kind)) placeOnShore(g, o.kind, cx, cz);
      else {
        const spot = spotNear(g, o.kind, cx, cz, 70);
        if (spot) g.placeBuilding(o.kind, spot[0], spot[1], 0);
      }
    }
    if (o.type === "cleanPower" && s.money > 8000 && g.climate.cleanCapacity < s.population * 1.15) {
      const spot = spotNear(g, "wind", cx + 30, cz + 30, 40);
      if (spot) g.placeBuilding("wind", spot[0], spot[1], 0);
    }
    if ((o.type === "biodiversity" || o.type === "festivals" || o.type === "visitors" || o.type === "rating") && s.money > 9000) {
      const k: BuildingKind = o.type === "biodiversity" ? "reserve" : count("theatre") < 1 ? "theatre" : count("cinema") < 1 ? "cinema" : count("museum") < 1 ? "museum" : (["shrine", "temple", "plaza", "onsen", "nightmarket"] as BuildingKind[]).find((x) => count(x) < 2 && g.sim.isUnlocked(x)) ?? "plaza";
      if (g.sim.isUnlocked(k)) {
        const spot = spotNear(g, k, cx - 25, cz - 25, 50);
        if (spot) g.placeBuilding(k, spot[0], spot[1], 0);
      }
      if (o.type === "biodiversity") for (let i = 0; i < 40; i++) {
        const x = cx - 30 + ((i * 7) % 60), z = cz + 28 + Math.floor(i / 9);
        if (c.checkTree(x, z).ok) g.placeTree(x, z);
      }
    }
    if (o.type === "trails" && s.money > 2000) {
      // A path from the nearest grass into the mountains, a few tiles at a time.
      for (let x = Math.max(2, cx - 60); x < Math.min(c.size - 2, cx + 60); x += 3) {
        let z = cz;
        while (z > 2 && c.tile(x, z) !== Tile.Mountain) z--;
        if (z <= 2 || c.tile(x, z + 1) !== Tile.Grass) continue;
        if (g.placePath(x, z + 1, x, Math.max(1, z - 6)).ok) break;
      }
    }
    if ((o.type === "connected" || o.type === "exports") && s.money > 18000 && g.sim.isUnlocked("harbour") && count("harbour") < 2) {
      placeOnShore(g, "harbour", cx, cz);
      g.region.computeLinks();
    }
    if (o.type === "twinTowns") {
      g.region.computeLinks();
      for (const town of g.gov.linkedTowns()) if (g.gov.proposeTwin(town).ok) {
        g.gov.campaign(1);
        break;
      }
    }
    if (o.type === "money" && s.funding > 0.85) {
      // A town in the red: trim funding and use the tax room the rules allow.
      s.setFunding(0.85);
      const mt = sc.constraints?.maxTax;
      if (mt !== undefined) s.setTax(mt / 100);
    }
    if (o.type === "transit" && s.population > 400 && s.money > 6000 && g.lines.lines.length < 6) {
      const stops: number[] = [];
      for (let k = 0; k < 8; k++) {
        const rad = 10 + g.lines.lines.length * 7;
        const spot = spotNear(g, "busstop", cx + Math.round(Math.cos(k + g.lines.lines.length) * rad), cz + Math.round(Math.sin(k + g.lines.lines.length) * rad), 8);
        if (spot && g.placeBuilding("busstop", spot[0], spot[1], 0).ok) stops.push([...c.buildings.values()].filter((b) => b.kind === "busstop").pop()!.id);
      }
      const line = stops.length >= 3 ? g.lines.create("bus") : null;
      if (line) {
        for (const id of stops) g.lines.toggleStop(line.id, id);
        g.lines.recompute();
      }
    }
  }
}
