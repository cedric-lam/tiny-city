// Public transport lines (phase 4, S1). The player draws a line through stops of one mode (bus stops, tram
// stops, subway entrances, monorail stations, cable-car stations or train stations), gives it a colour, a
// timetable (minutes between departures) and a fare. Each day every line gets riders from the people living and
// working near its stops (fewer when the fare is high or the wait long), transfers where lines share a stop,
// crowding from riders against the vehicles the timetable runs, delays on road modes when traffic is heavy
// (bus lanes remove them), fare income and running costs. Lines shift trips off the roads and make people a
// little happier. A car park beside a station feeds it park-and-ride riders. Pure logic, saved in `ext.lines`.
import { CATALOG, type BuildingKind } from "./catalog";
import type { City } from "./city";
import type { GameSystem } from "./game";
import type { Simulation } from "./sim";

export type Mode = "bus" | "tram" | "subway" | "monorail" | "cablecar" | "train";
export const MODES: readonly Mode[] = ["bus", "tram", "subway", "monorail", "cablecar", "train"];
/** The stop building each mode uses. */
export const STOP_KIND: Record<Mode, BuildingKind> = { bus: "busstop", tram: "tramstop", subway: "subway", monorail: "monorail", cablecar: "cablecar", train: "station" };
/** Riders a vehicle carries, its running cost per day, and whether it shares the road with cars. */
export const MODE_SPEC: Record<Mode, { capacity: number; cost: number; road: boolean; speed: number }> = {
  bus: { capacity: 60, cost: 8, road: true, speed: 0.6 },
  tram: { capacity: 150, cost: 14, road: true, speed: 0.8 },
  subway: { capacity: 600, cost: 40, road: false, speed: 1.6 },
  monorail: { capacity: 300, cost: 26, road: false, speed: 1.3 },
  cablecar: { capacity: 40, cost: 6, road: false, speed: 0.7 },
  train: { capacity: 500, cost: 36, road: false, speed: 1.5 },
};
export const HEADWAYS = [5, 10, 15, 30] as const;
export const COLOURS = [0xe8452c, 0x2a7ad8, 0x3aa860, 0xf0b030, 0x9a5ad8, 0xe86aa0, 0x3ab8c8, 0x8a6a4a];
export const MAX_LINES = 24;
export const MAX_STOPS = 16;
/** Service hours a day. */
const HOURS = 18;
/** Walking distance to a stop, in tiles. */
const CATCH = 8;

export interface TransitLine {
  id: number;
  mode: Mode;
  colour: number;
  /** Stop building ids in order. */
  stops: number[];
  headway: (typeof HEADWAYS)[number];
  fare: number;
  /** Phase 6, AL: bus priority (its own lane and green waves at signals) on a bus or tram line. */
  priority?: boolean;
}
/** Running cost a day of bus priority on one line. */
export const PRIORITY_COST = 20;

export interface LineStats {
  riders: number;
  transfers: number;
  vehicles: number;
  /** Riders against seats, 0.. (over 1 is crowded). */
  crowding: number;
  /** Minutes late on average. */
  delay: number;
  income: number;
  cost: number;
}

export class Lines implements GameSystem {
  readonly id = "lines";
  lines: TransitLine[] = [];
  stats = new Map<number, LineStats>();
  /** Policies (phase 4, S2): bus and tram lanes, a congestion charge, priority for fire engines and police. */
  busLanes = false;
  congestionCharge = false;
  emergencyPriority = false;
  private nextId = 1;
  private lastDay = -1;

  constructor(private city: City, private sim: Simulation, private congestion: () => number) {}

  /** Stops of a line that still exist and are of the right kind. */
  validStops(l: TransitLine): number[] {
    return l.stops.filter((id) => this.city.buildings.get(id)?.kind === STOP_KIND[l.mode]);
  }

  create(mode: Mode): TransitLine | null {
    if (this.lines.length >= MAX_LINES) return null;
    const used = new Set(this.lines.map((l) => l.colour));
    const colour = COLOURS.find((c) => !used.has(c)) ?? COLOURS[this.lines.length % COLOURS.length];
    const l: TransitLine = { id: this.nextId++, mode, colour, stops: [], headway: 10, fare: mode === "cablecar" ? 200 : mode === "bus" ? 100 : 150 };
    this.lines.push(l);
    return l;
  }

