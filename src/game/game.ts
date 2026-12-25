// The whole simulation: city, clock, traffic and auto-grow. main.ts calls update(dt) once per frame.
import { AutoGrow } from "./autogrow";
import { CATALOG, type BuildingKind } from "./catalog";
import { City, type Result } from "./city";
import { Clock } from "./clock";
import { CLOCK, SAVE_KEY, WORLD_SEED, type Quality } from "./config";
import { decodeRle, encodeRle, makeSave, parseSave, type KeyValueStore } from "./save";
import { BRIDGE, WAY_PATH, WAY_RAIL, WAY_RAIL_BRIDGE, ZONE_OFFICE } from "./city";
import { Land } from "./land";
import { isWater } from "./terrain";
import { Calendar, eventStart, eventsOn, type EventId } from "./calendar";
import { Life } from "./life";
import { Simulation } from "./sim";
import { Traffic } from "./traffic";

/** A part of the game with state of its own that goes into the save. */
export interface GameSystem {
  readonly id: string;
  save(): unknown;
  /** Load a save block. `data` may be missing (older save) or damaged: then use defaults. Never throw. */
  load(data: unknown): void;
  reset(): void;
}

/** Undo history length. */
const UNDO_DEPTH = 40;

/** What undo restores: the map layers, buildings, my-house level and the money (refunds included). */
interface Snapshot {
  label: string;
  roads: number[];
  trees: number[];
  buildings: { kind: BuildingKind; x: number; z: number; rot: number; variant: number }[];
  level: number;
  rng: number;
  money: number;
  ways: number[];
  zones: number[];
}

/** Price per road and bridge tile, path tile, rail tile and rail over water. */
export const ROAD_COST = { road: 40, bridge: 250, path: 15, rail: 120, railBridge: 400 };

/** Seconds between auto-grow steps, and buildings per step. */
const GROW_INTERVAL = 0.05;
const GROW_BUDGET = 14;

export class Game {
  readonly city: City;
  readonly clock = new Clock();
  readonly traffic: Traffic;
  readonly sim: Simulation;
  readonly calendar: Calendar;
  readonly life: Life;
  readonly land: Land;
  private seenDay = -1;
  private readonly grower: AutoGrow;
  autoGrowing = false;
  private growTimer = 0;
  /** Milliseconds the last update took, measured by main.ts (the game itself never reads the clock). */
  simMs = 0;
  /** In-game hours that passed in the last update. */
  lastHours = 0;
  /** Last message for the HUD. */
  message: Result = { ok: true, message: "" };

  constructor(seed = WORLD_SEED, size?: number) {
    this.city = new City(seed, size);
    this.traffic = new Traffic(this.city);
    this.grower = new AutoGrow(this.city);
    this.sim = new Simulation(this.city);
    this.calendar = new Calendar(seed);
    this.life = new Life(this.city);
    this.land = new Land(this.city, this.sim);
    this.systems.push(this.sim, this.calendar, this.life, this.land);
  }

  update(dt: number): void {
    this.lastHours = this.clock.update(dt);
    if (this.autoGrowing) {
      this.growTimer += dt;
      while (this.growTimer >= GROW_INTERVAL) {
        this.growTimer -= GROW_INTERVAL;
        const r = this.grower.step(GROW_BUDGET);
        if (r.finished) {
          this.autoGrowing = false;
          this.say(true, `Auto-grow finished: ${this.city.buildings.size} buildings.`);
          break;
        }
      }
    }
    this.traffic.update(dt);
    const c = this.clock;
    if (c.day !== this.seenDay) {
      this.seenDay = c.day;
      const today = eventsOn(c.dayOfYear);
      this.sim.eventBoost = today.reduce((k, e) => k * e.shops, 1);
      for (const e of today) if (e.id === "nightMarket" || eventStart(e.id) === c.dayOfYear) this.sim.post(`news.event.${e.id}`);
    }
    this.sim.update(this.lastHours, c.day, c.hour, dt);
    this.calendar.update(this.lastHours, c.day, c.dayOfYear, c.hour);
    this.life.update(c.day, this.sim.income);
    if (!this.autoGrowing) this.land.update(this.lastHours);
  }

