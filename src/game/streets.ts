// Street rules (phase 4, S2): one-way streets, signals and roundabouts at junctions, and roadworks. Cars do not
// enter a one-way tile against its direction (buses on their routes may: contraflow lanes). A roundabout keeps
// a junction flowing (its congestion counts 40 % less), signals 20 % less. During the "roadworks" incident three
// road tiles get cones and count 50 % more. Pure logic on two per-tile layers kept on the city; saved in
// `ext.streets` as run-length layers.
import type { City } from "./city";
import type { GameSystem } from "./game";
import { hash2 } from "./rng";
import { decodeRle, packRle } from "./save";

export const JUNCTION_NONE = 0;
export const JUNCTION_SIGNALS = 1;
export const JUNCTION_ROUNDABOUT = 2;

export class Streets implements GameSystem {
  readonly id = "streets";
  /** Per tile: 0 two-way, 1..4 one-way in direction 0..3 (north, east, south, west). */
  readonly oneWay: Uint8Array;
  readonly junction: Uint8Array;
  /** Road tiles under roadworks today. */
  works: number[] = [];
  /** Phase 6, AL: painted cycle lanes (1 per road tile), and tiles the mobility system marks: incidents (count
   *  three times) and planned maintenance (half as much again, unless it is done at night). */
  readonly cycle: Uint8Array;
  incidents: number[] = [];
  maintenance: number[] = [];
  nightWorks = false;
  revision = 0;

  constructor(private city: City) {
    const n = city.size * city.size;
    this.oneWay = new Uint8Array(n);
    this.junction = new Uint8Array(n);
    this.cycle = new Uint8Array(n);
  }

  /** Paint or remove a cycle lane along the whole straight street through a tile (up to its junctions). */
  toggleCycle(x: number, z: number): { ok: boolean; message: string; tiles: number } {
    const c = this.city;
    if (!c.inBounds(x, z) || !c.isRoad(x, z)) return { ok: false, message: "Click a road to paint a cycle lane along it.", tiles: 0 };
    const m = c.roadMask(x, z);
    const ns = (m & 1) || (m & 4), ew = (m & 2) || (m & 8);
    const on = this.cycle[c.index(x, z)] ? 0 : 1;
    const run: number[] = [c.index(x, z)];
    // Walk both ways along the street while the next tile is road and this one is not a junction.
    const dirs = ew && !ns ? [[1, 0], [-1, 0]] : ns && !ew ? [[0, 1], [0, -1]] : [];
    for (const [dx, dz] of dirs)
      for (let k = 1; k < 64; k++) {
        const nx = x + dx * k, nz = z + dz * k;
        if (!c.inBounds(nx, nz) || !c.isRoad(nx, nz)) break;
        run.push(c.index(nx, nz));
        const mm = c.roadMask(nx, nz);
        if (((mm & 1) || (mm & 4)) && ((mm & 2) || (mm & 8))) break;
      }
    for (const i of run) this.cycle[i] = on;
    this.revision++;
    return { ok: true, message: on ? `Cycle lane painted along ${run.length} road tiles.` : `Cycle lane removed from ${run.length} road tiles.`, tiles: on ? run.length : 0 };
  }

  /** Share of road tiles with a cycle lane. */
  cycleCoverage(): number {
    let roads = 0, lanes = 0;
    const r = this.city.roads;
    for (let i = 0; i < r.length; i++) if (r[i]) {
      roads++;
      if (this.cycle[i]) lanes++;
    }
    return roads ? lanes / roads : 0;
  }

  /** Cycle a straight road tile: two-way, one way, the other way, two-way. */
  toggleOneWay(x: number, z: number): { ok: boolean; message: string } {
    const c = this.city;
    if (!c.inBounds(x, z) || !c.isRoad(x, z)) return { ok: false, message: "Click a road tile to make it one-way." };
    const m = c.roadMask(x, z);
    const ns = (m & 1) || (m & 4), ew = (m & 2) || (m & 8);
    if (ns && ew) return { ok: false, message: "Junctions and corners cannot be one-way; click a straight piece of road." };
    const i = c.index(x, z);
    const [a, b] = ew ? [2, 4] : [3, 1]; // east then west, or south then north (stored as dir + 1)
    this.oneWay[i] = this.oneWay[i] === 0 ? a : this.oneWay[i] === a ? b : 0;
    this.revision++;
    return { ok: true, message: this.oneWay[i] ? "One-way street set (click again to turn it round or back)." : "Two-way street again." };
  }

