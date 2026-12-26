// Scenarios (phase 3, E3): goals for a city (population, happiness, money, buildings, a building kind, service
// coverage, land value), an optional day limit and starting money, and optionally the starting city itself.
// Scenario files are plain JSON and untrusted: parseScenario checks every field. Progress is saved in `ext.scenario`.
import { BUILDING_KINDS, type BuildingKind, type ServiceType } from "./catalog";
import type { City } from "./city";
import type { GameSystem } from "./game";
import type { Simulation } from "./sim";

export const SCENARIO_FORMAT = "tiny-city-scenario";
export type ObjectiveType = "population" | "happiness" | "money" | "buildings" | "kind" | "coverage" | "landValue";
export const OBJECTIVE_TYPES: ObjectiveType[] = ["population", "happiness", "money", "buildings", "kind", "coverage", "landValue"];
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
  v: 1;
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
}

export interface ScenarioState {
  scenario: Scenario;
  startDay: number;
  status: "playing" | "won" | "lost";
}

const MAX_OBJECTIVES = 10;

export function parseScenario(input: unknown): { ok: true; scenario: Scenario } | { ok: false; message: string } {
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
  if (o.v !== 1) return { ok: false, message: "That scenario was made by a newer version of Tiny City." };
  const bad = { ok: false as const, message: "That scenario is damaged." };
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b-\u001f]/g, "").slice(0, max) : "");
  if (!Array.isArray(o.objectives) || !o.objectives.length || o.objectives.length > MAX_OBJECTIVES) return bad;
  const objectives: Objective[] = [];
  for (const ob of o.objectives as Record<string, unknown>[]) {
    if (!ob || typeof ob !== "object" || !OBJECTIVE_TYPES.includes(ob.type as ObjectiveType)) return bad;
    const type = ob.type as ObjectiveType;
    const pct = type === "happiness" || type === "coverage" || type === "landValue";
    const target = ob.target;
    if (typeof target !== "number" || !Number.isFinite(target) || target < 0 || target > (pct ? 100 : 1e9)) return bad;
    const out: Objective = { type, target: Math.round(target) };
    if (type === "kind") {
      if (typeof ob.kind !== "string" || ob.kind === "myhouse" || !BUILDING_KINDS.includes(ob.kind as BuildingKind)) return bad;
      out.kind = ob.kind as BuildingKind;
    }
    if (type === "coverage") {
      if (!SERVICE_TYPES.includes(ob.service as ServiceType)) return bad;
      out.service = ob.service as ServiceType;
    }
    objectives.push(out);
  }
  const days = o.days === undefined ? 0 : o.days;
  if (typeof days !== "number" || !Number.isInteger(days) || days < 0 || days > 3650) return bad;
  const sc: Scenario = { format: SCENARIO_FORMAT, v: 1, name: text(o.name, 60) || "Scenario", description: text(o.description, 400), days, objectives };
  if (o.startMoney !== undefined) {
    if (typeof o.startMoney !== "number" || !Number.isFinite(o.startMoney) || o.startMoney < 0 || o.startMoney > 1e9) return bad;
    sc.startMoney = Math.round(o.startMoney);
  }
  if (o.city !== undefined) {
    if (typeof o.city !== "string" || o.city.length > 5_500_000) return bad;
    sc.city = o.city;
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

const SAMPLE_KEYS = new Set(SAMPLE_SCENARIOS.map((x) => x.key));

export class ScenarioSystem implements GameSystem {
  readonly id = "scenario";
  active: ScenarioState | null = null;

  constructor(private city: City, private sim: Simulation) {}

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
    if (a.scenario.objectives.every((o) => this.value(o) >= o.target)) {
      a.status = "won";
      return "won";
    }
    if (a.scenario.days && day >= a.startDay + a.scenario.days) {
      a.status = "lost";
      return "lost";
    }
    return null;
  }

  save(): unknown {
    if (!this.active) return null;
    // The starting city is not kept in the save (the city itself is saved anyway).
    const { city: _c, ...sc } = this.active.scenario;
    return { scenario: sc, startDay: this.active.startDay, status: this.active.status };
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
  }

  reset(): void {
    this.active = null;
  }
}
