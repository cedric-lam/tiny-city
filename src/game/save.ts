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
  /** Days since founding (v2). */
  day: number;
  /** Per-system blocks (v2): simulation, economy, residents, calendar... Each system checks its own block. */
  ext: Record<string, unknown>;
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

export function makeSave(city: City, hour: number, clockSpeed: number, view?: unknown, day = 0, ext: Record<string, unknown> = {}): SaveData {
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
    day,
    ext,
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
  if (!data || typeof data !== "object" || Array.isArray(data)) return { ok: false, message: "The save is damaged." };
  const migrated = migrateSave(data as unknown as Record<string, unknown>);
  if (!migrated.ok) return migrated;
  data = migrated.data;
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
  if (!Number.isFinite(data.day) || data.day < 0) return { ok: false, message: "The save is damaged (day)." };
  if (!data.ext || typeof data.ext !== "object" || Array.isArray(data.ext)) return { ok: false, message: "The save is damaged (extensions)." };
  return { ok: true, data, roads, trees };
}

/**
 * Bring an older save up to SAVE_VERSION, one version at a time. Returns a new object; the input is not changed.
 * A save from a newer game is refused (we cannot know what it contains), never partly loaded.
 */
export function migrateSave(raw: Record<string, unknown>): { ok: true; data: SaveData } | { ok: false; message: string } {
  const v = raw.v;
  if (!Number.isInteger(v) || (v as number) < 1) return { ok: false, message: "The save is damaged (no version)." };
  if ((v as number) > SAVE_VERSION) return { ok: false, message: `This save is from a newer Tiny City (version ${v}). Update the game to load it.` };
  let d: Record<string, unknown> = { ...raw };
  if (d.v === 1) {
    // v1 -> v2: day counter and extension blocks did not exist.
    d = { ...d, v: 2, day: 0, ext: {} };
  }
  return { ok: true, data: d as unknown as SaveData };
}
