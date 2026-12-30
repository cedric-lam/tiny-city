// The region around the city (phase 4, R2–R3). Four neighbouring towns lie beyond the map edges. A neighbour is
// connected by road or rail where those reach its edge of the map, by sea through a container port or a ferry
// pier when its edge is open water, and to every neighbour through an airport. Connected neighbours send and
// take commuters, trade goods through the port and harbour, sell spare power, water and waste capacity, and
// send tourists; they grow with the connections, and a neighbour that passes 5,000 people becomes a satellite
// town. Inside the city each district gets a character from what is built there, can be protected as
// heritage, is slowly redeveloped where land is valuable, and shows gentrification when rents rise fast.
// Pure logic, saved in `ext.region`. Each morning it sets a few numbers the simulation and civics read.
import { CATALOG, type BuildingKind } from "./catalog";
import { WAY_RAIL, WAY_RAIL_BRIDGE, type City } from "./city";
import { DISTRICTS } from "./districts";
import type { GameSystem } from "./game";
import { hash2 } from "./rng";
import type { Simulation } from "./sim";
import { isWater } from "./terrain";

export type Side = "north" | "east" | "south" | "west";
export const SIDES: readonly Side[] = ["north", "east", "south", "west"];
export type Specialism = "industry" | "farming" | "tourism" | "university" | "fishing";
const SPECIALISMS: Specialism[] = ["industry", "farming", "tourism", "university", "fishing"];
/** i18n keys region.town.<n> name the neighbours. */
export const TOWN_NAMES = 12;
export const SATELLITE = 5000;
export type Utility = "power" | "water" | "waste";
export const UTILITIES: readonly Utility[] = ["power", "water", "waste"];
/** Capacity bought from the region per utility (residents served) and its price per day. */
export const BUY_CAPACITY = 4000;
export const BUY_PRICE = 90;

export interface Neighbour {
  side: Side;
  /** Name key index (region.town.<n>). */
  name: number;
  spec: Specialism;
  population: number;
}

export interface Links {
  road: boolean;
  rail: boolean;
  sea: boolean;
  air: boolean;
}

export type DistrictCharacter = "homes" | "shopping" | "business" | "culture" | "green" | "harbour" | "mixed" | "empty";

export interface DistrictState {
  id: number;
  heritage: boolean;
  character: DistrictCharacter;
  /** Land value a week ago and now (for gentrification). */
  lvWeek: number;
  lv: number;
  gentrifying: boolean;
  redeveloped: number;
}

export interface RegionFlows {
  commutersIn: number;
  commutersOut: number;
  exports: number;
  imports: number;
  tourists: number;
  income: number;
  fees: number;
}

const OLD_LOOKS = new Set([0, 1, 2, 3]);

export class Region implements GameSystem {
  readonly id = "region";
  neighbours: Neighbour[] = [];
  links: Record<Side, Links> = { north: off(), east: off(), south: off(), west: off() };
  buying: Record<Utility, boolean> = { power: false, water: false, waste: false };
  districts: DistrictState[] = [];
  flows: RegionFlows = { commutersIn: 0, commutersOut: 0, exports: 0, imports: 0, tourists: 0, income: 0, fees: 0 };
  private lastDay = -1;
  private news: { key: string; vars: Record<string, string | number> }[] = [];
  /** Phase 6, AJ (set by the game): rent controls stop gentrification; regeneration brings it sooner. */
  rentControl: (district: number) => boolean = () => false;
  regenerating: (district: number) => boolean = () => false;

  constructor(private city: City, private sim: Simulation) {
    this.reset();
  }

  /** Neighbours are the same for the same map (seed and style). */
  private makeNeighbours(): Neighbour[] {
    const seed = this.city.seed;
    const used = new Set<number>();
    return SIDES.map((side, i) => {
      let name = Math.floor(hash2(seed, i, 61) * TOWN_NAMES);
      while (used.has(name)) name = (name + 1) % TOWN_NAMES;
      used.add(name);
      const spec = SPECIALISMS[Math.floor(hash2(seed, i, 62) * SPECIALISMS.length)];
      return { side, name, spec, population: 1200 + Math.round(hash2(seed, i, 63) * 2800) };
    });
  }

