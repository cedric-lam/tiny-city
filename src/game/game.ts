// The whole simulation: city, clock, traffic and auto-grow. main.ts calls update(dt) once per frame.
import { AutoGrow, type GrowOptions } from "./autogrow";
import { CATALOG, footprint, type BuildingKind } from "./catalog";
import { City, type Result } from "./city";
import { Clock } from "./clock";
import { BACKUP_KEY, CLOCK, DAMAGED_KEY, PREV_KEY, SAVE_KEY, WORLD_SEED, type Quality } from "./config";
import { decodeRle, encodeRle, makeSave, parseSave, unpackIds, type KeyValueStore } from "./save";
import { BRIDGE, WAY_PATH, WAY_RAIL, WAY_RAIL_BRIDGE, ZONE_OFFICE } from "./city";
import { Land } from "./land";
import { Tile, isWater } from "./terrain";
import { captureArea, isEmpty, type Blueprint } from "./blueprint";
import { Calendar, SEASON_NEWS, dayOfYearOf, eventStart, eventsOn, type EventId } from "./calendar";
import { Life } from "./life";
import { Simulation } from "./sim";
import { Traffic } from "./traffic";
import { Transit } from "./transit";
import { Ferries } from "./ferries";
import { Player } from "./player";
import { Activities } from "./activities";
import { Terraform, type TerraMode } from "./terraform";
import { Civics } from "./civics";
import { LINE_POWER, LINE_WATER, Networks, type NetworkMode } from "./networks";
import { Story, type Metric } from "./story";
import { ScenarioSystem, type Scenario } from "./scenario";
import { Workplaces, profile, whereNow, type Place, type Profile } from "./people";
import { DIFFICULTIES, isDifficulty, type DifficultyId } from "./difficulty";
import { Goals } from "./goals";
import type { MapStyle } from "./terrain";
import { Region } from "./region";
import { Lines } from "./lines";
import { Streets } from "./streets";
import { CAREER_PLACES, Economy } from "./economy";
import { Folk, roleOf } from "./folk";
import { HomePlan } from "./homeplan";
import { Climate } from "./climate";
import { Culture } from "./culture";
import { Media } from "./media";
import { Governance } from "./governance";
import { Challenge } from "./challenge";
import { Creator } from "./creator";
import { Records } from "./records";
import { Journal } from "./journal";
import { History, issueOf } from "./history";
import { Neighbourhoods } from "./neighbourhoods";
import { Lifestyle } from "./lifestyle";
import { Mobility } from "./mobility";
import { Ecology } from "./ecology";
import { Commerce } from "./commerce";
import { ROOM_KINDS, type RoomKind } from "./homeplan";
import type { Line } from "./life";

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
/** "1 building", "4,201 buildings" stays "4201 buildings" (the messages carry plain numbers for translation). */
function buildingsText(n: number): string {
  return n === 1 ? "1 building" : `${n} buildings`;
}

interface Snapshot {
  label: string;
  roads: number[];
  trees: number[];
  buildings: { kind: BuildingKind; x: number; z: number; rot: number; variant: number }[];
  /** Phase 5, AG: their ids and the next id, so undo keeps links by id. */
  ids: number[];
  nextId: number;
  level: number;
  rng: number;
  money: number;
  ways: number[];
  zones: number[];
  terrain: [number, number][];
  relief: { elev: number[]; walls: number[] } | null;
  lines: number[];
}

/** Price per road and bridge tile, path tile, rail tile and rail over water. */
/** Price per tile (phase 4, M: roads 40 -> 25, so laying out new streets is not the mid-game wall). */
export const ROAD_COST = { road: 25, bridge: 250, path: 15, rail: 120, railBridge: 400, tunnel: 150 };

/** Seconds between auto-grow steps, and buildings per step. */
const GROW_INTERVAL = 0.05;
const GROW_BUDGET = 14;

/** Paint for one tile of cycle lane (phase 6, AL). */
const CYCLE_PAINT = 40;

export class Game {
  readonly city: City;
  readonly clock = new Clock();
  readonly traffic: Traffic;
  readonly transit: Transit;
  readonly ferries: Ferries;
  readonly goals: Goals;
  readonly region: Region;
  readonly lines: Lines;
  readonly streets: Streets;
  readonly economy: Economy;
  readonly folk: Folk;
  readonly homeplan: HomePlan;
  readonly climate: Climate;
  readonly culture: Culture;
  readonly media: Media;
  readonly gov: Governance;
  readonly challenge: Challenge;
  readonly creator: Creator;
  readonly records: Records;
  readonly journal: Journal;
  /** Phase 6, AI: the city's history over decades (eras, mayors, events, museum, on this day). */
  readonly history: History;
  /** Phase 6, AJ: district character, festivals, report cards, plans. */
  readonly hoods: Neighbourhoods;
  /** Phase 6, AK: player life 2 (side jobs, home, garden and pet, invitations, hobbies, retirement). */
  readonly lifestyle: Lifestyle;
  /** Phase 6, AL: cycling, park-and-ride, ferry timetables, deliveries, incidents and roadworks, commutes. */
  readonly mobility: Mobility;
  /** Phase 6, AM: river floods and drainage, heat and trees, corridors, gardens, waste, energy, climate report. */
  readonly ecology: Ecology;
  /** Phase 6, AN: shop trade, loans and grants, succession, chains, tourism seasons, vacant units, report. */
  readonly commerce: Commerce;
  private streetsDay = -1;
  private featureDay = -1;
  readonly player: Player;
  readonly activities: Activities;
  readonly scenario: ScenarioSystem;
  readonly terraform: Terraform;
  readonly civics: Civics;
  readonly networks: Networks;
  readonly story: Story;
  /** Building counts by kind, cached per buildings revision (story metrics). */
  private kindCounts = new Map<string, number>();
  private kindRev = -1;
  private readonly workplaces: Workplaces;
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

