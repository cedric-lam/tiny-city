// Auto-grow: lays a road grid outwards from the centre of town and fills the blocks
// with buildings that suit each district. Uses only the public City methods, so it obeys the same rules as the player.
import { CATALOG, footprint, type BuildingKind } from "./catalog";
import type { City } from "./city";
import { AUTOGROW } from "./config";
import { DISTRICTS, districtCentre } from "./districts";
import { hash2, weightedPick } from "./rng";
import { NEIGHBOURS, Tile, isWater } from "./terrain";

/** Lattice lines sit at x = OFFSET + k * B (and the same for z). */
const OFFSET = 3;

/** City generator options (phase 3, E2). The defaults reproduce the original auto-grow exactly. */
export interface GrowOptions {
  /** Distance between road lattice lines (block size + 1). */
  spacing?: number;
  /** Stop at this many buildings. */
  maxBuildings?: number;
  /** Shift the district themes: more homes, more shops and offices, or more parks and trees. */
  mix?: "balanced" | "homes" | "commerce" | "green";
  /** Varies the road layout and block order for the same map. */
  salt?: number;
  /** Also build schools, clinics, fire and police stations, libraries and bus stops. */
  services?: boolean;
}

const HOMES = new Set<BuildingKind>(["house", "apartment"]);
const COMMERCE = new Set<BuildingKind>(["office", "bank", "cafe", "bakery", "grocery", "bookshop", "shop_clothing", "shop_furniture", "shop_appliance"]);
const SERVICES: [BuildingKind, number][] = [["busstop", 0.5], ["school", 0.12], ["clinic", 0.12], ["fire", 0.07], ["police", 0.07], ["library", 0.08]];

export interface GrowResult {
  placed: number;
  roads: number;
  /** True when there is nothing left to grow (or the building cap is reached). */
  finished: boolean;
}

export class AutoGrow {
  private deadEdges = new Set<number>();
  private doneBlocks = new Set<number>();
  private readonly lines: number;
  private readonly B: number;
  private readonly max: number;
  private readonly salt: number;

  constructor(private city: City, private opts: GrowOptions = {}) {
    this.B = Math.max(5, Math.min(12, Math.round(opts.spacing ?? AUTOGROW.blockSpacing)));
    this.max = Math.max(10, Math.min(AUTOGROW.maxBuildings, Math.round(opts.maxBuildings ?? AUTOGROW.maxBuildings)));
    this.salt = Math.round(opts.salt ?? 0);
    this.lines = Math.floor((city.size - 1 - OFFSET) / this.B) + 1;
  }

  /** Forget what was tried, after a load or a clear. */
  reset(): void {
    this.deadEdges.clear();
    this.doneBlocks.clear();
  }

  private centre(): { x: number; z: number } {
    const h = this.city.myHouse;
    if (h) return { x: h.x + h.w / 2, z: h.z + h.d / 2 };
    const [x, z] = districtCentre(0, this.city.size);
    return { x, z };
  }

  private lineCoord(k: number): number {
    return OFFSET + k * this.B;
  }

  /** Grow by about `budget` buildings. */
  step(budget: number): GrowResult {
    const result: GrowResult = { placed: 0, roads: 0, finished: false };
    if (this.city.buildings.size >= this.max) return { ...result, finished: true };
    if (!this.hasLatticeRoad() && !this.seed()) return { ...result, finished: true };
    let guard = 0;
    while (result.placed < budget && guard++ < 50) {
      const block = this.nearestReadyBlock();
      if (block >= 0) {
        result.placed += this.fillBlock(block);
        this.doneBlocks.add(block);
        if (this.city.buildings.size >= this.max) return { ...result, finished: true };
        continue;
      }
      const roads = this.extendRoads(4);
      result.roads += roads;
      if (!roads) return { ...result, finished: true };
    }
    return result;
  }

  // ---- roads ---------------------------------------------------------------

  private hasLatticeRoad(): boolean {
    for (let j = 0; j < this.lines; j++)
      for (let i = 0; i < this.lines; i++) if (this.city.isRoad(this.lineCoord(i), this.lineCoord(j))) return true;
    return false;
  }

