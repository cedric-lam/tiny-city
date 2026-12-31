// District kits (phase 4, N2): built-in blueprints for ten kinds of neighbourhood, ready to stamp down from the
// blueprint library. Each is laid out here as plain data (roads, paths, trees, zones, buildings with their look),
// and pastes like any blueprint: checked, priced and undoable. The harbour and waterfront kits need water along
// their east edge. Pure data.
import { footprint, type BuildingKind } from "./catalog";
import { BLUEPRINT_FORMAT, type Blueprint } from "./blueprint";
import { ROAD, WAY_PATH, ZONE_HOME, ZONE_OFFICE, ZONE_SHOP } from "./city";

export type KitId = "shoppingStreet" | "stationPlaza" | "campus" | "harbour" | "shrineGrounds" | "nightMarket" | "officeQuarter" | "oldTown" | "parkland" | "waterfront";
export const KIT_IDS: readonly KitId[] = ["shoppingStreet", "stationPlaza", "campus", "harbour", "shrineGrounds", "nightMarket", "officeQuarter", "oldTown", "parkland", "waterfront"];

class Kit {
  readonly bp: Blueprint;
  private taken = new Set<number>();
  constructor(name: string, w: number, d: number) {
    this.bp = { format: BLUEPRINT_FORMAT, v: 1, name, w, d, roads: [], ways: [], zones: [], trees: [], buildings: [] };
  }
  private key(x: number, z: number): number {
    return z * 256 + x;
  }
  private free(x: number, z: number): boolean {
    return x >= 0 && z >= 0 && x < this.bp.w && z < this.bp.d && !this.taken.has(this.key(x, z));
  }
  private cells(x0: number, z0: number, x1: number, z1: number, f: (x: number, z: number) => void): this {
    for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) if (this.free(x, z)) f(x, z);
    return this;
  }
  road(x0: number, z0: number, x1: number, z1: number): this {
    return this.cells(x0, z0, x1, z1, (x, z) => {
      this.bp.roads.push([x, z, ROAD]);
      this.taken.add(this.key(x, z));
    });
  }
  path(x0: number, z0: number, x1: number, z1: number): this {
    return this.cells(x0, z0, x1, z1, (x, z) => {
      this.bp.ways.push([x, z, WAY_PATH]);
      this.taken.add(this.key(x, z));
    });
  }
  zone(zone: number, x0: number, z0: number, x1: number, z1: number): this {
    return this.cells(x0, z0, x1, z1, (x, z) => {
      this.bp.zones.push([x, z, zone]);
      this.taken.add(this.key(x, z));
    });
  }
  tree(x: number, z: number, v = 1): this {
    if (this.free(x, z)) {
      this.bp.trees.push([x, z, v]);
      this.taken.add(this.key(x, z));
    }
    return this;
  }
  trees(pts: [number, number][], v = 1): this {
    for (const [x, z] of pts) this.tree(x, z, v);
    return this;
  }
  /** A building with its footprint's top-left at (x, z); skipped (with an error in tests) if it does not fit. */
  put(kind: BuildingKind, x: number, z: number, rot = 0, variant = 0): this {
    const { w, d } = footprint(kind, rot);
    for (let dz = 0; dz < d; dz++) for (let dx = 0; dx < w; dx++) if (!this.free(x + dx, z + dz)) throw new Error(`kit ${this.bp.name}: ${kind} at ${x},${z} overlaps`);
    for (let dz = 0; dz < d; dz++) for (let dx = 0; dx < w; dx++) this.taken.add(this.key(x + dx, z + dz));
    this.bp.buildings.push([kind, x, z, rot, variant]);
    return this;
  }
  /** A row of 1 x 1 buildings along x facing a road on the south (rot 0) or north (rot 2). */
  row(kinds: [BuildingKind, number][], x: number, z: number, rot: number): this {
    kinds.forEach(([k, v], i) => this.put(k, x + i, z, rot, v));
    return this;
  }
}

