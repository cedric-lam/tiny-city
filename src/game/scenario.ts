// Scenarios (phase 3, E3): goals for a city (population, happiness, money, buildings, a building kind, service
// coverage, land value), an optional day limit and starting money, and optionally the starting city itself.
// Scenario files are plain JSON and untrusted: parseScenario checks every field. Progress is saved in `ext.scenario`.
import { BUILDING_KINDS, type BuildingKind, type ServiceType } from "./catalog";
import type { City } from "./city";
import type { GameSystem } from "./game";
import type { Simulation } from "./sim";
import { MAP_SIZES, MAP_STYLES, type MapStyle } from "./terrain";

export const SCENARIO_FORMAT = "tiny-city-scenario";
export type ObjectiveType =
  | "population" | "happiness" | "money" | "buildings" | "kind" | "coverage" | "landValue"
  // Format 2 (phase 5, AB): read through the game's metrics hook.
  | "transit" | "biodiversity" | "cleanPower" | "visitors" | "rating" | "festivals" | "children" | "twinTowns" | "exports" | "connected" | "trails";
export const OBJECTIVE_TYPES: ObjectiveType[] = ["population", "happiness", "money", "buildings", "kind", "coverage", "landValue", "transit", "biodiversity", "cleanPower", "visitors", "rating", "festivals", "children", "twinTowns", "exports", "connected", "trails"];
/** Objectives in per cent (targets 0–100). */
export const PCT_OBJECTIVES = new Set<ObjectiveType>(["happiness", "coverage", "landValue", "transit", "biodiversity", "cleanPower"]);
const V2_OBJECTIVES = new Set<ObjectiveType>(["transit", "biodiversity", "cleanPower", "visitors", "rating", "festivals", "children", "twinTowns", "exports", "connected", "trails"]);
export type ScenarioSetup = "empty" | "grown" | "ageing" | "bust";
export const SETUPS: readonly ScenarioSetup[] = ["empty", "grown", "ageing", "bust"];

/** Format 2: rules the scenario holds you to. */
export interface Constraints {
  /** Kinds you may not build. */
  banned?: BuildingKind[];
  /** Most road tiles allowed. */
  maxRoads?: number;
  /** Highest tax rate allowed (per cent). */
  maxTax?: number;
}
export const SERVICE_TYPES: ServiceType[] = ["power", "water", "waste", "fire", "health", "education", "library", "safety", "transport", "parks", "internet"];

export interface Objective {
  type: ObjectiveType;
  /** Counts for population, money, buildings and kind; 0–100 (%) for happiness, coverage and land value. */
  target: number;
  kind?: BuildingKind;
  service?: ServiceType;
}

export interface Scenario {
  format: typeof SCENARIO_FORMAT;
  v: 1 | 2;
  name: string;
  description: string;
  /** Days to finish; 0 means no limit. */
  days: number;
  /** Money at the start (omitted: keep the city's money). */
  startMoney?: number;
  objectives: Objective[];
  /** The starting city as a city file (exportText); omitted: play on the current city. */
  city?: string;
  /** Built-in scenarios only: i18n key part (scn.<key>.name / .desc) so their text is translated (phase 4, N4). */
  key?: string;
  /** Format 2 (phase 5, AB): a map of its own (the page restarts on it), how the town starts, rules, and a
   *  score bonus for doing better on one measure. */
  map?: { style: MapStyle; size: number; seed: number };
  setup?: ScenarioSetup;
  /** Buildings the grown setups start with. */
  setupSize?: number;
  constraints?: Constraints;
  bonus?: { type: ObjectiveType; service?: ServiceType; weight: number };
}

export interface ScenarioResult {
  score: number;
  stars: number;
  days: number;
}

export interface ScenarioState {
  scenario: Scenario;
  startDay: number;
  status: "playing" | "won" | "lost";
  /** Set when it ends (format 2 scoring; also for format 1). */
  result?: ScenarioResult;
}

const MAX_OBJECTIVES = 10;

/** True if a scenario uses anything from format 2 (phase 5, AE: the editors pick the format by this). */
export function needsFormat2(sc: Pick<Scenario, "objectives" | "map" | "setup" | "constraints" | "bonus">): boolean {
  return !!(sc.map || sc.setup || sc.constraints || sc.bonus || sc.objectives.some((o) => V2_OBJECTIVES.has(o.type)));
}

