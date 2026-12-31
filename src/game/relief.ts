// Hills and retaining walls (phase 4, L1). Every grass tile has a whole-number level (0 is the generated ground,
// up to MAX_LEVEL) and an optional retaining-wall flag. Tile corners are worked out from the levels:
// - a "held" tile (a building stands on it, it has a retaining wall, or it carries a road, path or rail that
//   would otherwise be too steep or twisted) is flat at its own level;
// - any other grass tile takes, at each corner, the average level of the touching grass tiles that are not held,
//   so level changes become smooth slopes, and a road crossing one becomes a ramp.
// Where two neighbouring tiles meet at different heights the view draws a wall (retaining wall or rock).
// Non-grass tiles (water, beach, mountains) keep the generated corner heights. With no levels and no walls the
// whole map is exactly the generated map, and every query takes a fast path.
import type { City } from "./city";
import { Tile } from "./terrain";

export const LEVEL_H = 0.4;
export const MAX_LEVEL = 10;
/** A road ramp may climb this much over one tile (half a level each side of a one-level step). */
const RAMP_MAX = LEVEL_H * 0.5 + 1e-4;
const EPS = 1e-4;

export class Relief {
  readonly elev: Uint8Array;
  readonly walls: Uint8Array;
  /** Bumped when levels or walls change. */
  revision = 0;
  /** Count of tiles with a level or a wall (0: fast path everywhere). */
  private marked = 0;
  /** Corner heights per tile (nw, ne, se, sw), valid inside `box` when `hasRelief`. */
  private corners: Float32Array;
  private held: Uint8Array;
  private seen = [-1, -1, -1, -1, -1];
  /** Tiles that may differ from the generated map: [x0, z0, x1, z1], inclusive. */
  box: [number, number, number, number] = [0, 0, -1, -1];

  constructor(private city: City) {
    const n = city.size * city.size;
    this.elev = new Uint8Array(n);
    this.walls = new Uint8Array(n);
    this.corners = new Float32Array(n * 4);
    this.held = new Uint8Array(n);
  }

  get hasRelief(): boolean {
    return this.marked > 0;
  }

  level(x: number, z: number): number {
    const c = this.city;
    return c.inBounds(x, z) ? this.elev[c.index(x, z)] : 0;
  }

  /** Recount after bulk changes (load, undo, edits). */
  changed(): void {
    let m = 0, x0 = Infinity, z0 = Infinity, x1 = -1, z1 = -1;
    const s = this.city.size;
    for (let i = 0; i < this.elev.length; i++) {
      if (!this.elev[i] && !this.walls[i]) continue;
      m++;
      const x = i % s, z = (i - x) / s;
      if (x < x0) x0 = x;
      if (z < z0) z0 = z;
      if (x > x1) x1 = x;
      if (z > z1) z1 = z;
    }
    this.marked = m;
    this.box = m ? [Math.max(0, x0 - 2), Math.max(0, z0 - 2), Math.min(s - 1, x1 + 2), Math.min(s - 1, z1 + 2)] : [0, 0, -1, -1];
    this.revision++;
    this.seen[0] = -1;
  }