  /** Start a crossroads at the free lattice point nearest the centre. */
  private seed(): boolean {
    const c = this.centre();
    const points: { i: number; j: number; d: number }[] = [];
    for (let j = 0; j < this.lines; j++)
      for (let i = 0; i < this.lines; i++)
        points.push({ i, j, d: Math.hypot(this.lineCoord(i) - c.x, this.lineCoord(j) - c.z) });
    points.sort((a, b) => a.d - b.d);
    for (const p of points.slice(0, 60)) {
      const x = this.lineCoord(p.i);
      const z = this.lineCoord(p.j);
      if (!this.city.checkRoad([[x, z]]).ok) continue;
      this.city.placeRoad([[x, z]]);
      let built = 0;
      for (let dir = 0; dir < 4; dir++) built += this.extendEdge(p.i, p.j, dir) ? 1 : 0;
      if (built) return true;
      this.city.removeAt(x, z);
    }
    return false;
  }

  private edgeKey(i: number, j: number, dir: number): number {
    return (j * this.lines + i) * 4 + dir;
  }

  private edgeBuilt(i: number, j: number, dir: number): boolean {
    const [dx, dz] = NEIGHBOURS[dir];
    const x = this.lineCoord(i);
    const z = this.lineCoord(j);
    return this.city.isRoad(x + dx, z + dz) && this.city.isRoad(x + dx * this.B, z + dz * this.B);
  }

  /** Extend up to `count` edges from road junctions nearest the centre. Returns edges built. */
  private extendRoads(count: number): number {
    const c = this.centre();
    const candidates: { i: number; j: number; dir: number; rank: number }[] = [];
    for (let j = 0; j < this.lines; j++) {
      for (let i = 0; i < this.lines; i++) {
        const x = this.lineCoord(i);
        const z = this.lineCoord(j);
        if (!this.city.isRoad(x, z)) continue;
        for (let dir = 0; dir < 4; dir++) {
          if (this.deadEdges.has(this.edgeKey(i, j, dir)) || this.edgeBuilt(i, j, dir)) continue;
          const [dx, dz] = NEIGHBOURS[dir];
          const mx = x + dx * (this.B / 2);
          const mz = z + dz * (this.B / 2);
          const jitter = hash2(i * 4 + dir, j, this.city.seed + this.salt) * 14;
          candidates.push({ i, j, dir, rank: Math.hypot(mx - c.x, mz - c.z) + jitter });
        }
      }
    }
    candidates.sort((a, b) => a.rank - b.rank);
    let built = 0;
    for (const e of candidates) {
      if (built >= count) break;
      if (this.extendEdge(e.i, e.j, e.dir)) built++;
      else this.deadEdges.add(this.edgeKey(e.i, e.j, e.dir));
    }
    return built;
  }

  /** Lay road from junction (i, j) to the next junction in `dir`, bridging water on the way if it is narrow. */
  private extendEdge(i: number, j: number, dir: number): boolean {
    const [dx, dz] = NEIGHBOURS[dir];
    const x0 = this.lineCoord(i);
    const z0 = this.lineCoord(j);
    const path: [number, number][] = [];
    let water = 0;
    for (let k = 1; k <= this.B * 3; k++) {
      const x = x0 + dx * k;
      const z = z0 + dz * k;
      if (!this.city.inBounds(x, z)) return false;
      const t = this.city.tile(x, z);
      if (t === Tile.Mountain) return false;
      if (this.city.buildingAt(x, z)) return false;
      if (isWater(t) || t === Tile.Beach) {
        water++;
        if (water > AUTOGROW.maxBridge) return false;
      }
      path.push([x, z]);
      if (k % this.B === 0 && t === Tile.Grass) break;
      if (k === this.B * 3) return false;
    }
    const hasWater = path.some(([x, z]) => isWater(this.city.tile(x, z)));
    const hasBeach = path.some(([x, z]) => this.city.tile(x, z) === Tile.Beach);
    if (hasBeach && !hasWater) return false;
    const res = hasWater ? this.city.placeBridge(path) : this.city.placeRoad(path);
    return res.ok;
  }

  // ---- blocks --------------------------------------------------------------

  /** A block is the square of land between four lattice lines. It is ready when at least two sides have road. */
  private blockSides(bi: number, bj: number): number {
    const x0 = this.lineCoord(bi);
    const z0 = this.lineCoord(bj);
    const mid = Math.floor(this.B / 2);
    let n = 0;
    if (this.city.isRoad(x0 + mid, z0)) n++;
    if (this.city.isRoad(x0 + mid, z0 + this.B)) n++;
    if (this.city.isRoad(x0, z0 + mid)) n++;
    if (this.city.isRoad(x0 + this.B, z0 + mid)) n++;
    return n;
  }

