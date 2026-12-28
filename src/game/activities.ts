// Things to do on foot (phase 3, D2–D3): treasure hunts, clean-up, photography, deliveries, job shifts,
// gardening, cooking and crafting, wildlife spotting with a log, a pet, and achievements.
// Daily spots are placed with fixed hashes around home, so a day always has the same hunt. Saved in `ext.activities`.
import { CATALOG, type BuildingKind } from "./catalog";
import type { City, Result } from "./city";
import { districtCentre } from "./districts";
import type { GameSystem } from "./game";
import type { Life } from "./life";
import { EVENT_FOOD, FOOD_PRICE, GAME_PRICE, PRIZES, festivalStalls, type Stall } from "./festival";
import type { EventId } from "./calendar";
import { isOpen } from "./hours";
import { hash2 } from "./rng";
import { NEIGHBOURS, Tile, isWater } from "./terrain";

export type Species = "cat" | "dog" | "duck" | "heron" | "sparrow" | "squirrel" | "tanuki" | "crow" | "frog" | "fox" | "owl";
export const SPECIES: Species[] = ["cat", "dog", "duck", "heron", "sparrow", "squirrel", "tanuki", "crow", "frog", "fox", "owl"];
export type SpotKind = "litter" | "treasure" | "animal";

export interface Spot {
  kind: SpotKind;
  x: number;
  z: number;
  species?: Species;
  /** Done today (picked up, dug, seen). */
  done: boolean;
}

export interface Photo {
  kind: BuildingKind;
  district: string;
  day: number;
  hour: number;
  /** Festival photo spot (E1). */
  event?: string;
}

export type Action =
  | { type: "litter" | "treasure" | "animal"; spot: Spot }
  | { type: "photo"; building: number }
  | { type: "deliveryStart"; building: number }
  | { type: "deliveryEnd"; building: number }
  | { type: "shift"; building: number }
  | { type: "garden" }
  | { type: "stall"; stall: Stall }
  // Phase 4, V2: a bath at the hot spring; a night at the campsite (stars, sometimes an aurora).
  | { type: "onsen"; building: number }
  | { type: "camp"; building: number };

export const RECIPES: Record<string, { needs: Record<string, number>; scrap?: number; workshop?: boolean }> = {
  bento: { needs: { turnip: 1, dango: 1 } },
  grilledfish: { needs: { carp: 1 } },
  planter: { needs: {}, scrap: 3 },
  birdhouse: { needs: {}, scrap: 5 },
  // Phase 4, N3.
  mochi: { needs: { dango: 2 } },
  ramenbowl: { needs: { grilledfish: 1, turnip: 1 } },
  onigiri: { needs: { turnip: 1 } },
  bonsai: { needs: {}, scrap: 6 },
  aquarium: { needs: { goldfish: 1 }, scrap: 3 },
  // Phase 4, U2: made in the workshop room at home.
  stool: { needs: {}, scrap: 4, workshop: true },
  shelf: { needs: {}, scrap: 6, workshop: true },
  kite: { needs: { print: 1 }, scrap: 3, workshop: true },
};

export interface Achievement {
  id: string;
  /** Counter it reads and the number needed. */
  stat: keyof Stats;
  target: number;
}

interface Stats {
  walked: number;
  litter: number;
  treasure: number;
  photos: number;
  deliveries: number;
  shifts: number;
  harvests: number;
  cooked: number;
  crafted: number;
  species: number;
  wishes: number;
  pet: number;
  stalls: number;
  baths: number;
  stars: number;
  auroras: number;
  marathons: number;
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: "firstSteps", stat: "walked", target: 50 },
  { id: "explorer", stat: "walked", target: 1000 },
  { id: "tidy", stat: "litter", target: 10 },
  { id: "spotless", stat: "litter", target: 50 },
  { id: "digger", stat: "treasure", target: 1 },
  { id: "treasureHunter", stat: "treasure", target: 10 },
  { id: "snapshot", stat: "photos", target: 1 },
  { id: "photographer", stat: "photos", target: 10 },
  { id: "courier", stat: "deliveries", target: 1 },
  { id: "postmaster", stat: "deliveries", target: 10 },
  { id: "hardWorker", stat: "shifts", target: 5 },
  { id: "greenThumb", stat: "harvests", target: 3 },
  { id: "chef", stat: "cooked", target: 3 },
  { id: "maker", stat: "crafted", target: 2 },
  { id: "naturalist", stat: "species", target: 6 },
  { id: "goodNeighbour", stat: "wishes", target: 5 },
  { id: "bestFriend", stat: "pet", target: 1 },
  { id: "festivalGoer", stat: "stalls", target: 5 },
  // Phase 4, V2.
  { id: "onsenLover", stat: "baths", target: 3 },
  { id: "stargazer", stat: "stars", target: 3 },
  { id: "auroraHunter", stat: "auroras", target: 1 },
  // Phase 4, W1.
  { id: "marathoner", stat: "marathons", target: 1 },
];
/** A hot-spring bath (once a day). */
export const BATH_PRICE = 200;

