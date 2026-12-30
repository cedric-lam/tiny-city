// Player life (phase 2, E3–E5, E7, D2 partial): personal wallet, bank savings and one friendly loan, a shop with
// daily rotating stock, inventory, museum donations, fishing and bug catching, named residents with friendship,
// gifts and chats, and three daily goals. Pure logic, saved as a game system. Friendly by design: the loan has a
// flat fee and no penalty, instalments wait when the wallet is empty, prices never block progress for long (the
// daily wage and activities always earn something).
import { seasonOf, type Season } from "./calendar";
import type { City } from "./city";
import type { BuildingKind } from "./catalog";
import { hash2, Rng } from "./rng";

export type ItemKind = "furniture" | "clothing" | "fish" | "insect" | "fossil" | "art" | "food";

export interface ItemSpec {
  id: string;
  kind: ItemKind;
  /** English name; the UI translates known ids and shows this otherwise (content packs). */
  name: string;
  price: number;
  /** Seasons it can be caught or found (fish, insects); all if missing. */
  seasons?: Season[];
  /** Night only (some fish and insects). */
  night?: boolean;
  /** Pack items (format 3): an outfit's colour and a furniture glyph. */
  colour?: string;
  glyph?: string;
  /** Only made at home, never in the shop (phase 4, U2 workshop furniture). */
  made?: boolean;
  /** Decoration points when placed at home (furniture). */
  deco?: number;
  /** Museum collections accept it. */
  museum?: boolean;
}

/** Items only won at festival stalls, never caught (phase 5, AH). */
export const FESTIVAL_ONLY: ReadonlySet<string> = new Set(["goldfish"]);