  /** Which edges of the map roads, rail and open water reach. */
  computeLinks(): void {
    const c = this.city, n = c.size;
    const kinds = new Set<BuildingKind>();
    for (const b of c.buildings.values()) kinds.add(b.kind);
    const air = kinds.has("airport");
    const ships = kinds.has("port") || kinds.has("pier") || kinds.has("harbour");
    for (const side of SIDES) {
      let road = false, rail = false, sea = false;
      for (let k = 0; k < n; k++) {
        const [x, z] = side === "north" ? [k, 0] : side === "south" ? [k, n - 1] : side === "west" ? [0, k] : [n - 1, k];
        const i = c.index(x, z);
        if (c.roads[i]) road = true;
        if (c.ways[i] === WAY_RAIL || c.ways[i] === WAY_RAIL_BRIDGE) rail = true;
        if (isWater(c.terrain.tiles[i])) sea = true;
      }
      this.links[side] = { road, rail, sea: sea && ships, air };
    }
  }

  /** How well a neighbour is reached (0 none .. 1.6 every kind of link). */
  reach(side: Side): number {
    const l = this.links[side];
    return (l.road ? 0.6 : 0) + (l.rail ? 0.5 : 0) + (l.sea ? 0.25 : 0) + (l.air ? 0.25 : 0);
  }

  get connected(): number {
    return SIDES.filter((s) => this.reach(s) > 0).length;
  }

  /** Every morning: links, flows, neighbour growth, district character, heritage, redevelopment, gentrification. */
  update(day: number): void {
    if (this.lastDay < 0) this.lastDay = day;
    while (this.lastDay < day) {
      this.lastDay++;
      this.newDay(this.lastDay);
    }
  }

  private newDay(day: number): void {
    const s = this.sim, c = this.city;
    this.computeLinks();
    let port = 0, harbour = 0, attraction = 0;
    for (const b of c.buildings.values()) {
      if (b.kind === "port") port += CATALOG.port.jobs;
      if (b.kind === "harbour") harbour += CATALOG.harbour.jobs;
    }
    const reachAll = SIDES.reduce((a, side) => a + this.reach(side), 0);
    // Commuting: spare jobs draw workers from connected neighbours; spare workers find jobs there.
    const spareJobs = Math.max(0, s.jobs - s.workers), spareWorkers = Math.max(0, s.workers - s.jobs);
    const pool = this.neighbours.reduce((a, nb) => a + nb.population * 0.5 * Math.min(1, this.reach(nb.side)), 0);
    const f: RegionFlows = { commutersIn: 0, commutersOut: 0, exports: 0, imports: 0, tourists: 0, income: 0, fees: 0 };
    f.commutersIn = Math.round(Math.min(spareJobs * 0.6, pool * 0.1));
    f.commutersOut = Math.round(Math.min(spareWorkers * 0.7, pool * 0.08) * Math.min(1, reachAll));
    // Trade by sea: the port exports, the harbour feeds the shops; the industry and fishing towns trade most.
    const seaLinked = SIDES.some((side) => this.links[side].sea);
    const traders = this.neighbours.filter((nb) => this.reach(nb.side) > 0 && (nb.spec === "industry" || nb.spec === "fishing")).length;
    f.exports = seaLinked ? Math.round(port * (8 + traders * 2)) : 0;
    f.imports = Math.round((harbour + port) * 3 * (seaLinked ? 1 : 0.3));
    // Tourists from the neighbours: more from tourism towns and through an airport.
    for (const nb of this.neighbours) {
      const r = this.reach(nb.side);
      if (r <= 0) continue;
      attraction += nb.population * 0.004 * r * (nb.spec === "tourism" ? 2 : 1);
    }
    f.tourists = Math.round(attraction * (0.5 + s.happiness));
    // Money: commuters spend in town, out-commuters bring wages home, exports pay; bought utilities cost a fee.
    f.income = Math.round((f.commutersIn * 1.2 + f.commutersOut * 1.5 + f.tourists * 2) * s.taxRate * 10 + f.exports * s.taxRate);
    f.fees = UTILITIES.filter((u) => this.buying[u]).length * BUY_PRICE;
    this.flows = f;
    s.regionIncome = f.income;
    s.regionFees = f.fees;
    s.importedCapacity = { power: this.buying.power ? BUY_CAPACITY : 0, water: this.buying.water ? BUY_CAPACITY : 0, waste: this.buying.waste ? BUY_CAPACITY : 0 };
    s.regionTourists = f.tourists;
    // Neighbours grow with their links and the commuting; one passing 5,000 becomes a satellite town.
    for (const nb of this.neighbours) {
      const r = this.reach(nb.side);
      const before = nb.population;
      nb.population = Math.round(nb.population * (1 + 0.002 + 0.006 * Math.min(1, r)) + (r > 0 ? (f.commutersIn + f.commutersOut) * 0.002 : 0));
      if (before < SATELLITE && nb.population >= SATELLITE) this.news.push({ key: "news.satellite", vars: { town: nb.name } });
    }
    this.updateDistricts(day);
  }