const PHOTO_KINDS = new Set<BuildingKind>(["park", "plaza", "museum", "station", "library", "school", "bank"]);
const DELIVERY_FROM = new Set<BuildingKind>(["bakery", "grocery", "cafe", "bookshop", "shop_clothing", "shop_furniture", "shop_appliance"]);
const REACH = 1.1;
const BUILDING_REACH = 1.3;
const HUNT_RADIUS = 28;
const GROW_HOURS = 12;
const SHIFT_HOURS = 1;
export const SHIFT_PAY = 400;
const DELIVERY_PAY = 150;
const TREASURE: (string | number)[] = ["ammonite", "trilobite", 300, 500, 800, 300];

export class Activities implements GameSystem {
  readonly id = "activities";
  spots: Spot[] = [];
  spotsDay = -1;
  private spotsRev = -1;
  stats: Stats = Activities.zero();
  scrap = 0;
  photos: Photo[] = [];
  private photographed = new Set<number>();
  /** Wildlife log: species -> times seen. */
  seen: Partial<Record<Species, number>> = {};
  pet: Species | null = null;
  delivery: { from: number; to: number; resident: string; day: number } | null = null;
  shift: { building: number; hours: number } | null = null;
  /** Careers (phase 4, T), set by the game: the career's workplaces, shift pay, and a finished shift. */
  careerPlaces: () => BuildingKind[] = () => [];
  shiftPay: (kind: BuildingKind, base: number) => number = (_k, base) => base;
  onShift: (kind: BuildingKind) => void = () => {};
  garden: { planted: number; watered: boolean } | null = null;
  unlocked: Record<string, number> = {};
  /** Today's festival stalls (empty on ordinary days). */
  stalls: Stall[] = [];
  private stallsKey = "";
  /** Events with stalls today (set by the game each update). */
  events: EventId[] = [];
  /** Home interior layout (D4): where each placed furniture item stands, by index into life.home. */
  /** Furniture layout, one entry per item at home; `f` is the floor (phase 4, U2). */
  room: { x: number; y: number; r: number; f: number }[] = [];
  /** Home rooms and garden (phase 4, U2), set by the game. */
  floorCount: () => number = () => 1;
  hasRoom: (kind: "kitchen" | "workshop" | "tearoom") => boolean = () => false;
  gardenBeds: () => number = () => 1;
  /** Nature (phase 4, V2), set by the game: clear sky and aurora on the night that starts on a day. */
  clearNight: (day: number) => boolean = () => true;
  auroraOn: (day: number) => boolean = () => false;
  /** Set when a night at the campsite ends: the game moves the clock to the morning. */
  slept = false;
  private bathDay = -1;
  /** Day the last visitor was welcomed. */
  welcomedDay = -1;
  /** Newly unlocked since the last call to takeNews() (the UI shows them). */
  private news: string[] = [];

  constructor(private city: City, private life: Life) {}

  static zero(): Stats {
    return { walked: 0, litter: 0, treasure: 0, photos: 0, deliveries: 0, shifts: 0, harvests: 0, cooked: 0, crafted: 0, species: 0, wishes: 0, pet: 0, stalls: 0, baths: 0, stars: 0, auroras: 0, marathons: 0 };
  }

  /** Where the hunt is centred: your house, or Downtown. */
  home(): [number, number] {
    const h = this.city.myHouse;
    return h ? [h.x + h.w / 2, h.z + h.d / 2] : districtCentre(0, this.city.size);
  }