export const ITEMS: ItemSpec[] = [
  { id: "sofa", kind: "furniture", name: "Soft sofa", price: 1200, deco: 8 },
  { id: "lamp", kind: "furniture", name: "Paper lamp", price: 300, deco: 3 },
  { id: "kotatsu", kind: "furniture", name: "Kotatsu table", price: 1500, deco: 10 },
  { id: "bookcase", kind: "furniture", name: "Bookcase", price: 800, deco: 6 },
  { id: "plant", kind: "furniture", name: "Potted plant", price: 200, deco: 3 },
  { id: "fridge", kind: "furniture", name: "Fridge", price: 2200, deco: 4 },
  { id: "tv", kind: "furniture", name: "Television", price: 2600, deco: 5 },
  { id: "futon", kind: "furniture", name: "Futon", price: 700, deco: 5 },
  { id: "yukata", kind: "clothing", name: "Summer yukata", price: 900 },
  { id: "raincoat", kind: "clothing", name: "Yellow raincoat", price: 500 },
  { id: "scarf", kind: "clothing", name: "Wool scarf", price: 350 },
  { id: "cap", kind: "clothing", name: "Baseball cap", price: 250 },
  { id: "dango", kind: "food", name: "Dango", price: 120 },
  { id: "carp", kind: "fish", name: "Carp", price: 300, museum: true },
  { id: "sweetfish", kind: "fish", name: "Sweetfish", price: 500, seasons: ["summer"], museum: true },
  { id: "catfish", kind: "fish", name: "Catfish", price: 800, night: true, museum: true },
  { id: "salmon", kind: "fish", name: "Salmon", price: 700, seasons: ["autumn"], museum: true },
  { id: "smelt", kind: "fish", name: "Pond smelt", price: 400, seasons: ["winter"], museum: true },
  { id: "goby", kind: "fish", name: "Goby", price: 150, museum: true },
  { id: "butterfly", kind: "insect", name: "Swallowtail", price: 400, seasons: ["spring", "summer"], museum: true },
  { id: "cicada", kind: "insect", name: "Cicada", price: 300, seasons: ["summer"], museum: true },
  { id: "firefly", kind: "insect", name: "Firefly", price: 600, seasons: ["summer"], night: true, museum: true },
  { id: "dragonfly", kind: "insect", name: "Red dragonfly", price: 350, seasons: ["autumn"], museum: true },
  { id: "beetle", kind: "insect", name: "Rhino beetle", price: 900, seasons: ["summer"], night: true, museum: true },
  { id: "ammonite", kind: "fossil", name: "Ammonite", price: 1200, museum: true },
  { id: "trilobite", kind: "fossil", name: "Trilobite", price: 1500, museum: true },
  { id: "print", kind: "art", name: "Woodblock print", price: 3000, museum: true },
  { id: "teabowl", kind: "art", name: "Old tea bowl", price: 2500, museum: true },
  // Phase 3 activities: grown, cooked and crafted.
  { id: "turnip", kind: "food", name: "Turnip", price: 80 },
  { id: "bento", kind: "food", name: "Bento box", price: 450 },
  { id: "grilledfish", kind: "food", name: "Grilled fish", price: 380 },
  { id: "planter", kind: "furniture", name: "Wooden planter", price: 300, deco: 4 },
  { id: "birdhouse", kind: "furniture", name: "Birdhouse", price: 500, deco: 5 },
  // Festival stalls (E1).
  { id: "kakigori", kind: "food", name: "Shaved ice", price: 150 },
  { id: "takoyaki", kind: "food", name: "Takoyaki", price: 150 },
  { id: "amazake", kind: "food", name: "Amazake", price: 150 },
  { id: "candyapple", kind: "food", name: "Candy apple", price: 150 },
  { id: "sweetpotato", kind: "food", name: "Roasted sweet potato", price: 150 },
  { id: "goldfish", kind: "fish", name: "Goldfish", price: 200 },
  { id: "daruma", kind: "furniture", name: "Daruma doll", price: 600, deco: 6 },
  { id: "mask", kind: "clothing", name: "Festival mask", price: 300 },
  // Phase 4, N3.
  { id: "tatami", kind: "furniture", name: "Tatami mat", price: 600, deco: 4 },
  { id: "screen", kind: "furniture", name: "Folding screen", price: 1800, deco: 9 },
  { id: "aquarium", kind: "furniture", name: "Goldfish tank", price: 900, deco: 7 },
  { id: "bonsai", kind: "furniture", name: "Bonsai", price: 1100, deco: 8 },
  { id: "records", kind: "furniture", name: "Record player", price: 1600, deco: 6 },
  { id: "ricecooker", kind: "furniture", name: "Rice cooker", price: 500, deco: 2 },
  { id: "happi", kind: "clothing", name: "Happi coat", price: 450 },
  { id: "strawhat", kind: "clothing", name: "Straw hat", price: 300 },
  { id: "sneakers", kind: "clothing", name: "Running shoes", price: 700 },
  { id: "kimono", kind: "clothing", name: "Kimono", price: 2400 },
  { id: "onigiri", kind: "food", name: "Rice ball", price: 100 },
  { id: "mochi", kind: "food", name: "Mochi", price: 200 },
  { id: "ramenbowl", kind: "food", name: "Bowl of ramen", price: 500 },
  { id: "fan", kind: "art", name: "Painted folding fan", price: 1800, museum: true },
  { id: "vase", kind: "art", name: "Celadon vase", price: 3500, museum: true },
  // Phase 4, U2: workshop furniture (made, not sold in the shop).
  { id: "stool", kind: "furniture", name: "Wooden stool", price: 500, deco: 4, made: true },
  { id: "shelf", kind: "furniture", name: "Wall shelf", price: 800, deco: 6, made: true },
  { id: "kite", kind: "furniture", name: "Paper kite", price: 600, deco: 5, made: true },
  { id: "eel", kind: "fish", name: "Eel", price: 900, night: true, seasons: ["summer", "autumn"], museum: true },
  { id: "cricket", kind: "insect", name: "Bell cricket", price: 300, seasons: ["autumn"], night: true, museum: true },
];

const SHOP_KINDS: ItemKind[] = ["furniture", "clothing", "food"];
export const LOAN_MAX = 20000;
const LOAN_FEE = 0.05;
const LOAN_DAYS = 20;
const SAVINGS_RATE = 0.002;

const FIRST = ["Haru", "Yui", "Sora", "Ren", "Mio", "Kaito", "Aoi", "Hina", "Yuto", "Sakura", "Riku", "Nana", "Taro", "Emi", "Kenji", "Mei", "Shun", "Rin", "Daichi", "Koharu"];
const LAST = ["Sato", "Suzuki", "Takahashi", "Tanaka", "Ito", "Watanabe", "Yamamoto", "Nakamura", "Kobayashi", "Kato", "Yoshida", "Yamada", "Mori", "Ishikawa", "Ogawa", "Fujita"];
export type Personality = "cheerful" | "calm" | "sporty" | "bookish" | "artsy" | "foodie";
const PERSONALITIES: Personality[] = ["cheerful", "calm", "sporty", "bookish", "artsy", "foodie"];
export { PERSONALITIES };