export function parseScenario(input: unknown): { ok: true; scenario: Scenario } | { ok: false; message: string; problem?: { path: string; reason: string } } {
  let raw = input;
  if (typeof input === "string") {
    if (input.length > 6_000_000) return { ok: false, message: "That scenario file is too large." };
    try {
      raw = JSON.parse(input);
    } catch {
      return { ok: false, message: "That file is not a Tiny City scenario." };
    }
  }
  const o = raw as Record<string, unknown>;
  if (!o || typeof o !== "object" || o.format !== SCENARIO_FORMAT) return { ok: false, message: "That file is not a Tiny City scenario." };
  if (o.v !== 1 && o.v !== 2) return { ok: false, message: "That scenario was made by a newer version of Tiny City." };
  const v2 = o.v === 2;
  // Phase 5, AE: the first problem found, with its JSON path, for the file checker.
  const fail = (path: string, reason: string) => ({ ok: false as const, message: "That scenario is damaged.", problem: { path, reason } });
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b-\u001f]/g, "").slice(0, max) : "");
  if (!Array.isArray(o.objectives) || !o.objectives.length || o.objectives.length > MAX_OBJECTIVES) return fail("scenario.objectives", `list of 1 to ${MAX_OBJECTIVES}`);
  const objectives: Objective[] = [];
  for (const ob of o.objectives as Record<string, unknown>[]) {
    if (!ob || typeof ob !== "object" || !OBJECTIVE_TYPES.includes(ob.type as ObjectiveType)) return fail(`scenario.objectives[${objectives.length}].type`, `one of ${OBJECTIVE_TYPES.join(", ")}`);
    const type = ob.type as ObjectiveType;
    if (V2_OBJECTIVES.has(type) && !v2) return fail(`scenario.objectives[${objectives.length}].type`, "needs version 2");
    const pct = PCT_OBJECTIVES.has(type) || type === "rating";
    const target = ob.target;
    if (typeof target !== "number" || !Number.isFinite(target) || target < 0 || target > (pct ? 100 : 1e9)) return fail(`scenario.objectives[${objectives.length}].target`, `number 0 to ${pct ? 100 : 1e9}`);
    const out: Objective = { type, target: Math.round(target) };
    if (type === "kind") {
      if (typeof ob.kind !== "string" || ob.kind === "myhouse" || !BUILDING_KINDS.includes(ob.kind as BuildingKind)) return fail(`scenario.objectives[${objectives.length}].kind`, "a building kind (not your house)");
      out.kind = ob.kind as BuildingKind;
    }
    if (type === "coverage") {
      if (!SERVICE_TYPES.includes(ob.service as ServiceType)) return fail(`scenario.objectives[${objectives.length}].service`, `one of ${SERVICE_TYPES.join(", ")}`);
      out.service = ob.service as ServiceType;
    }
    objectives.push(out);
  }
  const days = o.days === undefined ? 0 : o.days;
  if (typeof days !== "number" || !Number.isInteger(days) || days < 0 || days > 3650) return fail("scenario.days", "whole number 0 to 3650");
  const sc: Scenario = { format: SCENARIO_FORMAT, v: v2 ? 2 : 1, name: text(o.name, 60) || "Scenario", description: text(o.description, 400), days, objectives };
  if (o.startMoney !== undefined) {
    if (typeof o.startMoney !== "number" || !Number.isFinite(o.startMoney) || o.startMoney < 0 || o.startMoney > 1e9) return fail("scenario.startMoney", "number 0 to 1000000000");
    sc.startMoney = Math.round(o.startMoney);
  }
  if (o.city !== undefined) {
    if (typeof o.city !== "string" || o.city.length > 5_500_000) return fail("scenario.city", "a city file as text");
    sc.city = o.city;
  }
  if (!v2 && (o.map !== undefined || o.setup !== undefined || o.constraints !== undefined || o.bonus !== undefined)) return fail(`scenario.${["map", "setup", "constraints", "bonus"].find((k) => o[k] !== undefined)}`, "needs version 2");
  if (o.map !== undefined) {
    const m = o.map as Record<string, unknown>;
    if (!m || typeof m !== "object" || !MAP_STYLES.includes(m.style as MapStyle) || !(MAP_SIZES as readonly number[]).includes(m.size as number) || !Number.isInteger(m.seed) || (m.seed as number) < 0 || (m.seed as number) >= 2 ** 31) return fail("scenario.map", `style one of ${MAP_STYLES.join(", ")}; size one of ${MAP_SIZES.join(", ")}; seed whole number 0 to 2147483647`);
    sc.map = { style: m.style as MapStyle, size: m.size as number, seed: m.seed as number };
  }
  if (o.setup !== undefined) {
    if (!SETUPS.includes(o.setup as ScenarioSetup)) return fail("scenario.setup", `one of ${SETUPS.join(", ")}`);
    sc.setup = o.setup as ScenarioSetup;
  }
  if (o.setupSize !== undefined) {
    if (!Number.isInteger(o.setupSize) || (o.setupSize as number) < 50 || (o.setupSize as number) > 4500) return fail("scenario.setupSize", "whole number 50 to 4500");
    sc.setupSize = o.setupSize as number;
  }
  if (o.constraints !== undefined) {
    const c = o.constraints as Record<string, unknown>;
    if (!c || typeof c !== "object") return fail("scenario.constraints", "must be an object");
    const out: Constraints = {};
    if (c.banned !== undefined) {
      if (!Array.isArray(c.banned) || c.banned.length > 30 || !c.banned.every((k) => BUILDING_KINDS.includes(k as BuildingKind) && k !== "myhouse")) return fail("scenario.constraints.banned", "list of at most 30 building kinds (not your house)");
      out.banned = [...new Set(c.banned as BuildingKind[])];
    }
    if (c.maxRoads !== undefined) {
      if (!Number.isInteger(c.maxRoads) || (c.maxRoads as number) < 10 || (c.maxRoads as number) > 100000) return fail("scenario.constraints.maxRoads", "whole number 10 to 100000");
      out.maxRoads = c.maxRoads as number;
    }
    if (c.maxTax !== undefined) {
      if (!Number.isInteger(c.maxTax) || (c.maxTax as number) < 0 || (c.maxTax as number) > 20) return fail("scenario.constraints.maxTax", "whole number 0 to 20");
      out.maxTax = c.maxTax as number;
    }
    sc.constraints = out;
  }
  if (o.bonus !== undefined) {
    const b = o.bonus as Record<string, unknown>;
    if (!b || typeof b !== "object" || !OBJECTIVE_TYPES.includes(b.type as ObjectiveType) || b.type === "kind" || typeof b.weight !== "number" || !Number.isFinite(b.weight) || b.weight < 0 || b.weight > 1000) return fail("scenario.bonus", "type (not kind) and weight 0 to 1000");
    if (b.type === "coverage" && !SERVICE_TYPES.includes(b.service as ServiceType)) return fail("scenario.bonus.service", `one of ${SERVICE_TYPES.join(", ")}`);
    sc.bonus = { type: b.type as ObjectiveType, weight: b.weight, ...(b.type === "coverage" ? { service: b.service as ServiceType } : {}) };
  }
  // A built-in scenario keeps its translation key through save and load (phase 4, P).
  const key = (raw as { key?: unknown }).key;
  if (typeof key === "string" && SAMPLE_KEYS.has(key)) sc.key = key;
  return { ok: true, scenario: sc };
}

