// Residents walking on the pavements and cars driving on the roads.
// Each agent follows a smooth curve through one road tile at a time and picks a new exit at every tile.
import { AGENT_CAPS, CARS_PER_BUILDING, CAR_LANE_OFFSET, CAR_SPEED, DRIVE_ON_LEFT, PEDESTRIANS_PER_RESIDENT, PEDESTRIAN_SPEED, SIDEWALK_OFFSET, type Quality } from "./config";
import { CATALOG } from "./catalog";
import type { City } from "./city";
import { Rng } from "./rng";
import { NEIGHBOURS } from "./terrain";
import type { Streets } from "./streets";

export const CAR = 0;
export const WALKER = 1;
/** Buses drive between bus stops on a route and wait at each stop (phase 3). */
export const BUS = 2;
/** Cyclists ride at the road edge, faster than walkers (phase 3). */
export const CYCLIST = 3;
/** Delivery vans drive between depots (harbour, port, recycling) and shops, and wait while unloading (phase 6, AL). */
export const VAN = 4;
const VAN_SPEED = 1.7;
const VAN_DWELL = 3;
const DEPOT_KINDS = new Set(["harbour", "port", "recycling"]);

const BUS_SPEED = 1.5;
const BUS_DWELL = 4;
const CYCLIST_SPEED = [0.9, 1.3] as const;
const CYCLIST_LANE = 0.33;
/** Share of walkers who ride a bike instead. */
const CYCLIST_SHARE = 0.1;
/** Most buses at once (one per stop up to this). */
const MAX_BUSES = 16;

export interface Agent {
  kind: number;
  /** Current tile. */
  tx: number;
  tz: number;
  /** Direction it entered the tile with and will leave it with (0 N, 1 E, 2 S, 3 W). */
  inDir: number;
  outDir: number;
  /** Progress through the tile, 0 to 1. */
  t: number;
  /** Curve length through this tile, in tiles. */
  len: number;
  speed: number;
  /** Sideways offset (cars: lane side; walkers: which pavement). */
  lane: number;
  /** Stable per-agent number for colours and outfits. */
  look: number;
  /** World position in tiles and heading in radians (0 faces +z). Output for the view. */
  x: number;
  z: number;
  heading: number;
  /** Buses: directions still to take, the stop tile they head for, and seconds left waiting. */
  route?: number[];
  goal?: number;
  wait?: number;
  /** A van carrying goods to a shop (else heading back to its depot). */
  loaded?: boolean;
}

function rightOf(dir: number): [number, number] {
  const [dx, dz] = NEIGHBOURS[dir];
  return [-dz, dx];
}

export class Traffic {
  readonly agents: Agent[] = [];
  private rng = new Rng(77);
  private roadTiles: number[] = [];
  private seenRoadsRevision = -1;
  quality: Quality = "balanced";
  /** Road tiles closed by a passing train (set by the game from Transit each frame). */
  closed: ReadonlySet<number> = new Set();
  /** Cars per road tile, smoothed (0..255 = 0..8.5 cars); the traffic overlay and the report read it. */
  readonly density: Uint8Array;
  private occupancy = new Map<number, number>();
  private densityTimer = 0;
  private stopTiles: number[] = [];
  private seenBuildings = -1;

  constructor(private city: City) {
    this.density = new Uint8Array(city.size * city.size);
  }

  /** Road tiles in front of bus stops. */
  get busStops(): number {
    return this.stopTiles.length;
  }

  /** Share of road tiles with 2 or more cars (smoothed), 0..1. */
  /** Street rules (one-way, junctions, roadworks), set by the game (phase 4, S2). */
  streets: Streets | null = null;

  /** Share of trips made by car (set from the transit lines each frame by the game). */
  carShare = 1;
  /** Phase 6, AL (set by the game): share of walkers who ride a bike (cycle lanes raise it), and vans wanted. */
  cycleShare = CYCLIST_SHARE;
  vanTarget = 0;
  /** Road tiles in front of shops and of depots (vans' goals). */
  private shopTiles: number[] = [];
  private depotTiles: number[] = [];