/** A new name and personality from two seeds (phase 4, U1: someone new moves into a home). */
export function newcomer(a: number, b: number): { name: string; personality: Personality } {
  const personality = PERSONALITIES[Math.floor(hash2(b, a, 402) * PERSONALITIES.length)];
  const name = `${FIRST[Math.floor(hash2(a, b, 401) * FIRST.length)]} ${LAST[Math.floor(hash2(a + 3, b, 403) * LAST.length)]}`;
  return { name, personality };
}

/** A first name from a seed (children born in town). */
export function firstName(a: number, b: number): string {
  return FIRST[Math.floor(hash2(a, b, 404) * FIRST.length)];
}

const LIKES: Record<Personality, ItemKind> = { cheerful: "food", calm: "furniture", sporty: "clothing", bookish: "fossil", artsy: "art", foodie: "fish" };

export interface Resident {
  id: number;
  name: string;
  personality: Personality;
  /** Home building id (0 = not housed yet). */
  home: number;
  friendship: number;
  /** Last day talked to (one chat a day counts). */
  talked: number;
  /** Last day given a gift. */
  gifted: number;
  /** A wish of theirs (phase 3): an item of a kind as a gift, or a building near home. */
  request: ResidentRequest | null;
}

export interface ResidentRequest {
  type: "item" | "build";
  /** ItemKind for "item", BuildingKind for "build". */
  kind: string;
  /** Last day it can be done. */
  until: number;
}

/** Buildings residents may wish for near home, and how near (tiles). */
const WISHES: BuildingKind[] = ["park", "cafe", "bakery", "library", "clinic", "grocery", "busstop", "bookshop"];
const WISH_RADIUS = 12;
const REQUEST_DAYS = 3;
const REQUEST_REWARD = 250;
const ITEM_KINDS: ItemKind[] = ["furniture", "clothing", "fish", "insect", "fossil", "art", "food"];

/** One line of dialogue: an i18n key and its values (the UI translates). */
export interface Line {
  key: string;
  vars?: Record<string, string | number>;
}

export type GoalId = "talk2" | "catch1" | "donate1" | "buy1" | "save500";
const GOALS: GoalId[] = ["talk2", "catch1", "donate1", "buy1", "save500"];
const GOAL_REWARD = 300;

export interface Goal {
  id: GoalId;
  progress: number;
  target: number;
  done: boolean;
}

type Result = { ok: boolean; message: string; item?: string };

export function itemSpec(id: string, extra: ItemSpec[] = []): ItemSpec | undefined {
  return ITEMS.find((i) => i.id === id) ?? extra.find((i) => i.id === id);
}

export class Life {
  readonly id = "life";
  wallet = 2000;
  savings = 0;
  loan = 0;
  /** Instalment per day while a loan is open. */
  instalment = 0;
  inventory: Record<string, number> = {};
  donated: string[] = [];
  /** Fish and insects caught in total (phase 3 quests). */
  caught = 0;
  /** Furniture placed in the player's home (ids); decoration score comes from these. */
  home: string[] = [];
  outfit: string | null = null;
  residents: Resident[] = [];
  goals: Goal[] = [];
  goalDay = -1;
  /** Extra items from content packs (validated by game/content-pack.ts). */
  extraItems: ItemSpec[] = [];
  private lastDay = -1;

  constructor(private city: City) {
    this.reset();
  }

  private spec(id: string): ItemSpec | undefined {
    return itemSpec(id, this.extraItems);
  }

  // ---- daily -------------------------------------------------------------

  /** Called every frame with the clock; pays the daily wage, interest and instalment, rotates goals. */
  update(day: number, cityIncome: number): void {
    if (this.lastDay < 0) this.lastDay = day;
    while (this.lastDay < day) {
      this.lastDay++;
      // Mayor's wage: a small share of the city's income, at least 300.
      this.wallet += Math.max(300, Math.round(cityIncome * 0.01));
      this.savings += Math.round(this.savings * SAVINGS_RATE);
      if (this.loan > 0) {
        const pay = Math.min(this.instalment, this.loan, this.wallet);
        this.wallet -= pay;
        this.loan -= pay;
        if (this.loan <= 0) {
          this.loan = 0;
          this.instalment = 0;
        }
      }
    }
    if (this.goalDay !== day) this.newGoals(day);
    this.syncResidents();
    if (this.requestDay !== day) this.dailyRequests(day);
  }