  /** The garden plot: the first open grass tile next to your house. */
  gardenTile(): [number, number] | null {
    const h = this.city.myHouse;
    if (!h) return null;
    const c = this.city;
    for (let z = h.z - 1; z <= h.z + h.d; z++)
      for (let x = h.x - 1; x <= h.x + h.w; x++) {
        const edge = x < h.x || x >= h.x + h.w || z < h.z || z >= h.z + h.d;
        if (!edge || !c.inBounds(x, z)) continue;
        const i = c.index(x, z);
        if (c.terrain.tiles[i] === Tile.Grass && c.occupancy[i] < 0 && !c.roads[i] && !c.ways[i]) return [x, z];
      }
    return null;
  }

  private habitat(x: number, z: number, night: boolean, r: number): Species | null {
    const c = this.city;
    const i = c.index(x, z);
    let water = false;
    for (const [dx, dz] of NEIGHBOURS) if (c.inBounds(x + dx, z + dz) && isWater(c.tile(x + dx, z + dz))) water = true;
    if (water) return night ? "frog" : r < 0.5 ? "duck" : "heron";
    if (c.roads[i]) return r < 0.35 ? "crow" : null;
    if (c.trees[i]) return night ? (r < 0.35 ? "owl" : "tanuki") : r < 0.3 ? "tanuki" : "squirrel";
    let near: BuildingKind | null = null;
    for (const [dx, dz] of NEIGHBOURS) {
      const b = c.buildingAt(x + dx, z + dz);
      if (b) near = b.kind;
    }
    if (near === "park" || near === "plaza") return r < 0.5 ? "sparrow" : "squirrel";
    // Foxes keep to shrines and temples (phase 4, N3).
    if (near === "shrine" || near === "temple") return r < 0.6 ? "fox" : "sparrow";
    if (near === "house" || near === "apartment" || near === "myhouse") return r < 0.6 ? "cat" : "dog";
    return null;
  }

  /** The day's spots: litter on streets, buried treasure in open grass, animals in their habitats. */
  private makeSpots(day: number): void {
    this.spotsDay = day;
    this.spots = [];
    const c = this.city;
    const [hx, hz] = this.home();
    const pick = (salt: number, n: number, ok: (x: number, z: number) => boolean, kind: SpotKind, tries = 400) => {
      for (let k = 0, found = 0; k < tries && found < n; k++) {
        const x = Math.floor(hx + (hash2(day, k, salt) - 0.5) * 2 * HUNT_RADIUS);
        const z = Math.floor(hz + (hash2(k, day, salt + 1) - 0.5) * 2 * HUNT_RADIUS);
        if (!c.inBounds(x, z) || !ok(x, z) || this.spots.some((s) => s.x === x + 0.5 && s.z === z + 0.5)) continue;
        this.spots.push({ kind, x: x + 0.5, z: z + 0.5, done: false });
        found++;
      }
    };
    pick(501, 12, (x, z) => c.isRoad(x, z), "litter");
    pick(511, 3, (x, z) => c.tile(x, z) === Tile.Grass && c.occupancy[c.index(x, z)] < 0 && !c.roads[c.index(x, z)] && !c.ways[c.index(x, z)], "treasure");
    for (let k = 0, found = 0; k < 600 && found < 10; k++) {
      const x = Math.floor(hx + (hash2(day, k, 521) - 0.5) * 2 * HUNT_RADIUS);
      const z = Math.floor(hz + (hash2(k, day, 522) - 0.5) * 2 * HUNT_RADIUS);
      if (!c.inBounds(x, z) || c.occupancy[c.index(x, z)] >= 0 || isWater(c.tile(x, z))) continue;
      const sp = this.habitat(x, z, hash2(day, k, 523) < 0.3, hash2(k, day, 524));
      if (!sp) continue;
      this.spots.push({ kind: "animal", species: sp, x: x + 0.5, z: z + 0.5, done: false });
      found++;
    }
  }

  update(hours: number, day: number, px: number, pz: number, walking: boolean): void {
    const rev = this.city.roadsRevision * 7 + this.city.buildingsRevision;
    // A new day, or the city changed before any of today's spots were used (a fresh or growing city).
    if (day !== this.spotsDay || (rev !== this.spotsRev && !this.spots.some((s) => s.done))) {
      this.spotsRev = rev;
      this.makeSpots(day);
      if (this.delivery && this.delivery.day < day) this.delivery = null;
    }
    if (this.shift) {
      const b = this.city.buildings.get(this.shift.building);
      if (!b || !walking || this.distToBuilding(b.id, px, pz) > 4) this.shift = null;
      else {
        this.shift.hours += hours;
        if (this.shift.hours >= SHIFT_HOURS) {
          this.shift = null;
          const pay = this.shiftPay(b.kind, SHIFT_PAY);
          this.life.wallet += pay;
          this.stats.shifts++;
          this.onShift(b.kind);
          this.lastMessage = { ok: true, message: `Shift done: you earned ${pay}.` };
        }
      }
    }
    const key = `${day}:${this.events.join(",")}:${this.city.buildingsRevision}:${this.city.roadsRevision}`;
    if (key !== this.stallsKey) {
      this.stallsKey = key;
      this.stalls = festivalStalls(this.city, this.events);
    }
    this.stats.wishes = this.life.requestsDone;
    this.stats.species = Object.keys(this.seen).length;
    this.checkAchievements(day);
  }

