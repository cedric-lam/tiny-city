// Records for replays, statistics and hot-seat co-op (phase 4, Y2).
// - A build log: every building that appears or goes, with the in-game time and whose turn it was. Kept
//   compact (up to 20,000 entries) in `ext.log`, exported as a replay file and played back as a map.
// - A long history: one sample a day for the whole game (up to ten years), for the statistics charts.
// - Hot-seat co-op (partial): two players share one city and take turns of a few in-game days; the log
//   credits each building to the player whose turn it was. No split screen and no network play.
// Pure logic.
import { BUILDING_KINDS, CATALOG, type BuildingKind } from "./catalog";
import type { City } from "./city";
import type { GameSystem } from "./game";
import type { Simulation } from "./sim";

export const LOG_MAX = 20000;
/** Entries kept in a save (the newest), packed 12 bytes each. */
export const LOG_SAVED = 2000;
/** More buildings than this appearing at once (a generated town, auto-grow) are taken as they are, not logged. */
const BULK = 40;
export const HISTORY_MAX = 3650;
/** Series in the long history, in this order in each sample. */
export const SERIES = ["population", "money", "happiness", "jobs", "income", "upkeep", "buildings", "tourists", "biodiversity", "emissions"] as const;
export type Series = (typeof SERIES)[number];
/** Each column's scale in a packed history (day first): happiness and biodiversity keep 3 decimals, emissions 1. */
const HISTORY_SCALE = [1, 1, 1, 1000, 1, 1, 1, 1, 1, 1000, 10];

/**
 * Phase 5, AG: the long history packed by column, each value as a zig-zag base-128 varint step from the day before,
 * base64. A day takes about 12 bytes instead of about 60 as JSON (a mature city's save grew 22 KB a year from it).
 * Exact: every value is already rounded to its column's scale.
 */
export function packHistory(rows: number[][]): string {
  let bin = "";
  const put = (n: number) => {
    let z = n >= 0 ? n * 2 : -n * 2 - 1;
    while (z >= 128) {
      bin += String.fromCharCode((z % 128) | 128);
      z = Math.floor(z / 128);
    }
    bin += String.fromCharCode(z);
  };
  put(rows.length);
  for (let c = 0; c < HISTORY_SCALE.length; c++) {
    let prev = 0;
    for (const r of rows) {
      const v = Math.round(r[c] * HISTORY_SCALE[c]);
      put(v - prev);
      prev = v;
    }
  }
  return btoa(bin);
}

export function unpackHistory(text: unknown): number[][] | null {
  if (typeof text !== "string" || text.length > HISTORY_MAX * 120) return null;
  let bin: string;
  try {
    bin = atob(text);
  } catch {
    return null;
  }
  let i = 0;
  const get = (): number | null => {
    let z = 0, mul = 1, ch: number;
    do {
      if (i >= bin.length || mul > 2 ** 49) return null;
      ch = bin.charCodeAt(i++);
      z += (ch & 127) * mul;
      mul *= 128;
    } while (ch & 128);
    return z % 2 ? -(z + 1) / 2 : z / 2;
  };
  const n = get();
  if (n === null || n < 0 || n > HISTORY_MAX) return null;
  const rows: number[][] = Array.from({ length: n }, () => []);
  for (let c = 0; c < HISTORY_SCALE.length; c++) {
    let prev = 0;
    for (let k = 0; k < n; k++) {
      const d = get();
      if (d === null) return null;
      prev += d;
      rows[k].push(prev / HISTORY_SCALE[c]);
    }
  }
  return i === bin.length ? rows : null;
}

/** [time in tenths of an hour since day 0, +1 built / -1 removed, kind index, x, z, w, d, player (0, 1, 2)] */
export type LogEntry = [number, number, number, number, number, number, number, number];

export interface Coop {
  names: [string, string];
  /** Whose turn it is (0 or 1). */
  turn: number;
  turnDays: number;
  turnStart: number;
  built: [number, number];
}

export class Records implements GameSystem {
  readonly id = "log";
  log: LogEntry[] = [];
  /** One row a day: [day, ...SERIES]. */
  history: number[][] = [];
  coop: Coop | null = null;
  private known = new Map<number, { kind: BuildingKind; x: number; z: number; w: number; d: number }>();
  private seenRevision = -1;
  private lastDay = -1;
  private news: { key: string; vars: Record<string, string | number> }[] = [];
  /** Set by the game. */
  extra: () => { tourists: number; biodiversity: number; emissions: number } = () => ({ tourists: 0, biodiversity: 0, emissions: 0 });

  constructor(private city: City, private sim: Simulation) {}

  /** Take the town as it stands without logging it (a loaded save, a generated town, auto-grow). */
  rebase(): void {
    this.known.clear();
    for (const b of this.city.buildings.values()) this.known.set(b.id, { kind: b.kind, x: b.x, z: b.z, w: b.w, d: b.d });
    this.seenRevision = this.city.buildingsRevision;
  }

