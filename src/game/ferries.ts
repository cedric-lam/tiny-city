// Ferries (phase 3, F2; routing redone in phase 4, L4): with two or more piers on the same water, each pier
// sends a ferry to the next pier it can reach, waits, then returns. Routes keep to open water (A* costed by
// distance to the bank, under bridges too), are straightened where the water is wide and have no length
// limit: long routes cruise faster so a trip stays near TRIP_TIME seconds.
// Not saved: ferries start again from their piers after a load.
import type { City } from "./city";
import { NEIGHBOURS, isWater } from "./terrain";

export interface Boat {
  x: number;
  z: number;
  heading: number;
}

export interface Route {
  /** Points from dock to dock, at most one tile apart. */
  pts: [number, number][];
  /** Distance along the route at each point. */
  cum: number[];
  /** Length in tiles. */
  len: number;
}

interface Ferry {
  route: Route;
  speed: number;
  s: number;
  dir: 1 | -1;
  wait: number;
  /** The piers at each end (building ids), and the game minute of the next departure (timetabled ferries). */
  from: number;
  to: number;
  departAt?: number;
  atPier: boolean;
}

/** Ferries run from 06:00 to 22:00 (phase 6, AL). */
export const FERRY_FIRST = 6 * 60;
export const FERRY_LAST = 22 * 60;
/** The next departure at or after game minute `now` (absolute), every `headway` minutes in service hours. */
export function nextDeparture(now: number, headway: number): number {
  const day = Math.floor(now / 1440), m = now - day * 1440;
  let slot = Math.ceil(m / headway) * headway;
  if (slot < FERRY_FIRST) slot = FERRY_FIRST;
  if (slot > FERRY_LAST) return (day + 1) * 1440 + FERRY_FIRST;
  return day * 1440 + slot;
}

const SPEED = 1.6;
const DWELL = 6;
const MAX_FERRIES = 8;
/** A trip should not take much longer than this (seconds); long routes cruise faster. */
const TRIP_TIME = 75;
/** Shore distances are counted up to this many tiles. */
const OPEN_WATER = 4;
/** Extra cost per tile by distance to the shore (index = tiles from land): boats keep to open water. */
const SHORE_COST = [0, 4, 1.2, 0.35, 0];
const DIAG = Math.SQRT2;

/** Tiles from each water tile to the nearest land tile (1 = beside land), capped at OPEN_WATER; 0 on land. */
export function shoreDistance(city: City): Uint8Array {
  const size = city.size;
  const tiles = city.terrain.tiles;
  const dist = new Uint8Array(size * size);
  let frontier: number[] = [];
  for (let i = 0; i < tiles.length; i++) {
    if (!isWater(tiles[i])) continue;
    const x = i % size, z = (i - x) / size;
    let shore = false;
    for (const [dx, dz] of NEIGHBOURS) {
      const nx = x + dx, nz = z + dz;
      if (nx >= 0 && nz >= 0 && nx < size && nz < size && !isWater(tiles[nz * size + nx])) shore = true;
    }
    if (shore) {
      dist[i] = 1;
      frontier.push(i);
    }
  }
  for (let d = 2; d <= OPEN_WATER && frontier.length; d++) {
    const next: number[] = [];
    for (const i of frontier) {
      const x = i % size, z = (i - x) / size;
      for (const [dx, dz] of NEIGHBOURS) {
        const nx = x + dx, nz = z + dz;
        if (nx < 0 || nz < 0 || nx >= size || nz >= size) continue;
        const j = nz * size + nx;
        if (dist[j] || !isWater(tiles[j])) continue;
        dist[j] = d;
        next.push(j);
      }
    }
    frontier = next;
  }
  for (let i = 0; i < tiles.length; i++) if (isWater(tiles[i]) && !dist[i]) dist[i] = OPEN_WATER;
  return dist;
}

/** Binary min-heap of tile indices keyed by a cost array. */
class Heap {
  private a: number[] = [];
  constructor(private key: Float64Array) {}
  get size(): number {
    return this.a.length;
  }
  push(i: number): void {
    const a = this.a, k = this.key;
    a.push(i);
    let n = a.length - 1;
    while (n > 0) {
      const p = (n - 1) >> 1;
      if (k[a[p]] <= k[a[n]]) break;
      [a[p], a[n]] = [a[n], a[p]];
      n = p;
    }
  }
  pop(): number {
    const a = this.a, k = this.key;
    const top = a[0];
    const last = a.pop() as number;
    if (a.length) {
      a[0] = last;
      let n = 0;
      for (;;) {
        const l = 2 * n + 1, r = l + 1;
        let m = n;
        if (l < a.length && k[a[l]] < k[a[m]]) m = l;
        if (r < a.length && k[a[r]] < k[a[m]]) m = r;
        if (m === n) break;
        [a[m], a[n]] = [a[n], a[m]];
        n = m;
      }
    }
    return top;
  }
}