  private nearestReadyBlock(): number {
    const c = this.centre();
    let best = -1;
    let bestRank = Infinity;
    for (let bj = 0; bj < this.lines - 1; bj++) {
      for (let bi = 0; bi < this.lines - 1; bi++) {
        const key = bj * this.lines + bi;
        if (this.doneBlocks.has(key)) continue;
        if (this.blockSides(bi, bj) < 2) continue;
        const cx = this.lineCoord(bi) + this.B / 2;
        const cz = this.lineCoord(bj) + this.B / 2;
        const rank = Math.hypot(cx - c.x, cz - c.z) + hash2(bi, bj, this.city.seed + 5 + this.salt) * 10;
        if (rank < bestRank) {
          bestRank = rank;
          best = key;
        }
      }
    }
    return best;
  }

  private fillBlock(key: number): number {
    const bi = key % this.lines;
    const bj = (key - bi) / this.lines;
    const x0 = this.lineCoord(bi) + 1;
    const z0 = this.lineCoord(bj) + 1;
    const x1 = x0 + this.B - 2;
    const z1 = z0 + this.B - 2;
    let placed = 0;
    const city = this.city;
    const inBlock = (x: number, z: number, w: number, d: number) => x >= x0 && z >= z0 && x + w - 1 <= x1 && z + d - 1 <= z1;

    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        if (city.tile(x, z) !== Tile.Grass || city.buildingAt(x, z)) continue;
        // Which side has the road? 0 south, 1 east, 2 north, 3 west (same as rotation).
        let rot = -1;
        if (city.isRoad(x, z + 1)) rot = 0;
        else if (city.isRoad(x + 1, z)) rot = 1;
        else if (city.isRoad(x, z - 1)) rot = 2;
        else if (city.isRoad(x - 1, z)) rot = 3;
        if (rot < 0) continue;
        const district = DISTRICTS[city.terrain.district[city.index(x, z)]];
        const options = Object.entries(district.theme).map(([k, w]) => ({ item: k as BuildingKind, weight: this.weight(k as BuildingKind, w as number) }));
        if (this.opts.services) for (const [k, w] of SERVICES) options.push({ item: k, weight: w });
        const kind = weightedPick(options, city.rng.next());
        if (this.tryPlace(kind, x, z, rot, inBlock) || this.tryPlace("house", x, z, rot, inBlock)) placed++;
      }
    }
    // Gardens: some trees on the inner tiles that no building reached.
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        if (city.tile(x, z) !== Tile.Grass || city.buildingAt(x, z) || city.isRoad(x, z)) continue;
        if (city.trees[city.index(x, z)]) continue;
        if (city.rng.next() < (this.opts.mix === "green" ? 0.85 : 0.6)) city.placeTree(x, z);
      }
    }
    return placed;
  }

  private weight(kind: BuildingKind, w: number): number {
    const mix = this.opts.mix ?? "balanced";
    if (mix === "homes" && HOMES.has(kind)) return w * 3;
    if (mix === "commerce" && COMMERCE.has(kind)) return w * 3;
    if (mix === "green" && (kind === "park" || kind === "plaza")) return w * 6 + 1;
    return w;
  }

  private tryPlace(kind: BuildingKind, x: number, z: number, rot: number, inBlock: (x: number, z: number, w: number, d: number) => boolean): boolean {
    const { w, d } = footprint(kind, rot);
    const anchors: [number, number][] = [];
    if (rot === 0) anchors.push([x, z - d + 1], [x - w + 1, z - d + 1]);
    if (rot === 2) anchors.push([x, z], [x - w + 1, z]);
    if (rot === 1) anchors.push([x - w + 1, z], [x - w + 1, z - d + 1]);
    if (rot === 3) anchors.push([x, z], [x, z - d + 1]);
    for (const [ax, az] of anchors) {
      if (!inBlock(ax, az, w, d)) continue;
      if (this.city.place(kind, ax, az, rot, this.city.rng.int(CATALOG[kind].variants)).ok) return true;
    }
    return false;
  }
}
