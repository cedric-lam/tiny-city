// Climate, extreme weather, energy and nature through the seasons (phase 4, V1). A gentle model, not a
// scientific one:
// - Power comes from clean sources first (solar farms, wind turbines, bought regional power) and gas power
//   stations fill the rest. Gas power and car traffic make emissions.
// - Emissions raise a slow "climate stress" (0–100 %) that falls again when emissions stop. Stress makes
//   storms, heatwaves and cold snaps a little more likely; they also happen in a clean town, only less often.
// - A storm (summer and autumn rain days) floods low buildings within two tiles of a river or the sea, unless a
//   flood wall stands within six tiles. Storm drains keep the water to the buildings right by the water.
//   Flooded buildings cost a little in repairs and a little happiness for the day. Nothing is destroyed.
// - A heatwave (three summer days) costs happiness unless the town is cooled: parks, trees, green roofs and
//   cooling centres (libraries open as cool rooms).
// - A cold snap (two winter days) raises heating costs.
// - Nature: a biodiversity score from forest, parks, nature reserves and water, against pollution and built-up
//   land, and seasonal nature news (blossom, fireflies, migrating geese, autumn colour, winter swans).
// Pure logic, saved in `ext.climate`.
import { CATALOG, type BuildingKind } from "./catalog";
import { seasonOf, type Weather } from "./calendar";
import type { City } from "./city";
import type { GameSystem } from "./game";
import { hash2 } from "./rng";
import type { Simulation } from "./sim";
import { isWater, Tile } from "./terrain";

export type Extreme = "storm" | "heatwave" | "coldsnap";
export const EXTREMES: readonly Extreme[] = ["storm", "heatwave", "coldsnap"];
const LENGTH: Record<Extreme, number> = { storm: 1, heatwave: 3, coldsnap: 2 };
/** Clean power kinds. */
export const CLEAN: readonly BuildingKind[] = ["power", "wind"];
export const FLOOD_WALL_REACH = 6;
const FLOOD_REACH = 2;
/** Repairs per flooded building. */
export const FLOOD_REPAIR = 40;

export type NatureNote = "blossom" | "fireflies" | "geese" | "leaves" | "swans" | "quiet";

export interface ExtremeSpell {
  kind: Extreme;
  start: number;
  end: number;
}

export interface ClimateRecord {
  day: number;
  kind: Extreme;
  flooded: number;
  protectedBy: number;
}

export class Climate implements GameSystem {
  readonly id = "climate";
  /** 0–1, shown as a percentage. */
  stress = 0;
  emissions = 0;
  /** Share of the town's power demand met by clean sources today. */
  cleanShare = 1;
  powerDemand = 0;
  cleanCapacity = 0;
  gasCapacity = 0;
  biodiversity = 0;
  /** Recent and coming spells (decided day by day; the last few are kept). */
  spells: ExtremeSpell[] = [];
  /** Buildings flooded today (ids) and the tiles the water covers (for the view). */
  flooded: number[] = [];
  floodTiles: number[] = [];
  /** Buildings a flood wall kept dry today. */
  saved = 0;
  /** How well the town is cooled in a heatwave (0–1). */
  cooling = 0;
  /** Nature places (phase 4, V2): counts, hiking-trail tiles (footpaths on mountains or beside forest), and the
   *  visitors they bring a day (shown in the sheet; the buildings' own visitors feed tourism as before). */
  places = { reserve: 0, onsen: 0, campsite: 0 };
  trails = 0;
  natureVisitors = 0;
  records: ClimateRecord[] = [];
  /** Year (day / 365) each nature note was last posted. */
  notes: Partial<Record<NatureNote, number>> = {};
  private decided = -1;
  private lastDay = -1;
  private news: { key: string; vars: Record<string, string | number> }[] = [];
  /** Set by the game. */
  baseWeather: (day: number) => Weather = () => "clear";
  /** Phase 6, AM (set by the game from the ecology): buildings kept dry by drainage or wetlands; extra clean
   *  capacity (rooftop solar) and a boost to built clean power (batteries); a change in emissions (waste,
   *  heat pumps); the heating cost factor in a cold snap; extra cooling (trees, less heat island); a nature
   *  bonus (wildlife corridors, gardens). */
  keptDry: (b: { x: number; z: number; w: number; d: number }) => boolean = () => false;
  extraClean: () => number = () => 0;
  cleanBoost: () => number = () => 1;
  emissionsDelta: () => number = () => 0;
  heatingFactor: () => number = () => 1;
  coolingBonus: () => number = () => 0;
  natureBonus: () => number = () => 0;
  dayOfYear: (day: number) => number = (d) => d % 365;
  carShare: () => number = () => 1;

