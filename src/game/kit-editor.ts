// District-kit editor model (phase 5, AE): a small grid you paint roads, paths, zones and trees on and set buildings
// into, which becomes an ordinary blueprint (the same format as copied areas and the built-in kits, checked by
// parseBlueprint) to save in the library, stamp into the city, or share as a JSON file or code. Pure data.
import { BUILDING_KINDS, CATALOG, footprint, type BuildingKind } from "./catalog";
import { BLUEPRINT_FORMAT, BLUEPRINT_MAX, parseBlueprint, type Blueprint, type Cell } from "./blueprint";
import { ROAD, WAY_PATH, ZONE_HOME, ZONE_OFFICE, ZONE_SHOP } from "./city";

export type KitBrush = "road" | "path" | "home" | "shop" | "office" | "tree" | "erase";
export const KIT_BRUSHES: readonly KitBrush[] = ["road", "path", "home", "shop", "office", "tree", "erase"];
/** Sizes the editor offers (a blueprint may be up to BLUEPRINT_MAX). */
export const KIT_MIN = 4;
export const KIT_MAX = Math.min(32, BLUEPRINT_MAX);
/** Kinds the editor can set (your own house never goes in a kit). */
export const KIT_KINDS: readonly BuildingKind[] = BUILDING_KINDS.filter((k) => k !== "myhouse");

export interface KitBuilding {
  kind: BuildingKind;
  x: number;
  z: number;
  rot: number;
  variant: number;
}

export type KitResult = { ok: true } | { ok: false; reason: "outside" | "taken" | "road" | "unknown" };

const ZONE: Partial<Record<KitBrush, number>> = { home: ZONE_HOME, shop: ZONE_SHOP, office: ZONE_OFFICE };

export class KitDraft {
  name: string;
  w: number;
  d: number;
  roads: Uint8Array;
  paths: Uint8Array;
  zones: Uint8Array;
  trees: Uint8Array;
  buildings: KitBuilding[] = [];
  /** Bumped on every change (the editor redraws, the library knows it is unsaved). */
  revision = 0;

  constructor(w = 12, d = 12, name = "My kit") {
    this.w = clampSize(w);
    this.d = clampSize(d);
    this.name = name.slice(0, 40);
    const n = this.w * this.d;
    this.roads = new Uint8Array(n);
    this.paths = new Uint8Array(n);
    this.zones = new Uint8Array(n);
    this.trees = new Uint8Array(n);
  }

  inside(x: number, z: number): boolean {
    return Number.isInteger(x) && Number.isInteger(z) && x >= 0 && z >= 0 && x < this.w && z < this.d;
  }

  private i(x: number, z: number): number {
    return z * this.w + x;
  }

  /** The building covering a tile, if any. */
  buildingAt(x: number, z: number): KitBuilding | undefined {
    return this.buildings.find((b) => {
      const f = footprint(b.kind, b.rot);
      return x >= b.x && z >= b.z && x < b.x + f.w && z < b.z + f.d;
    });
  }

  /** Paint one tile. Roads and paths replace zones and trees; zones and trees only go on open ground. */
  paint(brush: KitBrush, x: number, z: number): KitResult {
    if (!this.inside(x, z)) return { ok: false, reason: "outside" };
    const i = this.i(x, z);
    if (brush === "erase") {
      const b = this.buildingAt(x, z);
      if (b) this.buildings = this.buildings.filter((o) => o !== b);
      else if (!this.roads[i] && !this.paths[i] && !this.zones[i] && !this.trees[i]) return { ok: false, reason: "unknown" };
      this.roads[i] = this.paths[i] = this.zones[i] = this.trees[i] = 0;
      this.revision++;
      return { ok: true };
    }
    if (this.buildingAt(x, z)) return { ok: false, reason: "taken" };
    if (brush === "road" || brush === "path") {
      const road = brush === "road";
      if ((road ? this.roads[i] : this.paths[i]) === 1) return { ok: true };
      this.roads[i] = road ? ROAD : 0;
      this.paths[i] = road ? 0 : WAY_PATH;
      this.zones[i] = this.trees[i] = 0;
    } else if (brush === "tree") {
      if (this.roads[i] || this.paths[i]) return { ok: false, reason: "road" };
      // One of the first four tree looks, mixed by position like the city's own planting.
      this.trees[i] = ((x * 7 + z * 3) % 4) + 1;
      this.zones[i] = 0;
    } else {
      if (this.roads[i] || this.paths[i]) return { ok: false, reason: "road" };
      this.zones[i] = ZONE[brush]!;
      this.trees[i] = 0;
    }
    this.revision++;
    return { ok: true };
  }

  /** Paint every tile of a rectangle (corners inclusive); returns how many changed. */
  paintRect(brush: KitBrush, ax: number, az: number, bx: number, bz: number): number {
    let n = 0;
    for (let z = Math.max(0, Math.min(az, bz)); z <= Math.min(this.d - 1, Math.max(az, bz)); z++)
      for (let x = Math.max(0, Math.min(ax, bx)); x <= Math.min(this.w - 1, Math.max(ax, bx)); x++) if (this.paint(brush, x, z).ok) n++;
    return n;
  }