  /** Add (or, if it is the last stop, remove) a stop. Returns a message for the player. */
  toggleStop(lineId: number, buildingId: number): { ok: boolean; message: string } {
    const l = this.lines.find((x) => x.id === lineId);
    const b = this.city.buildings.get(buildingId);
    if (!l || !b) return { ok: false, message: "Click a stop for this line." };
    if (b.kind !== STOP_KIND[l.mode]) return { ok: false, message: `This line needs a ${CATALOG[STOP_KIND[l.mode]].label}.` };
    if (l.stops[l.stops.length - 1] === buildingId) {
      l.stops.pop();
      return { ok: true, message: "Stop removed from the line." };
    }
    if (l.stops.includes(buildingId)) return { ok: false, message: "That stop is already on this line." };
    if (MODE_SPEC[l.mode].road && roadBeside(this.city, b) < 0) return { ok: false, message: "Buses and trams need their stops beside a road." };
    if (l.stops.length >= MAX_STOPS) return { ok: false, message: `A line has at most ${MAX_STOPS} stops.` };
    l.stops.push(buildingId);
    return { ok: true, message: `Stop ${l.stops.length} added to the line.` };
  }

  remove(lineId: number): void {
    this.lines = this.lines.filter((l) => l.id !== lineId);
    this.stats.delete(lineId);
  }

  set(lineId: number, patch: Partial<Pick<TransitLine, "colour" | "headway" | "fare">>): void {
    const l = this.lines.find((x) => x.id === lineId);
    if (!l) return;
    if (patch.colour !== undefined && COLOURS.includes(patch.colour)) l.colour = patch.colour;
    if (patch.headway !== undefined && (HEADWAYS as readonly number[]).includes(patch.headway)) l.headway = patch.headway;
    if (patch.fare !== undefined && Number.isFinite(patch.fare)) l.fare = Math.round(Math.min(500, Math.max(0, patch.fare)) / 10) * 10;
  }

  private routes = new Map<string, [number, number][]>();

  /**
   * The way a line's vehicles go, as points (tile centres): along the roads for buses and trams (shortest road
   * route between stops), straight from stop to stop for the others (underground, on a beam or on a cable).
   */
  route(l: TransitLine): [number, number][] {
    const stops = this.validStops(l).map((id) => this.city.buildings.get(id)!);
    const key = `${l.mode}:${stops.map((b) => b.id).join(",")}:${MODE_SPEC[l.mode].road ? this.city.roadsRevision : 0}`;
    const hit = this.routes.get(key);
    if (hit) return hit;
    const c = this.city;
    const centre = (b: { x: number; z: number; w: number; d: number }): [number, number] => [b.x + b.w / 2, b.z + b.d / 2];
    const pts: [number, number][] = [];
    for (let i = 0; i < stops.length; i++) {
      const b = stops[i];
      if (!MODE_SPEC[l.mode].road || i === 0) {
        pts.push(centre(b));
        continue;
      }
      // Road route from the road beside the previous stop to the road beside this one.
      const from = roadBeside(c, stops[i - 1]), to = roadBeside(c, b);
      const path = from >= 0 && to >= 0 ? roadPath(c, from, to) : null;
      if (path) for (const t of path) pts.push([(t % c.size) + 0.5, Math.floor(t / c.size) + 0.5]);
      pts.push(centre(b));
    }
    if (this.routes.size > 64) this.routes.clear();
    this.routes.set(key, pts);
    return pts;
  }

  /** Vehicles a line needs for its timetable: a round trip at the mode's speed over the line's length. */
  vehicles(l: TransitLine): number {
    const stops = this.validStops(l).map((id) => this.city.buildings.get(id)!);
    let len = 0;
    for (let i = 1; i < stops.length; i++) len += Math.hypot(stops[i].x - stops[i - 1].x, stops[i].z - stops[i - 1].z);
    const roundTripMin = (2 * len) / MODE_SPEC[l.mode].speed / 6 + stops.length * 1.5;
    return Math.max(1, Math.ceil(roundTripMin / l.headway));
  }