  constructor(private city: City, private sim: Simulation) {}

  // ---- weather ---------------------------------------------------------------

  /** The extreme spell on a day, if any (decided day by day, the same for the same town and history). */
  extremeOn(day: number): Extreme | null {
    return this.spellOn(day)?.kind ?? null;
  }

  spellOn(day: number): ExtremeSpell | null {
    while (this.decided < day) this.decide(++this.decided);
    return this.spells.find((s) => day >= s.start && day <= s.end) ?? null;
  }

  /** Test control: start a spell today (replacing any spell from today on). */
  force(kind: Extreme, day: number): void {
    while (this.decided < day) this.decide(++this.decided);
    this.spells = this.spells.filter((s) => s.end < day);
    this.spells.push({ kind, start: day, end: day + LENGTH[kind] - 1 });
    this.decided = Math.max(this.decided, day + LENGTH[kind] - 1);
  }

  /** The weather on a day with any spell applied (storms rain, heatwaves are clear, cold snaps snow). */
  weatherOn(day: number, base: Weather): Weather {
    const e = this.extremeOn(day);
    return e === "storm" ? "rain" : e === "heatwave" ? "clear" : e === "coldsnap" ? "snow" : base;
  }

  private decide(day: number): void {
    if (this.spells.some((s) => day >= s.start && day <= s.end)) return;
    const add = (kind: Extreme) => {
      this.spells.push({ kind, start: day, end: day + LENGTH[kind] - 1 });
      if (this.spells.length > 8) this.spells.shift();
    };
    const season = seasonOf(this.dayOfYear(day));
    const base = this.baseWeather(day);
    const r = hash2(day, 41, 1501);
    const more = this.stress;
    if (base === "rain" && (season === "summer" || season === "autumn") && r < 0.12 + more * 0.25) add("storm");
    else if (season === "summer" && base === "clear" && r < 0.04 + more * 0.1) add("heatwave");
    else if (season === "winter" && r < 0.03 + more * 0.03) add("coldsnap");
  }

  // ---- the morning -----------------------------------------------------------

  update(day: number): void {
    if (this.lastDay < 0) this.lastDay = day - 1;
    while (this.lastDay < day) {
      this.lastDay++;
      this.daily(this.lastDay);
    }
  }