  /** Cycle a junction: plain, signals, roundabout. */
  cycleJunction(x: number, z: number): { ok: boolean; message: string } {
    const c = this.city;
    if (!c.inBounds(x, z) || !c.isRoad(x, z)) return { ok: false, message: "Click a road junction." };
    const m = c.roadMask(x, z);
    let n = 0;
    for (let d = 0; d < 4; d++) if (m & (1 << d)) n++;
    if (n < 3) return { ok: false, message: "Signals and roundabouts go on junctions (three or four roads)." };
    const i = c.index(x, z);
    this.junction[i] = (this.junction[i] + 1) % 3;
    this.oneWay[i] = 0;
    this.revision++;
    return { ok: true, message: ["Plain junction.", "Traffic signals added.", "Roundabout built."][this.junction[i]] };
  }

  /** May a car leave tile (x, z) in direction d? */
  allows(x: number, z: number, d: number, nx: number, nz: number): boolean {
    const c = this.city;
    const here = this.oneWay[c.index(x, z)];
    if (here && (here - 1 + 2) % 4 === d) return false;
    if (!c.inBounds(nx, nz)) return true;
    const there = this.oneWay[c.index(nx, nz)];
    return !(there && (there - 1 + 2) % 4 === d);
  }

  /** How much a tile's traffic counts towards congestion. */
  weight(i: number): number {
    const j = this.junction[i];
    let w = j === JUNCTION_ROUNDABOUT ? 0.6 : j === JUNCTION_SIGNALS ? 0.8 : 1;
    if (this.works.includes(i)) w *= 1.5;
    if (this.incidents.includes(i)) w *= 3;
    if (!this.nightWorks && this.maintenance.includes(i)) w *= 1.5;
    return w;
  }

  /** Each morning: roadworks on three tiles when today's incident is roadworks. */
  daily(day: number, roadworks: boolean): void {
    const c = this.city;
    const before = this.works.join();
    this.works = [];
    if (roadworks) {
      const roads: number[] = [];
      for (let i = 0; i < c.roads.length; i++) if (c.roads[i]) roads.push(i);
      for (let k = 0; k < 3 && roads.length; k++) this.works.push(roads[Math.floor(hash2(day, k, 919) * roads.length)]);
    }
    if (this.works.join() !== before) this.revision++;
  }

  /** Roads removed: their rules go too. */
  tidy(): void {
    const c = this.city;
    let changed = false;
    for (let i = 0; i < c.roads.length; i++) {
      if (c.roads[i]) continue;
      if (this.oneWay[i] || this.junction[i] || this.cycle[i]) {
        this.oneWay[i] = this.junction[i] = this.cycle[i] = 0;
        changed = true;
      }
    }
    if (changed) this.revision++;
  }

  save(): unknown {
    return { oneWay: packRle(this.oneWay), junction: packRle(this.junction), cycle: packRle(this.cycle) };
  }

  load(data: unknown): void {
    this.reset();
    if (!data || typeof data !== "object") return;
    const d = data as Record<string, unknown>;
    const n = this.city.size * this.city.size;
    const ow = decodeRle(d.oneWay, n, 4), j = decodeRle(d.junction, n, 2);
    if (ow) this.oneWay.set(ow);
    if (j) this.junction.set(j);
    // Phase 6, AL: older saves have no cycle lanes.
    const cy = decodeRle(d.cycle, n, 1);
    if (cy) this.cycle.set(cy);
    this.revision++;
  }

  reset(): void {
    this.oneWay.fill(0);
    this.junction.fill(0);
    this.cycle.fill(0);
    this.works = [];
    this.incidents = [];
    this.maintenance = [];
    this.nightWorks = false;
    this.revision++;
  }
}