/** Built-in examples (also a starting point for the editor). */
export const SAMPLE_SCENARIOS: Scenario[] = [
  {
    key: "greenTown", format: SCENARIO_FORMAT, v: 1, name: "Green town", description: "Grow to 2,000 residents while keeping people happy and every home near a park.", days: 20, startMoney: 60000,
    objectives: [{ type: "population", target: 2000 }, { type: "happiness", target: 70 }, { type: "coverage", target: 60, service: "parks" }],
  },
  {
    key: "marketStreet", format: SCENARIO_FORMAT, v: 1, name: "Market street", description: "Open 6 cafés, reach 300 buildings and save up 100,000.", days: 30,
    objectives: [{ type: "kind", target: 6, kind: "cafe" }, { type: "buildings", target: 300 }, { type: "money", target: 100000 }],
  },
  // Phase 4, N4.
  {
    key: "oldTown", format: SCENARIO_FORMAT, v: 1, name: "Old town revival", description: "Build two shrines and a temple and keep people happy.", days: 25,
    objectives: [{ type: "kind", target: 2, kind: "shrine" }, { type: "kind", target: 1, kind: "temple" }, { type: "happiness", target: 65 }],
  },
  {
    key: "nightMarkets", format: SCENARIO_FORMAT, v: 1, name: "Night market nights", description: "Open three night markets and four cafés, and save up 80,000.", days: 30, startMoney: 50000,
    objectives: [{ type: "kind", target: 3, kind: "nightmarket" }, { type: "kind", target: 4, kind: "cafe" }, { type: "money", target: 80000 }],
  },
  {
    key: "commuters", format: SCENARIO_FORMAT, v: 1, name: "Commuter town", description: "Grow to 3,000 residents with buses or trains in reach of most homes.", days: 30,
    objectives: [{ type: "population", target: 3000 }, { type: "coverage", target: 70, service: "transport" }],
  },
  {
    key: "learning", format: SCENARIO_FORMAT, v: 1, name: "City of learning", description: "Schools and libraries for everyone, and land worth living on.", days: 30,
    objectives: [{ type: "coverage", target: 80, service: "education" }, { type: "coverage", target: 60, service: "library" }, { type: "landValue", target: 50 }],
  },
  {
    key: "tightBudget", format: SCENARIO_FORMAT, v: 1, name: "Tight budget", description: "Start with 15,000: reach 1,500 residents and 30,000 in the bank.", days: 40, startMoney: 15000,
    objectives: [{ type: "population", target: 1500 }, { type: "money", target: 30000 }],
  },
];