  // ---- requests (phase 3) -------------------------------------------------------

  /** Day the requests were last refreshed. */
  requestDay = -1;
  /** Requests fulfilled so far (for the report and achievements later). */
  requestsDone = 0;

  private hasNear(kind: BuildingKind, home: number): boolean {
    const h = this.city.buildings.get(home);
    if (!h) return false;
    for (const b of this.city.buildings.values()) {
      if (b.kind === kind && Math.abs(b.x - h.x) <= WISH_RADIUS && Math.abs(b.z - h.z) <= WISH_RADIUS) return true;
    }
    return false;
  }

  private complete(p: Resident): void {
    p.request = null;
    p.friendship = Math.min(100, p.friendship + 8);
    this.wallet += REQUEST_REWARD;
    this.requestsDone++;
  }

  /** Expire old wishes, grant building wishes that came true, and let some residents make a new one. */
  dailyRequests(day: number): void {
    this.requestDay = day;
    for (const p of this.residents) {
      const rq = p.request;
      if (rq && rq.type === "build" && this.hasNear(rq.kind as BuildingKind, p.home)) this.complete(p);
      else if (rq && rq.until < day) p.request = null;
      if (p.request || hash2(p.id, day, 931) > 0.2) continue;
      const r = hash2(day, p.id, 932);
      if (r < 0.5) {
        const wish = WISHES[Math.floor(hash2(p.id, day, 933) * WISHES.length)];
        if (!this.hasNear(wish, p.home)) p.request = { type: "build", kind: wish, until: day + REQUEST_DAYS };
      } else {
        const kind = r < 0.75 ? LIKES[p.personality] : ITEM_KINDS[Math.floor(hash2(p.id, day, 934) * ITEM_KINDS.length)];
        p.request = { type: "item", kind, until: day + REQUEST_DAYS };
      }
    }
  }

  /** What a resident says right now: a greeting, where they are or are going, their wish, how close you are. */
  dialogue(residentId: number, place: string, hour: number): Line[] {
    const p = this.residents.find((r) => r.id === residentId);
    if (!p) return [];
    const part = hour < 11 ? "morning" : hour < 17 ? "day" : "evening";
    const lines: Line[] = [{ key: `talk.${p.personality}.${part}` }, { key: `talk.place.${place}` }];
    if (p.request) lines.push({ key: `talk.req.${p.request.type}`, vars: { kind: p.request.kind, days: Math.max(0, p.request.until) } });
    lines.push({ key: p.friendship >= 50 ? "talk.friend.close" : p.friendship >= 20 ? "talk.friend.warm" : "talk.friend.new" });
    return lines;
  }

  private newGoals(day: number): void {
    this.goalDay = day;
    const r = new Rng((day * 2654435761) >>> 0);
    const pool = [...GOALS];
    this.goals = [];
    for (let i = 0; i < 3; i++) {
      const id = pool.splice(r.int(pool.length), 1)[0];
      this.goals.push({ id, progress: 0, target: id === "talk2" ? 2 : id === "save500" ? 500 : 1, done: false });
    }
  }

  private progress(id: GoalId, amount = 1): void {
    for (const g of this.goals) {
      if (g.id !== id || g.done) continue;
      g.progress = Math.min(g.target, g.progress + amount);
      if (g.progress >= g.target) {
        g.done = true;
        this.wallet += GOAL_REWARD;
      }
    }
  }

  /** Residents follow the city: one named resident per home building, up to 60 (moving in and out). */
  private syncResidents(): void {
    const homes = [...this.city.buildings.values()].filter((b) => b.kind === "house" || b.kind === "apartment").slice(0, 60);
    const ids = new Set(homes.map((b) => b.id));
    // Moving out: their home is gone.
    this.residents = this.residents.filter((p) => p.home === 0 || ids.has(p.home));
    const housed = new Set(this.residents.map((p) => p.home));
    for (const b of homes) {
      if (housed.has(b.id)) continue;
      const h = hash2(b.x, b.z, 401);
      const p = PERSONALITIES[Math.floor(hash2(b.z, b.x, 402) * PERSONALITIES.length)];
      const name = `${FIRST[Math.floor(h * FIRST.length)]} ${LAST[Math.floor(hash2(b.x + 3, b.z, 403) * LAST.length)]}`;
      this.residents.push({ id: b.id, name, personality: p, home: b.id, friendship: 0, talked: -1, gifted: -1, request: null });
    }
  }