  /** A message produced by update (shift finished); the game shows it once. */
  lastMessage: Result | null = null;

  private distToBuilding(id: number, px: number, pz: number): number {
    const b = this.city.buildings.get(id);
    if (!b) return Infinity;
    const dx = Math.max(b.x - px, 0, px - (b.x + b.w));
    const dz = Math.max(b.z - pz, 0, pz - (b.z + b.d));
    return Math.hypot(dx, dz);
  }

  /** The nearest building of a kind set within reach. */
  private nearBuilding(px: number, pz: number, ok: (kind: BuildingKind, id: number) => boolean): number {
    let best = -1;
    let bestD = BUILDING_REACH;
    const cx = Math.floor(px), cz = Math.floor(pz);
    for (let dz = -3; dz <= 3; dz++)
      for (let dx = -3; dx <= 3; dx++) {
        const b = this.city.buildingAt(cx + dx, cz + dz);
        if (!b || !ok(b.kind, b.id)) continue;
        const d = this.distToBuilding(b.id, px, pz);
        if (d < bestD) {
          bestD = d;
          best = b.id;
        }
      }
    return best;
  }

  /** What Space would do here, if anything. */
  actionAt(px: number, pz: number, hour: number, day: number): Action | null {
    let spot: Spot | null = null;
    let sd = REACH;
    for (const s of this.spots) {
      if (s.done) continue;
      const d = Math.hypot(s.x - px, s.z - pz);
      if (d < sd) {
        sd = d;
        spot = s;
      }
    }
    if (spot) return { type: spot.kind, spot };
    let stall: Stall | null = null;
    let st = REACH;
    for (const s of this.stalls) {
      const d = Math.hypot(s.x - px, s.z - pz);
      if (d < st) {
        st = d;
        stall = s;
      }
    }
    if (stall) return { type: "stall", stall };
    const g = this.gardenTile();
    if (g && Math.hypot(g[0] + 0.5 - px, g[1] + 0.5 - pz) < REACH) return { type: "garden" };
    const spring = this.nearBuilding(px, pz, (k) => k === "onsen");
    if (spring >= 0 && hour >= 6 && hour < 23) return { type: "onsen", building: spring };
    const camp = this.nearBuilding(px, pz, (k) => k === "campsite");
    if (camp >= 0 && (hour >= 19 || hour < 4)) return { type: "camp", building: camp };
    // A career's own workplace offers a shift first (phase 4, T), even at a shop that also sends deliveries.
    if (!this.shift) {
      const places = this.careerPlaces();
      const job = places.length ? this.nearBuilding(px, pz, (k) => places.includes(k) && isOpen(k, hour, day) && hour >= 8 && hour < 20) : -1;
      if (job >= 0) return { type: "shift", building: job };
    }
    if (this.delivery) {
      const to = this.delivery.to;
      if (this.distToBuilding(to, px, pz) < BUILDING_REACH) return { type: "deliveryEnd", building: to };
    } else {
      const shop = this.nearBuilding(px, pz, (k) => DELIVERY_FROM.has(k) && isOpen(k, hour, day));
      if (shop >= 0 && this.life.residents.length) return { type: "deliveryStart", building: shop };
    }
    const sight = this.nearBuilding(px, pz, (k, id) => PHOTO_KINDS.has(k) && !this.photographed.has(id));
    if (sight >= 0) return { type: "photo", building: sight };
    if (!this.shift) {
      const work = this.nearBuilding(px, pz, (k) => k !== "myhouse" && CATALOG[k].jobs > 0 && !DELIVERY_FROM.has(k) && k !== "park" && k !== "plaza" && isOpen(k, hour, day) && hour >= 8 && hour < 18);
      if (work >= 0) return { type: "shift", building: work };
    }
    return null;
  }

