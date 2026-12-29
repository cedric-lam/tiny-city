// Blueprints: a copied rectangle of the city (roads, paths, rail, zones, trees and whole buildings) that can be
// rotated and stamped down elsewhere. Pure data and pure functions; the Game checks, prices and places them.
import { BUILDING_KINDS, CATALOG, type BuildingKind } from "./catalog";
import { BRIDGE, WAY_RAIL_BRIDGE, ZONE_OFFICE, type City } from "./city";

export const BLUEPRINT_FORMAT = "tiny-city-blueprint";
/** Largest side of a blueprint in tiles. Keeps files, previews and paste checks small. */
export const BLUEPRINT_MAX = 64;
const MAX_NAME = 40;

/** [dx, dz, value] relative to the blueprint's top-left corner. */
export type Cell = [number, number, number];

export interface Blueprint {
  format: typeof BLUEPRINT_FORMAT;
  v: 1;
  name: string;
  w: number;
  d: number;
  roads: Cell[];
  ways: Cell[];
  zones: Cell[];
  trees: Cell[];
  /** [kind, dx, dz, rot, variant]; dx/dz is the footprint's top-left corner. */
  buildings: [BuildingKind, number, number, number, number][];
}

/** Copy the rectangle between two corners (inclusive). Buildings count only if they lie wholly inside; your own house never does. */
export function captureArea(city: City, ax: number, az: number, bx: number, bz: number, name = ""): Blueprint | null {
  const x0 = Math.max(0, Math.min(ax, bx)), x1 = Math.min(city.size - 1, Math.max(ax, bx));
  const z0 = Math.max(0, Math.min(az, bz)), z1 = Math.min(city.size - 1, Math.max(az, bz));
  const w = x1 - x0 + 1, d = z1 - z0 + 1;
  if (w < 1 || d < 1 || w > BLUEPRINT_MAX || d > BLUEPRINT_MAX) return null;
  const bp: Blueprint = { format: BLUEPRINT_FORMAT, v: 1, name: name.slice(0, MAX_NAME), w, d, roads: [], ways: [], zones: [], trees: [], buildings: [] };
  const seen = new Set<number>();
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) {
      const i = city.index(x, z);
      const dx = x - x0, dz = z - z0;
      if (city.roads[i]) bp.roads.push([dx, dz, city.roads[i]]);
      if (city.ways[i]) bp.ways.push([dx, dz, city.ways[i]]);
      if (city.zones[i]) bp.zones.push([dx, dz, city.zones[i]]);
      if (city.trees[i]) bp.trees.push([dx, dz, city.trees[i]]);
      const b = city.buildingAt(x, z);
      if (!b || seen.has(b.id)) continue;
      seen.add(b.id);
      if (b.kind === "myhouse" || b.x < x0 || b.z < z0 || b.x + b.w - 1 > x1 || b.z + b.d - 1 > z1) continue;
      bp.buildings.push([b.kind, b.x - x0, b.z - z0, b.rot, b.variant]);
    }
  }
  return bp;
}

/** True if there is nothing to paste. */
export function isEmpty(bp: Blueprint): boolean {
  return !bp.roads.length && !bp.ways.length && !bp.zones.length && !bp.trees.length && !bp.buildings.length;
}

/** Turn a blueprint a quarter turn clockwise (seen from above) `turns` times. */
export function rotateBlueprint(bp: Blueprint, turns: number): Blueprint {
  let out = bp;
  for (let k = 0; k < (((turns % 4) + 4) % 4); k++) out = rotateOnce(out);
  return out;
}

function rotateOnce(bp: Blueprint): Blueprint {
  // (dx, dz) -> (d - 1 - dz, dx): +x becomes +z and +z becomes -x, so a building's facing goes rot -> rot + 3.
  const D = bp.d;
  const cells = (list: Cell[]): Cell[] => list.map(([x, z, v]) => [D - 1 - z, x, v]);
  return {
    ...bp,
    w: bp.d,
    d: bp.w,
    roads: cells(bp.roads),
    ways: cells(bp.ways),
    zones: cells(bp.zones),
    trees: cells(bp.trees),
    buildings: bp.buildings.map(([kind, x, z, rot, variant]) => {
      const spec = CATALOG[kind];
      const depth = rot % 2 === 0 ? spec.d : spec.w;
      return [kind, D - z - depth, x, (rot + 3) & 3, variant];
    }),
  };
}

/** Top-left corner that puts the hovered tile in the middle of the blueprint. */
export function blueprintOrigin(bp: Blueprint, hoverX: number, hoverZ: number): { x: number; z: number } {
  return { x: hoverX - Math.floor((bp.w - 1) / 2), z: hoverZ - Math.floor((bp.d - 1) / 2) };
}

