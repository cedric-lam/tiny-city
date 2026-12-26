// The player character (phase 3, D1): Cedric walking around his town. Position and facing are saved in the
// `ext.player` block; walk mode itself always starts off. Moves on grass, beach, roads, paths and bridges;
// buildings, water and mountains block. The view turns camera-relative input into a world direction.
import type { City } from "./city";
import type { GameSystem } from "./game";
import { NEIGHBOURS, Tile } from "./terrain";

export const WALK_SPEED = 2.2;
export const RUN_FACTOR = 1.8;
/** Body radius in tiles for collisions. */
const RADIUS = 0.18;

export class Player implements GameSystem {
  readonly id = "player";
  active = false;
  x = 0;
  z = 0;
  /** Radians, 0 faces +z. */
  heading = 0;
  /** True once placed in the world (old saves and new cities: not yet). */
  placed = false;
  /** Tiles walked in total (for achievements). */
  walked = 0;
  /** Seconds moving in the last update (the view bobs the figure). */
  moving = 0;

  constructor(private city: City) {}

  walkable(x: number, z: number): boolean {
    const c = this.city;
    const tx = Math.floor(x), tz = Math.floor(z);
    if (!c.inBounds(tx, tz)) return false;
    const i = c.index(tx, tz);
    if (c.roads[i] || c.ways[i]) return true; // roads, bridges, paths, rail
    const t = c.terrain.tiles[i];
    if (t !== Tile.Grass && t !== Tile.Beach) return false;
    return c.occupancy[i] < 0;
  }

  private free(x: number, z: number): boolean {
    for (const [ox, oz] of [[RADIUS, 0], [-RADIUS, 0], [0, RADIUS], [0, -RADIUS]]) if (!this.walkable(x + ox, z + oz)) return false;
    return true;
  }

  /** Start walking. Puts the player in front of their house, or at the nearest free tile to (nearX, nearZ). */
  enter(nearX: number, nearZ: number): void {
    this.active = true;
    if (this.placed && this.free(this.x, this.z)) return;
    const c = this.city;
    const h = c.myHouse;
    let sx = nearX, sz = nearZ;
    if (h) {
      sx = h.x + h.w / 2;
      sz = h.z + h.d + 0.5;
    }
    // Spiral out to the first free spot.
    for (let r = 0; r < 40; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const x = Math.floor(sx) + dx + 0.5, z = Math.floor(sz) + dz + 0.5;
          if (this.free(x, z)) {
            this.x = x;
            this.z = z;
            this.placed = true;
            return;
          }
        }
      }
    }
    this.active = false;
  }

  exit(): void {
    this.active = false;
    this.moving = 0;
  }

  /** Move by a world direction (any length, clamped to 1) for `dt` seconds. Slides along walls. */
  move(dx: number, dz: number, dt: number, run = false): void {
    if (!this.active) return;
    const len = Math.hypot(dx, dz);
    if (len < 1e-3) {
      this.moving = 0;
      return;
    }
    const k = Math.min(1, len) / len;
    const step = WALK_SPEED * (run ? RUN_FACTOR : 1) * Math.min(dt, 0.1);
    const mx = dx * k * step, mz = dz * k * step;
    this.heading = Math.atan2(mx, mz);
    const x0 = this.x, z0 = this.z;
    // Cliffs and retaining walls higher than a step block the way (ramps and stairs are fine).
    const climb = (nx: number, nz: number) => Math.abs(this.city.surfaceY(nx, nz) - this.city.surfaceY(this.x, this.z)) < 0.25;
    if (this.free(this.x + mx, this.z) && climb(this.x + mx, this.z)) this.x += mx;
    if (this.free(this.x, this.z + mz) && climb(this.x, this.z + mz)) this.z += mz;
    const d = Math.hypot(this.x - x0, this.z - z0);
    this.walked += d;
    this.moving = d > 1e-4 ? dt : 0;
  }

  /** The tile in front of the player (for interactions). */
  facingTile(): [number, number] {
    let best = 0;
    let bestDot = -2;
    NEIGHBOURS.forEach(([dx, dz], i) => {
      const dot = dx * Math.sin(this.heading) + dz * Math.cos(this.heading);
      if (dot > bestDot) {
        bestDot = dot;
        best = i;
      }
    });
    const [dx, dz] = NEIGHBOURS[best];
    return [Math.floor(this.x) + dx, Math.floor(this.z) + dz];
  }

  save(): unknown {
    return this.placed ? { x: +this.x.toFixed(3), z: +this.z.toFixed(3), h: +this.heading.toFixed(3), walked: Math.round(this.walked) } : null;
  }

  load(data: unknown): void {
    this.reset();
    const d = data as Record<string, unknown> | null;
    if (!d || typeof d !== "object") return;
    const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : NaN);
    const x = n(d.x), z = n(d.z);
    if (x >= 0 && z >= 0 && x < this.city.size && z < this.city.size) {
      this.x = x;
      this.z = z;
      this.placed = true;
    }
    if (Number.isFinite(n(d.h))) this.heading = n(d.h);
    if (n(d.walked) >= 0) this.walked = Math.min(1e9, n(d.walked));
  }

  reset(): void {
    this.active = false;
    this.placed = false;
    this.x = 0;
    this.z = 0;
    this.heading = 0;
    this.walked = 0;
    this.moving = 0;
  }
}