  congestion(): number {
    if (!this.roadTiles.length) return 0;
    let busy = 0;
    for (const i of this.roadTiles) if (this.density[i] >= 60) busy++;
    return busy / this.roadTiles.length;
  }

  targets(): { cars: number; walkers: number; buses: number; cyclists: number; vans: number } {
    if (this.roadTiles.length < 2) return { cars: 0, walkers: 0, buses: 0, cyclists: 0, vans: 0 };
    const s = this.city.stats();
    const caps = AGENT_CAPS[this.quality];
    // A few walkers and cars even in an empty town, so new roads feel alive.
    const walkers = Math.min(caps.pedestrians, Math.round(8 + s.residents * PEDESTRIANS_PER_RESIDENT + s.visitors * 0.2));
    // Transit riders and a congestion charge take trips off the roads (phase 4, S).
    const cars = Math.min(caps.cars, Math.round((4 + s.buildings * CARS_PER_BUILDING) * this.carShare), Math.floor(this.roadTiles.length * 0.6));
    const buses = this.stopTiles.length >= 2 ? Math.min(MAX_BUSES, this.stopTiles.length) : 0;
    const cyclists = Math.round(walkers * Math.min(0.5, Math.max(0, this.cycleShare)));
    const vans = this.shopTiles.length ? Math.min(Math.round(this.vanTarget), Math.ceil(caps.cars / 6), Math.floor(this.roadTiles.length * 0.1)) : 0;
    return { cars, walkers: walkers - cyclists, buses, cyclists, vans };
  }

  count(kind: number): number {
    let n = 0;
    for (const a of this.agents) if (a.kind === kind) n++;
    return n;
  }

  update(dt: number): void {
    if (this.city.roadsRevision !== this.seenRoadsRevision) this.onRoadsChanged();
    if (this.city.buildingsRevision !== this.seenBuildings) this.findStops();
    this.balance();
    // Congestion: vehicles sharing a tile and direction slow each other down.
    const occ = this.occupancy;
    occ.clear();
    for (const a of this.agents) {
      if (a.kind !== CAR && a.kind !== BUS && a.kind !== VAN) continue;
      const k = (a.tz * this.city.size + a.tx) * 4 + a.outDir;
      occ.set(k, (occ.get(k) ?? 0) + (a.kind === BUS ? 2 : 1));
    }
    for (let i = this.agents.length - 1; i >= 0; i--) {
      if (!this.step(this.agents[i], dt)) this.agents.splice(i, 1);
    }
    this.densityTimer -= dt;
    if (this.densityTimer <= 0) {
      this.densityTimer = 0.5;
      const per = new Map<number, number>();
      for (const [k, n] of occ) per.set(k >> 2, (per.get(k >> 2) ?? 0) + n);
      for (const i of this.roadTiles) {
        const target = Math.min(255, (per.get(i) ?? 0) * 30 * (this.streets ? this.streets.weight(i) : 1));
        this.density[i] = Math.round(this.density[i] * 0.8 + target * 0.2);
      }
    }
  }

  private findStops(): void {
    this.seenBuildings = this.city.buildingsRevision;
    const c = this.city;
    this.stopTiles = [];
    this.shopTiles = [];
    this.depotTiles = [];
    for (const b of c.buildings.values()) {
      const shop = CATALOG[b.kind].category === "shops", depot = DEPOT_KINDS.has(b.kind);
      if (b.kind !== "busstop" && !shop && !depot) continue;
      let found = -1;
      for (let dz = -1; dz <= b.d && found < 0; dz++)
        for (let dx = -1; dx <= b.w && found < 0; dx++) {
          const inside = dx >= 0 && dz >= 0 && dx < b.w && dz < b.d;
          const corner = (dx < 0 || dx >= b.w) && (dz < 0 || dz >= b.d);
          if (inside || corner) continue;
          if (c.isRoad(b.x + dx, b.z + dz)) found = c.index(b.x + dx, b.z + dz);
        }
      if (found < 0) continue;
      if (b.kind === "busstop") this.stopTiles.push(found);
      else if (shop) this.shopTiles.push(found);
      else this.depotTiles.push(found);
    }
    // Buses heading for a stop that has gone pick another; vans too.
    for (const a of this.agents) if (a.kind === BUS && a.goal !== undefined && !this.stopTiles.includes(a.goal)) this.nextLeg(a);
    for (const a of this.agents) if (a.kind === VAN && a.goal !== undefined && !this.shopTiles.includes(a.goal) && !this.depotTiles.includes(a.goal)) this.nextLeg(a);
  }

