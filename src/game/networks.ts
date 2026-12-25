// Utility networks (phase 4, L3). Two modes, chosen in Settings:
// - "simple" (default, as before): power, water and waste reach every building; capacity from the plants decides
//   the share served, with the regional grid as a floor.
// - "detailed": power lines and water pipes are laid by hand. A building is connected when a line (or pipe) of a
//   network with a plant attached passes within REACH tiles of it. Each network shares its plants' capacity
//   among the buildings it serves; an overloaded network serves less, and power cuts and burst pipes become more
//   likely there (the troubles in civics.ts read the coverage). Waste is collected by truck routes: a recycling
//   centre serves the buildings within ROUTE tiles along the roads from it.
// Internet comes from Internet hubs (a radius service, like a school) in both modes; in detailed mode a hub
// needs power. Saved in `ext.networks`.
import { CATALOG } from "./catalog";
import type { Building, City, Result } from "./city";
import type { GameSystem } from "./game";
import { decodeRle, encodeRle } from "./save";
import { NEIGHBOURS, Tile, isWater } from "./terrain";

export const LINE_POWER = 1;
export const LINE_WATER = 2;
export type NetworkMode = "simple" | "detailed";
export const LINE_COST = { power: 20, water: 25 };
/** Upkeep per tile of line or pipe a day. */
export const LINE_UPKEEP = 0.05;
const REACH = 2;
const ROUTE = 45;
/** The regional grid still covers this share in detailed mode (casual players are never left in the dark). */
export const REGIONAL_FLOOR = 0.45;

export interface NetworkStat {
  kind: "power" | "water" | "waste";
  capacity: number;
  load: number;
  /** 0..1 of the load served. */
  served: number;
  buildings: number;
}

export class Networks implements GameSystem {
  readonly id = "networks";
  mode: NetworkMode = "simple";
  /** Bitmask per tile: LINE_POWER, LINE_WATER. */
  readonly lines: Uint8Array;
  revision = 0;
  /** Per building id: 0..1 served, per utility (detailed mode). */
  readonly served = { power: new Map<number, number>(), water: new Map<number, number>(), waste: new Map<number, number>() };
  stats: NetworkStat[] = [];
  /** Network component id per line tile, per kind (for the overlay); -1 none. */
  readonly component = { power: new Int32Array(0), water: new Int32Array(0) };
  /** Served share per component, per kind. */
  readonly componentServed = { power: [] as number[], water: [] as number[] };
  /** Road tiles reached by waste trucks (overlay). */
  readonly routes: Uint8Array;

  constructor(private city: City) {
    const n = city.size * city.size;
    this.lines = new Uint8Array(n);
    this.routes = new Uint8Array(n);
    this.component.power = new Int32Array(n).fill(-1);
    this.component.water = new Int32Array(n).fill(-1);
  }

  get lineTiles(): number {
    let n = 0;
    for (let i = 0; i < this.lines.length; i++) if (this.lines[i]) n += (this.lines[i] & 1) + ((this.lines[i] >> 1) & 1);
    return n;
  }

  /** Where a line of this kind may go: not on buildings or mountains; pipes not under water. */
  check(bit: number, path: [number, number][]): Result {
    const c = this.city;
    for (const [x, z] of path) {
      if (!c.inBounds(x, z)) return { ok: false, message: "The line runs off the edge of the map." };
      const t = c.tile(x, z);
      if (t === Tile.Mountain) return { ok: false, message: "Lines can't cross the mountains." };
      if (bit === LINE_WATER && isWater(t) && !c.roads[c.index(x, z)]) return { ok: false, message: "Pipes can't go under water. Lay them along a bridge." };
      const b = c.buildingAt(x, z);
      if (b) return { ok: false, message: `${b.kind === "myhouse" ? "Your house" : CATALOG[b.kind].label} is in the way at ${x}, ${z}.` };
    }
    return { ok: true, message: "" };
  }