  // ---- bank --------------------------------------------------------------

  deposit(amount: number): Result {
    const a = Math.floor(amount);
    if (!(a > 0) || a > this.wallet) return { ok: false, message: "Not enough in the wallet." };
    this.wallet -= a;
    this.savings += a;
    this.progress("save500", a);
    return { ok: true, message: `Saved ${a}.` };
  }

  withdraw(amount: number): Result {
    const a = Math.floor(amount);
    if (!(a > 0) || a > this.savings) return { ok: false, message: "Not that much in savings." };
    this.savings -= a;
    this.wallet += a;
    return { ok: true, message: `Took out ${a}.` };
  }

  /** One loan at a time, flat 5 % fee, paid back over 20 days; no penalty if a day is missed. */
  borrow(amount: number): Result {
    const a = Math.floor(amount);
    if (this.loan > 0) return { ok: false, message: "Pay back the current loan first." };
    if (!(a > 0) || a > LOAN_MAX) return { ok: false, message: `The bank lends up to ${LOAN_MAX}.` };
    this.wallet += a;
    this.loan = Math.round(a * (1 + LOAN_FEE));
    this.instalment = Math.ceil(this.loan / LOAN_DAYS);
    return { ok: true, message: `Borrowed ${a}. ${this.instalment} a day for ${LOAN_DAYS} days.` };
  }

  repay(amount: number): Result {
    const a = Math.min(Math.floor(amount), this.loan, this.wallet);
    if (!(a > 0)) return { ok: false, message: "Nothing to repay." };
    this.wallet -= a;
    this.loan -= a;
    if (this.loan <= 0) this.instalment = 0;
    return { ok: true, message: `Repaid ${a}.` };
  }

  // ---- shop and inventory ---------------------------------------------------

  /** Today's shop stock: 6 items from furniture, clothing and food, the same all day. */
  stock(day: number): ItemSpec[] {
    const pool = [...ITEMS, ...this.extraItems].filter((i) => SHOP_KINDS.includes(i.kind) && !i.made);
    const r = new Rng((day * 40503 + 17) >>> 0);
    const out: ItemSpec[] = [];
    while (out.length < Math.min(6, pool.length)) out.push(pool.splice(r.int(pool.length), 1)[0]);
    return out;
  }

  buy(id: string, day: number): Result {
    const it = this.stock(day).find((i) => i.id === id);
    if (!it) return { ok: false, message: "Not in stock today." };
    if (this.wallet < it.price) return { ok: false, message: "Not enough in the wallet." };
    this.wallet -= it.price;
    this.inventory[id] = (this.inventory[id] ?? 0) + 1;
    this.progress("buy1");
    return { ok: true, message: `Bought ${it.name}.`, item: id };
  }

  /** Sell back at half price (fish and insects at full price: that is how you earn from them). */
  sell(id: string): Result {
    const it = this.spec(id);
    if (!it || !this.inventory[id]) return { ok: false, message: "You don't have that." };
    this.take(id);
    const price = it.kind === "fish" || it.kind === "insect" || it.kind === "fossil" ? it.price : Math.floor(it.price / 2);
    this.wallet += price;
    return { ok: true, message: `Sold ${it.name} for ${price}.`, item: id };
  }

  /** Add items to the bag (activities). */
  give(id: string, n = 1): void {
    this.inventory[id] = Math.min(999, (this.inventory[id] ?? 0) + n);
  }

  /** Remove one item if owned; false otherwise. */
  use(id: string): boolean {
    if (!this.inventory[id]) return false;
    this.take(id);
    return true;
  }

  private take(id: string): void {
    this.inventory[id]--;
    if (this.inventory[id] <= 0) delete this.inventory[id];
  }

  // ---- home decoration --------------------------------------------------------

  placeAtHome(id: string): Result {
    const it = this.spec(id);
    if (!it || it.kind !== "furniture" || !this.inventory[id]) return { ok: false, message: "That is not furniture you own." };
    if (this.home.length >= 24) return { ok: false, message: "Your home is full. Expand the house or store something." };
    this.take(id);
    this.home.push(id);
    return { ok: true, message: `${it.name} placed at home.`, item: id };
  }