  inBox(x: number, z: number): boolean {
    const b = this.box;
    return x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3];
  }

  private baseCorner(x: number, z: number, k: number): number {
    const w = this.city.size + 1;
    const h = this.city.terrain.heights;
    // k: 0 nw, 1 ne, 2 se, 3 sw.
    const cx = x + (k === 1 || k === 2 ? 1 : 0), cz = z + (k >= 2 ? 1 : 0);
    return h[cz * w + cx];
  }

  /** Recompute held tiles and corners inside the box when anything they depend on changed. */
  private ensure(): void {
    const c = this.city;
    const k = this.seen;
    if (k[0] === this.revision && k[1] === c.buildingsRevision && k[2] === c.roadsRevision && k[3] === c.waysRevision && k[4] === c.terrainRevision) return;
    k[0] = this.revision;
    k[1] = c.buildingsRevision;
    k[2] = c.roadsRevision;
    k[3] = c.waysRevision;
    k[4] = c.terrainRevision;
    if (!this.marked) return;
    const [x0, z0, x1, z1] = this.box;
    const s = c.size;
    const tiles = c.terrain.tiles;
    for (let z = z0; z <= z1; z++)
      for (let x = x0; x <= x1; x++) {
        const i = z * s + x;
        this.held[i] = tiles[i] === Tile.Grass && (c.occupancy[i] >= 0 || this.walls[i] === 1) ? 1 : 0;
      }
    for (let pass = 0; pass < 6; pass++) {
      this.computeCorners();
      let more = false;
      for (let z = z0; z <= z1; z++)
        for (let x = x0; x <= x1; x++) {
          const i = z * s + x;
          if (this.held[i] || tiles[i] !== Tile.Grass || (!c.roads[i] && !c.ways[i])) continue;
          if (!this.carriesWay(x, z)) {
            this.held[i] = 1;
            more = true;
          }
        }
      if (!more) break;
    }
  }

  private computeCorners(): void {
    const c = this.city;
    const [x0, z0, x1, z1] = this.box;
    const s = c.size;
    const tiles = c.terrain.tiles;
    const off: [number, number][][] = [
      [[-1, -1], [0, -1], [-1, 0], [0, 0]],
      [[0, -1], [1, -1], [0, 0], [1, 0]],
      [[0, 0], [1, 0], [0, 1], [1, 1]],
      [[-1, 0], [0, 0], [-1, 1], [0, 1]],
    ];
    for (let z = z0; z <= z1; z++)
      for (let x = x0; x <= x1; x++) {
        const i = z * s + x;
        const o = i * 4;
        if (tiles[i] !== Tile.Grass) {
          for (let k = 0; k < 4; k++) this.corners[o + k] = this.baseCorner(x, z, k);
          continue;
        }
        const own = this.elev[i] * LEVEL_H;
        if (this.held[i]) {
          this.corners[o] = this.corners[o + 1] = this.corners[o + 2] = this.corners[o + 3] = own;
          continue;
        }
        for (let k = 0; k < 4; k++) {
          let sum = 0, n = 0;
          for (const [dx, dz] of off[k]) {
            const tx = x + dx, tz = z + dz;
            if (tx < 0 || tz < 0 || tx >= s || tz >= s) continue;
            const j = tz * s + tx;
            if (tiles[j] !== Tile.Grass || (this.held[j] && j !== i)) continue;
            sum += this.elev[j] * LEVEL_H;
            n++;
          }
          this.corners[o + k] = n ? sum / n : own;
        }
      }
  }

  /** A road, path or rail tile works when it is flat or a straight ramp along the way it runs. */
  private carriesWay(x: number, z: number): boolean {
    const o = this.city.index(x, z) * 4;
    const [nw, ne, se, sw] = [this.corners[o], this.corners[o + 1], this.corners[o + 2], this.corners[o + 3]];
    if (Math.abs(nw - ne) < EPS && Math.abs(ne - se) < EPS && Math.abs(se - sw) < EPS) return true;
    const c = this.city;
    const mask = c.roads[c.index(x, z)] ? c.roadMask(x, z) : c.wayMask(x, z);
    const alongZ = (mask & 5) !== 0 && (mask & 10) === 0;
    const alongX = (mask & 10) !== 0 && (mask & 5) === 0;
    // Slope along z: north edge level, south edge level.
    if (alongZ && Math.abs(nw - ne) < EPS && Math.abs(sw - se) < EPS && Math.abs(nw - sw) <= RAMP_MAX) return true;
    if (alongX && Math.abs(nw - sw) < EPS && Math.abs(ne - se) < EPS && Math.abs(nw - ne) <= RAMP_MAX) return true;
    return false;
  }

  /** The four corner heights of a tile: nw, ne, se, sw. */
  tileCorners(x: number, z: number, out: number[] = [0, 0, 0, 0]): number[] {
    const c = this.city;
    if (!c.inBounds(x, z)) {
      out[0] = out[1] = out[2] = out[3] = 0;
      return out;
    }
    if (!this.marked || !this.inBox(x, z)) {
      for (let k = 0; k < 4; k++) out[k] = this.baseCorner(x, z, k);
      return out;
    }
    this.ensure();
    const o = c.index(x, z) * 4;
    out[0] = this.corners[o];
    out[1] = this.corners[o + 1];
    out[2] = this.corners[o + 2];
    out[3] = this.corners[o + 3];
    return out;
  }

  /** True when the tile is drawn flat at its own level (held). */
  isHeld(x: number, z: number): boolean {
    if (!this.marked || !this.inBox(x, z)) return false;
    this.ensure();
    return this.held[this.city.index(x, z)] === 1;
  }

  private tmp = [0, 0, 0, 0];

  /** Ground height inside tile (tx, tz) at fractions (fx, fz) 0..1 of the tile. */
  heightIn(tx: number, tz: number, fx: number, fz: number): number {
    if (!this.marked || !this.inBox(tx, tz)) {
      if (!this.marked && this.city.inBounds(tx, tz) && this.city.terrain.tiles[this.city.index(tx, tz)] === Tile.Grass) return 0;
    }
    const [nw, ne, se, sw] = this.tileCorners(tx, tz, this.tmp);
    const u = Math.min(1, Math.max(0, fx)), v = Math.min(1, Math.max(0, fz));
    return nw * (1 - u) * (1 - v) + ne * u * (1 - v) + se * u * v + sw * (1 - u) * v;
  }

  /** Ground height at a world point. */
  groundY(x: number, z: number): number {
    const tx = Math.floor(x), tz = Math.floor(z);
    return this.heightIn(tx, tz, x - tx, z - tz);
  }

  /**
   * Height of what stands on the ground: roads, rail, walkers, lamps. Only grass tiles lift; bridges and anything
   * over water or beach keep the generated heights of their own (0 for the deck).
   */
  surfaceY(x: number, z: number): number {
    const tx = Math.floor(x), tz = Math.floor(z);
    const c = this.city;
    // A hiking trail (a footpath, way 1, on a mountain tile; phase 4, V2) follows the mountain.
    if (c.inBounds(tx, tz)) {
      const i = c.index(tx, tz);
      if (c.terrain.tiles[i] === Tile.Mountain && c.ways[i] === 1 && !c.roads[i]) return this.heightIn(tx, tz, x - tx, z - tz);
    }
    if (!this.marked) return 0;
    if (!c.inBounds(tx, tz) || !this.inBox(tx, tz) || c.terrain.tiles[c.index(tx, tz)] !== Tile.Grass) return 0;
    return this.heightIn(tx, tz, x - tx, z - tz);
  }

  /** The same inside a given tile (for points on its edges). */
  surfaceIn(tx: number, tz: number, fx: number, fz: number): number {
    if (!this.marked) return 0;
    const c = this.city;
    if (!c.inBounds(tx, tz) || !this.inBox(tx, tz) || c.terrain.tiles[c.index(tx, tz)] !== Tile.Grass) return 0;
    return this.heightIn(tx, tz, fx, fz);
  }

  /** Height of a tile's own level (where buildings stand). */
  levelY(x: number, z: number): number {
    return this.level(x, z) * LEVEL_H;
  }

  /** Every tile in the box whose corners or walls may differ from the generated map (for the view). */
  forEachInBox(fn: (x: number, z: number) => void): void {
    if (!this.marked) return;
    this.ensure();
    const [x0, z0, x1, z1] = this.box;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) fn(x, z);
  }

  clear(): void {
    this.elev.fill(0);
    this.walls.fill(0);
    this.changed();
  }
}
