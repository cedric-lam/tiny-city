import { City } from "../../src/game/city";
import { WORLD_SEED } from "../../src/game/config";
import { Tile } from "../../src/game/terrain";

export function newCity(): City {
  return new City(WORLD_SEED);
}

/** First w x d area of empty grass with no trees, scanning from (x0, z0). */
export function findGrass(city: City, w: number, d: number, x0 = 140, z0 = 90): { x: number; z: number } {
  for (let z = z0; z < city.size - d; z++) {
    for (let x = x0; x < city.size - w; x++) {
      let ok = true;
      for (let dz = 0; dz < d && ok; dz++)
        for (let dx = 0; dx < w && ok; dx++) ok = city.tile(x + dx, z + dz) === Tile.Grass && !city.trees[city.index(x + dx, z + dz)] && !city.buildingAt(x + dx, z + dz);
      if (ok) return { x, z };
    }
  }
  throw new Error("no grass found");
}

export class MemoryStore {
  data = new Map<string, string>();
  getItem(k: string): string | null {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.data.set(k, v);
  }
  removeItem(k: string): void {
    this.data.delete(k);
  }
}

/** A store with a size limit (characters), throwing like a full localStorage. */
export class TinyStore extends MemoryStore {
  constructor(private limit: number) {
    super();
  }
  setItem(k: string, v: string): void {
    let total = v.length;
    for (const [key, val] of this.data) if (key !== k) total += val.length;
    if (total > this.limit) throw new DOMException("full", "QuotaExceededError");
    super.setItem(k, v);
  }
}