  /** Shortest road route (as directions) from the agent's next tile to the goal tile, or null. */
  private routeTo(fromX: number, fromZ: number, goal: number): number[] | null {
    const c = this.city;
    const size = c.size;
    const start = fromZ * size + fromX;
    if (start === goal) return [];
    const prev = new Int32Array(size * size).fill(-1);
    prev[start] = start;
    const queue = [start];
    for (let h = 0; h < queue.length; h++) {
      const i = queue[h];
      if (i === goal) break;
      const x = i % size, z = (i - x) / size;
      for (let d = 0; d < 4; d++) {
        const [dx, dz] = NEIGHBOURS[d];
        if (!c.isRoad(x + dx, z + dz)) continue;
        const j = (z + dz) * size + x + dx;
        if (prev[j] >= 0) continue;
        prev[j] = i;
        queue.push(j);
      }
    }
    if (prev[goal] < 0) return null;
    const dirs: number[] = [];
    for (let i = goal; i !== start; i = prev[i]) {
      const p = prev[i];
      const dx = (i % size) - (p % size), dz = Math.floor(i / size) - Math.floor(p / size);
      dirs.push(NEIGHBOURS.findIndex(([a, b]) => a === dx && b === dz));
    }
    return dirs.reverse();
  }

  /** Pick the next stop (a different one, reachable) and plan the way there from the tile after this one. */
  private nextLeg(a: Agent): void {
    // A van goes from a depot to a shop and back (without depots, from shop to shop: goods arriving by road).
    if (a.kind === VAN) a.loaded = !a.loaded;
    const stops = a.kind === VAN ? (a.loaded || !this.depotTiles.length ? this.shopTiles : this.depotTiles) : this.stopTiles;
    a.route = undefined;
    a.goal = undefined;
    if (stops.length < (a.kind === VAN ? 1 : 2)) return;
    const [dx, dz] = NEIGHBOURS[a.outDir];
    const nx = a.tx + dx, nz = a.tz + dz;
    if (!this.city.isRoad(nx, nz)) return;
    for (let k = 0; k < 4; k++) {
      const g = stops[this.rng.int(stops.length)];
      if (g === a.tz * this.city.size + a.tx) continue;
      const r = this.routeTo(nx, nz, g);
      if (r) {
        a.route = r;
        a.goal = g;
        return;
      }
    }
  }

  private onRoadsChanged(): void {
    this.seenRoadsRevision = this.city.roadsRevision;
    this.roadTiles = [];
    const { roads } = this.city;
    for (let i = 0; i < roads.length; i++) if (roads[i]) this.roadTiles.push(i);
    // Anyone standing on a road that has gone disappears.
    for (let i = this.agents.length - 1; i >= 0; i--) {
      const a = this.agents[i];
      if (!this.city.isRoad(a.tx, a.tz)) this.agents.splice(i, 1);
    }
  }

  private balance(): void {
    const target = this.targets();
    const want = [target.cars, target.walkers, target.buses, target.cyclists, target.vans];
    const have = [0, 0, 0, 0, 0];
    for (const a of this.agents) have[a.kind]++;
    for (let k = 0; k < 5; k++) for (let i = 0; i < Math.min(60, want[k] - have[k]); i++) this.spawn(k);
    const extra = have.map((h, k) => h - want[k]);
    for (let i = this.agents.length - 1; i >= 0 && extra.some((e) => e > 0); i--) {
      const k = this.agents[i].kind;
      if (extra[k] > 0) {
        this.agents.splice(i, 1);
        extra[k]--;
      }
    }
  }