/** Scenario pack 2 (phase 5, AB): format 2, each with its own win conditions, rules and score bonus. */
const S2 = (o: Omit<Scenario, "format" | "v">): Scenario => ({ format: SCENARIO_FORMAT, v: 2, ...o });
export const PACK2_SCENARIOS: Scenario[] = [
  S2({ key: "festivalCity", name: "Festival city", description: "Fill the calendar: festivals, full theatres and happy visitors.", days: 150, setup: "grown", setupSize: 700,
    objectives: [{ type: "kind", target: 1, kind: "theatre" }, { type: "festivals", target: 4 }, { type: "visitors", target: 1200 }, { type: "rating", target: 4 }], bonus: { type: "visitors", weight: 0.2 } }),
  S2({ key: "ageingTown", name: "Ageing town", description: "Most people here are retired. Care for them, and bring young families back.", days: 140, setup: "ageing", setupSize: 900,
    objectives: [{ type: "coverage", target: 70, service: "health" }, { type: "happiness", target: 60 }, { type: "children", target: 15 }], bonus: { type: "children", weight: 15 } }),
  S2({ key: "boomBust", name: "Boom and bust", description: "The boom is over and the town is broke. Recover without raising tax above 12%.", days: 120, setup: "bust", setupSize: 1300,
    objectives: [{ type: "money", target: 25000 }, { type: "happiness", target: 55 }], constraints: { maxTax: 12 }, bonus: { type: "money", weight: 0.005 } }),
  S2({ key: "greenCity", name: "Green city", description: "Grow on clean power only, with wild nature all around.", days: 150, setup: "empty", startMoney: 100000,
    objectives: [{ type: "population", target: 3000 }, { type: "cleanPower", target: 100 }, { type: "biodiversity", target: 45 }, { type: "happiness", target: 65 }], constraints: { banned: ["gasplant"] }, bonus: { type: "biodiversity", weight: 15 } }),
  S2({ key: "islandStart", name: "Island start", description: "Begin on an island and link it to the region by sea.", days: 180, setup: "empty", startMoney: 80000, map: { style: "islands", size: 256, seed: 51501 },
    objectives: [{ type: "population", target: 1500 }, { type: "kind", target: 1, kind: "harbour" }, { type: "connected", target: 1 }, { type: "happiness", target: 50 }], bonus: { type: "connected", weight: 150 } }),
  S2({ key: "mountainTown", name: "Mountain town", description: "A town of hot springs and trails in the lakeland, with few roads.", days: 150, setup: "empty", startMoney: 70000, map: { style: "lakes", size: 256, seed: 51502 },
    objectives: [{ type: "population", target: 2000 }, { type: "kind", target: 1, kind: "onsen" }, { type: "trails", target: 8 }, { type: "biodiversity", target: 40 }], constraints: { maxRoads: 900 }, bonus: { type: "trails", weight: 5 } }),
  S2({ key: "sisterCity", name: "Sister-city trade", description: "Link up with the region, open a harbour for trade by sea and twin with a neighbour.", days: 120, setup: "grown", setupSize: 1200, startMoney: 60000,
    objectives: [{ type: "connected", target: 3 }, { type: "kind", target: 1, kind: "harbour" }, { type: "twinTowns", target: 1 }], bonus: { type: "exports", weight: 1 } }),
  S2({ key: "transitFirst", name: "Transit first", description: "A big town with few roads: people get about by bus, tram and train.", days: 180, setup: "empty", startMoney: 120000,
    objectives: [{ type: "population", target: 3000 }, { type: "transit", target: 8 }], constraints: { maxRoads: 700 }, bonus: { type: "transit", weight: 20 } }),
];

const SAMPLE_KEYS = new Set([...SAMPLE_SCENARIOS, ...PACK2_SCENARIOS].map((x) => x.key));

export class ScenarioSystem implements GameSystem {
  readonly id = "scenario";
  active: ScenarioState | null = null;
  /** Set by the game: values of the format-2 objectives (phase 5, AB). */
  metric: (o: Objective, startDay: number) => number = () => 0;