  daily(day: number): void {
    const c = this.city, s = this.sim;
    // Energy: clean first, gas fills the rest. Regional power counts as clean.
    let clean = 0, gas = 0;
    for (const b of c.buildings.values()) {
      const cap = CATALOG[b.kind].service?.type === "power" ? CATALOG[b.kind].service!.capacity ?? 0 : 0;
      if (!cap) continue;
      if (b.kind === "gasplant") gas += cap;
      else clean += cap;
    }
    clean = (clean + this.extraClean()) * this.cleanBoost() + (s.importedCapacity.power ?? 0);
    this.cleanCapacity = clean;
    this.gasCapacity = gas;
    this.powerDemand = s.population;
    const fromGas = Math.max(0, Math.min(gas, this.powerDemand - clean));
    this.cleanShare = this.powerDemand > 0 ? Math.min(1, Math.max(0, 1 - fromGas / this.powerDemand)) : 1;
    // Emissions a day: 1 per 1,000 residents on gas power, 0.6 per 1,000 residents at today's car share.
    this.emissions = Math.max(0, Math.round((fromGas / 1000 + (s.population / 1000) * this.carShare() * 0.6 + this.emissionsDelta()) * 10) / 10);
    // Stress rises slowly with emissions above 4 a day and falls slowly below (a clean town of 5,000 stays calm;
    // a gas-powered one reaches 50 % in about four months).
    this.stress = Math.min(1, Math.max(0, this.stress + this.emissions * 0.001 - 0.004));
    // Nature.
    this.biodiversity = this.nature();
    this.countPlaces();
    this.seasonNotes(day);
    // Today's spell.
    const sp = this.spellOn(day), e = sp?.kind ?? null;
    this.flooded = [];
    this.floodTiles = [];
    this.saved = 0;
    s.climateHappiness = 0;
    s.climateCost = 0;
    if (e && sp!.start === day) this.news.push({ key: `news.extreme.${e}`, vars: {} });
    if (e === "storm") this.storm(day);
    else if (e === "heatwave") this.heat(day);
    else if (e === "coldsnap") {
      s.climateCost = Math.round(s.population * 0.02 * this.heatingFactor());
      if (sp!.start === day) this.records.push({ day, kind: e, flooded: 0, protectedBy: 0 });
    }
    if (this.records.length > 12) this.records.splice(0, this.records.length - 12);
  }

  private storm(day: number): void {
    const c = this.city, s = this.sim, size = c.size;
    const walls: [number, number][] = [];
    for (const b of c.buildings.values()) if (b.kind === "floodwall") walls.push([b.x, b.z]);
    const drains = s.policies.stormDrains;
    const reach = drains ? 1 : FLOOD_REACH;
    const tiles = new Set<number>();
    let homes = 0;
    for (const b of c.buildings.values()) {
      if (b.kind === "floodwall" || b.kind === "pier" || b.kind === "harbour" || b.kind === "port") continue;
      // Low ground only (raised terraces stay dry).
      if (c.relief.level(b.x, b.z) > 0) continue;
      let near = -1;
      for (let z = b.z - reach; z < b.z + b.d + reach && near < 0; z++)
        for (let x = b.x - reach; x < b.x + b.w + reach && near < 0; x++) if (c.inBounds(x, z) && isWater(c.tile(x, z))) near = z * size + x;
      if (near < 0) continue;
      const cx = b.x + b.w / 2, cz = b.z + b.d / 2;
      if (walls.some(([wx, wz]) => Math.abs(wx - cx) + Math.abs(wz - cz) <= FLOOD_WALL_REACH) || this.keptDry(b)) {
        this.saved++;
        continue;
      }
      this.flooded.push(b.id);
      if (CATALOG[b.kind].residents > 0) homes++;
      for (let z = b.z - 1; z <= b.z + b.d; z++) for (let x = b.x - 1; x <= b.x + b.w; x++) if (c.inBounds(x, z) && !isWater(c.tile(x, z))) tiles.add(z * size + x);
    }
    this.floodTiles = [...tiles].slice(0, 600);
    // Phase 6, AM: recovery is always possible. Repairs are capped at a quarter of a day's income (at least
    // 300), and a town already in debt gets regional aid for them.
    s.climateCost = repairBill(this.flooded.length * FLOOD_REPAIR, s.income, s.money);
    if (this.flooded.length && s.money < 0) this.news.push({ key: "news.floodAid", vars: {} });
    const homesTotal = [...c.buildings.values()].filter((b) => CATALOG[b.kind].residents > 0).length;
    s.climateHappiness = -Math.min(0.05, homesTotal ? (homes / homesTotal) * 0.4 : 0);
    this.records.push({ day, kind: "storm", flooded: this.flooded.length, protectedBy: this.saved });
    if (this.flooded.length) {
      const b = c.buildings.get(this.flooded[0])!;
      this.news.push({ key: "news.flood", vars: { n: this.flooded.length, place: c.districtName(b.x, b.z), cost: s.climateCost } });
    } else if (this.saved) this.news.push({ key: "news.floodSaved", vars: { n: this.saved } });
  }

