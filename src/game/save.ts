// Save format: one JSON string. Tile layers are run-length encoded so a full city stays small.
import { BUILDING_KINDS, type BuildingKind } from "./catalog";
import { BRIDGE, type City } from "./city";
import { SAVE_VERSION } from "./config";

export interface SaveData {
  v: number;
  seed: number;
  size: number;
  /** Run-length pairs [value, count, value, count, ...]. */
  roads: number[];
  trees: number[];
  /** [kind, x, z, rot, variant] per building. */
  buildings: [string, number, number, number, number][];
  myHouseLevel: number;
  rng: number;
  hour: number;
  clockSpeed: number;
  /** Camera and other view state. The logic stores it but never reads it. */
  view?: unknown;
}

/** The bit of localStorage the save code needs. Tests pass a plain object. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function encodeRle(data: Uint8Array): number[] {
  const out: number[] = [];
  let i = 0;
  while (i < data.length) {
    const v = data[i];
    let n = 1;
    while (i + n < data.length && data[i + n] === v) n++;
    out.push(v, n);
    i += n;
  }
  return out;
}

export function decodeRle(pairs: unknown, length: number, maxValue: number): Uint8Array | null {
  if (!Array.isArray(pairs) || pairs.length % 2 !== 0) return null;
  const out = new Uint8Array(length);
  let i = 0;
  for (let k = 0; k < pairs.length; k += 2) {
    const v = pairs[k];
    const n = pairs[k + 1];
    if (!Number.isInteger(v) || !Number.isInteger(n) || v < 0 || v > maxValue || n < 1 || i + n > length) return null;
    out.fill(v, i, i + n);
    i += n;
  }
  return i === length ? out : null;
}

export function makeSave(city: City, hour: number, clockSpeed: number, view?: unknown): SaveData {
  const buildings: SaveData["buildings"] = [];
  for (const b of city.buildings.values()) buildings.push([b.kind, b.x, b.z, b.rot, b.variant]);
  return {
    v: SAVE_VERSION,
    seed: city.seed,
    size: city.size,
    roads: encodeRle(city.roads),
    trees: encodeRle(city.trees),
    buildings,
    myHouseLevel: city.myHouseLevel,
    rng: city.rng.state,
    hour,
    clockSpeed,
    view,
  };
}

export type ParsedSave = { ok: true; data: SaveData; roads: Uint8Array; trees: Uint8Array } | { ok: false; message: string };

/** Check a save string thoroughly before anything is changed. */
export function parseSave(json: string, city: City): ParsedSave {
  let data: SaveData;
  try {
    data = JSON.parse(json);
  } catch {
    return { ok: false, message: "The save is damaged (not readable)." };
  }
  if (!data || typeof data !== "object") return { ok: false, message: "The save is damaged." };
  if (data.v !== SAVE_VERSION) return { ok: false, message: `The save is from another version (${data.v}).` };
  if (data.seed !== city.seed || data.size !== city.size) return { ok: false, message: "The save belongs to a different map." };
  const n = city.size * city.size;
  const roads = decodeRle(data.roads, n, BRIDGE);
  const trees = decodeRle(data.trees, n, 8);
  if (!roads || !trees) return { ok: false, message: "The save is damaged (map layers)." };
  if (!Array.isArray(data.buildings)) return { ok: false, message: "The save is damaged (buildings)." };
  for (const b of data.buildings) {
    if (!Array.isArray(b) || b.length !== 5 || !BUILDING_KINDS.includes(b[0] as BuildingKind)) return { ok: false, message: "The save is damaged (a building)." };
    if (!b.slice(1).every((v) => Number.isInteger(v))) return { ok: false, message: "The save is damaged (a building)." };
  }
  return { ok: true, data, roads, trees };
}