  storeFromHome(index: number): Result {
    const id = this.home[index];
    if (!id) return { ok: false, message: "Nothing there." };
    this.home.splice(index, 1);
    this.inventory[id] = (this.inventory[id] ?? 0) + 1;
    return { ok: true, message: "Stored.", item: id };
  }

  /** Decoration score: furniture points, with a bonus for variety. */
  get decoration(): number {
    const pts = this.home.reduce((s, id) => s + (this.spec(id)?.deco ?? 0), 0);
    return pts + new Set(this.home).size * 2;
  }

  wear(id: string | null): Result {
    if (id === null) {
      this.outfit = null;
      return { ok: true, message: "Back to everyday clothes." };
    }
    const it = this.spec(id);
    if (!it || it.kind !== "clothing" || !this.inventory[id]) return { ok: false, message: "You don't have that to wear." };
    this.outfit = id;
    return { ok: true, message: `Wearing the ${it.name}.`, item: id };
  }

  // ---- activities --------------------------------------------------------------

  /** One fishing or bug-catching try. Deterministic per (day, hour bucket, attempt). Always catches something. */
  catchOne(kind: "fish" | "insect", day: number, dayOfYear: number, hour: number, attempt: number): Result {
    const season = seasonOf(dayOfYear);
    const night = hour >= 19 || hour < 5;
    // Festival prizes (the goldfish from the scooping stall) are not in rivers (phase 5, AH: phase 4 known issue 7).
    const pool = [...ITEMS, ...this.extraItems].filter((i) => i.kind === kind && !FESTIVAL_ONLY.has(i.id) && (!i.seasons || i.seasons.includes(season)) && (!i.night || night));
    const fallback = kind === "fish" ? "goby" : "dragonfly";
    const list = pool.length ? pool : [this.spec(fallback)!];
    const pick = list[Math.floor(hash2(day * 31 + Math.floor(hour), attempt, kind === "fish" ? 501 : 502) * list.length)];
    this.inventory[pick.id] = (this.inventory[pick.id] ?? 0) + 1;
    this.caught++;
    this.progress("catch1");
    // Now and then a fossil turns up while digging around the river bank.
    if (kind === "fish" && hash2(day, attempt, 503) < 0.08) this.inventory.ammonite = (this.inventory.ammonite ?? 0) + 1;
    return { ok: true, message: `Caught a ${pick.name}!`, item: pick.id };
  }

  // ---- museum ------------------------------------------------------------------

  donate(id: string): Result {
    const it = this.spec(id);
    if (!it || !it.museum || !this.inventory[id]) return { ok: false, message: "The museum can't take that." };
    if (this.donated.includes(id)) return { ok: false, message: "The museum already has one." };
    this.take(id);
    this.donated.push(id);
    this.progress("donate1");
    return { ok: true, message: `Donated ${it.name} to the museum. Thank you!`, item: id };
  }

  /** Museum completion per collection, 0..1. */
  museumProgress(): Record<string, number> {
    const all = [...ITEMS, ...this.extraItems].filter((i) => i.museum);
    const out: Record<string, number> = {};
    for (const kind of ["fish", "insect", "fossil", "art"]) {
      const of = all.filter((i) => i.kind === kind);
      out[kind] = of.length ? of.filter((i) => this.donated.includes(i.id)).length / of.length : 0;
    }
    return out;
  }

  // ---- residents -------------------------------------------------------------------

  talk(residentId: number, day: number): Result {
    const p = this.residents.find((r) => r.id === residentId);
    if (!p) return { ok: false, message: "They have moved away." };
    if (p.talked === day) return { ok: true, message: `${p.name} waves. You already chatted today.` };
    p.talked = day;
    p.friendship = Math.min(100, p.friendship + 2);
    this.progress("talk2");
    return { ok: true, message: `You chat with ${p.name}.` };
  }