  private spawn(kind: number): void {
    if (!this.roadTiles.length) return;
    const size = this.city.size;
    const from = kind === BUS ? this.stopTiles : kind === VAN ? (this.depotTiles.length ? this.depotTiles : this.shopTiles) : [];
    const idx = from.length ? from[this.rng.int(from.length)] : this.roadTiles[this.rng.int(this.roadTiles.length)];
    const tx = idx % size;
    const tz = (idx - tx) / size;
    const mask = this.city.roadMask(tx, tz);
    const dirs = [0, 1, 2, 3].filter((d) => mask & (1 << d));
    const dir = dirs.length ? this.rng.pick(dirs) : this.rng.int(4);
    const side = DRIVE_ON_LEFT ? -1 : 1;
    const a: Agent = {
      kind,
      tx,
      tz,
      inDir: dir,
      outDir: dir,
      t: this.rng.next(),
      len: 1,
      speed:
        kind === CAR ? this.rng.range(CAR_SPEED[0], CAR_SPEED[1])
        : kind === BUS ? BUS_SPEED
        : kind === VAN ? VAN_SPEED
        : kind === CYCLIST ? this.rng.range(CYCLIST_SPEED[0], CYCLIST_SPEED[1])
        : this.rng.range(PEDESTRIAN_SPEED[0], PEDESTRIAN_SPEED[1]),
      lane: kind === CAR || kind === BUS || kind === VAN ? CAR_LANE_OFFSET * side : kind === CYCLIST ? CYCLIST_LANE * side : SIDEWALK_OFFSET * (this.rng.next() < 0.5 ? -1 : 1),
      look: this.rng.int(1 << 20),
      x: 0,
      z: 0,
      heading: 0,
    };
    a.outDir = this.chooseExit(a);
    a.len = this.curveLength(a);
    if (kind === BUS || kind === VAN) {
      a.t = 0.5;
      a.wait = this.rng.range(0, kind === VAN ? VAN_DWELL : BUS_DWELL);
      this.nextLeg(a);
    }
    this.place(a);
    this.agents.push(a);
  }

  /** Any connected exit except straight back, unless it is a dead end. Going straight is twice as likely. */
  private chooseExit(a: Agent): number {
    const mask = this.city.roadMask(a.tx, a.tz);
    if (a.route && a.route.length) {
      const d = a.route.shift()!;
      if (mask & (1 << d)) return d;
      a.route = undefined; // the road changed: wander until the next stop is planned
    }
    const back = (a.inDir + 2) % 4;
    const options: { d: number; w: number }[] = [];
    const rules = this.streets;
    for (let d = 0; d < 4; d++) {
      if (d === back || !(mask & (1 << d))) continue;
      // One-way streets (phase 4, S2): cars keep to the direction; buses on a planned route are handled above.
      if (rules && a.kind === CAR && !rules.allows(a.tx, a.tz, d, a.tx + NEIGHBOURS[d][0], a.tz + NEIGHBOURS[d][1])) continue;
      options.push({ d, w: d === a.inDir ? 2 : 1 });
    }
    if (!options.length) return back;
    let total = 0;
    for (const o of options) total += o.w;
    let r = this.rng.next() * total;
    for (const o of options) {
      r -= o.w;
      if (r < 0) return o.d;
    }
    return options[0].d;
  }