  /** How close the nearest buried treasure is: "hot" within 3 tiles, "warm" within 8, else null. */
  treasureHint(px: number, pz: number): "hot" | "warm" | null {
    let d = Infinity;
    for (const s of this.spots) if (s.kind === "treasure" && !s.done) d = Math.min(d, Math.hypot(s.x - px, s.z - pz));
    return d < 3 ? "hot" : d < 8 ? "warm" : null;
  }

  interact(px: number, pz: number, hour: number, day: number): Result {
    const a = this.actionAt(px, pz, hour, day);
    if (!a) return { ok: false, message: "Nothing to do here." };
    const c = this.city;
    switch (a.type) {
      case "litter":
        a.spot.done = true;
        this.stats.litter++;
        this.scrap++;
        return { ok: true, message: `Picked up litter. Scrap: ${this.scrap}.` };
      case "treasure": {
        a.spot.done = true;
        this.stats.treasure++;
        const t = TREASURE[Math.floor(hash2(day, Math.floor(a.spot.x), 541) * TREASURE.length)];
        if (typeof t === "number") {
          this.life.wallet += t;
          return { ok: true, message: `You dug up a pouch of ${t} coins!` };
        }
        this.life.give(t);
        return { ok: true, message: `You dug up a fossil!` };
      }
      case "animal": {
        a.spot.done = true;
        const sp = a.spot.species!;
        this.seen[sp] = (this.seen[sp] ?? 0) + 1;
        return { ok: true, message: `You watched a ${sp}. Seen ${this.seen[sp]} times.` };
      }
      case "photo": {
        const b = c.buildings.get(a.building)!;
        this.photographed.add(b.id);
        this.photos.push({ kind: b.kind, district: c.districtName(b.x, b.z), day, hour: Math.round(hour * 4) / 4 });
        if (this.photos.length > 60) this.photos.shift();
        this.stats.photos++;
        return { ok: true, message: `Photo taken: ${CATALOG[b.kind].label}.` };
      }
      case "deliveryStart": {
        const homes = this.life.residents.filter((r) => c.buildings.has(r.home));
        if (!homes.length) return { ok: false, message: "Nothing to do here." };
        const r = homes[Math.floor(hash2(day, this.stats.deliveries, 551) * homes.length)];
        this.delivery = { from: a.building, to: r.home, resident: r.name, day };
        return { ok: true, message: `Delivery for ${r.name}. Their home is marked.` };
      }
      case "deliveryEnd": {
        const d = this.delivery!;
        this.delivery = null;
        this.life.wallet += DELIVERY_PAY;
        const r = this.life.residents.find((p) => p.home === d.to);
        if (r) r.friendship = Math.min(100, r.friendship + 3);
        this.stats.deliveries++;
        return { ok: true, message: `Delivered to ${d.resident}: ${DELIVERY_PAY} coins.` };
      }
      case "shift":
        this.shift = { building: a.building, hours: 0 };
        return { ok: true, message: `Shift started at the ${CATALOG[c.buildings.get(a.building)!.kind].label}. Stay nearby for an hour.` };
      case "stall": {
        const s = a.stall;
        this.stats.stalls++;
        if (s.kind === "photo") {
          this.photos.push({ kind: "plaza", district: c.districtName(Math.floor(s.x), Math.floor(s.z)), day, hour: Math.round(hour * 4) / 4, event: s.event });
          if (this.photos.length > 60) this.photos.shift();
          this.stats.photos++;
          return { ok: true, message: "Festival photo taken." };
        }
        const price = s.kind === "food" ? FOOD_PRICE : GAME_PRICE;
        if (this.life.wallet < price) return { ok: false, message: `You need ${price} coins in your wallet.` };
        this.life.wallet -= price;
        if (s.kind === "food") {
          const food = EVENT_FOOD[s.event] ?? "dango";
          this.life.give(food);
          this.onTreat(food);
          return { ok: true, message: `Bought a treat: ${food}.` };
        }
        // Game stall: about half the plays win a prize.
        const roll = hash2(day * 31 + this.stats.stalls, Math.floor(s.x * 10), 611);
        if (roll < 0.45) return { ok: true, message: "So close! No prize this time." };
        const prize = PRIZES[Math.floor(hash2(this.stats.stalls, day, 612) * PRIZES.length)];
        this.life.give(prize);
        return { ok: true, message: `You won a prize: ${prize}!` };
      }
      case "onsen": {
        if (this.bathDay === day) return { ok: false, message: "You already had a bath today." };
        if (this.life.wallet < BATH_PRICE) return { ok: false, message: `A bath costs ${BATH_PRICE}.` };
        this.life.wallet -= BATH_PRICE;
        this.bathDay = day;
        this.stats.baths++;
        // Friends you meet in the bath.
        for (const r of this.life.residents) if (r.friendship >= 10 && hash2(r.id, day, 1521) < 0.15) r.friendship = Math.min(100, r.friendship + 2);
        return { ok: true, message: "A long soak in the hot spring. Lovely." };
      }
      case "camp": {
        // The night that started this evening (after midnight: yesterday's).
        const night = hour < 12 ? day - 1 : day;
        this.slept = true;
        if (!this.clearNight(night)) return { ok: true, message: "A cosy night in the tent, listening to the rain. Good morning!" };
        this.stats.stars++;
        if (this.auroraOn(night)) {
          this.stats.auroras++;
          return { ok: true, message: "You watched the stars, and then an aurora lit up the northern sky! Good morning!" };
        }
        return { ok: true, message: "You watched the stars by the campfire. Good morning!" };
      }
      case "garden": {
        const now = day * 24 + hour;
        const g = this.garden;
        if (!g) {
          this.garden = { planted: now, watered: false };
          return { ok: true, message: "Turnip seeds planted. Water them." };
        }
        if (!g.watered) {
          g.watered = true;
          g.planted = now;
          return { ok: true, message: "Watered. Ready in 12 hours." };
        }
        if (now - g.planted >= GROW_HOURS) {
          this.garden = null;
          const n = 3 * Math.max(1, this.gardenBeds());
          this.life.give("turnip", n);
          this.stats.harvests++;
          return { ok: true, message: `Harvested ${n} turnips!` };
        }
        return { ok: false, message: `Still growing: ${Math.ceil(GROW_HOURS - (now - g.planted))} hours to go.` };
      }
    }
  }

