// The whole simulation: city, clock, traffic and auto-grow. main.ts calls update(dt) once per frame.
import { AutoGrow } from "./autogrow";
import { CATALOG, type BuildingKind } from "./catalog";
import { City, type Result } from "./city";
import { Clock } from "./clock";
import { CLOCK, SAVE_KEY, WORLD_SEED, type Quality } from "./config";
import { makeSave, parseSave, type KeyValueStore } from "./save";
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

/** Price per road and bridge tile. */
export const ROAD_COST = { road: 40, bridge: 250 };

/** Seconds between auto-grow steps, and buildings per step. */
const GROW_INTERVAL = 0.05;
const GROW_BUDGET = 14;

export class Game {
  readonly city: City;
  readonly clock = new Clock();
  readonly traffic: Traffic;
  readonly sim: Simulation;
  private readonly grower: AutoGrow;
  autoGrowing = false;
  private growTimer = 0;
  /** In-game hours that passed in the last update. */
  lastHours = 0;
  /** Last message for the HUD. */
  message: Result = { ok: true, message: "" };

  constructor(seed = WORLD_SEED, size?: number) {
    this.city = new City(seed, size);
    this.traffic = new Traffic(this.city);
    this.grower = new AutoGrow(this.city);
    this.sim = new Simulation(this.city);
    this.systems.push(this.sim);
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
    this.sim.update(this.lastHours, this.clock.day, this.clock.hour, dt);
  }

  /** Changes whenever anything worth saving changes. */
  get changeStamp(): number {
    const c = this.city;
    return c.buildingsRevision * 7 + c.roadsRevision * 3 + c.treesRevision + c.myHouseLevel * 1000003;
  }

  setQuality(q: Quality): void {
    this.traffic.quality = q;
  }

  // ---- player actions (the UI calls only these) ----------------------------

  placeBuilding(kind: BuildingKind, hoverX: number, hoverZ: number, rot: number): Result {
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
    const path = this.city.planRoad(ax, az, bx, bz);
    const fresh = path.filter(([x, z]) => !this.city.isRoad(x, z)).length;
    const cost = this.pathCost(fresh, false);
    if (this.sim.money < cost) return this.say(false, `Not enough money: this road costs ${cost}. Income arrives every morning.`);
    const r = this.city.placeRoad(path);
    if (r.ok) this.sim.spend(cost);
    return this.report(r);
  }

  placeBridge(ax: number, az: number, bx: number, bz: number): Result {
    const path = this.city.planBridge(ax, az, bx, bz);
    const cost = this.pathCost(path.length, true);
    if (this.sim.money < cost) return this.say(false, `Not enough money: this bridge costs ${cost}. Income arrives every morning.`);
    const r = this.city.placeBridge(path);
    if (r.ok) this.sim.spend(cost);
    return this.report(r);
  }

  placeTree(x: number, z: number): Result {
    return this.report(this.city.placeTree(x, z));
  }

  remove(x: number, z: number): Result {
    return this.report(this.city.removeAt(x, z));
  }

  bulldoze(ax: number, az: number, bx: number, bz: number): Result {
    return this.report(this.city.bulldoze(ax, az, bx, bz));
  }

  expandMyHouse(): Result {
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