  /** Test control: jump to the first day of an event (keeps the hour). */
  jumpToEvent(id: EventId): void {
    this.clock.setDayOfYear(eventStart(id));
    this.calendar.settle(this.clock.day, this.clock.dayOfYear, this.clock.hour);
  }

  /** Changes whenever anything worth saving changes. */
  get changeStamp(): number {
    const c = this.city;
    return c.buildingsRevision * 7 + c.roadsRevision * 3 + c.treesRevision + c.myHouseLevel * 1000003 + c.waysRevision * 11 + c.zonesRevision * 13;
  }

  setQuality(q: Quality): void {
    this.traffic.quality = q;
  }

  // ---- undo / redo -----------------------------------------------------------

  private undoStack: Snapshot[] = [];
  private redoStack: Snapshot[] = [];

  private snapshot(label: string): Snapshot {
    const c = this.city;
    return {
      label,
      roads: encodeRle(c.roads),
      trees: encodeRle(c.trees),
      buildings: [...c.buildings.values()].map((b) => ({ kind: b.kind, x: b.x, z: b.z, rot: b.rot, variant: b.variant })),
      level: c.myHouseLevel,
      rng: c.rng.state,
      money: this.sim.money,
      ways: encodeRle(c.ways),
      zones: encodeRle(c.zones),
    };
  }

  private restoreSnapshot(s: Snapshot): void {
    const n = this.city.size * this.city.size;
    this.city.restore(decodeRle(s.roads, n, BRIDGE)!, decodeRle(s.trees, n, 8)!, s.buildings, s.level, s.rng, decodeRle(s.ways, n, WAY_RAIL_BRIDGE)!, decodeRle(s.zones, n, ZONE_OFFICE)!);
    this.sim.money = s.money;
    this.traffic.clear();
  }