  private updateDistricts(day: number): void {
    const c = this.city, s = this.sim;
    const counts = this.districts.map(() => ({ homes: 0, shops: 0, work: 0, culture: 0, green: 0, harbour: 0, all: 0 }));
    for (const b of c.buildings.values()) {
      const d = c.terrain.district[c.index(b.x, b.z)];
      const k = counts[d];
      if (!k) continue;
      const cat = CATALOG[b.kind].category;
      k.all++;
      if (cat === "homes") k.homes++;
      else if (cat === "shops") k.shops++;
      else if (b.kind === "office" || b.kind === "bank") k.work++;
      else if (b.kind === "museum" || b.kind === "temple" || b.kind === "shrine" || b.kind === "library" || b.kind === "tvtower") k.culture += 3;
      else if (b.kind === "park" || b.kind === "plaza") k.green += 2;
      else if (b.kind === "harbour" || b.kind === "port" || b.kind === "pier") k.harbour += 3;
    }
    for (const st of this.districts) {
      const k = counts[st.id];
      const rep = s.districts.find((r) => r.id === st.id);
      st.character = characterOf(k);
      st.lv = rep?.landValue ?? st.lv;
      // The first look at a district only notes its land value (a new or loaded city is not "rising fast").
      if (st.lvWeek <= 0) st.lvWeek = st.lv;
      else if (day % 7 === 0) {
        st.gentrifying = rep !== undefined && rep.population > 200 && st.lv - st.lvWeek > (this.regenerating(st.id) ? 0.015 : 0.04) && !st.heritage && !this.rentControl(st.id);
        if (st.gentrifying) this.news.push({ key: "news.gentrify", vars: { place: DISTRICTS[st.id].name } });
        st.lvWeek = st.lv;
      }
    }
    // Redevelopment: where land is valuable (and not heritage), now and then an old house is rebuilt in a newer
    // look; at most two a day across the city.
    let rebuilt = 0;
    for (const b of [...c.buildings.values()]) {
      if (rebuilt >= 2) break;
      if (b.kind !== "house" || !OLD_LOOKS.has(b.variant)) continue;
      const st = this.districts[c.terrain.district[c.index(b.x, b.z)]];
      if (!st || st.heritage) continue;
      const lv = s.landValue[s.cellIndex(b.x, b.z)] ?? 0;
      if (lv < 0.55 || hash2(b.id, day, 77) > 0.01) continue;
      b.variant = hash2(b.id, day, 78) < 0.5 ? 5 : 7;
      c.touchBuildings();
      st.redeveloped++;
      rebuilt++;
    }
    if (rebuilt) this.news.push({ key: "news.redevelop", vars: { n: rebuilt } });
    // Heritage districts with old houses draw visitors.
    let heritage = 0;
    for (const b of c.buildings.values()) {
      const st = this.districts[c.terrain.district[c.index(b.x, b.z)]];
      if (st?.heritage && b.kind === "house" && OLD_LOOKS.has(b.variant)) heritage++;
    }
    s.regionTourists += Math.round(Math.min(400, heritage * 0.6));
    // Gentrification makes people a little less happy (long-time residents priced out).
    s.regionHappiness = -0.01 * this.districts.filter((d) => d.gentrifying).length;
  }