  private controlPoints(a: Agent): [number, number, number, number, number, number] {
    const cx = a.tx + 0.5;
    const cz = a.tz + 0.5;
    const [ix, iz] = NEIGHBOURS[a.inDir];
    const [ox, oz] = NEIGHBOURS[a.outDir];
    const [irx, irz] = rightOf(a.inDir);
    const [orx, orz] = rightOf(a.outDir);
    const l = a.lane;
    const p0x = cx - ix * 0.5 + irx * l;
    const p0z = cz - iz * 0.5 + irz * l;
    const p2x = cx + ox * 0.5 + orx * l;
    const p2z = cz + oz * 0.5 + orz * l;
    let p1x: number;
    let p1z: number;
    if (a.inDir === a.outDir) {
      p1x = (p0x + p2x) / 2;
      p1z = (p0z + p2z) / 2;
    } else if ((a.inDir + 2) % 4 === a.outDir) {
      p1x = cx + ix * 0.35;
      p1z = cz + iz * 0.35;
    } else {
      p1x = cx + (irx + orx) * l;
      p1z = cz + (irz + orz) * l;
    }
    return [p0x, p0z, p1x, p1z, p2x, p2z];
  }

  private curveLength(a: Agent): number {
    const [p0x, p0z, p1x, p1z, p2x, p2z] = this.controlPoints(a);
    const chord = Math.hypot(p2x - p0x, p2z - p0z);
    const poly = Math.hypot(p1x - p0x, p1z - p0z) + Math.hypot(p2x - p1x, p2z - p1z);
    return Math.max(0.2, (chord + poly) / 2);
  }

  private place(a: Agent): void {
    const [p0x, p0z, p1x, p1z, p2x, p2z] = this.controlPoints(a);
    const t = a.t;
    const u = 1 - t;
    a.x = u * u * p0x + 2 * u * t * p1x + t * t * p2x;
    a.z = u * u * p0z + 2 * u * t * p1z + t * t * p2z;
    const dx = 2 * u * (p1x - p0x) + 2 * t * (p2x - p1x);
    const dz = 2 * u * (p1z - p0z) + 2 * t * (p2z - p1z);
    if (dx * dx + dz * dz > 1e-8) a.heading = Math.atan2(dx, dz);
  }

  /** Advance one agent. Returns false if it should disappear. */
  private step(a: Agent, dt: number): boolean {
    if (a.wait && a.wait > 0) {
      a.wait -= dt;
      if (a.wait <= 0) this.nextLeg(a);
      return true;
    }
    let speed = a.speed;
    const vehicle = a.kind === CAR || a.kind === BUS || a.kind === VAN;
    if (vehicle) {
      const n = this.occupancy.get((a.tz * this.city.size + a.tx) * 4 + a.outDir) ?? 1;
      if (n > 1) speed /= 1 + 0.35 * (n - 1);
    }
    if (vehicle || a.kind === CYCLIST) {
      // Wait before a level crossing while a train passes.
      const [dx, dz] = NEIGHBOURS[a.outDir];
      if (this.closed.size && a.t > 0.55 && this.closed.has((a.tz + dz) * this.city.size + a.tx + dx) && !this.closed.has(a.tz * this.city.size + a.tx)) speed = 0;
    }
    const before = a.t;
    a.t += (speed * dt) / a.len;
    if ((a.kind === BUS || a.kind === VAN) && a.goal === a.tz * this.city.size + a.tx && before < 0.5 && a.t >= 0.5) {
      // At the stop (a van at its shop or depot): halt mid-tile and wait.
      a.t = 0.5;
      a.wait = a.kind === VAN ? VAN_DWELL : BUS_DWELL;
      a.route = undefined;
      this.place(a);
      return true;
    }
    let guard = 0;
    while (a.t >= 1 && guard++ < 8) {
      const over = (a.t - 1) * a.len;
      const [dx, dz] = NEIGHBOURS[a.outDir];
      a.tx += dx;
      a.tz += dz;
      if (!this.city.isRoad(a.tx, a.tz)) return false;
      a.inDir = a.outDir;
      a.outDir = this.chooseExit(a);
      a.len = this.curveLength(a);
      a.t = over / a.len;
    }
    this.place(a);
    return true;
  }

  clear(): void {
    this.agents.length = 0;
    this.seenRoadsRevision = -1;
    this.seenBuildings = -1;
    this.density.fill(0);
  }
}