  /** Can a building go with its top-left corner here? */
  canPlace(kind: BuildingKind, x: number, z: number, rot: number): KitResult {
    if (!KIT_KINDS.includes(kind)) return { ok: false, reason: "unknown" };
    const f = footprint(kind, rot & 3);
    if (!this.inside(x, z) || x + f.w > this.w || z + f.d > this.d) return { ok: false, reason: "outside" };
    for (let dz = 0; dz < f.d; dz++)
      for (let dx = 0; dx < f.w; dx++) {
        const i = this.i(x + dx, z + dz);
        if (this.roads[i] || this.paths[i]) return { ok: false, reason: "road" };
        if (this.buildingAt(x + dx, z + dz)) return { ok: false, reason: "taken" };
      }
    return { ok: true };
  }

  /** Set a building (clearing zones and trees under it). */
  place(kind: BuildingKind, x: number, z: number, rot: number, variant = 0): KitResult {
    const r = this.canPlace(kind, x, z, rot);
    if (!r.ok) return r;
    const f = footprint(kind, rot & 3);
    for (let dz = 0; dz < f.d; dz++) for (let dx = 0; dx < f.w; dx++) this.zones[this.i(x + dx, z + dz)] = this.trees[this.i(x + dx, z + dz)] = 0;
    this.buildings.push({ kind, x, z, rot: rot & 3, variant: Math.max(0, Math.min(CATALOG[kind].variants - 1, Math.floor(variant))) });
    this.revision++;
    return { ok: true };
  }

  /** Change the size; whatever falls outside is dropped. */
  resize(w: number, d: number): void {
    const W = clampSize(w), D = clampSize(d);
    const next = new KitDraft(W, D, this.name);
    for (let z = 0; z < Math.min(D, this.d); z++)
      for (let x = 0; x < Math.min(W, this.w); x++) {
        const a = this.i(x, z), b = z * W + x;
        next.roads[b] = this.roads[a];
        next.paths[b] = this.paths[a];
        next.zones[b] = this.zones[a];
        next.trees[b] = this.trees[a];
      }
    next.buildings = this.buildings.filter((b) => {
      const f = footprint(b.kind, b.rot);
      return b.x + f.w <= W && b.z + f.d <= D;
    });
    Object.assign(this, { w: W, d: D, roads: next.roads, paths: next.paths, zones: next.zones, trees: next.trees, buildings: next.buildings });
    this.revision++;
  }

  clear(): void {
    this.roads.fill(0);
    this.paths.fill(0);
    this.zones.fill(0);
    this.trees.fill(0);
    this.buildings = [];
    this.revision++;
  }

  counts(): { roads: number; paths: number; zones: number; trees: number; buildings: number } {
    const sum = (a: Uint8Array) => a.reduce((n, v) => n + (v ? 1 : 0), 0);
    return { roads: sum(this.roads), paths: sum(this.paths), zones: sum(this.zones), trees: sum(this.trees), buildings: this.buildings.length };
  }

  /** The kit as a blueprint, checked by the same parser as any file. */
  toBlueprint(): Blueprint {
    const cells = (a: Uint8Array): Cell[] => {
      const out: Cell[] = [];
      for (let z = 0; z < this.d; z++) for (let x = 0; x < this.w; x++) if (a[this.i(x, z)]) out.push([x, z, a[this.i(x, z)]]);
      return out;
    };
    const bp: Blueprint = {
      format: BLUEPRINT_FORMAT, v: 1, name: this.name.trim() || "My kit", w: this.w, d: this.d,
      roads: cells(this.roads), ways: cells(this.paths), zones: cells(this.zones), trees: cells(this.trees),
      buildings: this.buildings.map((b) => [b.kind, b.x, b.z, b.rot, b.variant]),
    };
    const r = parseBlueprint(bp);
    if (!r.ok) throw new Error(`kit editor made a bad blueprint: ${r.problem?.path ?? r.message}`);
    return r.bp;
  }

  /** Open a blueprint (a saved kit, a copied area or a built-in kit) for editing. Rail stays out (not paintable). */
  static fromBlueprint(bp: Blueprint): KitDraft {
    const k = new KitDraft(Math.min(KIT_MAX, Math.max(KIT_MIN, bp.w)), Math.min(KIT_MAX, Math.max(KIT_MIN, bp.d)), bp.name || "My kit");
    const put = (list: Cell[], into: Uint8Array, only?: number) => {
      for (const [x, z, v] of list) if (k.inside(x, z) && (only === undefined || v === only)) into[z * k.w + x] = v;
    };
    put(bp.roads.map(([x, z]) => [x, z, ROAD] as Cell), k.roads);
    put(bp.ways, k.paths, WAY_PATH);
    put(bp.zones, k.zones);
    put(bp.trees, k.trees);
    for (const [kind, x, z, rot, variant] of bp.buildings) k.place(kind, x, z, rot, variant);
    k.revision = 0;
    return k;
  }
}

function clampSize(n: number): number {
  return Math.max(KIT_MIN, Math.min(KIT_MAX, Math.round(Number.isFinite(n) ? n : KIT_MIN)));
}