  /** The next departures from a stop (minutes from now) for the station display. */
  departures(buildingId: number, hour: number): { line: TransitLine; minutes: number[] }[] {
    const out: { line: TransitLine; minutes: number[] }[] = [];
    for (const l of this.lines) {
      const at = this.validStops(l).indexOf(buildingId);
      if (at < 0 || this.validStops(l).length < 2) continue;
      if (hour < 5 || hour >= 5 + HOURS) {
        out.push({ line: l, minutes: [] });
        continue;
      }
      const delay = this.stats.get(l.id)?.delay ?? 0;
      const now = Math.round(hour * 60);
      const offset = (at * 3 + l.id * 7) % l.headway;
      const first = l.headway - ((now - offset) % l.headway + l.headway) % l.headway;
      out.push({ line: l, minutes: [0, 1, 2].map((k) => Math.round(first + k * l.headway + delay)) });
    }
    return out;
  }

  /** Daily ridership, money and effects. */
  update(day: number): void {
    if (this.lastDay < 0) this.lastDay = day;
    if (day === this.lastDay) return;
    this.lastDay = day;
    this.recompute();
  }

  recompute(): void {
    const c = this.city, s = this.sim;
    this.stats.clear();
    // People in reach of each stop (residents and jobs within walking distance), counted once per stop.
    const reach = new Map<number, number>();
    const stopOf = (id: number) => {
      if (reach.has(id)) return reach.get(id)!;
      const b = c.buildings.get(id)!;
      let n = 0;
      for (const o of c.buildings.values()) {
        if (Math.abs(o.x - b.x) > CATCH || Math.abs(o.z - b.z) > CATCH) continue;
        n += (CATALOG[o.kind].residents * s.occupancy) + CATALOG[o.kind].jobs * 0.5;
        // Park and ride: a car park by a train, subway or monorail station adds drivers who switch.
        if (o.kind === "carpark" && b.kind !== "busstop" && b.kind !== "tramstop" && Math.abs(o.x - b.x) <= 3 && Math.abs(o.z - b.z) <= 3) n += 250;
      }
      reach.set(id, n);
      return n;
    };
    const linesAt = new Map<number, number>();
    for (const l of this.lines) for (const id of new Set(this.validStops(l))) linesAt.set(id, (linesAt.get(id) ?? 0) + 1);
    const jam = this.congestion();
    let income = 0, cost = 0, riders = 0;
    for (const l of this.lines) {
      const stops = this.validStops(l);
      if (stops.length < 2) continue;
      const spec = MODE_SPEC[l.mode];
      // Share of nearby people who ride each day: more with short waits and low fares, split between lines
      // at the same stop; a line with more stops goes more places.
      const appeal = (0.09 * (10 / (5 + l.headway)) * Math.max(0.15, 1 - l.fare / 450)) * Math.min(1.6, 0.6 + stops.length * 0.1);
      let r = 0, transfers = 0;
      for (const id of stops) {
        const share = 1 / (linesAt.get(id) ?? 1);
        r += stopOf(id) * appeal * share;
        if ((linesAt.get(id) ?? 1) > 1) transfers += stopOf(id) * appeal * share * 0.3;
      }
      r += transfers;
      const vehicles = this.vehicles(l);
      // Seats a day: every departure in both directions, half full on average.
      const seats = spec.capacity * ((HOURS * 60) / l.headway) * 2 * 0.5;
      const crowding = r / Math.max(1, seats);
      const delay = spec.road && !((this.busLanes || l.priority) && (l.mode === "bus" || l.mode === "tram")) ? Math.round(jam * 40 + Math.max(0, crowding - 1) * 4) : Math.round(Math.max(0, crowding - 1) * 3);
      const lineIncome = Math.round(r * l.fare * 0.01);
      const lineCost = vehicles * spec.cost + (l.priority && spec.road ? PRIORITY_COST : 0);
      income += lineIncome;
      cost += lineCost;
      riders += r;
      this.stats.set(l.id, { riders: Math.round(r), transfers: Math.round(transfers), vehicles, crowding: +crowding.toFixed(2), delay, income: lineIncome, cost: lineCost });
    }
    // Congestion charge: fewer cars, a little money from those still driving into the busiest streets.
    const charge = this.congestionCharge ? Math.round(s.population * 0.02 * (0.5 + jam * 4)) : 0;
    s.transitIncome = income + charge;
    s.transitCost = cost;
    s.transitRiders = Math.round(riders);
    // Riders and the charge take trips off the roads (the traffic model draws fewer cars).
    s.carShare = Math.max(0.4, 1 - Math.min(0.4, riders / Math.max(1, s.population * 2)) - (this.congestionCharge ? 0.2 : 0));
  }