function build(id: KitId): Blueprint {
  switch (id) {
    case "shoppingStreet": {
      // A shotengai: one street lined with shops both sides, a cafe corner and a small plaza at the end.
      const k = new Kit("Shopping street", 18, 7);
      k.road(0, 3, 17, 3);
      k.row([["cafe", 1], ["bakery", 2], ["bookshop", 1], ["shop_clothing", 2], ["cafe", 0], ["bakery", 0], ["bookshop", 2], ["shop_clothing", 1], ["cafe", 2], ["bakery", 1], ["bookshop", 0], ["shop_clothing", 0]], 0, 2, 0);
      k.put("shop_furniture", 12, 2, 0).put("shop_appliance", 14, 2, 0);
      k.row([["shop_clothing", 1], ["cafe", 2], ["bookshop", 1], ["bakery", 2], ["cafe", 1]], 0, 4, 2);
      k.put("grocery", 5, 4, 2).put("plaza", 7, 4, 2).put("busstop", 9, 4, 2);
      k.zone(ZONE_SHOP, 10, 4, 17, 4).zone(ZONE_HOME, 0, 0, 17, 1);
      return k.bp;
    }
    case "stationPlaza": {
      // A station on the north side of a plaza with bus stops, a bank, a grocery and shops facing it.
      const k = new Kit("Station plaza", 16, 10);
      k.road(0, 3, 15, 3).road(0, 7, 15, 7).road(7, 3, 7, 7);
      k.put("station", 1, 1, 0).put("bank", 9, 1, 0).put("busstop", 13, 2, 0).put("busstop", 5, 2, 0);
      k.put("plaza", 2, 4, 1).put("plaza", 4, 4, 3).put("grocery", 8, 4, 3).put("cafe", 10, 4, 2, 1).put("bakery", 11, 4, 2, 2);
      k.row([["cafe", 2], ["bookshop", 1], ["shop_clothing", 2], ["cafe", 0], ["bakery", 1]], 10, 6, 0);
      k.zone(ZONE_OFFICE, 0, 8, 15, 9);
      k.trees([[14, 4], [15, 4], [0, 5], [6, 5]]);
      return k.bp;
    }
    case "campus": {
      // School and library round a green with paths, a playground and trees.
      const k = new Kit("School campus", 16, 12);
      k.road(0, 0, 15, 0).road(0, 11, 15, 11);
      k.put("school", 1, 1, 2).put("library", 5, 1, 2).put("library", 8, 1, 2).put("school", 11, 1, 2);
      k.path(1, 3, 14, 3).path(7, 4, 8, 9);
      k.put("park", 2, 5, 0, 2).put("park", 11, 5, 0, 0).put("clinic", 4, 9, 0).put("busstop", 9, 10, 0);
      k.trees([[1, 4], [5, 4], [10, 4], [14, 4], [5, 6], [10, 6], [1, 8], [14, 8], [6, 9], [9, 8]]);
      return k.bp;
    }
    case "harbour": {
      // A harbour and a ferry pier on the east shore, fish shops and a warehouse street behind them.
      const k = new Kit("Harbour", 12, 10);
      k.road(0, 2, 11, 2).road(6, 2, 6, 9);
      k.put("harbour", 10, 3, 1).put("pier", 11, 7, 1);
      k.put("office", 7, 3, 3, 1).put("grocery", 7, 6, 3);
      k.row([["cafe", 2], ["bakery", 1], ["cafe", 1], ["bookshop", 0], ["shop_clothing", 1]], 0, 1, 0);
      k.zone(ZONE_HOME, 0, 3, 5, 9);
      k.trees([[11, 1], [11, 0], [8, 9]]);
      return k.bp;
    }
    case "shrineGrounds": {
      // A temple and a shrine on a quiet path lined with cherry trees.
      const k = new Kit("Shrine and temple", 14, 10);
      k.road(0, 9, 13, 9);
      k.put("temple", 1, 1, 0).put("shrine", 9, 2, 0).put("plaza", 5, 6, 0);
      k.path(2, 4, 2, 8).path(10, 4, 10, 8).path(3, 8, 9, 8);
      k.put("busstop", 12, 8, 0).put("house", 0, 8, 0, 4).put("house", 13, 8, 0, 6);
      k.trees([[0, 4], [0, 6], [4, 4], [4, 6], [8, 4], [8, 6], [12, 4], [12, 6], [6, 1], [7, 1], [12, 1]], 2);
      return k.bp;
    }
    case "nightMarket": {
      // Two night markets either side of a lane, food shops and lanterns of their own.
      const k = new Kit("Night market", 14, 7);
      k.road(0, 3, 13, 3);
      k.put("nightmarket", 0, 1, 0).put("nightmarket", 4, 1, 0).put("cafe", 7, 2, 0, 2).put("bakery", 8, 2, 0, 2);
      k.put("nightmarket", 0, 4, 2).put("nightmarket", 4, 4, 2).put("plaza", 8, 4, 2).put("busstop", 10, 4, 2);
      k.zone(ZONE_SHOP, 9, 0, 13, 2).zone(ZONE_HOME, 11, 4, 13, 6);
      return k.bp;
    }
    case "officeQuarter": {
      // Towers round a plaza, with a bank, a station-side bus stop and a cafe.
      const k = new Kit("Office quarter", 14, 11);
      k.road(0, 5, 13, 5).road(6, 0, 6, 10);
      k.put("office", 0, 3, 0, 5).put("office", 2, 3, 0, 4).put("office", 4, 3, 0, 2).put("office", 7, 3, 0, 0).put("office", 9, 3, 0, 5).put("bank", 11, 3, 0);
      k.put("plaza", 0, 6, 2).put("office", 2, 6, 2, 4).put("office", 4, 6, 2, 1).put("office", 7, 6, 2, 3).put("cafe", 9, 6, 2, 1).put("busstop", 10, 6, 2);
      k.zone(ZONE_OFFICE, 0, 8, 13, 10).zone(ZONE_OFFICE, 0, 0, 13, 2);
      return k.bp;
    }
    case "oldTown": {
      // Machiya and farmhouses along a narrow street, a shrine and cherry trees.
      const k = new Kit("Old town", 14, 7);
      k.road(0, 3, 13, 3);
      k.row([["house", 4], ["house", 4], ["house", 7], ["house", 4], ["house", 6], ["house", 4], ["house", 4], ["house", 7]], 0, 2, 0);
      k.row([["house", 4], ["cafe", 1], ["house", 4], ["house", 6], ["bookshop", 1], ["house", 4]], 0, 4, 2);
      k.put("shrine", 9, 0, 0).put("shrine", 8, 4, 2);
      k.zone(ZONE_HOME, 10, 4, 13, 6).zone(ZONE_HOME, 0, 5, 5, 6);
      k.trees([[11, 0], [12, 0], [13, 1], [11, 2], [6, 6], [7, 6]], 2);
      return k.bp;
    }
    case "parkland": {
      // A big green: three parks, a plaza and a playground joined by paths, woods round the edge.
      const k = new Kit("Parkland", 14, 12);
      k.road(0, 11, 13, 11);
      k.put("park", 1, 1, 0, 0).put("park", 5, 1, 0, 1).put("park", 10, 1, 0, 2).put("plaza", 6, 6, 0).put("park", 1, 7, 0, 2).put("park", 10, 7, 0, 1);
      k.path(0, 4, 13, 4).path(6, 5, 7, 5).path(8, 6, 8, 10).path(5, 9, 5, 10).put("busstop", 3, 10, 0);
      const ring: [number, number][] = [];
      for (let x = 0; x < 14; x += 2) ring.push([x, 0]);
      for (let z = 5; z < 11; z += 2) ring.push([0, z], [13, z], [4, z]);
      k.trees(ring, 1).trees([[3, 1], [8, 1], [9, 6], [12, 9]], 2);
      return k.bp;
    }
    case "waterfront": {
      // A promenade path on the east shore with cafes, apartments facing the water and a pier.
      const k = new Kit("Waterfront", 12, 12);
      k.road(0, 0, 11, 0).road(6, 0, 6, 11);
      k.put("pier", 11, 8, 1);
      k.path(11, 1, 11, 11);
      k.put("apartment", 7, 1, 1, 4).put("apartment", 7, 3, 1, 0).put("cafe", 9, 5, 1, 2).put("cafe", 9, 6, 1, 1);
      k.put("apartment", 7, 8, 1, 3);
      k.put("park", 0, 1, 0, 0).put("plaza", 2, 1, 0).put("busstop", 5, 1, 3);
      k.zone(ZONE_HOME, 0, 4, 5, 11);
      k.trees([[10, 1], [10, 3], [10, 5]], 2);
      return k.bp;
    }
  }
}

const cache = new Map<KitId, Blueprint>();

/** A district kit as a blueprint (built once, then a fresh copy each time). */
export function kit(id: KitId): Blueprint {
  let bp = cache.get(id);
  if (!bp) cache.set(id, (bp = build(id)));
  return structuredClone(bp);
}

/** Kits that must stand with their east edge on water. */
export const SHORE_KITS: ReadonlySet<KitId> = new Set(["harbour", "waterfront"]);