  private heat(day: number): void {
    const s = this.sim, c = this.city;
    let trees = 0;
    for (let i = 0; i < c.trees.length; i++) if (c.trees[i]) trees++;
    const land = Math.max(1, c.size * c.size * 0.5);
    const hasLibrary = [...c.buildings.values()].some((b) => b.kind === "library");
    this.cooling = Math.min(1, this.coolingBonus() + s.serviceShare.parks * 0.35 + Math.min(0.25, (trees / land) * 2) + (s.policies.greenRoofs ? 0.2 : 0) + (s.policies.coolingCentres && hasLibrary ? 0.25 : 0));
    s.climateHappiness = -0.04 * (1 - this.cooling);
    s.climateCost = Math.round(s.population * 0.01);
    if (this.spellOn(day)?.start === day) this.records.push({ day, kind: "heatwave", flooded: 0, protectedBy: 0 });
  }

  /**
   * An aurora tonight (the night that starts on `day`)? Rare: clear nights from late November to February, about
   * one in fourteen, the same every time.
   */
  auroraOn(day: number): boolean {
    const doy = this.dayOfYear(day);
    const winterish = doy >= 325 || doy < 60;
    if (!winterish || this.extremeOn(day) === "storm") return false;
    const w = this.baseWeather(day);
    return (w === "clear" || this.extremeOn(day) === "coldsnap") && hash2(day, 77, 1511) < 0.07;
  }

  /** A clear night for stars (no rain, snow or heavy cloud). */
  clearNight(day: number): boolean {
    const e = this.extremeOn(day);
    if (e === "storm") return false;
    return e === "heatwave" || this.baseWeather(day) === "clear";
  }