  /** Run a player action with an undo point; the point is dropped if nothing changed. */
  private undoable(r: () => Result): Result {
    if (this.autoGrowing) return r();
    const before = this.snapshot("");
    const stamp = this.changeStamp;
    const res = r();
    if (res.ok && this.changeStamp !== stamp) {
      before.label = res.message.replace(/\.$/, "");
      this.undoStack.push(before);
      if (this.undoStack.length > UNDO_DEPTH) this.undoStack.shift();
      this.redoStack = [];
    }
    return res;
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  undo(): Result {
    const s = this.undoStack.pop();
    if (!s) return this.say(false, "Nothing to undo.");
    const now = this.snapshot(s.label);
    this.restoreSnapshot(s);
    this.redoStack.push(now);
    return this.say(true, `Undone: ${s.label}.`);
  }

  redo(): Result {
    const s = this.redoStack.pop();
    if (!s) return this.say(false, "Nothing to redo.");
    const now = this.snapshot(s.label);
    this.restoreSnapshot(s);
    this.undoStack.push(now);
    return this.say(true, `Redone: ${s.label}.`);
  }

  /** Move: pick a building up (its price is refunded) so the player can place it again. Returns its kind. */
  pickUp(x: number, z: number): (Result & { kind?: BuildingKind }) {
    const b = this.city.buildingAt(x, z);
    if (!b) return this.say(false, "Nothing to remove here.");
    if (b.kind === "myhouse") return this.say(false, "Use Remove and place your house again to move it.");
    const kind = b.kind;
    const r = this.undoable(() => {
      const res = this.city.removeAt(x, z);
      if (res.ok) this.sim.refund(this.sim.costOf(kind));
      return res.ok ? { ok: true, message: `${CATALOG[kind].label} picked up. Click where it should go` } : res;
    });
    return { ...this.report(r), kind };
  }

  // ---- player actions (the UI calls only these) ----------------------------

  placeBuilding(kind: BuildingKind, hoverX: number, hoverZ: number, rot: number): Result {
    return this.undoable(() => this.do_placeBuilding(kind, hoverX, hoverZ, rot));
  }

  private do_placeBuilding(kind: BuildingKind, hoverX: number, hoverZ: number, rot: number): Result {
    if (!this.sim.isUnlocked(kind)) return this.say(false, `${CATALOG[kind].label} unlocks at ${this.sim.unlockedAt(kind)} residents.`);
    const cost = this.sim.costOf(kind);
    if (!this.sim.canAfford(kind)) return this.say(false, `Not enough money: ${CATALOG[kind].label} costs ${cost}. Income arrives every morning.`);
    const a = this.city.anchorFor(kind, hoverX, hoverZ, rot);
    const r = this.city.place(kind, a.x, a.z, rot);
    if (r.ok) this.sim.spend(cost);
    return this.report(r);
  }

  /** Price of a road or bridge path (per tile). */
  pathCost(tiles: number, bridge: boolean): number {
    return this.sim.policies.freeBuilding ? 0 : tiles * (bridge ? ROAD_COST.bridge : ROAD_COST.road);
  }

  placeRoad(ax: number, az: number, bx: number, bz: number): Result {
    return this.undoable(() => this.do_placeRoad(ax, az, bx, bz));
  }

  private do_placeRoad(ax: number, az: number, bx: number, bz: number): Result {
    const path = this.city.planRoad(ax, az, bx, bz);
    const fresh = path.filter(([x, z]) => !this.city.isRoad(x, z)).length;
    const cost = this.pathCost(fresh, false);
    if (this.sim.money < cost) return this.say(false, `Not enough money: this road costs ${cost}. Income arrives every morning.`);
    const r = this.city.placeRoad(path);
    if (r.ok) this.sim.spend(cost);
    return this.report(r);
  }

  placeBridge(ax: number, az: number, bx: number, bz: number): Result {
    return this.undoable(() => this.do_placeBridge(ax, az, bx, bz));
  }

  private do_placeBridge(ax: number, az: number, bx: number, bz: number): Result {
    const path = this.city.planBridge(ax, az, bx, bz);
    const cost = this.pathCost(path.length, true);
    if (this.sim.money < cost) return this.say(false, `Not enough money: this bridge costs ${cost}. Income arrives every morning.`);
    const r = this.city.placeBridge(path);
    if (r.ok) this.sim.spend(cost);
    return this.report(r);
  }

  /** Lay a pedestrian path (two clicks, like a road). */
  placePath(ax: number, az: number, bx: number, bz: number): Result {
    return this.undoable(() => this.layWay(WAY_PATH, ax, az, bx, bz));
  }

  /** Lay railway; water tiles become rail bridges; roads become level crossings. */
  placeRail(ax: number, az: number, bx: number, bz: number): Result {
    return this.undoable(() => this.layWay(WAY_RAIL, ax, az, bx, bz));
  }

  /** Price of a path or rail line before building it. */
  wayCost(kind: number, ax: number, az: number, bx: number, bz: number): number {
    if (this.sim.policies.freeBuilding) return 0;
    let cost = 0;
    for (const [x, z] of this.city.planRoad(ax, az, bx, bz)) {
      if (!this.city.inBounds(x, z)) continue;
      const i = this.city.index(x, z);
      if (kind === WAY_PATH) cost += this.city.ways[i] === WAY_PATH ? 0 : ROAD_COST.path;
      else if (this.city.ways[i] < WAY_RAIL) cost += isWater(this.city.tile(x, z)) ? ROAD_COST.railBridge : ROAD_COST.rail;
    }
    return cost;
  }

  private layWay(kind: number, ax: number, az: number, bx: number, bz: number): Result {
    const path = this.city.planRoad(ax, az, bx, bz);
    const cost = this.wayCost(kind, ax, az, bx, bz);
    if (this.sim.money < cost) return this.say(false, `Not enough money: this ${kind === WAY_PATH ? "path" : "railway"} costs ${cost}. Income arrives every morning.`);
    const r = this.city.placeWay(kind, path);
    if (r.ok) this.sim.spend(cost);
    return this.report(r);
  }

  /** Zone a rectangle for homes (1), shops (2), offices (3), or 0 to de-zone. Free. */
  zone(zone: number, ax: number, az: number, bx: number, bz: number): Result {
    return this.undoable(() => this.report(this.city.zoneArea(Math.max(0, Math.min(3, zone | 0)), ax, az, bx, bz)));
  }

  placeTree(x: number, z: number): Result {
    return this.undoable(() => this.do_placeTree(x, z));
  }

  private do_placeTree(x: number, z: number): Result {
    return this.report(this.city.placeTree(x, z));
  }

  remove(x: number, z: number): Result {
    return this.undoable(() => this.do_remove(x, z));
  }

  private do_remove(x: number, z: number): Result {
    return this.report(this.city.removeAt(x, z));
  }

  bulldoze(ax: number, az: number, bx: number, bz: number): Result {
    return this.undoable(() => this.do_bulldoze(ax, az, bx, bz));
  }

  private do_bulldoze(ax: number, az: number, bx: number, bz: number): Result {
    return this.report(this.city.bulldoze(ax, az, bx, bz));
  }

  expandMyHouse(): Result {
    return this.undoable(() => this.do_expandMyHouse());
  }

  private do_expandMyHouse(): Result {
    return this.report(this.city.expandMyHouse());
  }

  toggleAutoGrow(): Result {
    this.autoGrowing = !this.autoGrowing;
    this.growTimer = 0;
    return this.say(true, this.autoGrowing ? "Auto-grow is building the city. Press again to stop." : `Auto-grow stopped at ${this.city.buildings.size} buildings.`);
  }

  setClockSpeed(index: number): void {
    this.clock.speedIndex = Math.min(Math.max(0, index | 0), CLOCK.speeds.length - 1);
  }

  newCity(): Result {
    this.autoGrowing = false;
    this.city.clearAll();
    this.grower.reset();
    this.traffic.clear();
    this.undoStack = [];
    this.redoStack = [];
    this.clock.setHour(CLOCK.startHour);
    this.clock.day = 0;
    for (const s of this.systems) s.reset();
    return this.say(true, "Fresh land. Build something!");
  }

  // ---- save and load -------------------------------------------------------

  saveTo(store: KeyValueStore, view?: unknown): Result {
    const data = makeSave(this.city, this.clock.hour, this.clock.speedIndex, view, this.clock.day, this.saveExtensions());
    try {
      store.setItem(SAVE_KEY, JSON.stringify(data));
    } catch {
      return this.say(false, "Could not save: the browser refused (storage full or blocked).");
    }
    return { ok: true, message: "Saved." };
  }

  /** The city as a JSON file to share or keep (same format as the browser save). */
  exportText(view?: unknown): string {
    return JSON.stringify(makeSave(this.city, this.clock.hour, this.clock.speedIndex, view, this.clock.day, this.saveExtensions()));
  }

  /** Load a city file. Checked like a save: nothing changes if it is bad. */
  importText(json: string): Result & { view?: unknown } {
    const store: KeyValueStore = { getItem: () => json, setItem: () => {} };
    return this.loadFrom(store);
  }

  /** Load the saved city. Returns the saved view state too. Nothing changes if the save is bad. */
  loadFrom(store: KeyValueStore): Result & { view?: unknown } {
    let json: string | null;
    try {
      json = store.getItem(SAVE_KEY);
    } catch {
      return this.say(false, "Could not read the save: the browser refused.");
    }
    if (!json) return this.say(false, "No saved city yet.");
    const parsed = parseSave(json, this.city);
    if (!parsed.ok) return this.say(false, parsed.message);
    const d = parsed.data;
    this.autoGrowing = false;
    const buildings = d.buildings.map(([kind, x, z, rot, variant]) => ({ kind: kind as BuildingKind, x, z, rot, variant }));
    this.city.restore(parsed.roads, parsed.trees, buildings, d.myHouseLevel, d.rng);
    this.undoStack = [];
    this.redoStack = [];
    this.grower.reset();
    this.traffic.clear();
    if (Number.isFinite(d.hour)) this.clock.setHour(d.hour);
    this.clock.day = Math.floor(d.day);
    this.loadExtensions(d.ext);
    this.setClockSpeed(d.clockSpeed);
    return { ...this.say(true, `Loaded your city: ${this.city.buildings.size} buildings.`), view: d.view };
  }

  // ---- systems with their own save block (phase 2) -------------------------

  /** Systems that keep state in the save (`ext` block, one entry per id). */
  readonly systems: GameSystem[] = [];

  private saveExtensions(): Record<string, unknown> {
    const ext: Record<string, unknown> = {};
    for (const s of this.systems) ext[s.id] = s.save();
    return ext;
  }

  private loadExtensions(ext: Record<string, unknown>): void {
    // Each system validates its own block and falls back to defaults; an old save simply has no block.
    for (const s of this.systems) s.load(ext[s.id]);
  }

  private report(r: Result): Result {
    this.message = { ok: r.ok, message: r.message };
    return this.message;
  }

  private say(ok: boolean, message: string): Result {
    return this.report({ ok, message });
  }
}