  constructor(private city: City, private sim: Simulation) {}

  /** The rules of the active scenario (while it is being played). */
  get rules(): Constraints | null {
    const a = this.active;
    return a && a.status === "playing" ? a.scenario.constraints ?? null : null;
  }

  /** A message if the active scenario does not allow building this; "" if it does. */
  forbids(kind: BuildingKind): string {
    return this.rules?.banned?.includes(kind) ? "banned" : "";
  }

  /** Progress 0–1: the mean of each goal's share done. */
  progress(): number {
    const a = this.active;
    if (!a) return 0;
    const parts = a.scenario.objectives.map((o) => (o.target > 0 ? Math.min(1, this.value(o) / o.target) : 1));
    return parts.reduce((x, y) => x + y, 0) / parts.length;
  }

  /** Score now: progress, and for a win a base and the share of time left, plus the scenario's bonus. */
  score(day: number, won: boolean): ScenarioResult {
    const a = this.active!;
    const sc = a.scenario;
    const used = day - a.startDay;
    const left = sc.days ? Math.max(0, sc.days - used) / sc.days : 1;
    const b = sc.bonus;
    const bonus = b ? Math.min(500, Math.round(this.value({ type: b.type, target: 0, service: b.service }) * b.weight)) : 0;
    const score = Math.round(this.progress() * 1000) + (won ? 500 + Math.round(left * 500) : 0) + bonus;
    const stars = won ? 1 + (left >= 0.3 ? 1 : 0) + (left >= 0.55 ? 1 : 0) : 0;
    return { score, stars, days: used };
  }

  /** Current value of an objective (same units as its target). */
  value(o: Objective): number {
    const s = this.sim;
    switch (o.type) {
      case "population": return s.population;
      case "happiness": return Math.round(s.happiness * 100);
      case "money": return Math.round(s.money);
      case "buildings": return this.city.buildings.size;
      case "kind": {
        let n = 0;
        for (const b of this.city.buildings.values()) if (b.kind === o.kind) n++;
        return n;
      }
      case "coverage": return Math.round((s.serviceShare[o.service!] ?? 0) * 100);
      case "landValue": return Math.round(s.avgLandValue * 100);
      default: return this.metric(o, this.active?.startDay ?? 0);
    }
  }

  start(sc: Scenario, day: number): void {
    this.active = { scenario: sc, startDay: day, status: "playing" };
  }

  abandon(): void {
    this.active = null;
  }

  daysLeft(day: number): number | null {
    const a = this.active;
    if (!a || !a.scenario.days) return null;
    return Math.max(0, a.startDay + a.scenario.days - day);
  }

  /** Check goals; returns "won" or "lost" once, when that happens. */
  check(day: number): "won" | "lost" | null {
    const a = this.active;
    if (!a || a.status !== "playing") return null;
    // Format 2: the tax limit holds while you play.
    const mt = a.scenario.constraints?.maxTax;
    if (mt !== undefined && this.sim.taxRate > mt / 100 + 1e-9) this.sim.setTax(mt / 100);
    if (a.scenario.objectives.every((o) => this.value(o) >= o.target)) {
      a.result = this.score(day, true);
      a.status = "won";
      return "won";
    }
    if (a.scenario.days && day >= a.startDay + a.scenario.days) {
      a.result = this.score(day, false);
      a.status = "lost";
      return "lost";
    }
    return null;
  }

  save(): unknown {
    if (!this.active) return null;
    // The starting city is not kept in the save (the city itself is saved anyway).
    const { city: _c, ...sc } = this.active.scenario;
    return { scenario: sc, startDay: this.active.startDay, status: this.active.status, ...(this.active.result ? { result: { ...this.active.result } } : {}) };
  }

  load(data: unknown): void {
    this.reset();
    const d = data as Record<string, unknown> | null;
    if (!d || typeof d !== "object") return;
    const r = parseScenario(d.scenario);
    if (!r.ok) return;
    const startDay = typeof d.startDay === "number" && Number.isFinite(d.startDay) ? Math.max(0, Math.floor(d.startDay)) : 0;
    const status = d.status === "won" || d.status === "lost" ? d.status : "playing";
    this.active = { scenario: r.scenario, startDay, status };
    const res = d.result as Record<string, unknown> | undefined;
    if (res && typeof res === "object" && [res.score, res.stars, res.days].every((v) => typeof v === "number" && Number.isFinite(v))) this.active.result = { score: Math.round(res.score as number), stars: Math.min(3, Math.max(0, Math.round(res.stars as number))), days: Math.round(res.days as number) };
  }

  reset(): void {
    this.active = null;
  }
}