  costOf(bit: number, path: [number, number][]): number {
    let n = 0;
    for (const [x, z] of path) if (this.city.inBounds(x, z) && !(this.lines[this.city.index(x, z)] & bit)) n++;
    return n * (bit === LINE_POWER ? LINE_COST.power : LINE_COST.water);
  }

  lay(bit: number, path: [number, number][]): Result {
    const check = this.check(bit, path);
    if (!check.ok) return check;
    let added = 0;
    for (const [x, z] of path) {
      const i = this.city.index(x, z);
      if (this.lines[i] & bit) continue;
      this.lines[i] |= bit;
      added++;
    }
    if (added) this.revision++;
    const what = bit === LINE_POWER ? "power line" : "water pipe";
    return { ok: true, message: added ? `${added} tiles of ${what} laid.` : `That ${what} is already there.` };
  }

  /** Clear lines and pipes in a rectangle. Returns tiles cleared. */
  clearArea(ax: number, az: number, bx: number, bz: number): number {
    const c = this.city;
    let n = 0;
    for (let z = Math.max(0, Math.min(az, bz)); z <= Math.min(c.size - 1, Math.max(az, bz)); z++)
      for (let x = Math.max(0, Math.min(ax, bx)); x <= Math.min(c.size - 1, Math.max(ax, bx)); x++) {
        const i = c.index(x, z);
        if (this.lines[i]) {
          this.lines[i] = 0;
          n++;
        }
      }
    if (n) this.revision++;
    return n;
  }

  /** Lines under a new building are removed (it was placed over them). */
  clearUnder(b: Building): void {
    for (let dz = 0; dz < b.d; dz++) for (let dx = 0; dx < b.w; dx++) {
      const i = this.city.index(b.x + dx, b.z + dz);
      if (this.lines[i]) {
        this.lines[i] = 0;
        this.revision++;
      }
    }
  }

  /** Flood-fill the lines of one kind; give each component its plants, buildings and share served. */
  private solveLines(kind: "power" | "water", bit: number): void {
    const c = this.city;
    const s = c.size;
    const comp = this.component[kind];
    comp.fill(-1);
    const served = this.served[kind];
    served.clear();
    const caps: number[] = [];
    let id = 0;
    for (let i = 0; i < this.lines.length; i++) {
      if (!(this.lines[i] & bit) || comp[i] >= 0) continue;
      const stack = [i];
      comp[i] = id;
      while (stack.length) {
        const j = stack.pop()!;
        const x = j % s, z = (j - x) / s;
        for (const [dx, dz] of NEIGHBOURS) {
          const nx = x + dx, nz = z + dz;
          if (nx < 0 || nz < 0 || nx >= s || nz >= s) continue;
          const k = nz * s + nx;
          if (comp[k] >= 0 || !(this.lines[k] & bit)) continue;
          comp[k] = id;
          stack.push(k);
        }
      }
      caps.push(0);
      id++;
    }
    const loads = new Array(id).fill(0);
    const members: Building[][] = Array.from({ length: id }, () => []);
    const near = (b: Building, r: number): number => {
      for (let dz = -r; dz < b.d + r; dz++)
        for (let dx = -r; dx < b.w + r; dx++) {
          const x = b.x + dx, z = b.z + dz;
          if (x < 0 || z < 0 || x >= s || z >= s) continue;
          const k = comp[z * s + x];
          if (k >= 0) return k;
        }
      return -1;
    };
    for (const b of c.buildings.values()) {
      const spec = CATALOG[b.kind];
      const k = near(b, spec.service?.type === kind ? 1 : REACH);
      if (k < 0) continue;
      if (spec.service?.type === kind) caps[k] += spec.service.capacity ?? 0;
      else {
        loads[k] += spec.residents + spec.jobs;
        members[k].push(b);
      }
    }
    const share: number[] = [];
    for (let k = 0; k < id; k++) {
      share[k] = loads[k] ? Math.min(1, caps[k] / loads[k]) : caps[k] ? 1 : 0;
      for (const b of members[k]) served.set(b.id, share[k]);
      const stat = { kind, capacity: caps[k], load: loads[k], served: share[k], buildings: members[k].length };
      if (stat.capacity || stat.buildings) this.stats.push(stat);
    }
    this.componentServed[kind] = share;
  }

