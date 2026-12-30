// Save format: one JSON string. Tile layers are run-length encoded so a full city stays small.
import { BUILDING_KINDS, type BuildingKind } from "./catalog";
import { BRIDGE, type City } from "./city";
import { SAVE_VERSION } from "./config";

/** The latest day a save may hold (about 2,700 years of play); later means a damaged file. */
export const MAX_SAVE_DAY = 1_000_000;

export interface SaveData {
  v: number;
  seed: number;
  size: number;
  /** Run-length pairs [value, count, value, count, ...]; in v3 also as a base64 string (packRle). */
  roads: number[] | string;
  trees: number[] | string;
  /** [kind, x, z, rot, variant] per building (v1, v2; filled from `packed` when a v3 save is read). */
  buildings: [string, number, number, number, number][];
  /** v3: kinds used, and per building 6 bytes (kind index, x and z as 16-bit, rot * 16 + variant), base64. */
  packed?: { kinds: string[]; data: string };
  /** v3: number of buildings (shown by save slots without unpacking). */
  count?: number;
  /**
   * Phase 5, AG: each building's id (in `packed` order, as varint steps from the one before, base64) and the next id
   * to give. Transit stops, homes, jobs and troubles refer to buildings by id; before this, a load renumbered
   * them from 1 and a city with gaps (anything ever demolished) lost those links. Missing: numbered from 1.
   */
  ids?: string;
  nextId?: number;
  /** Map style (phase 4, R); missing means the mainland map. */
  mapStyle?: string;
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
  removeItem?(key: string): void;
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

/** Run-length pairs as bytes: the value, then the count as a base-128 varint; base64 (v3, phase 4 O). */
export function packRle(data: Uint8Array): string {
  const out: number[] = [];
  let i = 0;
  while (i < data.length) {
    const v = data[i];
    let n = 1;
    while (i + n < data.length && data[i + n] === v) n++;
    out.push(v);
    for (let c = n; ; ) {
      const b = c & 127;
      c >>>= 7;
      if (c) out.push(b | 128);
      else {
        out.push(b);
        break;
      }
    }
    i += n;
  }
  let bin = "";
  for (let k = 0; k < out.length; k += 8192) bin += String.fromCharCode(...out.slice(k, k + 8192));
  return btoa(bin);
}

/** The pairs of a packed layer, or null when damaged. */
function unpackRle(text: string): number[] | null {
  let bin: string;
  try {
    bin = atob(text);
  } catch {
    return null;
  }
  const pairs: number[] = [];
  let i = 0;
  while (i < bin.length) {
    const v = bin.charCodeAt(i++);
    let n = 0, shift = 0, b = 128;
    while (b & 128) {
      if (i >= bin.length || shift > 28) return null;
      b = bin.charCodeAt(i++);
      n |= (b & 127) << shift;
      shift += 7;
    }
    pairs.push(v, n);
  }
  return pairs;
}

export function decodeRle(pairs: unknown, length: number, maxValue: number): Uint8Array | null {
  if (typeof pairs === "string") {
    const p = unpackRle(pairs);
    if (!p) return null;
    pairs = p;
  }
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

/**
 * Ids as runs of equal steps: (step, how many) pairs as base-128 varints, steps zig-zagged so a step down also
 * fits; base64. A grown city's ids are mostly consecutive, so this is a few bytes.
 */
export function packIds(ids: number[]): string {
  let bin = "";
  const v = (n: number) => {
    while (n >= 128) {
      bin += String.fromCharCode((n % 128) | 128);
      n = Math.floor(n / 128);
    }
    bin += String.fromCharCode(n);
  };
  let prev = 0;
  for (let i = 0; i < ids.length; ) {
    const d = ids[i] - prev;
    let run = 1;
    while (i + run < ids.length && ids[i + run] - ids[i + run - 1] === d) run++;
    v(d >= 0 ? d * 2 : -d * 2 - 1);
    v(run);
    prev = ids[i + run - 1];
    i += run;
  }
  return btoa(bin);
}

/** `count` ids back, or null if damaged (wrong count, not positive, repeated). */
export function unpackIds(text: unknown, count: number): number[] | null {
  if (typeof text !== "string" || text.length > 16 * count + 16) return null;
  let bin: string;
  try {
    bin = atob(text);
  } catch {
    return null;
  }
  let i = 0;
  const v = (): number | null => {
    let z = 0, mul = 1, c: number;
    do {
      if (i >= bin.length || mul > 2 ** 35) return null;
      c = bin.charCodeAt(i++);
      z += (c & 127) * mul;
      mul *= 128;
    } while (c & 128);
    return z;
  };
  const out: number[] = [];
  let prev = 0;
  while (i < bin.length) {
    const z = v(), run = v();
    if (z === null || run === null || run < 1 || out.length + run > count) return null;
    const d = z % 2 ? -(z + 1) / 2 : z / 2;
    for (let k = 0; k < run; k++) out.push((prev += d));
  }
  if (out.length !== count || new Set(out).size !== count || out.some((x) => !Number.isInteger(x) || x < 1 || x >= 2 ** 31)) return null;
  return out;
}

/** Pack buildings into 6 bytes each (v3). */
export function packBuildings(list: [string, number, number, number, number][]): { kinds: string[]; data: string } {
  const kinds: string[] = [];
  const index = new Map<string, number>();
  const bytes = new Uint8Array(list.length * 6);
  list.forEach(([kind, x, z, rot, variant], i) => {
    let k = index.get(kind);
    if (k === undefined) index.set(kind, (k = kinds.push(kind) - 1));
    const o = i * 6;
    bytes[o] = k;
    bytes[o + 1] = x & 255;
    bytes[o + 2] = (x >> 8) & 255;
    bytes[o + 3] = z & 255;
    bytes[o + 4] = (z >> 8) & 255;
    bytes[o + 5] = ((rot & 3) << 4) | (variant & 15);
  });
  let bin = "";
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return { kinds, data: btoa(bin) };
}

/** Unpack v3 buildings; null when damaged. */
export function unpackBuildings(p: unknown): [string, number, number, number, number][] | null {
  if (!p || typeof p !== "object") return null;
  const { kinds, data } = p as { kinds?: unknown; data?: unknown };
  if (!Array.isArray(kinds) || kinds.length > 255 || typeof data !== "string" || data.length > 4_000_000) return null;
  let bin: string;
  try {
    bin = atob(data);
  } catch {
    return null;
  }
  if (bin.length % 6 !== 0) return null;
  const out: [string, number, number, number, number][] = [];
  for (let o = 0; o < bin.length; o += 6) {
    const k = bin.charCodeAt(o);
    if (k >= kinds.length || typeof kinds[k] !== "string") return null;
    const x = bin.charCodeAt(o + 1) | (bin.charCodeAt(o + 2) << 8);
    const z = bin.charCodeAt(o + 3) | (bin.charCodeAt(o + 4) << 8);
    const rv = bin.charCodeAt(o + 5);
    out.push([kinds[k] as string, x, z, rv >> 4, rv & 15]);
  }
  return out;
}

export function makeSave(city: City, hour: number, clockSpeed: number, view?: unknown, day = 0, ext: Record<string, unknown> = {}): SaveData {
  const list: SaveData["buildings"] = [];
  const ids: number[] = [];
  for (const b of city.buildings.values()) {
    list.push([b.kind, b.x, b.z, b.rot, b.variant]);
    ids.push(b.id);
  }
  return {
    v: SAVE_VERSION,
    seed: city.seed,
    size: city.size,
    mapStyle: city.mapStyle,
    roads: packRle(city.roads),
    trees: packRle(city.trees),
    buildings: [],
    packed: packBuildings(list),
    count: list.length,
    ids: packIds(ids),
    nextId: city.nextBuildingId,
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
  if (data.seed !== city.seed || data.size !== city.size || (data.mapStyle ?? "mainland") !== city.mapStyle) return { ok: false, message: "The save belongs to a different map." };
  const n = city.size * city.size;
  const roads = decodeRle(data.roads, n, BRIDGE);
  const trees = decodeRle(data.trees, n, 8);
  if (!roads || !trees) return { ok: false, message: "The save is damaged (map layers)." };
  if (data.v >= 3) {
    const list = unpackBuildings(data.packed);
    if (!list) return { ok: false, message: "The save is damaged (buildings)." };
    data = { ...data, buildings: list };
  }
  if (!Array.isArray(data.buildings)) return { ok: false, message: "The save is damaged (buildings)." };
  for (const b of data.buildings) {
    if (!Array.isArray(b) || b.length !== 5 || !BUILDING_KINDS.includes(b[0] as BuildingKind)) return { ok: false, message: "The save is damaged (a building)." };
    if (!b.slice(1).every((v) => Number.isInteger(v))) return { ok: false, message: "The save is damaged (a building)." };
  }
  // Phase 6, AJ: a day beyond MAX_SAVE_DAY (about 2,700 years) is a damaged or hand-edited file; every daily
  // system would replay each missing morning, so it is refused rather than loaded.
  if (!Number.isFinite(data.day) || data.day < 0 || data.day > MAX_SAVE_DAY) return { ok: false, message: "The save is damaged (day)." };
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
  if (d.v === 2) {
    // v2 -> v3: buildings were a plain list; pack them as v3 stores them, so v3 reading is the only path.
    if (!Array.isArray(d.buildings)) return { ok: false, message: "The save is damaged (buildings)." };
    const bad = (d.buildings as unknown[]).some((b) => !Array.isArray(b) || b.length !== 5 || typeof b[0] !== "string" || !b.slice(1).every((v) => Number.isInteger(v) && v >= 0 && v < 65536) || b[3] > 3 || b[4] > 15);
    if (bad) return { ok: false, message: "The save is damaged (a building)." };
    d = { ...d, v: 3, packed: packBuildings(d.buildings as SaveData["buildings"]), count: (d.buildings as unknown[]).length, buildings: [] };
  }
  return { ok: true, data: d as unknown as SaveData };
}