  /** Cook or craft a recipe from the bag and scrap. */
  make(id: string): Result {
    const r = RECIPES[id];
    if (!r) return { ok: false, message: "You can't make that." };
    for (const [item, n] of Object.entries(r.needs)) if ((this.life.inventory[item] ?? 0) < n) return { ok: false, message: "You don't have the ingredients." };
    if (r.workshop && !this.hasRoom("workshop")) return { ok: false, message: "You need a workshop room at home to make that." };
    // A workshop saves one scrap on anything crafted; a kitchen makes two of a dish.
    const scrap = r.scrap ? Math.max(1, r.scrap - (this.hasRoom("workshop") ? 1 : 0)) : 0;
    if (scrap > this.scrap) return { ok: false, message: "Not enough scrap. Pick up litter in town." };
    for (const [item, n] of Object.entries(r.needs)) for (let k = 0; k < n; k++) this.life.use(item);
    this.scrap -= scrap;
    this.life.give(id, !r.scrap && this.hasRoom("kitchen") ? 2 : 1);
    if (r.scrap) this.stats.crafted++;
    else this.stats.cooked++;
    return { ok: true, message: `Made: ${id}.` };
  }

  // ---- home interior (D4) -------------------------------------------------------

  /** Room size in cells: grows with the house level. */
  roomSize(): { w: number; h: number } {
    const lv = this.city.myHouseLevel;
    return { w: Math.min(12, 6 + (lv - 1) * 2), h: Math.min(9, 5 + (lv - 1)) };
  }

  /** Keep one layout entry per furniture item at home; new items go to the first free cell. */
  syncRoom(): { id: string; x: number; y: number; r: number; f: number }[] {
    const items = this.life.home;
    const { w, h } = this.roomSize();
    const floors = Math.max(1, this.floorCount());
    this.room = this.room.slice(0, items.length).map((p) => ({ x: Math.min(w - 1, Math.max(0, p.x)), y: Math.min(h - 1, Math.max(0, p.y)), r: p.r & 3, f: Math.min(floors - 1, Math.max(0, p.f | 0)) }));
    while (this.room.length < items.length) {
      const cell = this.freeCell(-1);
      this.room.push(cell ? { ...cell, r: 0 } : { x: 0, y: 0, r: 0, f: 0 });
    }
    return items.map((id, i) => ({ id, ...this.room[i] }));
  }

