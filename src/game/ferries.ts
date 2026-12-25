// Ferries (phase 3, F2): with two or more piers on the same water, each pier sends a ferry to the next pier it
// can reach, along a water route (breadth-first over water tiles, under bridges too), waits, then returns.
// Not saved: ferries start again from their piers after a load.
import type { City } from "./city";
import { NEIGHBOURS, isWater } from "./terrain";

export interface Boat {
  x: number;
  z: number;
  heading: number;
}

interface Route {
  /** Tile centres from dock to dock. */
  pts: [number, number][];
  len: number;
}

interface Ferry {
  route: Route;
  s: number;
  dir: 1 | -1;
  wait: number;
}

const SPEED = 1.6;
const DWELL = 6;
const MAX_FERRIES = 8;
/** Routes longer than this (tiles) are not served. */
const MAX_ROUTE = 600;

export class Ferries {
  ferries: Ferry[] = [];
  readonly boats: Boat[] = [];
  private seen = "";

  constructor(private city: City) {}

  get count(): number {
    return this.ferries.length;
  }

  /** The water tile a pier docks at (first water tile beside its footprint). */
  dock(id: number): number {
    const c = this.city;
    const b = c.buildings.get(id);
    if (!b) return -1;
    for (let dz = -1; dz <= b.d; dz++)
      for (let dx = -1; dx <= b.w; dx++) {
        const edge = dx < 0 || dx >= b.w || dz < 0 || dz >= b.d;
        const x = b.x + dx, z = b.z + dz;
        if (edge && c.inBounds(x, z) && isWater(c.tile(x, z))) return c.index(x, z);
      }
    return -1;
  }

  private route(from: number, to: number): Route | null {
    const c = this.city;
    const size = c.size;
    const prev = new Int32Array(size * size).fill(-1);
    prev[from] = from;
    const q = [from];
    for (let h = 0; h < q.length && prev[to] < 0; h++) {
      const i = q[h];
      const x = i % size, z = (i - x) / size;
      for (const [dx, dz] of NEIGHBOURS) {
        const nx = x + dx, nz = z + dz;
        if (nx < 0 || nz < 0 || nx >= size || nz >= size) continue;
        const j = nz * size + nx;
        if (prev[j] >= 0 || !isWater(c.terrain.tiles[j])) continue;
        prev[j] = i;
        q.push(j);
      }
    }
    if (prev[to] < 0) return null;
    const tiles: number[] = [];
    for (let i = to; i !== from; i = prev[i]) tiles.push(i);
    tiles.push(from);
    tiles.reverse();
    if (tiles.length > MAX_ROUTE) return null;
    // Smooth the staircase a little: average each point with its neighbours.
    const raw = tiles.map((i) => [(i % size) + 0.5, Math.floor(i / size) + 0.5] as [number, number]);
    const pts = raw.map((p, k) => {
      if (k === 0 || k === raw.length - 1) return p;
      return [(raw[k - 1][0] + 2 * p[0] + raw[k + 1][0]) / 4, (raw[k - 1][1] + 2 * p[1] + raw[k + 1][1]) / 4] as [number, number];
    });
    return { pts, len: pts.length - 1 };
  }

  private rebuild(): void {
    const piers = [...this.city.buildings.values()].filter((b) => b.kind === "pier").sort((a, b) => a.id - b.id);
    const docks = piers.map((p) => this.dock(p.id)).filter((d) => d >= 0);
    this.ferries = [];
    if (docks.length < 2) return;
    for (let i = 0; i < docks.length && this.ferries.length < MAX_FERRIES; i++) {
      for (let k = 1; k < docks.length; k++) {
        const to = docks[(i + k) % docks.length];
        if (to === docks[i]) continue;
        const r = this.route(docks[i], to);
        if (!r || r.len < 1) continue;
        this.ferries.push({ route: r, s: 0, dir: 1, wait: 2 + i });
        break;
      }
    }
  }

  update(dt: number): void {
    const key = `${this.city.buildingsRevision}:${this.city.terrainRevision}`;
    if (key !== this.seen) {
      this.seen = key;
      this.rebuild();
    }
    this.boats.length = 0;
    const step = Math.min(dt, 0.1);
    for (const f of this.ferries) {
      if (f.wait > 0) f.wait -= step;
      else {
        f.s += f.dir * SPEED * step;
        if (f.s >= f.route.len || f.s <= 0) {
          f.s = Math.max(0, Math.min(f.route.len, f.s));
          f.dir = f.dir > 0 ? -1 : 1;
          f.wait = DWELL;
        }
      }
      const at = (q: number): [number, number] => {
        const k = Math.max(0, Math.min(f.route.len, q));
        const i = Math.min(f.route.len - 1, Math.floor(k)), t = k - i;
        const a = f.route.pts[i], b = f.route.pts[i + 1];
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      };
      const [x, z] = at(f.s);
      const [ax, az] = at(f.s + f.dir * 0.6);
      const [bx, bz] = at(f.s - f.dir * 0.6);
      this.boats.push({ x, z, heading: Math.atan2(ax - bx, az - bz) });
    }
  }

  clear(): void {
    this.ferries = [];
    this.boats.length = 0;
    this.seen = "";
  }
}