  /** Bus priority on a road line (phase 6, AL). */
  setPriority(id: number, on: boolean): { ok: boolean; message: string } {
    const l = this.lines.find((x) => x.id === id);
    if (!l) return { ok: false, message: "No such line." };
    if (!MODE_SPEC[l.mode].road) return { ok: false, message: "Only bus and tram lines share the road." };
    if (on) l.priority = true;
    else delete l.priority;
    return { ok: true, message: on ? "Bus priority on: this line skips the queues." : "Bus priority off." };
  }

  save(): unknown {
    return { lines: this.lines.map((l) => ({ ...l, stops: [...l.stops] })), nextId: this.nextId, busLanes: this.busLanes, congestionCharge: this.congestionCharge, emergencyPriority: this.emergencyPriority };
  }

  load(data: unknown): void {
    this.reset();
    if (!data || typeof data !== "object") return;
    const d = data as Record<string, unknown>;
    if (Array.isArray(d.lines))
      for (const raw of d.lines.slice(0, MAX_LINES) as Record<string, unknown>[]) {
        if (!raw || typeof raw !== "object" || !MODES.includes(raw.mode as Mode) || !Number.isInteger(raw.id)) continue;
        const stops = Array.isArray(raw.stops) ? raw.stops.filter((x): x is number => Number.isInteger(x)).slice(0, MAX_STOPS) : [];
        const l: TransitLine = { id: raw.id as number, mode: raw.mode as Mode, colour: COLOURS.includes(raw.colour as number) ? (raw.colour as number) : COLOURS[0], stops, headway: (HEADWAYS as readonly unknown[]).includes(raw.headway) ? (raw.headway as TransitLine["headway"]) : 10, fare: typeof raw.fare === "number" && Number.isFinite(raw.fare) ? Math.min(500, Math.max(0, Math.round(raw.fare))) : 100 };
        if (raw.priority === true && MODE_SPEC[l.mode].road) l.priority = true;
        this.lines.push(l);
      }
    this.nextId = Math.max(1, Number.isInteger(d.nextId) ? (d.nextId as number) : 1, ...this.lines.map((l) => l.id + 1));
    this.busLanes = d.busLanes === true;
    this.congestionCharge = d.congestionCharge === true;
    this.emergencyPriority = d.emergencyPriority === true;
  }

  reset(): void {
    this.lines = [];
    this.stats.clear();
    this.nextId = 1;
    this.lastDay = -1;
    this.busLanes = this.congestionCharge = this.emergencyPriority = false;
    const s = this.sim;
    if (s) {
      s.transitIncome = s.transitCost = s.transitRiders = 0;
      s.carShare = 1;
    }
  }
}

/** A road tile beside a building (index), or -1. */
function roadBeside(c: City, b: { x: number; z: number; w: number; d: number }): number {
  for (let dz = -1; dz <= b.d; dz++)
    for (let dx = -1; dx <= b.w; dx++) {
      const inside = dx >= 0 && dz >= 0 && dx < b.w && dz < b.d;
      if (inside) continue;
      if (c.isRoad(b.x + dx, b.z + dz)) return c.index(b.x + dx, b.z + dz);
    }
  return -1;
}

/** Shortest road path between two road tiles (breadth first), as tile indices, or null. */
function roadPath(c: City, from: number, to: number): number[] | null {
  const n = c.size;
  const prev = new Int32Array(n * n).fill(-1);
  prev[from] = from;
  const q = [from];
  for (let h = 0; h < q.length && prev[to] < 0; h++) {
    const i = q[h], x = i % n, z = (i - x) / n;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz;
      if (!c.isRoad(nx, nz)) continue;
      const j = nz * n + nx;
      if (prev[j] >= 0) continue;
      prev[j] = i;
      q.push(j);
    }
  }
  if (prev[to] < 0) return null;
  const out: number[] = [];
  for (let i = to; i !== from; i = prev[i]) out.push(i);
  out.push(from);
  return out.reverse();
}