  /** The first free cell, on floor `floor` (or any floor from the ground up when -1). */
  private freeCell(floor: number): { x: number; y: number; f: number } | null {
    const { w, h } = this.roomSize();
    const floors = floor >= 0 ? [floor] : Array.from({ length: Math.max(1, this.floorCount()) }, (_, i) => i);
    for (const f of floors)
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) if (!this.room.some((p) => p.f === f && p.x === x && p.y === y)) return { x, y, f };
    return null;
  }

  /** Carry a piece of furniture to another floor (phase 4, U2). */
  setFloor(index: number, floor: number): boolean {
    this.syncRoom();
    const p = this.room[index];
    if (!p || floor < 0 || floor >= this.floorCount() || p.f === floor) return false;
    const cell = this.freeCell(floor);
    if (!cell) return false;
    Object.assign(p, cell);
    return true;
  }

  /** Move a piece of furniture to a free cell (or swap with what is there). */
  moveFurniture(index: number, x: number, y: number): boolean {
    this.syncRoom();
    const { w, h } = this.roomSize();
    if (!this.room[index] || x < 0 || y < 0 || x >= w || y >= h) return false;
    const f = this.room[index].f;
    const other = this.room.findIndex((p, i) => i !== index && p.f === f && p.x === x && p.y === y);
    if (other >= 0) {
      this.room[other].x = this.room[index].x;
      this.room[other].y = this.room[index].y;
    }
    this.room[index].x = x;
    this.room[index].y = y;
    return true;
  }

  rotateFurniture(index: number): void {
    this.syncRoom();
    if (this.room[index]) this.room[index].r = (this.room[index].r + 1) & 3;
  }

  /** A friend (friendship 20+) drops by in the evening on some days. */
  visitor(day: number, hour: number): number | null {
    if (hour < 17 || hour >= 22 || !this.city.myHouse) return null;
    const friends = this.life.residents.filter((r) => r.friendship >= 20).sort((a, b) => a.id - b.id);
    // A tea room (phase 4, U2) brings friends round most evenings.
    if (!friends.length || hash2(day, 17, 561) > (this.hasRoom("tearoom") ? 0.9 : 0.6)) return null;
    return friends[Math.floor(hash2(day, 18, 562) * friends.length)].id;
  }

  /** Welcome today's visitor: friendship +4 once a day; more if the room is well decorated. */
  welcome(day: number, hour: number): Result {
    const id = this.visitor(day, hour);
    const p = id === null ? undefined : this.life.residents.find((r) => r.id === id);
    if (!p) return { ok: false, message: "Nobody is visiting right now." };
    if (this.welcomedDay === day) return { ok: false, message: `${p.name} is already enjoying the visit.` };
    this.welcomedDay = day;
    const deco = this.life.home.length;
    p.friendship = Math.min(100, p.friendship + 4 + Math.min(4, Math.floor(deco / 3)) + (this.hasRoom("tearoom") ? 2 : 0));
    return { ok: true, message: `${p.name} enjoyed visiting your home.` };
  }

  /** Adopt a cat or dog after watching that kind three times. */
  canAdopt(sp: Species): boolean {
    return (sp === "cat" || sp === "dog") && (this.seen[sp] ?? 0) >= 3 && this.pet !== sp;
  }

  adopt(sp: Species): Result {
    if (!this.canAdopt(sp)) return { ok: false, message: "Spend some time with them first (watch them three times)." };
    this.pet = sp;
    this.stats.pet = 1;
    return { ok: true, message: `A ${sp} has come to live with you!` };
  }

  private checkAchievements(day: number): void {
    this.stats.walked = Math.floor(this.walkedRef());
    for (const a of ACHIEVEMENTS) {
      if (this.unlocked[a.id] !== undefined || this.stats[a.stat] < a.target) continue;
      this.unlocked[a.id] = day;
      this.news.push(a.id);
      this.life.wallet += 100;
    }
  }

  /** Trees planted with the tree tool (story quests). */
  treesPlanted = 0;
  /** Set by the game: a festival treat was bought (story collections). */
  onTreat: (id: string) => void = () => {};
  /** Set by the game: tiles walked by the player. */
  walkedRef: () => number = () => 0;

  takeNews(): string[] {
    const n = this.news;
    this.news = [];
    return n;
  }

  save(): unknown {
    const { walked: _w, species: _s, wishes: _r, ...stats } = this.stats;
    return {
      stats, scrap: this.scrap, photos: this.photos, shot: [...this.photographed].slice(-200), seen: this.seen, pet: this.pet,
      garden: this.garden, unlocked: this.unlocked, room: this.room, welcomed: this.welcomedDay, trees: this.treesPlanted, delivery: this.delivery, spotsDay: this.spotsDay,
      done: this.spots.map((s, i) => (s.done ? i : -1)).filter((i) => i >= 0),
    };
  }

  load(data: unknown): void {
    this.reset();
    const d = data as Record<string, unknown> | null;
    if (!d || typeof d !== "object") return;
    const n = (v: unknown, lo = 0, hi = 1e9) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.floor(v))) : 0);
    if (d.stats && typeof d.stats === "object") for (const k of Object.keys(this.stats) as (keyof Stats)[]) this.stats[k] = n((d.stats as Record<string, unknown>)[k]);
    this.scrap = n(d.scrap, 0, 9999);
    if (Array.isArray(d.photos)) {
      this.photos = d.photos
        .filter((p): p is Photo => !!p && typeof p === "object" && typeof (p as Photo).kind === "string" && (p as Photo).kind in CATALOG && typeof (p as Photo).district === "string")
        .slice(-60)
        .map((p) => ({ kind: p.kind, district: p.district.slice(0, 40), day: n(p.day), hour: n(p.hour, 0, 24), ...(typeof p.event === "string" && /^[a-zA-Z]{1,24}$/.test(p.event) ? { event: p.event } : {}) }));
    }
    if (Array.isArray(d.shot)) for (const id of d.shot) if (typeof id === "number" && Number.isInteger(id)) this.photographed.add(id);
    if (d.seen && typeof d.seen === "object") for (const sp of SPECIES) if (n((d.seen as Record<string, unknown>)[sp]) > 0) this.seen[sp] = n((d.seen as Record<string, unknown>)[sp]);
    this.pet = SPECIES.includes(d.pet as Species) && (d.pet === "cat" || d.pet === "dog") ? (d.pet as Species) : null;
    const g = d.garden as { planted?: unknown; watered?: unknown } | null;
    if (g && typeof g === "object" && typeof g.planted === "number" && Number.isFinite(g.planted)) this.garden = { planted: g.planted, watered: g.watered === true };
    if (d.unlocked && typeof d.unlocked === "object") for (const a of ACHIEVEMENTS) { const v = (d.unlocked as Record<string, unknown>)[a.id]; if (typeof v === "number") this.unlocked[a.id] = n(v); }
    const dl = d.delivery as { from?: unknown; to?: unknown; resident?: unknown; day?: unknown } | null;
    if (dl && typeof dl === "object" && typeof dl.to === "number" && typeof dl.resident === "string") this.delivery = { from: n(dl.from), to: n(dl.to), resident: dl.resident.slice(0, 40), day: n(dl.day) };
    if (Array.isArray(d.room)) {
      this.room = d.room
        .filter((p): p is { x: number; y: number; r: number; f?: number } => !!p && typeof p === "object")
        .slice(0, 24)
        .map((p) => ({ x: n(p.x, 0, 11), y: n(p.y, 0, 8), r: n(p.r, 0, 3), f: n(p.f, 0, 2) }));
    }
    this.welcomedDay = n(d.welcomed, -1, 1e7);
    this.treesPlanted = n(d.trees, 0, 1e9);
    // Re-create the saved day's spots and mark the ones already done.
    const day = n(d.spotsDay, -1, 1e7);
    if (day >= 0) {
      this.pendingDone = { day, done: Array.isArray(d.done) ? d.done.filter((i): i is number => typeof i === "number") : [] };
    }
  }

  /** Spots done on the saved day; applied when that day's spots are made (the city is loaded by then). */
  private pendingDone: { day: number; done: number[] } | null = null;

  /** Call after load once the city is in place. */
  settle(day: number): void {
    const p = this.pendingDone;
    this.pendingDone = null;
    this.makeSpots(day);
    if (p && p.day === day) for (const i of p.done) if (this.spots[i]) this.spots[i].done = true;
  }

  reset(): void {
    this.spots = [];
    this.spotsDay = -1;
    this.stats = Activities.zero();
    this.scrap = 0;
    this.photos = [];
    this.photographed.clear();
    this.seen = {};
    this.pet = null;
    this.delivery = null;
    this.shift = null;
    this.garden = null;
    this.unlocked = {};
    this.news = [];
    this.pendingDone = null;
    this.lastMessage = null;
    this.room = [];
    this.welcomedDay = -1;
    this.treesPlanted = 0;
  }
}