  setHeritage(id: number, on: boolean): void {
    const st = this.districts.find((d) => d.id === id);
    if (st) st.heritage = on;
  }

  setBuying(u: Utility, on: boolean): void {
    this.buying[u] = on;
    this.sim.importedCapacity[u] = on ? BUY_CAPACITY : 0;
    this.sim.regionFees = UTILITIES.filter((x) => this.buying[x]).length * BUY_PRICE;
    this.sim.refresh();
  }

  takeNews(): { key: string; vars: Record<string, string | number> }[] {
    const out = this.news;
    this.news = [];
    return out;
  }

  save(): unknown {
    return {
      neighbours: this.neighbours.map((n) => n.population),
      buying: { ...this.buying },
      districts: this.districts.map((d) => [d.heritage ? 1 : 0, +d.lvWeek.toFixed(3), d.redeveloped]),
      lastDay: this.lastDay,
    };
  }

  load(data: unknown): void {
    this.reset();
    if (!data || typeof data !== "object") return;
    const d = data as Record<string, unknown>;
    const num = (v: unknown, lo: number, hi: number, def: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def);
    if (Array.isArray(d.neighbours)) this.neighbours.forEach((n, i) => (n.population = Math.round(num((d.neighbours as unknown[])[i], 0, 1e7, n.population))));
    if (d.buying && typeof d.buying === "object") for (const u of UTILITIES) this.buying[u] = (d.buying as Record<string, unknown>)[u] === true;
    if (Array.isArray(d.districts))
      (d.districts as unknown[]).forEach((row, i) => {
        const st = this.districts[i];
        if (!st || !Array.isArray(row)) return;
        st.heritage = row[0] === 1;
        st.lvWeek = num(row[1], 0, 1, 0);
        st.redeveloped = Math.round(num(row[2], 0, 1e6, 0));
      });
    this.lastDay = Math.floor(num(d.lastDay, -1, 1e7, -1));
    this.sim.importedCapacity = { power: this.buying.power ? BUY_CAPACITY : 0, water: this.buying.water ? BUY_CAPACITY : 0, waste: this.buying.waste ? BUY_CAPACITY : 0 };
    this.sim.regionFees = UTILITIES.filter((u) => this.buying[u]).length * BUY_PRICE;
  }

  reset(): void {
    this.neighbours = this.makeNeighbours();
    this.buying = { power: false, water: false, waste: false };
    this.districts = DISTRICTS.map((d) => ({ id: d.id, heritage: false, character: "empty" as DistrictCharacter, lvWeek: 0, lv: 0, gentrifying: false, redeveloped: 0 }));
    this.flows = { commutersIn: 0, commutersOut: 0, exports: 0, imports: 0, tourists: 0, income: 0, fees: 0 };
    this.links = { north: off(), east: off(), south: off(), west: off() };
    this.lastDay = -1;
    this.news = [];
    const s = this.sim;
    if (s) {
      s.regionIncome = s.regionFees = s.regionTourists = s.regionHappiness = 0;
      s.importedCapacity = { power: 0, water: 0, waste: 0 };
    }
  }
}

function off(): Links {
  return { road: false, rail: false, sea: false, air: false };
}

function characterOf(k: { homes: number; shops: number; work: number; culture: number; green: number; harbour: number; all: number }): DistrictCharacter {
  if (k.all < 5) return "empty";
  const scores: [DistrictCharacter, number][] = [["homes", k.homes * 0.6], ["shopping", k.shops * 1.5], ["business", k.work * 2.5], ["culture", k.culture], ["green", k.green], ["harbour", k.harbour]];
  scores.sort((a, b) => b[1] - a[1]);
  return scores[0][1] > k.all * 0.35 ? scores[0][0] : "mixed";
}
