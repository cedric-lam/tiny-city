// Zones, paths and rail as a saved game system (phase 3, B1–B3), and demand-driven growth on zoned land:
// when the simulation shows demand, residents and businesses build on empty zoned tiles that touch a road, at no
// cost to the city budget. Pure logic.
import type { BuildingKind } from "./catalog";
import { WAY_RAIL_BRIDGE, ZONE_HOME, ZONE_OFFICE, ZONE_SHOP, type City } from "./city";
import { NEIGHBOURS, Tile } from "./terrain";
import { Rng } from "./rng";
import { decodeRle, encodeRle } from "./save";
import type { Simulation } from "./sim";

/** In-game hours between growth steps. */
const GROW_EVERY = 0.5;
const SHOPS_1x1: BuildingKind[] = ["cafe", "bakery", "bookshop", "shop_clothing"];

export class Land {
  readonly id = "land";
  /** Buildings grown on zoned land since the city was founded (for the news and checks). */
  grown = 0;
  private hours = 0;
  /** Phase 6, AJ: districts whose plan is "preserve" grow houses only (set by the game). */
  preserved: (district: number) => boolean = () => false;
  private rng: Rng;
  private candidates: number[] = [];
  private candidatesKey = "";

  constructor(private city: City, private sim: Simulation) {
    this.rng = new Rng(city.seed ^ 0x2a0e);
  }

  /** Grow on zoned land. Returns the number of buildings that appeared. */
  update(hours: number): number {
    this.hours += hours;
    let made = 0;
    while (this.hours >= GROW_EVERY) {
      this.hours -= GROW_EVERY;
      made += this.step();
    }
    return made;
  }

  private refreshCandidates(): void {
    const c = this.city;
    const key = `${c.zonesRevision}/${c.buildingsRevision}/${c.roadsRevision}`;
    if (key === this.candidatesKey) return;
    this.candidatesKey = key;
    this.candidates = [];
    for (let i = 0; i < c.zones.length; i++) {
      if (!c.zones[i] || c.occupancy[i] >= 0) continue;
      const x = i % c.size, z = (i - x) / c.size;
      if (NEIGHBOURS.some(([dx, dz]) => c.isRoad(x + dx, z + dz))) this.candidates.push(i);
    }
  }

  /** One growth step: a few buildings per zone type with demand. */
  step(): number {
    const c = this.city;
    this.refreshCandidates();
    if (!this.candidates.length) return 0;
    const want: Record<number, number> = {
      [ZONE_HOME]: Math.max(0, Math.ceil(this.sim.demand.r * 6 * this.sim.diff.growth)),
      [ZONE_SHOP]: Math.max(0, Math.ceil(this.sim.demand.c * 4 * this.sim.diff.growth)),
      [ZONE_OFFICE]: Math.max(0, Math.ceil(this.sim.demand.o * 3 * this.sim.diff.growth)),
    };
    // A new town has no demand figures yet: let homes start it off.
    if (this.sim.population < 50) want[ZONE_HOME] = Math.max(want[ZONE_HOME], 3);
    let made = 0;
    for (let tries = 0; tries < 40 && (want[1] > 0 || want[2] > 0 || want[3] > 0); tries++) {
      const i = this.candidates[this.rng.int(this.candidates.length)];
      const zone = c.zones[i];
      if (!want[zone] || c.occupancy[i] >= 0) continue;
      const x = i % c.size, z = (i - x) / c.size;
      if (this.growAt(zone, x, z)) {
        want[zone]--;
        made++;
      }
    }
    if (made) {
      this.grown += made;
      this.candidatesKey = "";
    }
    return made;
  }

  private kindsFor(zone: number, x: number, z: number): BuildingKind[] {
    const lv = this.sim.landValue[this.sim.cellIndex(x, z)] ?? 0.3;
    if (zone === ZONE_HOME) return lv > 0.42 && !this.preserved(this.city.terrain.district[this.city.index(x, z)]) ? ["apartment", "house"] : ["house"];
    if (zone === ZONE_OFFICE) return ["office"];
    const one = SHOPS_1x1[this.rng.int(SHOPS_1x1.length)];
    return this.rng.next() < 0.2 ? [this.rng.next() < 0.5 ? "grocery" : this.rng.next() < 0.5 ? "shop_furniture" : "shop_appliance", one] : [one];
  }