  /** Called every frame: log the buildings that appeared or went since last time. */
  watch(day: number, hour: number): void {
    const c = this.city;
    if (c.buildingsRevision === this.seenRevision) return;
    if (this.seenRevision < 0) return this.rebase();
    let added = 0;
    for (const b of c.buildings.values()) if (!this.known.has(b.id)) added++;
    if (added > BULK) return this.rebase();
    this.seenRevision = c.buildingsRevision;
    const time = Math.round((day * 24 + hour) * 10);
    const who = this.coop ? this.coop.turn + 1 : 0;
    const now = new Set<number>();
    for (const b of c.buildings.values()) {
      now.add(b.id);
      const k = this.known.get(b.id);
      if (k && k.kind === b.kind && k.x === b.x && k.z === b.z) continue;
      if (k) this.push([time, -1, BUILDING_KINDS.indexOf(k.kind), k.x, k.z, k.w, k.d, who]);
      this.known.set(b.id, { kind: b.kind, x: b.x, z: b.z, w: b.w, d: b.d });
      this.push([time, 1, BUILDING_KINDS.indexOf(b.kind), b.x, b.z, b.w, b.d, who]);
      if (this.coop && who) this.coop.built[who - 1]++;
    }
    for (const [id, k] of [...this.known]) {
      if (now.has(id)) continue;
      this.known.delete(id);
      this.push([time, -1, BUILDING_KINDS.indexOf(k.kind), k.x, k.z, k.w, k.d, who]);
    }
  }

  private push(e: LogEntry): void {
    this.log.push(e);
    if (this.log.length > LOG_MAX) this.log.splice(0, this.log.length - LOG_MAX);
  }

  update(day: number): void {
    if (this.lastDay < 0) this.lastDay = day - 1;
    while (this.lastDay < day) {
      this.lastDay++;
      this.daily(this.lastDay);
    }
  }

  daily(day: number): void {
    const s = this.sim, x = this.extra();
    const row = [day, s.population, Math.round(s.money), Math.round(s.happiness * 1000) / 1000, s.jobs, Math.round(s.income), Math.round(s.upkeep), this.city.buildings.size, Math.round(x.tourists), Math.round(x.biodiversity * 1000) / 1000, Math.round(x.emissions * 10) / 10];
    if (this.history.length && this.history[this.history.length - 1][0] === day) this.history[this.history.length - 1] = row;
    else this.history.push(row);
    if (this.history.length > HISTORY_MAX) this.history.splice(0, this.history.length - HISTORY_MAX);
    // Co-op: the turn passes after `turnDays`.
    const C = this.coop;
    if (C && day - C.turnStart >= C.turnDays) {
      C.turn = 1 - C.turn;
      C.turnStart = day;
      this.news.push({ key: "news.coopTurn", vars: { name: C.names[C.turn] } });
    }
  }

  series(name: Series): [number, number][] {
    const i = SERIES.indexOf(name) + 1;
    return this.history.map((r) => [r[0], r[i]]);
  }

  /** The statistics as CSV (one row a day). */
  csv(): string {
    return [["day", ...SERIES].join(","), ...this.history.map((r) => r.join(","))].join("\n");
  }

  /** A replay file: the map, the build log and the daily history. Data only. */
  replay(): Record<string, unknown> {
    const c = this.city;
    return { format: "tiny-city-replay", v: 1, map: { seed: c.seed, size: c.size, style: c.mapStyle }, kinds: BUILDING_KINDS, log: this.log, series: SERIES, history: this.history, coop: this.coop ? { names: this.coop.names, built: this.coop.built } : null };
  }

  /**
   * Buildings standing at a time (tenths of an hour), for the replay map: the town as it is now, with the
   * logged changes after that time undone. Towns made in one go (generated, auto-grown) stand from the start.
   */
  standingAt(time: number): { kind: BuildingKind; x: number; z: number; w: number; d: number; player: number }[] {
    const m = new Map<string, { kind: BuildingKind; x: number; z: number; w: number; d: number; player: number }>();
    for (const b of this.city.buildings.values()) m.set(`${b.x},${b.z}`, { kind: b.kind, x: b.x, z: b.z, w: b.w, d: b.d, player: 0 });
    const who = new Map<string, number>();
    for (const e of this.log) if (e[1] > 0) who.set(`${e[3]},${e[4]}`, e[7]);
    for (const [k, p] of who) {
      const b = m.get(k);
      if (b) b.player = p;
    }
    for (let i = this.log.length - 1; i >= 0 && this.log[i][0] > time; i--) {
      const e = this.log[i], key = `${e[3]},${e[4]}`;
      if (e[1] > 0) m.delete(key);
      else m.set(key, { kind: BUILDING_KINDS[e[2]] ?? "house", x: e[3], z: e[4], w: e[5], d: e[6], player: e[7] });
    }
    return [...m.values()];
  }