  /** Waste trucks: breadth-first along roads from each recycling centre, up to ROUTE tiles. */
  private solveWaste(): void {
    const c = this.city;
    const s = c.size;
    this.routes.fill(0);
    const served = this.served.waste;
    served.clear();
    const dist = new Int32Array(s * s).fill(-1);
    const q: number[] = [];
    let cap = 0;
    for (const b of c.buildings.values()) {
      if (b.kind !== "recycling") continue;
      cap += CATALOG.recycling.service?.capacity ?? 0;
      for (let dz = -1; dz <= b.d; dz++) for (let dx = -1; dx <= b.w; dx++) {
        const x = b.x + dx, z = b.z + dz;
        if (c.isRoad(x, z) && dist[z * s + x] < 0) {
          dist[z * s + x] = 0;
          q.push(z * s + x);
        }
      }
    }
    for (let h = 0; h < q.length; h++) {
      const i = q[h];
      this.routes[i] = 1;
      if (dist[i] >= ROUTE) continue;
      const x = i % s, z = (i - x) / s;
      for (const [dx, dz] of NEIGHBOURS) {
        const nx = x + dx, nz = z + dz;
        if (!c.isRoad(nx, nz)) continue;
        const k = nz * s + nx;
        if (dist[k] >= 0) continue;
        dist[k] = dist[i] + 1;
        q.push(k);
      }
    }
    const members: Building[] = [];
    let load = 0;
    for (const b of c.buildings.values()) {
      if (b.kind === "recycling") continue;
      let reached = false;
      for (let dz = -1; dz <= b.d && !reached; dz++) for (let dx = -1; dx <= b.w && !reached; dx++) {
        const x = b.x + dx, z = b.z + dz;
        if (x >= 0 && z >= 0 && x < s && z < s && this.routes[z * s + x]) reached = true;
      }
      if (!reached) continue;
      members.push(b);
      const spec = CATALOG[b.kind];
      load += spec.residents + spec.jobs;
    }
    const share = load ? Math.min(1, cap / load) : 0;
    for (const b of members) served.set(b.id, share);
    if (cap || members.length) this.stats.push({ kind: "waste", capacity: cap, load, served: share, buildings: members.length });
  }

  /** Called by the simulation in detailed mode: per-building service shares for power, water and waste. */
  solve(): void {
    this.stats = [];
    this.solveLines("power", LINE_POWER);
    this.solveLines("water", LINE_WATER);
    this.solveWaste();
  }

  /** The share of a building's need met (detailed mode), with the regional floor. */
  share(kind: "power" | "water" | "waste", id: number): number {
    return REGIONAL_FLOOR + (this.served[kind].get(id) ?? 0) * (1 - REGIONAL_FLOOR);
  }

  save(): unknown {
    const any = this.lines.some((v) => v !== 0);
    if (this.mode === "simple" && !any) return null;
    return { mode: this.mode, ...(any ? { lines: encodeRle(this.lines) } : {}) };
  }

  load(data: unknown): void {
    this.reset();
    const d = data as { mode?: unknown; lines?: unknown } | null;
    if (!d || typeof d !== "object") return;
    this.mode = d.mode === "detailed" ? "detailed" : "simple";
    const lines = d.lines !== undefined ? decodeRle(d.lines, this.lines.length, 3) : null;
    if (lines) this.lines.set(lines);
    this.revision++;
  }

  reset(): void {
    this.mode = "simple";
    this.lines.fill(0);
    this.routes.fill(0);
    this.stats = [];
    for (const m of Object.values(this.served)) m.clear();
    this.revision++;
  }
}
