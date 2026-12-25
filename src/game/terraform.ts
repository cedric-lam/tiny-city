// Terrain tools (phase 3, F1): dig ponds and canals into grass or beach, or fill water and beach to make new
// land (reclaiming a harbour front). Edits are stored as a list of changed tiles over the generated map, in
// the `ext.terrain` save block; an old save simply has none. Corner heights follow the generator's rule:
// a corner that touches grass is at 0, so every grass tile stays flat and buildable.
import type { City, Result } from "./city";
import type { GameSystem } from "./game";
import { Tile, isWater } from "./terrain";

export const DIG_COST = 60;
export const FILL_COST = 120;
/** Largest edit in one go (tiles a side). */
export const TERRAFORM_MAX = 24;

const DEPTH: Record<number, number> = { [Tile.Sea]: -1.6, [Tile.River]: -1.4, [Tile.Beach]: -0.3 };

export class Terraform implements GameSystem {
  readonly id = "terrain";
  private baseTiles: Uint8Array;
  private baseHeights: Float32Array;
  /** Edited tiles: index -> new tile kind. */
  readonly edits = new Map<number, number>();

  constructor(private city: City) {
    this.baseTiles = city.terrain.tiles.slice();
    this.baseHeights = city.terrain.heights.slice();
  }

  /** Tiles in the rectangle that the tool would change, and the total price. */
  plan(mode: "dig" | "fill", ax: number, az: number, bx: number, bz: number): { tiles: number[]; cost: number; message: string } {
    const c = this.city;
    const x0 = Math.max(1, Math.min(ax, bx)), x1 = Math.min(c.size - 2, Math.max(ax, bx));
    const z0 = Math.max(1, Math.min(az, bz)), z1 = Math.min(c.size - 2, Math.max(az, bz));
    if (x1 - x0 + 1 > TERRAFORM_MAX || z1 - z0 + 1 > TERRAFORM_MAX) return { tiles: [], cost: 0, message: `Terrain edits are at most ${TERRAFORM_MAX} tiles a side.` };
    const tiles: number[] = [];
    let blocked = "";
    for (let z = z0; z <= z1; z++)
      for (let x = x0; x <= x1; x++) {
        const i = c.index(x, z);
        const t = c.terrain.tiles[i];
        if (mode === "dig" ? t !== Tile.Grass && t !== Tile.Beach : !isWater(t) && t !== Tile.Beach) continue;
        if (c.roads[i] || c.ways[i]) {
          blocked ||= "Roads, bridges and rail are left as they are.";
          continue;
        }
        if (c.occupancy[i] >= 0) {
          blocked ||= "Buildings are in the way of some tiles.";
          continue;
        }
        tiles.push(i);
      }
    const cost = tiles.length * (mode === "dig" ? DIG_COST : FILL_COST);
    return { tiles, cost, message: tiles.length ? blocked : blocked || (mode === "dig" ? "Nothing to dig there: only grass and beach can become water." : "Nothing to fill there: only water and beach can become land.") };
  }

  /** Apply a plan (the game has checked the money). */
  apply(mode: "dig" | "fill", tiles: number[]): Result {
    const c = this.city;
    for (const i of tiles) {
      const t = mode === "dig" ? Tile.River : Tile.Grass;
      if (c.trees[i]) c.trees[i] = 0;
      if (t === Tile.Grass) {
        // Filled land is plain grass; zoning stays off it until the player zones it.
      } else c.zones[i] = 0;
      if (this.baseTiles[i] === t) this.edits.delete(i);
      else this.edits.set(i, t);
      c.terrain.tiles[i] = t;
    }
    this.fixHeights(tiles);
    c.touchTerrain(tiles);
    return { ok: true, message: mode === "dig" ? `Dug ${tiles.length} tiles of water.` : `Filled ${tiles.length} tiles of new land.` };
  }

  /** Recompute the corners of these tiles. */
  private fixHeights(tiles: number[]): void {
    const c = this.city;
    const size = c.size;
    const w = size + 1;
    const corners = new Set<number>();
    for (const i of tiles) {
      const x = i % size, z = (i - x) / size;
      corners.add(z * w + x).add(z * w + x + 1).add((z + 1) * w + x).add((z + 1) * w + x + 1);
    }
    const h = c.terrain.heights;
    for (const k of corners) {
      const ci = k % w, cj = (k - ci) / w;
      let grass = false;
      let edited = false;
      let sum = 0, n = 0;
      for (let dz = -1; dz <= 0; dz++)
        for (let dx = -1; dx <= 0; dx++) {
          const x = ci + dx, z = cj + dz;
          if (x < 0 || z < 0 || x >= size || z >= size) continue;
          const ti = z * size + x;
          const t = c.terrain.tiles[ti];
          if (t === Tile.Grass) grass = true;
          if (this.edits.has(ti)) edited = true;
          sum += DEPTH[t] ?? Math.max(0.5, this.baseHeights[k]);
          n++;
        }
      h[k] = grass ? 0 : edited || this.baseHeights[k] === 0 ? sum / Math.max(1, n) : this.baseHeights[k];
    }
  }

  /** Back to the generated map. */
  private restoreBase(): void {
    const c = this.city;
    if (!this.edits.size) return;
    const changed = [...this.edits.keys()];
    this.edits.clear();
    for (const i of changed) c.terrain.tiles[i] = this.baseTiles[i];
    c.terrain.heights.set(this.baseHeights);
    c.touchTerrain(changed);
  }

  /** Replace all edits (load and undo). */
  setEdits(list: [number, number][]): void {
    this.restoreBase();
    const c = this.city;
    const n = c.size * c.size;
    const tiles: number[] = [];
    for (const [i, t] of list) {
      if (!Number.isInteger(i) || i < 0 || i >= n || (t !== Tile.Grass && t !== Tile.River)) continue;
      if (this.baseTiles[i] === t || this.baseTiles[i] === Tile.Mountain) continue;
      this.edits.set(i, t);
      c.terrain.tiles[i] = t;
      tiles.push(i);
    }
    if (tiles.length) {
      this.fixHeights(tiles);
      c.touchTerrain(tiles);
    }
  }

  list(): [number, number][] {
    return [...this.edits.entries()];
  }

  save(): unknown {
    return this.edits.size ? { edits: this.list() } : null;
  }

  load(data: unknown): void {
    const d = data as { edits?: unknown } | null;
    const raw = d && typeof d === "object" && Array.isArray(d.edits) ? d.edits : [];
    this.setEdits(raw.filter((e): e is [number, number] => Array.isArray(e) && e.length === 2).slice(0, 65536));
  }

  reset(): void {
    this.restoreBase();
  }
}