  /** A gift they like counts more. Friendship 20, 50 and 80 bring a thank-you present (money). */
  gift(residentId: number, itemId: string, day: number): Result {
    const p = this.residents.find((r) => r.id === residentId);
    const it = this.spec(itemId);
    if (!p || !it || !this.inventory[itemId]) return { ok: false, message: "You can't give that." };
    if (p.gifted === day) return { ok: false, message: `${p.name} already got a present today.` };
    this.take(itemId);
    p.gifted = day;
    const before = p.friendship;
    p.friendship = Math.min(100, p.friendship + (LIKES[p.personality] === it.kind ? 10 : 4));
    for (const th of [20, 50, 80]) if (before < th && p.friendship >= th) this.wallet += th * 10;
    if (p.request?.type === "item" && p.request.kind === it.kind) {
      this.complete(p);
      return { ok: true, message: `${p.name} wished for exactly that! Thank you gift: ${REQUEST_REWARD}.`, item: itemId };
    }
    return { ok: true, message: `${p.name} loves the ${it.name}!`, item: itemId };
  }

  likes(p: Resident): ItemKind {
    return LIKES[p.personality];
  }

  // ---- save -------------------------------------------------------------------------

  save(): unknown {
    return {
      wallet: this.wallet, savings: this.savings, loan: this.loan, instalment: this.instalment, inventory: { ...this.inventory },
      donated: [...this.donated], home: [...this.home], outfit: this.outfit, lastDay: this.lastDay,
      residents: this.residents.map((r) => ({ id: r.id, f: r.friendship, t: r.talked, g: r.gifted, ...(r.request ? { rq: [r.request.type, r.request.kind, r.request.until] } : {}) })),
      requestDay: this.requestDay,
      caught: this.caught,
      requestsDone: this.requestsDone,
    };
  }

  load(data: unknown): void {
    this.reset();
    if (!data || typeof data !== "object") return;
    const d = data as Record<string, unknown>;
    const num = (v: unknown, def: number, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : def);
    this.wallet = num(d.wallet, 2000, 0, 1e12);
    this.savings = num(d.savings, 0, 0, 1e12);
    this.loan = num(d.loan, 0, 0, LOAN_MAX * 2);
    this.instalment = this.loan ? num(d.instalment, Math.ceil(this.loan / LOAN_DAYS), 1, LOAN_MAX) : 0;
    this.lastDay = num(d.lastDay, -1, -1, 1e7);
    const okId = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9_.:-]{1,72}$/.test(v);
    if (d.inventory && typeof d.inventory === "object") {
      for (const [k, v] of Object.entries(d.inventory as Record<string, unknown>)) if (okId(k) && typeof v === "number" && v > 0) this.inventory[k] = Math.min(999, Math.floor(v));
    }
    if (Array.isArray(d.donated)) this.donated = [...new Set(d.donated.filter(okId))];
    if (Array.isArray(d.home)) this.home = d.home.filter(okId).slice(0, 24);
    this.outfit = okId(d.outfit) ? d.outfit : null;
    if (Array.isArray(d.residents)) {
      this.syncResidents();
      for (const r of d.residents as { id?: unknown; f?: unknown; t?: unknown; g?: unknown; rq?: unknown }[]) {
        const p = this.residents.find((x) => x.id === r?.id);
        if (!p) continue;
        p.friendship = num(r.f, 0, 0, 100);
        p.talked = num(r.t, -1, -1, 1e7);
        p.gifted = num(r.g, -1, -1, 1e7);
        // Older saves have no wishes; anything malformed is dropped.
        const rq = r.rq;
        if (Array.isArray(rq) && rq.length === 3 && typeof rq[2] === "number") {
          if (rq[0] === "item" && ITEM_KINDS.includes(rq[1])) p.request = { type: "item", kind: rq[1], until: num(rq[2], 0, 0, 1e7) };
          else if (rq[0] === "build" && WISHES.includes(rq[1])) p.request = { type: "build", kind: rq[1], until: num(rq[2], 0, 0, 1e7) };
        }
      }
    }
    this.requestDay = num(d.requestDay, -1, -1, 1e7);
    this.requestsDone = num(d.requestsDone, 0, 0, 1e9);
    this.caught = num(d.caught, 0, 0, 1e9);
  }

  reset(): void {
    this.wallet = 2000;
    this.savings = 0;
    this.loan = 0;
    this.instalment = 0;
    this.inventory = {};
    this.donated = [];
    this.home = [];
    this.outfit = null;
    this.residents = [];
    this.goals = [];
    this.goalDay = -1;
    this.lastDay = -1;
    this.requestDay = -1;
    this.requestsDone = 0;
    this.caught = 0;
  }
}