const MOVES: readonly [number, number, number][] = [
  [0, -1, 1], [1, 0, 1], [0, 1, 1], [-1, 0, 1],
  [1, -1, DIAG], [1, 1, DIAG], [-1, 1, DIAG], [-1, -1, DIAG],
];

/**
 * Water route between two water tiles (A* over water, eight directions, no corner cutting), costed so boats
 * keep away from the banks where the water allows, then straightened and resampled to one point per tile of
 * travel. Null when the two are on different water.
 */
export function waterRoute(city: City, shore: Uint8Array, from: number, to: number): Route | null {
  const size = city.size;
  const tiles = city.terrain.tiles;
  const n = size * size;
  const g = new Float64Array(n).fill(Infinity);
  const f = new Float64Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const done = new Uint8Array(n);
  const tx = to % size, tz = (to - tx) / size;
  const h = (i: number): number => {
    const x = i % size, z = (i - x) / size;
    return Math.hypot(x - tx, z - tz);
  };
  const open = new Heap(f);
  g[from] = 0;
  f[from] = h(from);
  prev[from] = from;
  open.push(from);
  const water = (x: number, z: number): boolean => x >= 0 && z >= 0 && x < size && z < size && isWater(tiles[z * size + x]);
  while (open.size) {
    const i = open.pop();
    if (done[i]) continue;
    done[i] = 1;
    if (i === to) break;
    const x = i % size, z = (i - x) / size;
    for (const [dx, dz, step] of MOVES) {
      const nx = x + dx, nz = z + dz;
      if (!water(nx, nz)) continue;
      if (dx && dz && (!water(x + dx, z) || !water(x, z + dz))) continue;
      const j = nz * size + nx;
      if (done[j]) continue;
      // The docks themselves sit by the bank, so the shore cost does not apply to them.
      const cost = g[i] + step * (1 + (j === to ? 0 : SHORE_COST[shore[j]] ?? 0));
      if (cost >= g[j]) continue;
      g[j] = cost;
      f[j] = cost + h(j);
      prev[j] = i;
      open.push(j);
    }
  }
  if (prev[to] < 0) return null;
  const path: number[] = [];
  for (let i = to; i !== from; i = prev[i]) path.push(i);
  path.push(from);
  path.reverse();
  const raw = path.map((i) => [(i % size) + 0.5, Math.floor(i / size) + 0.5] as [number, number]);
  const depth = (x: number, z: number): number => {
    const tx2 = Math.floor(x), tz2 = Math.floor(z);
    return water(tx2, tz2) ? shore[tz2 * size + tx2] : 0;
  };
  return measured(resample(straighten(raw, depth), depth));
}

/**
 * Drop corners where a straight run stays on water at least as far from the bank as the path it replaces
 * (up to two tiles out), so open-water crossings are straight and narrow channels keep their bends.
 */
function straighten(raw: [number, number][], depth: (x: number, z: number) => number): [number, number][] {
  if (raw.length < 3) return raw;
  const out: [number, number][] = [raw[0]];
  let a = 0;
  while (a < raw.length - 1) {
    let b = a + 1;
    let need = 2;
    for (let c = a + 2; c < raw.length && c - a <= 40; c++) {
      // The path the run replaces sets how far out it must stay (points next to the ends do not count).
      if (c - 2 >= a + 2) need = Math.min(need, Math.max(1, depth(raw[c - 2][0], raw[c - 2][1])));
      const [ax, az] = raw[a], [cx, cz] = raw[c];
      const len = Math.hypot(cx - ax, cz - az);
      let ok = true;
      for (let t = 0.05; t < len && ok; t += 0.05) {
        // Next to the ends (the docks sit by the bank) one tile of water is enough.
        const want = Math.min(t, len - t) < 1.5 ? 1 : need;
        ok = depth(ax + ((cx - ax) * t) / len, az + ((cz - az) * t) / len) >= want;
      }
      if (!ok) break;
      b = c;
    }
    out.push(raw[b]);
    a = b;
  }
  return out;
}

/** True when the straight run from a to b stays on water (sampled every 0.05 tiles). */
function wet(a: [number, number], b: [number, number], depth: (x: number, z: number) => number): boolean {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  for (let t = 0; t <= len; t += 0.05) if (depth(a[0] + ((b[0] - a[0]) * t) / (len || 1), a[1] + ((b[1] - a[1]) * t) / (len || 1)) < 1) return false;
  return true;
}