  private growAt(zone: number, x: number, z: number): boolean {
    const c = this.city;
    for (const kind of this.kindsFor(zone, x, z)) {
      const rot = c.bestFacing(kind, x, z, 0);
      const a = c.anchorFor(kind, x, z, rot);
      if (!c.canPlace(kind, a.x, a.z, rot).ok) continue;
      let sameZone = true;
      for (let dz = 0; dz < a.d && sameZone; dz++) for (let dx = 0; dx < a.w && sameZone; dx++) sameZone = c.zones[c.index(a.x + dx, a.z + dz)] === zone;
      if (!sameZone) continue;
      if (c.place(kind, a.x, a.z, rot).ok) return true;
    }
    return false;
  }

  /**
   * Places on zoned land where the zone's usual building could grow now (a house, a cafe, a 2 x 2 office),
   * counted up to `cap` (phase 4, M: the advisor and the scripted players read it).
   */
  room(zone: number, cap = 50): number {
    const c = this.city;
    this.refreshCandidates();
    const kind: BuildingKind = zone === ZONE_HOME ? "house" : zone === ZONE_SHOP ? "cafe" : "office";
    let n = 0;
    for (const i of this.candidates) {
      if (c.zones[i] !== zone || c.occupancy[i] >= 0) continue;
      const x = i % c.size, z = (i - x) / c.size;
      const rot = c.bestFacing(kind, x, z, 0);
      const a = c.anchorFor(kind, x, z, rot);
      if (!c.canPlace(kind, a.x, a.z, rot).ok) continue;
      let same = true;
      for (let dz = 0; dz < a.d && same; dz++) for (let dx = 0; dx < a.w && same; dx++) same = c.zones[c.index(a.x + dx, a.z + dz)] === zone;
      if (same && ++n >= cap) break;
    }
    return n;
  }

  /** Zoned tiles per zone type, and how many hold a building. */
  zoneStats(): { zone: number; tiles: number; built: number }[] {
    const c = this.city;
    const out = [ZONE_HOME, ZONE_SHOP, ZONE_OFFICE].map((zone) => ({ zone, tiles: 0, built: 0 }));
    for (let i = 0; i < c.zones.length; i++) {
      const z = c.zones[i];
      if (!z) continue;
      out[z - 1].tiles++;
      if (c.occupancy[i] >= 0) out[z - 1].built++;
    }
    return out;
  }

  /** Path and rail tile counts (for upkeep and the report). */
  wayCounts(): { paths: number; rail: number; railBridges: number } {
    let paths = 0, rail = 0, railBridges = 0;
    for (const v of this.city.ways) {
      if (v === 1) paths++;
      else if (v === 2) rail++;
      else if (v === WAY_RAIL_BRIDGE) railBridges++;
    }
    return { paths, rail, railBridges };
  }

  save(): unknown {
    // Phase 5, AG: the growth timer and random stream too, so a loaded city grows on as it would have.
    return { ways: encodeRle(this.city.ways), zones: encodeRle(this.city.zones), grown: this.grown, rng: this.rng.state, hours: this.hours };
  }

  load(data: unknown): void {
    this.reset();
    if (!data || typeof data !== "object") return;
    const d = data as Record<string, unknown>;
    const n = this.city.size * this.city.size;
    const ways = decodeRle(d.ways, n, WAY_RAIL_BRIDGE);
    const zones = decodeRle(d.zones, n, ZONE_OFFICE);
    const c = this.city;
    if (ways) {
      // Only on land the rules allow (a damaged or edited block cannot put rail inside a building).
      for (let i = 0; i < n; i++) {
        const v = ways[i];
        if (!v || c.occupancy[i] >= 0) continue;
        const t = c.terrain.tiles[i];
        if (v === 1 ? t === Tile.Grass && !c.roads[i] : t !== Tile.Mountain) c.ways[i] = v;
      }
      c.waysRevision++;
    }
    if (zones) {
      for (let i = 0; i < n; i++) if (zones[i] && c.terrain.tiles[i] === Tile.Grass && !c.roads[i] && !c.ways[i]) c.zones[i] = zones[i];
      c.zonesRevision++;
    }
    for (let i = 0; i < c.roadChunkRevision.length; i++) c.roadChunkRevision[i]++;
    this.grown = typeof d.grown === "number" && Number.isFinite(d.grown) ? Math.max(0, Math.floor(d.grown)) : 0;
    if (Number.isInteger(d.rng)) this.rng.state = (d.rng as number) >>> 0;
    if (typeof d.hours === "number" && d.hours >= 0 && d.hours < GROW_EVERY) this.hours = d.hours;
  }

  reset(): void {
    this.grown = 0;
    this.hours = 0;
    this.rng = new Rng(this.city.seed ^ 0x2a0e);
    this.candidatesKey = "";
  }
}