  startCoop(a: string, b: string, days: number, day: number): { ok: boolean; message: string } {
    const clean = (s: string, d: string) => s.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 20) || d;
    this.coop = { names: [clean(a, "Player 1"), clean(b, "Player 2")], turn: 0, turnDays: Math.max(1, Math.min(30, Math.round(days))), turnStart: day, built: [0, 0] };
    return { ok: true, message: `Co-op started: ${this.coop.names[0]} goes first.` };
  }

  endTurn(day: number): { ok: boolean; message: string } {
    const C = this.coop;
    if (!C) return { ok: false, message: "Co-op is not on." };
    C.turn = 1 - C.turn;
    C.turnStart = day;
    return { ok: true, message: `Over to ${C.names[C.turn]}.` };
  }

  stopCoop(): { ok: boolean; message: string } {
    if (!this.coop) return { ok: false, message: "Co-op is not on." };
    this.coop = null;
    return { ok: true, message: "Co-op ended." };
  }

  takeNews(): { key: string; vars: Record<string, string | number> }[] {
    const n = this.news;
    this.news = [];
    return n;
  }

  save(): unknown {
    // The newest entries, 12 bytes each: time (4), op and player (1), kind (1), x (2), z (2), w (1), d (1).
    const list = this.log.slice(-LOG_SAVED);
    const bytes = new Uint8Array(list.length * 12);
    const dv = new DataView(bytes.buffer);
    list.forEach((e, i) => {
      const o = i * 12;
      dv.setUint32(o, Math.max(0, e[0]));
      bytes[o + 4] = (e[1] > 0 ? 1 : 0) | ((e[7] & 3) << 1);
      bytes[o + 5] = e[2];
      dv.setUint16(o + 6, e[3]);
      dv.setUint16(o + 8, e[4]);
      bytes[o + 10] = e[5];
      bytes[o + 11] = e[6];
    });
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { packed: btoa(bin), historyPacked: packHistory(this.history), coop: this.coop ? { ...this.coop } : null, lastDay: this.lastDay };
  }

  load(data: unknown): void {
    this.reset();
    if (!data || typeof data !== "object") return;
    const d = data as Record<string, unknown>;
    const fin = (v: unknown) => typeof v === "number" && Number.isFinite(v);
    if (typeof d.packed === "string" && d.packed.length <= LOG_SAVED * 16 + 8) {
      try {
        const bin = atob(d.packed);
        if (bin.length % 12 === 0) {
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          const dv = new DataView(bytes.buffer);
          for (let o = 0; o < bytes.length; o += 12) {
            const kind = bytes[o + 5];
            if (kind >= BUILDING_KINDS.length) continue;
            this.log.push([dv.getUint32(o), bytes[o + 4] & 1 ? 1 : -1, kind, dv.getUint16(o + 6), dv.getUint16(o + 8), bytes[o + 10], bytes[o + 11], (bytes[o + 4] >> 1) & 3]);
          }
        }
      } catch {
        this.log = [];
      }
    }
    // Packed (phase 5, AG), or the plain list of older saves.
    const packedHistory = d.historyPacked !== undefined ? unpackHistory(d.historyPacked) : null;
    if (packedHistory) this.history = packedHistory.slice(-HISTORY_MAX);
    else if (Array.isArray(d.history)) this.history = (d.history as unknown[]).slice(-HISTORY_MAX).filter((r): r is number[] => Array.isArray(r) && r.length === SERIES.length + 1 && r.every(fin));
    const c = d.coop as Record<string, unknown> | null;
    if (c && typeof c === "object" && Array.isArray(c.names) && c.names.length === 2 && c.names.every((n) => typeof n === "string")) {
      const built = Array.isArray(c.built) && c.built.length === 2 && c.built.every(fin) ? (c.built as [number, number]) : [0, 0];
      this.coop = { names: [String(c.names[0]).slice(0, 20), String(c.names[1]).slice(0, 20)], turn: c.turn === 1 ? 1 : 0, turnDays: fin(c.turnDays) ? Math.max(1, Math.min(30, Math.round(c.turnDays as number))) : 7, turnStart: fin(c.turnStart) ? Math.round(c.turnStart as number) : 0, built: [Math.round(built[0]), Math.round(built[1])] };
    }
    this.lastDay = fin(d.lastDay) ? Math.round(d.lastDay as number) : -1;
    // The buildings standing now are known (so they are not logged again).
    this.rebase();
  }

  reset(): void {
    this.log = [];
    this.history = [];
    this.coop = null;
    this.known.clear();
    this.seenRevision = -1;
    this.lastDay = -1;
    this.news = [];
    void CATALOG;
  }
}