  private countPlaces(): void {
    const c = this.city, size = c.size;
    this.places = { reserve: 0, onsen: 0, campsite: 0 };
    for (const b of c.buildings.values()) if (b.kind === "reserve" || b.kind === "onsen" || b.kind === "campsite") this.places[b.kind]++;
    let trails = 0;
    for (let i = 0; i < size * size; i++) {
      if (c.ways[i] !== 1 || c.roads[i]) continue;
      const x = i % size, z = (i - x) / size;
      if (c.terrain.tiles[i] === Tile.Mountain) trails++;
      else if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => c.inBounds(x + dx, z + dz) && c.trees[(z + dz) * size + x + dx] > 0)) trails++;
    }
    this.trails = trails;
    const p = this.places;
    this.natureVisitors = Math.round((p.reserve * 40 + p.onsen * 60 + p.campsite * 25 + Math.min(300, trails)) * (0.5 + this.biodiversity));
  }

  /** Biodiversity 0–1. */
  private nature(): number {
    const c = this.city, s = this.sim, size = c.size;
    let landTiles = 0, trees = 0, water = 0, built = 0, parks = 0, reserves = 0;
    for (let i = 0; i < size * size; i++) {
      const t = c.terrain.tiles[i];
      if (t === Tile.River) water++;
      if (isWater(t)) continue;
      landTiles++;
      if (c.trees[i]) trees++;
    }
    for (const b of c.buildings.values()) {
      built += b.w * b.d;
      if (b.kind === "park" || b.kind === "temple" || b.kind === "shrine") parks++;
      if ((b.kind as string) === "reserve") reserves++;
    }
    landTiles = Math.max(1, landTiles);
    const v = 0.15 + (trees / landTiles) * 2.2 + Math.min(0.15, parks * 0.01) + Math.min(0.3, reserves * 0.08) + (water > 0 ? 0.06 : 0) - s.avgPollution * 0.6 - (built / landTiles) * 0.5;
    return Math.round(Math.min(1, Math.max(0, v + this.natureBonus())) * 1000) / 1000;
  }

  private seasonNotes(day: number): void {
    const doy = this.dayOfYear(day), year = Math.floor(day / 365);
    const post = (n: NatureNote, ok: boolean) => {
      if (!ok || this.notes[n] === year) return;
      this.notes[n] = year;
      this.news.push({ key: `news.nature.${n}`, vars: { pct: Math.round(this.biodiversity * 100) } });
    };
    const season = seasonOf(doy), prev = seasonOf(doy - 1 < 0 ? 364 : doy - 1);
    const hasRiver = this.city.terrain.tiles.some((t) => t === Tile.River);
    const b = this.biodiversity;
    if (season === "spring" && prev !== "spring") {
      post("blossom", true);
      post("quiet", b < 0.2);
    }
    if (season === "summer" && prev !== "summer") post("fireflies", b >= 0.35 && hasRiver);
    if (season === "autumn" && prev !== "autumn") post("geese", b >= 0.3);
    if (season === "autumn" && seasonOf(doy + 14) !== "autumn") post("leaves", true);
    if (season === "winter" && prev !== "winter") post("swans", hasRiver && b >= 0.25);
  }

  takeNews(): { key: string; vars: Record<string, string | number> }[] {
    const n = this.news;
    this.news = [];
    return n;
  }

  save(): unknown {
    return { stress: this.stress, spells: this.spells.map((s) => ({ ...s })), decided: this.decided, records: this.records.map((r) => ({ ...r })), notes: { ...this.notes }, lastDay: this.lastDay };
  }

  load(data: unknown): void {
    this.reset();
    if (!data || typeof data !== "object") return;
    const d = data as Record<string, unknown>;
    const num = (v: unknown, lo: number, hi: number, def: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def);
    this.stress = num(d.stress, 0, 1, 0);
    if (Array.isArray(d.spells))
      for (const sp of (d.spells as Record<string, unknown>[]).slice(-8)) {
        if (!sp || typeof sp !== "object" || !EXTREMES.includes(sp.kind as Extreme)) continue;
        const start = Math.round(num(sp.start, 0, 1e7, 0));
        this.spells.push({ kind: sp.kind as Extreme, start, end: Math.round(num(sp.end, start, start + 5, start)) });
      }
    this.decided = Math.round(num(d.decided, -1, 1e7, -1));
    if (Array.isArray(d.records))
      this.records = (d.records as Record<string, unknown>[]).slice(-12).filter((r) => r && EXTREMES.includes(r.kind as Extreme)).map((r) => ({ day: Math.round(num(r.day, 0, 1e7, 0)), kind: r.kind as Extreme, flooded: Math.round(num(r.flooded, 0, 1e5, 0)), protectedBy: Math.round(num(r.protectedBy, 0, 1e5, 0)) }));
    if (d.notes && typeof d.notes === "object") for (const k of ["blossom", "fireflies", "geese", "leaves", "swans", "quiet"] as NatureNote[]) {
      const v = (d.notes as Record<string, unknown>)[k];
      if (typeof v === "number" && Number.isFinite(v)) this.notes[k] = Math.round(v);
    }
    this.lastDay = Math.round(num(d.lastDay, -1, 1e7, -1));
  }

  reset(): void {
    this.stress = 0;
    this.emissions = 0;
    this.cleanShare = 1;
    this.powerDemand = this.cleanCapacity = this.gasCapacity = 0;
    this.biodiversity = 0;
    this.spells = [];
    this.flooded = [];
    this.floodTiles = [];
    this.saved = 0;
    this.cooling = 0;
    this.places = { reserve: 0, onsen: 0, campsite: 0 };
    this.trails = this.natureVisitors = 0;
    this.records = [];
    this.notes = {};
    this.decided = -1;
    this.lastDay = -1;
    this.news = [];
    if (this.sim) this.sim.climateHappiness = this.sim.climateCost = 0;
  }
}

/** A flood's repair bill after the recovery rule (phase 6, AM): capped, and nothing for a town in debt. */
export function repairBill(raw: number, income: number, money: number): number {
  if (money < 0) return 0;
  return Math.min(raw, Math.max(300, Math.round(income * 0.25)));
}