  constructor(seed = WORLD_SEED, size?: number, mapStyle: MapStyle = "mainland") {
    this.city = new City(seed, size, mapStyle);
    this.traffic = new Traffic(this.city);
    this.transit = new Transit(this.city);
    this.ferries = new Ferries(this.city);
    this.workplaces = new Workplaces(this.city);
    this.traffic.closed = this.transit.closed;
    this.grower = new AutoGrow(this.city);
    this.sim = new Simulation(this.city);
    this.calendar = new Calendar(seed);
    this.life = new Life(this.city);
    this.land = new Land(this.city, this.sim);
    this.player = new Player(this.city);
    this.activities = new Activities(this.city, this.life);
    this.activities.walkedRef = () => this.player.walked;
    this.scenario = new ScenarioSystem(this.city, this.sim);
    this.terraform = new Terraform(this.city);
    this.civics = new Civics(this.city, this.sim);
    this.networks = new Networks(this.city);
    this.sim.networks = this.networks;
    this.sim.onRecompute = () => this.civics.derive();
    this.goals = new Goals();
    this.region = new Region(this.city, this.sim);
    this.lines = new Lines(this.city, this.sim, () => this.traffic.congestion());
    this.streets = new Streets(this.city);
    this.economy = new Economy(this.city, this.sim, { get: () => this.life.wallet, add: (n) => (this.life.wallet += n) }, () => ({ goodsSupply: this.civics.goodsSupply, educated: this.civics.educated, tourists: this.civics.tourists, internet: this.sim.serviceShare.internet }));
    this.activities.careerPlaces = () => (this.economy.career ? CAREER_PLACES[this.economy.career] : []);
    this.climate = new Climate(this.city, this.sim);
    this.climate.baseWeather = (day) => this.calendar.baseWeather(day, this.dayOfYearOn(day));
    this.climate.dayOfYear = (day) => this.dayOfYearOn(day);
    this.climate.carShare = () => this.sim.carShare;
    this.calendar.spellOn = (day) => this.climate.extremeOn(day);
    this.activities.clearNight = (day) => this.climate.clearNight(day);
    this.activities.auroraOn = (day) => this.climate.auroraOn(day);
    this.calendar.auroraOn = (day) => this.climate.auroraOn(day);
    this.culture = new Culture(this.city, this.sim);
    this.culture.dayOfYear = (day) => this.dayOfYearOn(day);
    this.culture.tourists = () => this.civics.tourists + this.climate.natureVisitors;
    this.culture.culture = () => this.civics.culture;
    this.culture.walked = () => this.activities.stats.walked;
    this.culture.onFinish = () => this.activities.stats.marathons++;
    this.culture.teamCode = (team) => (team === 0 ? "us" : team <= 4 ? `t${this.region.neighbours[team - 1]?.name ?? 0}` : `x${team - 5}`);
    this.media = new Media(this.sim, this.life, this.culture);
    this.media.forecastFn = (day) => ({ day, weather: this.calendar.weather(day, this.dayOfYearOn(day)), spell: this.climate.extremeOn(day) });
    this.media.events = () => this.folk.events;
    this.media.stats = () => ({ congestion: this.traffic.congestion(), happiness: this.sim.happiness, biodiversity: this.climate.biodiversity, clean: this.climate.cleanShare, population: this.sim.population });
    this.gov = new Governance(this.city, this.sim);
    this.gov.dayOfYear = (day) => this.dayOfYearOn(day);
    this.gov.spellOn = (day) => this.climate.extremeOn(day);
    this.gov.addTrouble = (kind, id) => this.civics.addTrouble(kind, id, this.clock.day);
    this.gov.townNames = () => this.region.neighbours.map((n) => n.name);
    this.gov.linkedTowns = () => this.region.neighbours.filter((n) => { const l = this.region.links[n.side]; return l.road || l.rail || l.sea || l.air; }).map((n) => n.name);
    this.gov.reputationNow = () => this.civics.reputation;
    this.gov.reputation = (d) => (this.civics.reputation = Math.min(100, Math.max(0, this.civics.reputation + d)));
    this.creator = new Creator(this.city);
    this.records = new Records(this.city, this.sim);
    this.journal = new Journal(this.city);
    this.journal.achievements = () => Object.keys(this.activities.unlocked);
    this.journal.history = () => this.records.history;
    this.journal.population = () => this.sim.population;
    this.hoods = new Neighbourhoods(this.city, this.sim);
    this.land.preserved = (d) => this.hoods.preserved(d);
    this.region.rentControl = (d) => this.hoods.rentControl(d);
    this.region.regenerating = (d) => this.hoods.regenerating(d);
    this.hoods.onChoice = (id, choice) => this.region.setHeritage(id, choice === "preserve");
    const ls = (this.lifestyle = new Lifestyle());
    ls.seed = this.city.seed;
    ls.stats = () => {
      const s = this.activities.stats;
      return { caught: this.life.caught, photos: s.photos, harvests: s.harvests, cooked: s.cooked, crafted: s.crafted, walked: s.walked, marathons: s.marathons, stars: s.stars, auroras: s.auroras, deliveries: s.deliveries, stalls: s.stalls, shifts: s.shifts };
    };
    ls.wallet = () => this.life.wallet;
    ls.pay = (n) => (this.life.wallet = Math.max(0, Math.round(this.life.wallet + n)));
    ls.petSpecies = () => this.activities.pet;
    ls.gardenBeds = () => this.activities.gardenBeds();
    ls.floors = () => this.homeplan.floors;
    ls.houseLevel = () => this.city.myHouseLevel;
    ls.expandHouse = () => {
      if (!this.city.myHouse) return { ok: false, message: "Place your house first." };
      const r = this.city.expandMyHouse();
      // A home bought with your own money stays bought: undo cannot shrink it back.
      if (r.ok) this.undoStack = this.redoStack = [];
      return r;
    };
    ls.residents = () => this.life.residents;
    ls.befriend = (id, n) => {
      const r = this.life.residents.find((x) => x.id === id);
      if (r) r.friendship = Math.min(100, r.friendship + n);
    };
    ls.townEvents = () => this.folk.events;
    ls.career = () => {
      const c = this.economy.career;
      return { career: c, level: c ? this.economy.level(c) : 1, shifts: c ? this.economy.shifts[c] : 0 };
    };
    ls.dayOfYear = (d) => this.dayOfYearOn(d);
    ls.town = () => ({ population: this.sim.population, eras: this.history.eras().length, mayorYears: this.history.rows.filter((r) => r.mayor.won).length });
    this.economy.payBonus = () => ls.payBonus();
    this.mobility = new Mobility(this.city, this.sim, this.streets, this.traffic, this.lines, this.ferries);
    this.mobility.emergencyPriority = () => this.lines.emergencyPriority;
    this.ferries.now = () => this.clock.day * 1440 + Math.floor(this.clock.hour * 60);
    const eco = (this.ecology = new Ecology(this.city, this.sim, this.climate));
    this.climate.keptDry = (b) => eco.keptDry(b);
    this.climate.extraClean = () => eco.extraClean();
    this.climate.cleanBoost = () => eco.cleanBoost();
    this.climate.emissionsDelta = () => eco.emissionsDelta();
    this.climate.heatingFactor = () => eco.heatingFactor();
    this.climate.coolingBonus = () => eco.coolingBonus();
    this.climate.natureBonus = () => eco.natureBonus();
    this.commerce = new Commerce(this.city, this.sim, this.economy);
    this.commerce.dayOfYear = (d) => this.dayOfYearOn(d);
    this.commerce.tourists = () => this.civics.tourists;
    this.sim.closedShop = (id) => this.commerce.isVacant(id);
    this.history = new History();
    this.history.seed = this.city.seed;
    this.history.daily = () => this.records.history;
    this.history.journal = () => this.journal.entries;
    this.history.voteShare = () => this.civics.voteShare(this.clock.day);
    this.history.hasMuseum = () => [...this.city.buildings.values()].some((b) => b.kind === "museum");
    this.history.issue = () => {
      const s = this.sim, sh = s.serviceShare;
      return issueOf({ parks: sh.parks, transport: sh.transport, demandHomes: s.demand.r, unemployment: this.economy.unemployment, taxRate: s.taxRate, pollution: s.avgPollution, services: (sh.health + sh.education + sh.safety) / 3 });
    };
    this.sim.onNews = (n) => {
      this.journal.observe(n);
      this.history.observe(n.key, n.vars);
    };
    this.records.extra = () => ({ tourists: this.culture.visitors, biodiversity: this.climate.biodiversity, emissions: this.climate.emissions });
    this.challenge = new Challenge(this.sim);
    this.scenario.metric = (o, start) => this.scenarioMetric(o, start);
    this.challenge.read = () => ({ population: this.sim.population, happiness: this.sim.happiness, crisisDays: this.gov.crisisDays, reputation: this.civics.reputation, biodiversity: this.climate.biodiversity, culture: this.civics.culture });
    this.challenge.neighbours = () => this.region.neighbours.map((n) => ({ name: n.name, population: n.population, spec: n.spec }));
    this.homeplan = new HomePlan(this.city, this.life);
    this.homeplan.growing = () => !!this.activities.garden;
    this.activities.floorCount = () => this.homeplan.floors;
    this.activities.hasRoom = (k) => this.homeplan.has(k);
    this.activities.gardenBeds = () => this.homeplan.beds;
    // A study at home (U2) makes every shift pay 15 % more.
    this.activities.shiftPay = (k, base) => Math.round(this.economy.shiftPay(k, base) * (this.homeplan.has("study") ? 1.15 : 1));
    this.activities.onShift = (k) => this.economy.shiftDone(k);
    this.folk = new Folk(this.city, this.sim, this.life);
    this.folk.onArcEnd = (day, name, arc, ending) => this.journal.storyEnded(day, name, arc, ending);
    this.folk.townFor = (id) => this.region.neighbours[Math.floor(Math.abs(id)) % this.region.neighbours.length]?.name ?? 0;
    this.folk.onMuseumPhoto = () => {
      for (const b of this.city.buildings.values())
        if (b.kind === "museum") {
          this.civics.reputation = Math.min(100, this.civics.reputation + 2);
          return true;
        }
      return false;
    };
    this.traffic.streets = this.streets;
    this.story = new Story();
    this.story.read = (m) => this.metric(m);
    this.story.pay = (amount, wallet) => {
      if (wallet) this.life.wallet += amount;
      else this.sim.money += amount;
    };
    this.story.residents = () => this.life.residents;
    this.activities.onTreat = (id) => this.story.treat(id);
    this.systems.push(this.sim, this.calendar, this.life, this.land, this.player, this.activities, this.scenario, this.terraform, this.civics, this.story, this.networks, this.goals, this.region, this.lines, this.streets, this.economy, this.folk, this.homeplan, this.climate, this.culture, this.media, this.gov, this.challenge, this.creator, this.records, this.journal, this.history, this.hoods, this.lifestyle, this.mobility, this.ecology, this.commerce);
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
          this.say(true, `Auto-grow finished: ${buildingsText(this.city.buildings.size)}.`);
          break;
        }
      }
    }
    // Phase 4, Y2: log buildings as they appear and go, for replays (auto-grow is taken as it stands).
    if (this.autoGrowing) this.records.rebase();
    else this.records.watch(this.clock.day, this.clock.hour);
    this.transit.update(dt);
    this.ferries.update(dt);
    this.traffic.update(dt);
    const c = this.clock;
    if (c.day !== this.seenDay) {
      this.seenDay = c.day;
      const today = eventsOn(c.dayOfYear);
      this.sim.eventBoost = today.reduce((k, e) => k * e.shops, 1);
      for (const e of today) if (e.id === "nightMarket" || eventStart(e.id) === c.dayOfYear) this.sim.post(`news.event.${e.id}`);
      // Phase 5, AD: the turns of the year the town notices (and the journal keeps).
      const season = SEASON_NEWS.find(([m, d]) => dayOfYearOf(m, d) === c.dayOfYear);
      if (season) this.sim.post(season[2]);
    }
    this.sim.update(this.lastHours, c.day, c.hour, dt);
    this.calendar.update(this.lastHours, c.day, c.dayOfYear, c.hour);
    this.civics.update(c.day, this.calendar.weather(c.day, c.dayOfYear) === "rain");
    if (this.player.active) {
      const px = Math.floor(this.player.x), pz = Math.floor(this.player.z);
      if (this.city.inBounds(px, pz)) this.story.stamp(this.city.terrain.district[this.city.index(px, pz)]);
    }
    if (!this.autoGrowing) this.story.update(c.day, this.calendar.season(c.dayOfYear));
    // A weekly feature in the paper about the busiest district (phase 4, N3).
    if (c.day !== this.featureDay && c.day > 0 && c.day % 7 === 0 && this.city.buildings.size >= 20) {
      this.featureDay = c.day;
      const top = [...this.sim.districts].sort((a, b) => b.population - a.population)[0];
      if (top && top.population > 0) this.sim.post(`news.feature.${(c.day / 7) % 6}`, { place: top.name, pop: top.population, happy: Math.round(top.happiness * 100) });
    }
    this.life.update(c.day, this.sim.income);
    if (!this.autoGrowing) this.land.update(this.lastHours);
    if (!this.autoGrowing) this.goals.update(this, this.lastHours);
    if (!this.autoGrowing) {
      this.region.update(c.day);
      // Heritage set in the Region sheet (phase 4) is the "preserve" plan (phase 6, AJ).
      let synced = false;
      for (const st of this.region.districts) {
        const h = this.hoods.hoods[st.id];
        if (h && st.heritage !== (h.choice === "preserve")) {
          h.choice = st.heritage ? "preserve" : "change";
          synced = true;
        }
      }
      if (synced) this.hoods.applyShifts(c.day);
      this.hoods.update(c.day, (d) => this.dayOfYearOn(d));
      for (const n of this.hoods.takeNews()) this.sim.post(n.key, n.vars);
      this.lifestyle.update(c.day);
      for (const n of this.lifestyle.takeNews()) this.sim.post(n.key, n.vars);
      if (c.day !== this.streetsDay) {
        this.streetsDay = c.day;
        this.streets.tidy();
        this.streets.daily(c.day, this.sim.incident === "roadworks");
      }
      this.lines.update(c.day);
      this.mobility.update(c.day, c.day * 1440 + Math.floor(c.hour * 60));
      for (const n of this.mobility.takeNews()) this.sim.post(n.key, n.vars);
      this.economy.update(c.day);
      for (const n of this.economy.takeNews()) this.sim.post(n.key, n.vars);
      this.commerce.update(c.day);
      for (const n of this.commerce.takeNews()) this.sim.post(n.key, n.vars);
      this.folk.update(c.day);
      for (const n of this.folk.takeNews()) this.sim.post(n.key, n.vars);
      // The ecology measures first each morning: the climate reads its heat, corridors and landfill.
      this.ecology.update(c.day);
      for (const n of this.ecology.takeNews()) this.sim.post(n.key, n.vars);
      this.climate.update(c.day);
      for (const n of this.climate.takeNews()) this.sim.post(n.key, n.vars);
      this.culture.update(c.day);
      for (const n of this.culture.takeNews()) this.sim.post(n.key, n.vars);
      this.media.update(c.day);
      this.gov.update(c.day);
      for (const n of this.gov.takeNews()) this.sim.post(n.key, n.vars);
      this.challenge.update(c.day);
      this.creator.update(c.day);
      this.records.update(c.day);
      this.journal.update(c.day);
      for (const n of this.journal.takeNews()) this.sim.post(n.key, n.vars);
      this.history.update(c.day);
      for (const n of this.history.takeNews()) this.sim.post(n.key, n.vars);
      for (const n of this.records.takeNews()) this.sim.post(n.key, n.vars);
      for (const n of this.challenge.takeNews()) this.sim.post(n.key, n.vars);
      this.homeplan.update(c.day);
      for (const n of this.homeplan.takeNews()) this.sim.post(n.key, n.vars);
      this.traffic.carShare = this.sim.carShare;
      this.sim.emergencyPriority = this.lines.emergencyPriority;
      for (const n of this.region.takeNews()) this.sim.post(n.key, n.vars);
    }
    this.activities.events = eventsOn(c.dayOfYear).filter((e) => e.stalls).map((e) => e.id);
    this.activities.update(this.lastHours, c.day, this.player.x, this.player.z, this.player.active);
    const outcome = this.scenario.check(c.day);
    if (outcome) this.onScenarioEnd(outcome);
    if (outcome) this.message = { ok: outcome === "won", message: outcome === "won" ? `Scenario complete: ${this.scenario.active!.scenario.name}!` : `Time is up for ${this.scenario.active!.scenario.name}. Try again or keep building.` };
    if (this.activities.lastMessage) {
      this.message = this.activities.lastMessage;
      this.activities.lastMessage = null;
    }
  }

  /** Start a scenario: load its city if it has one (same map only), set the money, start the clock on it. */
  startScenario(sc: Scenario): Result & { needsMap?: boolean } {
    // Format 2 (phase 5, AB): a scenario with a map of its own needs the page to restart on that map.
    if (sc.map && (sc.map.seed !== this.city.seed || sc.map.size !== this.city.size || sc.map.style !== this.city.mapStyle)) return { ...this.say(false, "This scenario has a map of its own: the town will restart on it."), needsMap: true };
    if (sc.setup) {
      const seed = [...(sc.key ?? sc.name)].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7) % 100000;
      if (sc.setup === "empty") this.newCity(this.sim.difficulty);
      else {
        this.generateCity(seed, { maxBuildings: sc.setupSize ?? 900, services: true });
        this.update(0.01);
      }
      if (sc.setup === "ageing") {
        this.folk.update(this.clock.day);
        this.folk.ageTown(0.75);
      }
      if (sc.setup === "bust") {
        // The boom built more than the town can pay for: little money left, a crisis, and the loan already used.
        this.sim.money = 500;
        this.sim.setFunding(1.2);
        this.gov.crisis = { since: this.clock.day, choice: "loan", good: 0 };
      }
    }
    if (sc.city) {
      const r = this.importText(sc.city);
      if (!r.ok) return this.say(false, `This scenario's city could not be loaded: ${r.message}`);
    }
    if (sc.startMoney !== undefined) this.sim.money = sc.startMoney;
    this.scenario.start(sc, this.clock.day);
    return this.say(true, `Scenario started: ${sc.name}.`);
  }

  /** Space in walk mode: do whatever is here (dig, pick up, photograph, deliver, start a shift, garden, watch an animal). */
  interact(): Result {
    if (!this.player.active) return this.say(false, "Start walking first (G).");
    const help = this.civics.helpAt(this.player.x, this.player.z);
    if (help) {
      this.life.wallet += help.reward;
      return this.report(help);
    }
    const r = this.activities.interact(this.player.x, this.player.z, this.clock.hour, this.clock.day);
    // A night at the campsite (phase 4, V2): wake at 6:00.
    if (this.activities.slept) {
      this.activities.slept = false;
      if (this.clock.hour >= 6) this.clock.day++;
      this.clock.setHour(6);
      this.calendar.settle(this.clock.day, this.clock.dayOfYear, this.clock.hour);
    }
    return this.report(r);
  }

  /** Numbers the story and quests read. */
  metric(m: Metric): number {
    const A = this.activities.stats;
    switch (m) {
      case "population": return this.sim.population;
      case "buildings": return this.city.buildings.size;
      case "myhouse": return this.city.myHouse ? 1 : 0;
      case "houseLevel": return this.city.myHouseLevel;
      case "litter": return A.litter;
      case "photos": return A.photos;
      case "deliveries": return A.deliveries;
      case "harvests": return A.harvests;
      case "caught": return this.life.caught;
      case "stalls": return A.stalls;
      case "trees": return this.treesPlanted;
      case "wishes": return this.life.requestsDone;
      case "stamps": return this.story.stamps.length;
      case "terms": return this.civics.terms;
      case "tourists": return this.civics.tourists;
      case "friends": return this.life.residents.filter((r) => r.friendship >= 20).length;
      default: {
        if (this.kindRev !== this.city.buildingsRevision) {
          this.kindRev = this.city.buildingsRevision;
          this.kindCounts.clear();
          for (const b of this.city.buildings.values()) this.kindCounts.set(b.kind, (this.kindCounts.get(b.kind) ?? 0) + 1);
        }
        return this.kindCounts.get(m.slice(5)) ?? 0;
      }
    }
  }

  /** Trees planted with the tree tool (quests). */
  get treesPlanted(): number {
    return this.activities.treesPlanted;
  }

  /** A named resident's household, job or school and schedule, and where they are now. */
  residentInfo(id: number): { profile: Profile; now: Place } | null {
    const p = this.life.residents.find((r) => r.id === id);
    if (!p) return null;
    // Phase 4, U1: the role comes from their age (teens study, 65 and over are retired).
    const f = this.folk.get(id);
    const pr = profile(this.city, this.workplaces, p, f ? roleOf(f.age) : undefined);
    return { profile: pr, now: whereNow(pr, this.clock.hour, this.clock.day) };
  }

  /**
   * Where a named resident is now (phase 5, AC, for "follow this resident"): at home, at work or school, out at
   * their favourite kind of place near home, or on the way (between home and work, by the time of day).
   */
  residentPosition(id: number): { x: number; z: number; now: Place } | null {
    const info = this.residentInfo(id);
    const r = this.life.residents.find((p) => p.id === id);
    const home = r ? this.city.buildings.get(r.home) : undefined;
    if (!info || !home) return null;
    const centre = (b: { x: number; z: number; w: number; d: number }) => ({ x: b.x + b.w / 2, z: b.z + b.d / 2 });
    const h = centre(home);
    const place = info.profile.placeId ? this.city.buildings.get(info.profile.placeId) : undefined;
    const p = place ? centre(place) : h;
    const hour = this.clock.hour, pr = info.profile;
    switch (info.now) {
      case "work":
      case "school":
        return { ...p, now: info.now };
      case "commute": {
        const going = hour < 12;
        const t0 = going ? pr.leave : pr.back;
        const f = Math.min(1, Math.max(0, (hour - t0) / 0.5));
        const a = going ? h : p, b = going ? p : h;
        return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, now: "commute" };
      }
      case "out": {
        let best = h, bd = 1e9;
        for (const b of this.city.buildings.values()) {
          if (b.kind !== pr.leisure) continue;
          const d = Math.abs(b.x - home.x) + Math.abs(b.z - home.z);
          if (d < bd) (bd = d), (best = centre(b));
        }
        return { ...best, now: "out" };
      }
      default:
        return { ...h, now: info.now };
    }
  }

  /** Chat with a named resident: friendship, what they say, and (phase 4, U1) their life, gossip and story. */
  chat(id: number): { ok: boolean; message: string; lines: Line[] } {
    const day = this.clock.day;
    const p = this.life.residents.find((r) => r.id === id);
    const first = !!p && p.talked !== day;
    const res = this.life.talk(id, day);
    if (!p) return { ok: false, message: res.message, lines: [] };
    const now = this.residentInfo(id)?.now ?? "home";
    const lines = this.life.dialogue(id, now, this.clock.hour).map((ln) => (ln.key.startsWith("talk.req.") && p.request ? { key: ln.key, vars: { ...ln.vars, days: Math.max(0, p.request.until - day) } } : ln));
    return { ok: res.ok, message: res.message, lines: [...lines, ...this.folk.chat(id, day, first)] };
  }

  /**
   * New Game Plus (phase 4, X2): what carries into a fresh city. Your own life, not the city: half the wallet,
   * savings, the bag, home furniture, outfit, achievements and their counters, career levels, the home plan,
   * and the round number. Applied with `applyCarry` (validated like a save).
   */
  carryOver(): Record<string, unknown> {
    const L = this.life, A = this.activities, E = this.economy, H = this.homeplan;
    return {
      v: 1, round: this.challenge.ngPlus + 1, wallet: Math.floor(L.wallet / 2), savings: L.savings, inventory: { ...L.inventory }, home: L.home.slice(), outfit: L.outfit,
      unlocked: { ...A.unlocked }, stats: { ...A.stats }, career: E.career, shifts: { ...E.shifts }, floors: H.floors, rooms: H.rooms.map((f) => f.slice()), beds: H.beds,
    };
  }

  applyCarry(data: unknown): boolean {
    if (!data || typeof data !== "object") return false;
    const d = data as Record<string, unknown>;
    if (d.v !== 1) return false;
    const num = (v: unknown, lo: number, hi: number, def: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.floor(v))) : def);
    // The life block validates its own fields; reuse it.
    this.life.load({ ...(this.life.save() as Record<string, unknown>), wallet: num(d.wallet, 0, 1e9, 2000), savings: num(d.savings, 0, 1e12, 0), inventory: d.inventory, home: d.home, outfit: d.outfit });
    const act = this.activities.save() as Record<string, unknown>;
    this.activities.load({ ...act, unlocked: d.unlocked, stats: d.stats });
    this.economy.load({ ...(this.economy.save() as Record<string, unknown>), career: d.career, shifts: d.shifts });
    const rooms = Array.isArray(d.rooms) ? (d.rooms as unknown[]).map((f) => (Array.isArray(f) ? f.filter((k): k is RoomKind => ROOM_KINDS.includes(k as RoomKind)) : [])) : [[]];
    this.homeplan.load({ ...(this.homeplan.save() as Record<string, unknown>), floors: d.floors, rooms, beds: d.beds });
    this.challenge.ngPlus = num(d.round, 1, 99, 1);
    // A head start for the city that grows with the round: +20 % money a round, up to +60 %.
    this.sim.money = Math.round(this.sim.money * (1 + Math.min(0.6, 0.2 * this.challenge.ngPlus)));
    return true;
  }

  /** Values of the format-2 scenario objectives (phase 5, AB). */
  private scenarioMetric(o: { type: string }, startDay: number): number {
    const s = this.sim;
    switch (o.type) {
      case "transit": return Math.round((s.transitRiders / Math.max(1, s.population)) * 100);
      case "biodiversity": return Math.round(this.climate.biodiversity * 100);
      case "cleanPower": return s.population > 0 ? Math.round(this.climate.cleanShare * 100) : 0;
      case "visitors": return this.culture.visitors;
      case "rating": return Math.round(this.culture.rating * 10) / 10;
      case "festivals": return this.journal.entries.filter((e) => e.kind === "festival" && e.day >= startDay).length;
      case "children": return this.folk.childCount();
      case "twinTowns": return this.gov.twinTowns.length;
      case "exports": return this.economy.exports;
      case "connected": return this.region.connected;
      case "trails": return this.climate.trails;
      default: return 0;
    }
  }

  /** Set by the UI: a scenario was won or lost (phase 4, Y: custom campaigns move on). */
  onScenarioEnd: (outcome: "won" | "lost") => void = () => {};

  /** Day of the year of any day (the clock's rule). */
  dayOfYearOn(day: number): number {
    return (((day + CLOCK.startDayOfYear) % 365) + 365) % 365;
  }

  /** Test control: jump to the first day of an event (keeps the hour). */
  jumpToEvent(id: EventId): void {
    this.clock.setDayOfYear(eventStart(id));
    this.calendar.settle(this.clock.day, this.clock.dayOfYear, this.clock.hour);
  }

  /** Changes whenever anything worth saving changes. */
  get changeStamp(): number {
    const c = this.city;
    return c.buildingsRevision * 7 + c.roadsRevision * 3 + c.treesRevision + c.myHouseLevel * 1000003 + c.waysRevision * 11 + c.zonesRevision * 13 + c.terrainRevision * 17 + c.relief.revision * 19 + this.networks.revision * 23;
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
      ids: [...c.buildings.keys()],
      nextId: c.nextBuildingId,
      level: c.myHouseLevel,
      rng: c.rng.state,
      money: this.sim.money,
      ways: encodeRle(c.ways),
      zones: encodeRle(c.zones),
      terrain: this.terraform.list(),
      relief: this.terraform.reliefSnapshot(),
      lines: encodeRle(this.networks.lines),
    };
  }

  private restoreSnapshot(s: Snapshot): void {
    const n = this.city.size * this.city.size;
    // Terrain first, so buildings and roads go back onto the land they stood on.
    if (s.terrain.length || this.terraform.edits.size) this.terraform.setEdits(s.terrain);
    if (s.relief || this.city.relief.hasRelief) this.terraform.setRelief(s.relief);
    const lines = decodeRle(s.lines, this.city.size * this.city.size, 3);
    if (lines) {
      this.networks.lines.set(lines);
      this.networks.revision++;
    }
    this.city.restore(decodeRle(s.roads, n, BRIDGE)!, decodeRle(s.trees, n, 8)!, s.buildings, s.level, s.rng, decodeRle(s.ways, n, WAY_RAIL_BRIDGE)!, decodeRle(s.zones, n, ZONE_OFFICE)!, s.ids, s.nextId);
    this.sim.money = s.money;
    this.traffic.clear();
    this.transit.clear();
    this.ferries.clear();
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
    // Scenario rules (phase 5, AB).
    if (this.scenario.forbids(kind)) return this.say(false, `This scenario does not allow a ${CATALOG[kind].label}.`);
    if (!this.sim.isUnlocked(kind)) return this.say(false, `${CATALOG[kind].label} unlocks at ${this.sim.unlockedAt(kind)} residents.`);
    const cost = this.sim.costOf(kind);
    if (!this.sim.canAfford(kind)) return this.say(false, `Not enough money: ${CATALOG[kind].label} costs ${cost}. Income arrives every morning; zoned land grows for free.`);
    const a = this.city.anchorFor(kind, hoverX, hoverZ, rot);
    const r = this.city.place(kind, a.x, a.z, rot);
    if (r.ok) {
      this.sim.spend(cost);
      const b = r.id !== undefined ? this.city.buildings.get(r.id) : undefined;
      if (b) this.networks.clearUnder(b);
    }
    return this.report(r);
  }

  /** One-way street tool (phase 4, S2). */
  toggleOneWay(x: number, z: number): Result {
    const r = this.streets.toggleOneWay(x, z);
    return this.say(r.ok, r.message);
  }

  /** Cycle-lane tool (phase 6, AL): paint or remove a lane along a whole street; paint costs per tile. */
  toggleCycleLane(x: number, z: number): Result {
    const c = this.city;
    const i = c.inBounds(x, z) ? c.index(x, z) : -1;
    const painting = i >= 0 && c.isRoad(x, z) && !this.streets.cycle[i];
    if (painting && !this.sim.free && this.sim.money < CYCLE_PAINT * 4) return this.say(false, "Not enough money to paint a cycle lane.");
    const r = this.streets.toggleCycle(x, z);
    if (r.ok && r.tiles && !this.sim.free) this.sim.money -= r.tiles * CYCLE_PAINT;
    if (r.ok) this.mobility.daily();
    return this.say(r.ok, r.message);
  }

  /** Junction tool: plain, signals, roundabout (phase 4, S2). */
  cycleJunction(x: number, z: number): Result {
    const r = this.streets.cycleJunction(x, z);
    return this.say(r.ok, r.message);
  }

  /** Price of a road path: new tiles at the road price, tunnel tiles through the mountains at the tunnel price. */
  roadCost(path: [number, number][]): number {
    if (this.sim.free) return 0;
    let cost = 0;
    for (const [x, z] of path) {
      if (this.city.isRoad(x, z)) continue;
      cost += this.city.inBounds(x, z) && this.city.terrain.tiles[this.city.index(x, z)] === Tile.Mountain ? ROAD_COST.tunnel : ROAD_COST.road;
    }
    return cost;
  }

  /** Price of a road or bridge path (per tile). */
  pathCost(tiles: number, bridge: boolean): number {
    return this.sim.free ? 0 : tiles * (bridge ? ROAD_COST.bridge : ROAD_COST.road);
  }

  placeRoad(ax: number, az: number, bx: number, bz: number): Result {
    return this.undoable(() => this.do_placeRoad(ax, az, bx, bz));
  }

  private do_placeRoad(ax: number, az: number, bx: number, bz: number): Result {
    const path = this.city.planRoad(ax, az, bx, bz);
    const maxRoads = this.scenario.rules?.maxRoads;
    if (maxRoads !== undefined) {
      let have = 0;
      for (const v of this.city.roads) if (v) have++;
      const fresh = path.filter(([x, z]) => this.city.inBounds(x, z) && !this.city.isRoad(x, z)).length;
      if (have + fresh > maxRoads) return this.say(false, `This scenario allows at most ${maxRoads} road tiles (${have} laid).`);
    }
    const cost = this.roadCost(path);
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
    if (this.sim.free) return 0;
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

  // ---- area copy and blueprints (phase 3) -----------------------------------

  /** Copy a rectangle into a blueprint (nothing changes in the city). */
  copyArea(ax: number, az: number, bx: number, bz: number, name = ""): Blueprint | null {
    const bp = captureArea(this.city, ax, az, bx, bz, name);
    return bp && !isEmpty(bp) ? bp : null;
  }

  /**
   * What stamping `bp` with its top-left corner at (ox, oz) would do, without changing anything: the price,
   * the first problem if any, and every tile it touches with whether that tile is fine.
   */
  checkPaste(bp: Blueprint, ox: number, oz: number): Result & { cost: number; cells: [number, number, boolean][] } {
    const c = this.city;
    const cells: [number, number, boolean][] = [];
    let cost = 0;
    let problem = "";
    const fail = (x: number, z: number, msg: string) => {
      cells.push([x, z, false]);
      if (!problem) problem = msg;
    };
    const free = this.sim.free;
    for (const [dx, dz] of bp.roads) {
      const x = ox + dx, z = oz + dz;
      if (!c.inBounds(x, z)) { fail(x, z, "That spot runs off the edge of the map."); continue; }
      const i = c.index(x, z);
      if (c.roads[i]) { cells.push([x, z, true]); continue; }
      const t = c.terrain.tiles[i];
      const b = c.buildingAt(x, z);
      if (b) { fail(x, z, `${b.kind === "myhouse" ? "Your house" : CATALOG[b.kind].label} is in the way at ${x}, ${z}.`); continue; }
      if (t !== Tile.Grass && !isWater(t)) { fail(x, z, "The blueprint needs flat land or water for its roads."); continue; }
      if (isWater(t) && c.ways[i] >= WAY_RAIL) { fail(x, z, "The railway is in the way."); continue; }
      cost += free ? 0 : isWater(t) ? ROAD_COST.bridge : ROAD_COST.road;
      cells.push([x, z, true]);
    }
    const roadAt = new Set(bp.roads.map(([dx, dz]) => (oz + dz) * c.size + ox + dx));
    for (const [dx, dz, v] of bp.ways) {
      const x = ox + dx, z = oz + dz;
      const kind = v === WAY_PATH ? WAY_PATH : WAY_RAIL;
      if (!c.inBounds(x, z)) { fail(x, z, "That spot runs off the edge of the map."); continue; }
      const i = c.index(x, z);
      // A blueprint path never sits under a blueprint road, but an existing road here would replace it: refuse.
      const check = kind === WAY_RAIL && roadAt.has(i) && !c.roads[i] && isWater(c.terrain.tiles[i]) ? { ok: false, message: "Rail can't cross a road bridge." } : c.checkWay(kind, [[x, z]]);
      if (!check.ok) { fail(x, z, check.message); continue; }
      const have = kind === WAY_PATH ? c.ways[i] === WAY_PATH : c.ways[i] >= WAY_RAIL;
      if (!have && !free) cost += kind === WAY_PATH ? ROAD_COST.path : isWater(c.terrain.tiles[i]) ? ROAD_COST.railBridge : ROAD_COST.rail;
      cells.push([x, z, true]);
    }
    for (const [kind, dx, dz, rot] of bp.buildings) {
      const x = ox + dx, z = oz + dz;
      const { w, d } = footprint(kind, rot);
      let check = c.checkArea(x, z, w, d);
      if (check.ok && !this.sim.isUnlocked(kind)) check = { ok: false, message: `${CATALOG[kind].label} unlocks at ${this.sim.unlockedAt(kind)} residents.` };
      for (let j = 0; j < d; j++) for (let k = 0; k < w; k++) cells.push([x + k, z + j, check.ok]);
      if (!check.ok && !problem) problem = check.message;
      cost += this.sim.costOf(kind);
    }
    if (!problem && this.sim.money < cost) problem = `Not enough money: this blueprint costs ${cost}. Income arrives every morning.`;
    return { ok: !problem, message: problem, cost, cells };
  }

  /** Stamp a blueprint with its top-left corner at (ox, oz). All or nothing; one undo step. */
  pasteBlueprint(bp: Blueprint, ox: number, oz: number): Result {
    return this.undoable(() => {
      const check = this.checkPaste(bp, ox, oz);
      if (!check.ok) return this.say(false, check.message);
      const before = this.snapshot("");
      const c = this.city;
      let ok = true;
      for (const [dx, dz] of bp.roads) {
        const x = ox + dx, z = oz + dz;
        if (c.isRoad(x, z)) continue;
        const r = isWater(c.tile(x, z)) ? c.placeBridge([[x, z]]) : c.placeRoad([[x, z]]);
        ok &&= r.ok;
      }
      for (const [dx, dz, v] of bp.ways) ok &&= c.placeWay(v === WAY_PATH ? WAY_PATH : WAY_RAIL, [[ox + dx, oz + dz]]).ok;
      let placed = 0;
      for (const [kind, dx, dz, rot, variant] of bp.buildings) {
        const r = c.place(kind, ox + dx, oz + dz, rot, variant);
        ok &&= r.ok;
        if (r.ok) placed++;
      }
      if (!ok) {
        // Should not happen after checkPaste; never leave half a blueprint behind.
        this.restoreSnapshot(before);
        return this.say(false, "The blueprint does not fit here.");
      }
      for (const [dx, dz, v] of bp.trees) if (c.checkTree(ox + dx, oz + dz).ok) c.placeTree(ox + dx, oz + dz, v);
      for (const [dx, dz, v] of bp.zones) c.zoneArea(v, ox + dx, oz + dz, ox + dx, oz + dz);
      this.sim.spend(check.cost);
      return this.say(true, `Blueprint placed: ${placed} building${placed === 1 ? "" : "s"} for ${check.cost}.`);
    });
  }

  /** Terrain tool: dig water, fill land (phase 3), or raise, lower, level, smooth and wall (phase 4). */
  terraformArea(mode: TerraMode, ax: number, az: number, bx: number, bz: number): Result {
    if (mode !== "dig" && mode !== "fill") {
      return this.undoable(() => {
        const p = this.terraform.planShape(mode, ax, az, bx, bz);
        if (!p.tiles.length) return this.say(false, p.message);
        const cost = this.sim.free ? 0 : p.cost;
        if (this.sim.money < cost) return this.say(false, `Not enough money: this costs ${cost}. Income arrives every morning.`);
        this.sim.spend(cost);
        return this.report(this.terraform.applyShape(mode, p.tiles, p.values));
      });
    }
    return this.undoable(() => {
      const p = this.terraform.plan(mode, ax, az, bx, bz);
      if (!p.tiles.length) return this.say(false, p.message);
      const cost = this.sim.free ? 0 : p.cost;
      if (this.sim.money < cost) return this.say(false, `Not enough money: this costs ${cost}. Income arrives every morning.`);
      this.sim.spend(cost);
      const r = this.terraform.apply(mode, p.tiles);
      this.sim.refresh();
      return this.report(r);
    });
  }

  /** Price of a terrain edit before doing it. */
  terraformCost(mode: TerraMode, ax: number, az: number, bx: number, bz: number): { tiles: number[]; cost: number; message: string } {
    const p = mode === "dig" || mode === "fill" ? this.terraform.plan(mode, ax, az, bx, bz) : this.terraform.planShape(mode, ax, az, bx, bz);
    return this.sim.free ? { ...p, cost: 0 } : p;
  }

  /** Lay a power line or a water pipe (two clicks, like a road). Detailed utility mode uses them. */
  placeLine(kind: "power" | "water", ax: number, az: number, bx: number, bz: number): Result {
    return this.undoable(() => {
      const bit = kind === "power" ? LINE_POWER : LINE_WATER;
      const path = this.city.planRoad(ax, az, bx, bz);
      const cost = this.sim.free ? 0 : this.networks.costOf(bit, path);
      if (this.sim.money < cost) return this.say(false, `Not enough money: this costs ${cost}. Income arrives every morning.`);
      const r = this.networks.lay(bit, path);
      if (r.ok) {
        this.sim.spend(cost);
        this.sim.refresh();
      }
      return this.report(r);
    });
  }

  lineCost(kind: "power" | "water", ax: number, az: number, bx: number, bz: number): number {
    if (this.sim.free) return 0;
    return this.networks.costOf(kind === "power" ? LINE_POWER : LINE_WATER, this.city.planRoad(ax, az, bx, bz));
  }

  /** Remove lines and pipes in a rectangle (free). */
  clearLines(ax: number, az: number, bx: number, bz: number): Result {
    return this.undoable(() => {
      const n = this.networks.clearArea(ax, az, bx, bz);
      if (n) this.sim.refresh();
      return this.say(n > 0, n ? `Removed lines and pipes from ${n} tiles.` : "No lines or pipes there.");
    });
  }

  setNetworkMode(mode: NetworkMode): Result {
    this.networks.mode = mode;
    this.networks.revision++;
    this.sim.refresh();
    return this.say(true, mode === "detailed" ? "Detailed utilities: lay power lines and water pipes from your plants." : "Simple utilities: power and water reach everyone automatically.");
  }

  /** Zone a rectangle for homes (1), shops (2), offices (3), or 0 to de-zone. Free. */
  zone(zone: number, ax: number, az: number, bx: number, bz: number): Result {
    return this.undoable(() => this.report(this.city.zoneArea(Math.max(0, Math.min(3, zone | 0)), ax, az, bx, bz)));
  }

  placeTree(x: number, z: number): Result {
    return this.undoable(() => this.do_placeTree(x, z));
  }

  private do_placeTree(x: number, z: number): Result {
    const r = this.city.placeTree(x, z);
    if (r.ok) this.activities.treesPlanted++;
    return this.report(r);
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
    const lines = this.networks.clearArea(ax, az, bx, bz);
    const r = this.city.bulldoze(ax, az, bx, bz);
    if (!r.ok && lines) return this.say(true, `Removed lines and pipes from ${lines} tiles.`);
    return this.report(r);
  }

  expandMyHouse(): Result {
    return this.undoable(() => this.do_expandMyHouse());
  }

  private do_expandMyHouse(): Result {
    return this.report(this.city.expandMyHouse());
  }

  /**
   * Seeded city generator (phase 3, E2): a fresh city on this map, grown with the options. The same seed and
   * options always give the same city. Replaces the current city (the UI backs the save up first).
   */
  generateCity(seed: number, opts: GrowOptions = {}): Result {
    this.newCity();
    const s = (Math.floor(Math.abs(seed)) % 2147483647) >>> 0;
    this.city.rng.state = (s * 2654435761 + 12345) >>> 0 || 1;
    const grower = new AutoGrow(this.city, { ...opts, salt: s % 100000 });
    for (let i = 0; i < 2000; i++) if (grower.step(60).finished) break;
    this.sim.refresh();
    this.undoStack = [];
    this.redoStack = [];
    return this.say(true, `Generated a city from seed ${s}: ${buildingsText(this.city.buildings.size)}.`);
  }

  toggleAutoGrow(): Result {
    this.autoGrowing = !this.autoGrowing;
    this.growTimer = 0;
    return this.say(true, this.autoGrowing ? "Auto-grow is building the city. Press again to stop." : `Auto-grow stopped at ${buildingsText(this.city.buildings.size)}.`);
  }

  /**
   * Choose the difficulty. On a city with nothing built yet (a new game) the starting money follows it; later
   * it only changes the rules from now on.
   */
  setDifficulty(id: DifficultyId): void {
    if (!isDifficulty(id)) return;
    const fresh = this.city.buildings.size === 0 && this.sim.history.length === 0;
    this.sim.difficulty = id;
    if (fresh || DIFFICULTIES[id].sandbox) this.sim.money = Math.max(fresh ? 0 : this.sim.money, DIFFICULTIES[id].startMoney);
    this.sim.refresh();
  }

  setClockSpeed(index: number): void {
    this.clock.speedIndex = Math.min(Math.max(0, index | 0), CLOCK.speeds.length - 1);
  }

  /** Clear everything and start again (on a difficulty: the current one if not given). */
  newCity(difficulty: DifficultyId = this.sim.difficulty): Result {
    this.autoGrowing = false;
    this.city.clearAll();
    this.grower.reset();
    this.traffic.clear();
    this.transit.clear();
    this.ferries.clear();
    this.undoStack = [];
    this.redoStack = [];
    this.clock.setHour(CLOCK.startHour);
    this.clock.day = 0;
    for (const s of this.systems) s.reset();
    this.setDifficulty(difficulty);
    return this.say(true, "Fresh land. Build something!");
  }

  // ---- save and load -------------------------------------------------------

  saveTo(store: KeyValueStore, view?: unknown): Result {
    const data = makeSave(this.city, this.clock.hour, this.clock.speedIndex, view, this.clock.day, this.saveExtensions());
    const json = JSON.stringify(data);
    try {
      // Keep the previous good save one step behind (damaged-save recovery, phase 3 I).
      const old = store.getItem(SAVE_KEY);
      if (old && old !== json && old.startsWith("{")) {
        try {
          store.setItem(PREV_KEY, old);
        } catch {
          // Storage nearly full: skip the extra copy, the save itself matters more.
        }
      }
      store.setItem(SAVE_KEY, json);
    } catch {
      // Storage full (phase 4, O): remove the spare copies one at a time (damaged copy, generator backup, previous
      // save) and try again; the city itself matters most.
      for (const k of [DAMAGED_KEY, BACKUP_KEY, PREV_KEY]) {
        try {
          if (store.getItem(k) === null) continue;
          store.removeItem?.(k);
          store.setItem(SAVE_KEY, json);
          return this.say(true, "Saved. Storage was full, so spare backup copies were removed.");
        } catch {
          // Still full: try the next copy.
        }
      }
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

  /**
   * Load at start-up. If the save is damaged, fall back to the previous save, then to the generator backup.
   * The damaged text is kept under DAMAGED_KEY so nothing is lost.
   */
  loadWithRecovery(store: KeyValueStore): Result & { view?: unknown; recovered?: string } {
    const r = this.loadFrom(store);
    if (r.ok) return r;
    let main: string | null = null;
    try {
      main = store.getItem(SAVE_KEY);
    } catch {
      return r;
    }
    // An empty latest save (wiped, or a write that never finished) is damaged too (phase 5, AG): try the copies.
    if (main === null || /different map|newer Tiny City/.test(r.message)) return r;
    for (const key of [PREV_KEY, BACKUP_KEY]) {
      let text: string | null = null;
      try {
        text = store.getItem(key);
      } catch {
        continue;
      }
      if (!text) continue;
      const res = this.importText(text);
      if (!res.ok) continue;
      try {
        store.setItem(DAMAGED_KEY, main);
        store.setItem(SAVE_KEY, text);
      } catch {
        // Keep playing the recovered city even if storage refuses.
      }
      return { ...this.say(true, `Your save was damaged, so the ${key === PREV_KEY ? "previous" : "backup"} save was loaded. The damaged copy is kept.`), view: res.view, recovered: key };
    }
    return r;
  }

  /** Load the saved city. Returns the saved view state too. Nothing changes if the save is bad. */
  loadFrom(store: KeyValueStore): Result & { view?: unknown } {
    let json: string | null;
    try {
      json = store.getItem(SAVE_KEY);
    } catch {
      return this.say(false, "Could not read the save: the browser refused.");
    }
    if (json === null) return this.say(false, "No saved city yet.");
    if (!json) return this.say(false, "The save is damaged (empty).");
    const parsed = parseSave(json, this.city);
    if (!parsed.ok) return this.say(false, parsed.message);
    const d = parsed.data;
    this.autoGrowing = false;
    const buildings = d.buildings.map(([kind, x, z, rot, variant]) => ({ kind: kind as BuildingKind, x, z, rot, variant }));
    // Terrain edits go first: buildings may stand on filled land.
    this.terraform.load(d.ext.terrain);
    const ids = d.ids === undefined ? null : unpackIds(d.ids, buildings.length);
    this.city.restore(parsed.roads, parsed.trees, buildings, d.myHouseLevel, d.rng, undefined, undefined, ids, d.nextId);
    this.undoStack = [];
    this.redoStack = [];
    this.grower.reset();
    this.traffic.clear();
    this.transit.clear();
    this.ferries.clear();
    if (Number.isFinite(d.hour)) this.clock.setHour(d.hour);
    this.clock.day = Math.floor(d.day);
    this.loadExtensions(d.ext);
    this.activities.settle(this.clock.day);
    this.civics.settle();
    // Phase 5, AG: today's start-of-day work is already done in the saved city; and the simulation takes back
    // the inputs and timers it had, so a loaded city plays on exactly as it would have.
    this.seenDay = this.streetsDay = this.clock.day;
    this.sim.resume();
    this.setClockSpeed(d.clockSpeed);
    // Phase 4, P: buildings a damaged or hand-edited file put off the map or on top of each other are left out;
    // say so instead of dropping them silently.
    const left = buildings.length - this.city.buildings.size;
    const tail = left > 0 ? ` ${left} could not be placed (damaged or overlapping) and were left out.` : "";
    return { ...this.say(true, `Loaded your city: ${buildingsText(this.city.buildings.size)}.${tail}`), view: d.view };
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