/** Check a blueprint read from a file or storage. Untrusted: every field is validated and bounded. */
export function parseBlueprint(input: unknown): { ok: true; bp: Blueprint } | { ok: false; message: string; problem?: { path: string; reason: string } } {
  // Phase 5, AE: the first problem found, with its JSON path, for the file checker.
  const fail = (path: string, reason: string) => ({ ok: false as const, message: "That blueprint is damaged.", problem: { path, reason } });
  let raw: unknown = input;
  if (typeof input === "string") {
    if (input.length > 2_000_000) return { ok: false, message: "That blueprint file is too large." };
    try {
      raw = JSON.parse(input);
    } catch {
      return { ok: false, message: "That file is not a Tiny City blueprint." };
    }
  }
  const o = raw as Record<string, unknown>;
  if (!o || typeof o !== "object" || o.format !== BLUEPRINT_FORMAT) return { ok: false, message: "That file is not a Tiny City blueprint." };
  if (o.v !== 1) return { ok: false, message: "That blueprint was made by a newer version of Tiny City." };
  const w = o.w, d = o.d;
  if (!Number.isInteger(w) || !Number.isInteger(d) || (w as number) < 1 || (d as number) < 1 || (w as number) > BLUEPRINT_MAX || (d as number) > BLUEPRINT_MAX) {
    return fail(Number.isInteger(w) && (w as number) >= 1 && (w as number) <= BLUEPRINT_MAX ? "blueprint.d" : "blueprint.w", `whole number 1 to ${BLUEPRINT_MAX}`);
  }
  const W = w as number, Dd = d as number;
  const inside = (x: unknown, z: unknown) => Number.isInteger(x) && Number.isInteger(z) && (x as number) >= 0 && (z as number) >= 0 && (x as number) < W && (z as number) < Dd;
  let cellProblem: { path: string; reason: string } | null = null;
  const cells = (v: unknown, max: number, field: string): Cell[] | null => {
    if (v === undefined) return [];
    if (!Array.isArray(v) || v.length > W * Dd) return (cellProblem ??= { path: `blueprint.${field}`, reason: `list of at most ${W * Dd}` }), null;
    const out: Cell[] = [];
    for (const [i, c] of v.entries()) {
      if (!Array.isArray(c) || c.length !== 3 || !inside(c[0], c[1]) || !Number.isInteger(c[2]) || c[2] < 1 || c[2] > max) {
        cellProblem ??= { path: `blueprint.${field}[${i}]`, reason: `[x, z, value]: x 0 to ${W - 1}, z 0 to ${Dd - 1}, value 1 to ${max}` };
        return null;
      }
      out.push([c[0], c[1], c[2]]);
    }
    return out;
  };
  const roads = cells(o.roads, BRIDGE, "roads"), ways = cells(o.ways, WAY_RAIL_BRIDGE, "ways"), zones = cells(o.zones, ZONE_OFFICE, "zones"), trees = cells(o.trees, 8, "trees");
  if (!roads || !ways || !zones || !trees) return fail(cellProblem!.path, cellProblem!.reason);
  const buildings: Blueprint["buildings"] = [];
  if (!Array.isArray(o.buildings) || o.buildings.length > W * Dd) return fail("blueprint.buildings", `list of at most ${W * Dd}`);
  for (const [i, b] of o.buildings.entries()) {
    const p = `blueprint.buildings[${i}]`;
    if (!Array.isArray(b) || b.length !== 5) return fail(p, "[kind, x, z, turn, look]");
    const [kind, x, z, rot, variant] = b;
    if (typeof kind !== "string" || kind === "myhouse" || !BUILDING_KINDS.includes(kind as BuildingKind)) return fail(`${p}[0]`, "a building kind (not your house)");
    const spec = CATALOG[kind as BuildingKind];
    if (!Number.isInteger(rot) || rot < 0 || rot > 3) return fail(`${p}[3]`, "whole number 0 to 3");
    if (!Number.isInteger(variant) || variant < 0 || variant >= spec.variants) return fail(`${p}[4]`, `whole number 0 to ${spec.variants - 1}`);
    const fw = rot % 2 === 0 ? spec.w : spec.d, fd = rot % 2 === 0 ? spec.d : spec.w;
    if (!inside(x, z) || x + fw > W || z + fd > Dd) return fail(p, `must fit inside the ${W} x ${Dd} area`);
    buildings.push([kind as BuildingKind, x, z, rot, variant]);
  }
  const name = typeof o.name === "string" ? o.name.replace(/[\u0000-\u001f]/g, "").slice(0, MAX_NAME) : "";
  return { ok: true, bp: { format: BLUEPRINT_FORMAT, v: 1, name, w: W, d: Dd, roads, ways, zones, trees, buildings } };
}