/** Corner-rounded polyline resampled to about one point per tile, so the route length is its point count. */
function resample(pts: [number, number][], depth: (x: number, z: number) => number): [number, number][] {
  let p = pts;
  // One round of corner cutting (Chaikin) keeps the turns gentle; the ends stay at the docks, and a corner
  // is kept where cutting it would clip the bank.
  if (p.length > 2) {
    const q: [number, number][] = [p[0]];
    for (let i = 1; i < p.length - 1; i++) {
      const [ax, az] = p[i - 1], [bx, bz] = p[i], [cx, cz] = p[i + 1];
      const u: [number, number] = [bx * 0.75 + ax * 0.25, bz * 0.75 + az * 0.25];
      const v: [number, number] = [bx * 0.75 + cx * 0.25, bz * 0.75 + cz * 0.25];
      if (wet(u, v, depth)) q.push(u, v);
      else q.push(p[i]);
    }
    q.push(p[p.length - 1]);
    p = q;
  }
  // Split every run into pieces of at most one tile; the corners stay, so no chord cuts across the bank.
  const out: [number, number][] = [p[0]];
  for (let i = 0; i < p.length - 1; i++) {
    const [ax, az] = p[i], [bx, bz] = p[i + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az)));
    for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  return out;
}

/** Route with cumulative lengths, so a ferry's position is its distance travelled. */
function measured(pts: [number, number][]): Route {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, cum, len: cum[cum.length - 1] };
}

/** Point at distance s along a route. */
export function pointAt(r: Route, s: number): [number, number] {
  const q = Math.max(0, Math.min(r.len, s));
  let lo = 0, hi = r.cum.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (r.cum[m] <= q) lo = m;
    else hi = m;
  }
  const seg = r.cum[hi] - r.cum[lo] || 1;
  const t = (q - r.cum[lo]) / seg;
  const a = r.pts[lo], b = r.pts[hi];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

export class Ferries {
  ferries: Ferry[] = [];
  /** Phase 6, AL (set by the game): minutes between departures (0: shuttle as soon as loaded), and the game
   *  clock in absolute minutes. */
  headway = 0;
  now: () => number = () => 0;

  /** The timetable: each route's piers and its next departure (game minute), or null when shuttling. */
  timetable(): { from: number; to: number; len: number; next: number | null }[] {
    return this.ferries.map((f) => ({ from: f.from, to: f.to, len: Math.round(f.route.len), next: this.headway > 0 ? (f.atPier ? f.departAt ?? nextDeparture(this.now(), this.headway) : null) : null }));
  }
  readonly boats: Boat[] = [];
  /** Piers with no other pier on their water (shown when hovering a pier). */
  lonely = 0;
  /** Ids of piers that have a ferry route. */
  readonly linked = new Set<number>();
  private seen = "";
  private shore: Uint8Array | null = null;
  private shoreRev = -1;
  private routes = new Map<string, Route | null>();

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

  /** Route between two docks, cached until the terrain changes. */
  route(from: number, to: number): Route | null {
    if (this.shoreRev !== this.city.terrainRevision || !this.shore) {
      this.shore = shoreDistance(this.city);
      this.shoreRev = this.city.terrainRevision;
      this.routes.clear();
    }
    const key = from < to ? `${from}:${to}` : `${to}:${from}`;
    if (!this.routes.has(key)) {
      this.routes.set(key, waterRoute(this.city, this.shore, Math.min(from, to), Math.max(from, to)));
    }
    const r = this.routes.get(key) ?? null;
    if (!r || from < to) return r;
    return measured([...r.pts].reverse());
  }

  private rebuild(): void {
    const piers = [...this.city.buildings.values()].filter((b) => b.kind === "pier").sort((a, b) => a.id - b.id);
    const withDock = piers.map((p) => ({ id: p.id, dock: this.dock(p.id) })).filter((p) => p.dock >= 0);
    const docks = withDock.map((p) => p.dock);
    this.ferries = [];
    this.lonely = 0;
    this.linked.clear();
    for (let i = 0; i < docks.length; i++) {
      let served = false;
      for (let k = 1; k < docks.length; k++) {
        const to = docks[(i + k) % docks.length];
        if (to === docks[i]) continue;
        const r = this.route(docks[i], to);
        if (!r || r.len < 1) continue;
        served = true;
        if (this.ferries.length < MAX_FERRIES) this.ferries.push({ route: r, speed: Math.max(SPEED, r.len / TRIP_TIME), s: 0, dir: 1, wait: 2 + i, atPier: true, from: withDock[i].id, to: withDock[docks.indexOf(to)].id });
        break;
      }
      if (!served) this.lonely++;
      else this.linked.add(withDock[i].id);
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
      else if (this.headway > 0 && f.atPier && this.now() < (f.departAt ??= nextDeparture(this.now(), this.headway))) {
        // Timetabled (phase 6, AL): wait at the pier for the next departure.
      } else {
        f.atPier = false;
        f.departAt = undefined;
        f.s += f.dir * f.speed * step;
        if (f.s >= f.route.len || f.s <= 0) {
          f.s = Math.max(0, Math.min(f.route.len, f.s));
          f.dir = f.dir > 0 ? -1 : 1;
          f.wait = DWELL;
          f.atPier = true;
        }
      }
      const at = (q: number): [number, number] => pointAt(f.route, q);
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
